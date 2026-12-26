const mongoose = require('mongoose');
const TenantBlob = require('../models/TenantBlob');
const File = require('../models/File');
const FileVersion = require('../models/FileVersion');
const StorageSnapshot = require('../models/StorageSnapshot');
const SYSTEM_CONFIG = require('../config/systemConfig');
const { formatBytes } = require('../utils/formatters');
const AppError = require('../utils/errors');

async function computeTenantStorageSummary(tenantId) {
  const tid = new mongoose.Types.ObjectId(String(tenantId));

  const [blobStats, versionStats, fileCount, typeBreakdown] = await Promise.all([
    TenantBlob.aggregate([
      { $match: { tenantId: tid, refCount: { $gt: 0 } } },
      {
        $group: {
          _id: null,
          usedBytes: { $sum: '$sizeBytes' },
          uniqueBlobCount: { $sum: 1 },
        },
      },
    ]),
    FileVersion.aggregate([
      { $match: { tenantId: tid } },
      {
        $group: {
          _id: null,
          logicalBytes: { $sum: '$sizeBytes' },
          totalVersions: { $sum: 1 },
          deduplicatedVersions: {
            $sum: { $cond: ['$isDeduplicated', 1, 0] },
          },
        },
      },
    ]),
    File.countDocuments({ tenantId: tid }),
    File.aggregate([
      { $match: { tenantId: tid } },
      {
        $group: {
          _id: '$extension',
          count: { $sum: 1 },
          sizeBytes: { $sum: '$sizeBytes' },
        },
      },
      { $sort: { sizeBytes: -1 } },
    ]),
  ]);

  const maxAllowedBytes = SYSTEM_CONFIG.MAX_TENANT_STORAGE_BYTES;
  const usedBytes = blobStats[0]?.usedBytes || 0;
  const uniqueBlobCount = blobStats[0]?.uniqueBlobCount || 0;
  const logicalBytes = versionStats[0]?.logicalBytes || 0;
  const totalVersions = versionStats[0]?.totalVersions || 0;
  const deduplicatedVersions = versionStats[0]?.deduplicatedVersions || 0;

  const savedBytes = Math.max(0, logicalBytes - usedBytes);
  const remainingBytes = Math.max(0, maxAllowedBytes - usedBytes);
  const usagePercentage = Number(Math.min(100, (usedBytes / maxAllowedBytes) * 100).toFixed(2));

  return {
    tenantId: String(tenantId),
    maxAllowedBytes,
    maxAllowedMB: SYSTEM_CONFIG.MAX_TENANT_STORAGE_MB,
    maxAllowedFormatted: formatBytes(maxAllowedBytes),
    usedBytes,
    usedFormatted: formatBytes(usedBytes),
    remainingBytes,
    remainingFormatted: formatBytes(remainingBytes),
    usagePercentage,
    logicalBytes,
    logicalFormatted: formatBytes(logicalBytes),
    savedBytes,
    savedFormatted: formatBytes(savedBytes),
    uniqueBlobCount,
    fileCount,
    totalVersions,
    deduplicatedVersions,
    deduplicationEnabled: SYSTEM_CONFIG.DEDUPLICATION_ENABLED,
    maxRetainedVersions: SYSTEM_CONFIG.MAX_RETAINED_VERSIONS,
    typeBreakdown: typeBreakdown.map((item) => ({
      extension: item._id,
      count: item.count,
      sizeBytes: item.sizeBytes,
      sizeFormatted: formatBytes(item.sizeBytes),
    })),
  };
}

/**
 * Enforce strict 15 MB per-tenant quota. Returns detailed exact numbers on rejection.
 */
async function assertQuotaAvailable(tenantId, additionalBytes) {
  const summary = await computeTenantStorageSummary(tenantId);
  const maxAllowedBytes = summary.maxAllowedBytes;
  const currentUsedBytes = summary.usedBytes;
  const availableBytes = summary.remainingBytes;

  if (additionalBytes > 0 && currentUsedBytes + additionalBytes > maxAllowedBytes) {
    const details = {
      currentUsedBytes,
      currentUsedFormatted: formatBytes(currentUsedBytes),
      requestedFileBytes: additionalBytes,
      requestedFileFormatted: formatBytes(additionalBytes),
      availableBytes,
      availableFormatted: formatBytes(availableBytes),
      maxAllowedBytes,
      maxAllowedFormatted: formatBytes(maxAllowedBytes),
    };

    const message =
      `Storage quota exceeded. ` +
      `Used: ${details.currentUsedFormatted}, ` +
      `Requested: ${details.requestedFileFormatted}, ` +
      `Available: ${details.availableFormatted}, ` +
      `Max Allowed: ${details.maxAllowedFormatted}.`;

    throw new AppError(message, 413, details, 'QUOTA_EXCEEDED');
  }

  return summary;
}

async function recordStorageSnapshot(tenantId, event = 'update') {
  const summary = await computeTenantStorageSummary(tenantId);
  await StorageSnapshot.create({
    tenantId,
    usedBytes: summary.usedBytes,
    logicalBytes: summary.logicalBytes,
    savedBytes: summary.savedBytes,
    fileCount: summary.fileCount,
    versionCount: summary.totalVersions,
    event,
    recordedAt: new Date(),
  });
  return summary;
}

async function getTenantUsageWithHistory(tenantId, limit = 30) {
  const [summary, rawSnapshots] = await Promise.all([
    computeTenantStorageSummary(tenantId),
    StorageSnapshot.find({ tenantId })
      .sort({ recordedAt: -1 })
      .limit(limit)
      .lean(),
  ]);

  const history = rawSnapshots.reverse().map((s) => ({
    usedBytes: s.usedBytes,
    usedMB: Number((s.usedBytes / (1024 * 1024)).toFixed(3)),
    logicalBytes: s.logicalBytes,
    logicalMB: Number((s.logicalBytes / (1024 * 1024)).toFixed(3)),
    savedBytes: s.savedBytes,
    savedMB: Number((s.savedBytes / (1024 * 1024)).toFixed(3)),
    fileCount: s.fileCount,
    versionCount: s.versionCount,
    event: s.event,
    recordedAt: s.recordedAt,
  }));

  return { ...summary, history };
}

module.exports = {
  computeTenantStorageSummary,
  assertQuotaAvailable,
  recordStorageSnapshot,
  getTenantUsageWithHistory,
};
