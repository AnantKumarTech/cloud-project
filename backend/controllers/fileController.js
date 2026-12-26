const File = require('../models/File');
const FileVersion = require('../models/FileVersion');
const TenantBlob = require('../models/TenantBlob');
const ShareLink = require('../models/ShareLink');
const SYSTEM_CONFIG = require('../config/systemConfig');
const AppError = require('../utils/errors');
const {
  formatBytes,
  sanitizeFilename,
  normalizeFilename,
  escapeRegex,
  computeSha256,
  validateUploadedFileType,
  safeContentDisposition,
} = require('../utils/formatters');
const {
  uploadObject,
  downloadObject,
  deleteObject,
  buildTenantBlobKey,
} = require('../services/storageService');
const {
  assertQuotaAvailable,
  recordStorageSnapshot,
} = require('../services/quotaService');
const { logActivity } = require('../services/activityService');

async function releaseBlobReference(blobId) {
  const blob = await TenantBlob.findOneAndUpdate(
    { _id: blobId },
    { $inc: { refCount: -1 } },
    { new: true }
  );

  if (blob && blob.refCount <= 0) {
    await deleteObject(blob.storageKey);
    await TenantBlob.deleteOne({ _id: blob._id });
    return { deletedFromCloud: true, freedBytes: blob.sizeBytes };
  }

  return { deletedFromCloud: false, freedBytes: 0 };
}

/**
 * Enforces the mandatory MAX_RETAINED_VERSIONS (3) policy.
 * Deletes oldest version metadata and immediately removes unreferenced blobs from Supabase Storage.
 */
async function enforceVersionRetention(fileId, tenantId) {
  const versions = await FileVersion.find({ fileId, tenantId })
    .sort({ versionNumber: -1 })
    .lean();

  const limit = SYSTEM_CONFIG.MAX_RETAINED_VERSIONS;
  const kept = versions.slice(0, limit);
  const evicted = versions.slice(limit);

  let evictedBytesFreed = 0;
  for (const oldVer of evicted) {
    await FileVersion.deleteOne({ _id: oldVer._id, tenantId });
    const release = await releaseBlobReference(oldVer.blobId);
    evictedBytesFreed += release.freedBytes;
  }

  return {
    retainedCount: kept.length,
    evictedVersions: evicted.map((v) => v.versionNumber),
    evictedBytesFreed,
  };
}

function serializeFile(file) {
  return {
    id: file._id,
    originalName: file.originalName,
    extension: file.extension,
    mimeType: file.mimeType,
    sizeBytes: file.sizeBytes,
    sizeFormatted: formatBytes(file.sizeBytes),
    currentVersionNumber: file.currentVersionNumber,
    currentVersionId: file.currentVersionId,
    versionCount: file.versionCount,
    contentHash: file.contentHash,
    uploadedBy: file.uploadedBy,
    uploadedByName: file.uploadedByName,
    lastUploadedAt: file.lastUploadedAt,
    createdAt: file.createdAt,
    updatedAt: file.updatedAt,
    canPreview: ['pdf', 'png', 'jpg', 'jpeg'].includes(file.extension),
  };
}

async function uploadFile(req, res, next) {
  try {
    if (!req.file || !req.file.buffer) {
      throw new AppError('Please attach a file using the "file" field.', 400, null, 'FILE_REQUIRED');
    }

    if (req.file.size === 0) {
      throw new AppError('Empty files (0 bytes) cannot be uploaded.', 400, null, 'EMPTY_FILE');
    }

    // 1. Validate extension, MIME type, and magic bytes
    const typeCheck = validateUploadedFileType(req.file);
    if (!typeCheck.valid) {
      throw new AppError(typeCheck.reason, 400, {
        allowedExtensions: SYSTEM_CONFIG.ALLOWED_EXTENSIONS,
      }, 'UNSUPPORTED_FILE_TYPE');
    }

    const originalName = sanitizeFilename(req.file.originalname);
    const normalizedName = normalizeFilename(originalName);
    const contentHash = computeSha256(req.file.buffer);
    const tenantId = req.tenantId;

    // 2. Check per-tenant SHA-256 deduplication
    let blob = SYSTEM_CONFIG.DEDUPLICATION_ENABLED
      ? await TenantBlob.findOne({ tenantId, contentHash })
      : null;

    const isDeduplicated = Boolean(blob && blob.refCount > 0);
    const additionalBytes = isDeduplicated ? 0 : req.file.size;

    // 3. Enforce strict 15 MB per-tenant quota with exact details
    await assertQuotaAvailable(tenantId, additionalBytes);

    // 4. Upload to Supabase Storage only when content is new for this tenant
    let createdNewBlob = false;
    if (!blob) {
      const storageKey = buildTenantBlobKey(tenantId, contentHash, typeCheck.ext);
      await uploadObject(storageKey, req.file.buffer, typeCheck.mimeType);
      blob = await TenantBlob.create({
        tenantId,
        contentHash,
        storageKey,
        sizeBytes: req.file.size,
        mimeType: typeCheck.mimeType,
        extension: typeCheck.ext,
        refCount: 0,
      });
      createdNewBlob = true;
    }

    // Increment reference count BEFORE creating version metadata
    blob = await TenantBlob.findOneAndUpdate(
      { _id: blob._id },
      { $inc: { refCount: 1 } },
      { new: true }
    );

    try {
      // 5. Create or update logical File document (same filename -> new version)
      let fileDoc = await File.findOne({ tenantId, normalizedName });
      const isNewVersion = Boolean(fileDoc);
      const nextVersionNumber = fileDoc ? fileDoc.currentVersionNumber + 1 : 1;

      if (!fileDoc) {
        fileDoc = await File.create({
          tenantId,
          originalName,
          normalizedName,
          extension: typeCheck.ext,
          mimeType: typeCheck.mimeType,
          currentVersionNumber: nextVersionNumber,
          sizeBytes: req.file.size,
          contentHash,
          uploadedBy: req.user._id,
          uploadedByName: req.user.name,
          versionCount: 1,
          lastUploadedAt: new Date(),
        });
      }

      const versionDoc = await FileVersion.create({
        tenantId,
        fileId: fileDoc._id,
        versionNumber: nextVersionNumber,
        originalName,
        extension: typeCheck.ext,
        mimeType: typeCheck.mimeType,
        sizeBytes: req.file.size,
        contentHash,
        storageKey: blob.storageKey,
        blobId: blob._id,
        uploadedBy: req.user._id,
        uploadedByName: req.user.name,
        isDeduplicated,
      });

      fileDoc.originalName = originalName;
      fileDoc.extension = typeCheck.ext;
      fileDoc.mimeType = typeCheck.mimeType;
      fileDoc.currentVersionNumber = nextVersionNumber;
      fileDoc.currentVersionId = versionDoc._id;
      fileDoc.sizeBytes = req.file.size;
      fileDoc.contentHash = contentHash;
      fileDoc.uploadedBy = req.user._id;
      fileDoc.uploadedByName = req.user.name;
      fileDoc.lastUploadedAt = new Date();

      // 6. Enforce max 3 retained versions & clean up evicted blobs from Supabase
      const retention = await enforceVersionRetention(fileDoc._id, tenantId);
      fileDoc.versionCount = retention.retainedCount;
      await fileDoc.save();

      // 7. Record activity & storage snapshot
      await logActivity({
        tenantId,
        userId: req.user._id,
        userName: req.user.name,
        action: 'upload',
        fileName: originalName,
        fileId: fileDoc._id,
        details: isNewVersion
          ? `Uploaded version v${nextVersionNumber} (${formatBytes(req.file.size)})${isDeduplicated ? ' • deduplicated' : ''}${retention.evictedVersions.length ? ` • auto-removed v${retention.evictedVersions.join(', v')}` : ''}`
          : `Uploaded new file (${formatBytes(req.file.size)})${isDeduplicated ? ' • deduplicated' : ''}`,
        metadata: {
          versionNumber: nextVersionNumber,
          sizeBytes: req.file.size,
          isDeduplicated,
          evictedVersions: retention.evictedVersions,
        },
      });

      const usage = await recordStorageSnapshot(
        tenantId,
        isNewVersion ? 'version_upload' : 'file_upload'
      );

      res.status(isNewVersion ? 200 : 201).json({
        file: serializeFile(fileDoc),
        version: {
          id: versionDoc._id,
          versionNumber: versionDoc.versionNumber,
          sizeBytes: versionDoc.sizeBytes,
          sizeFormatted: formatBytes(versionDoc.sizeBytes),
          isDeduplicated,
          contentHash: versionDoc.contentHash,
          createdAt: versionDoc.createdAt,
        },
        isNewVersion,
        isDeduplicated,
        evictedVersions: retention.evictedVersions,
        usage,
        message: isNewVersion
          ? `Uploaded v${nextVersionNumber} of "${originalName}"${isDeduplicated ? ' (instant deduplication saved storage!)' : ''}${retention.evictedVersions.length ? `. Oldest version (v${retention.evictedVersions.join(', v')}) automatically deleted.` : '.'}`
          : `Uploaded "${originalName}"${isDeduplicated ? ' (instant deduplication — identical content already stored!)' : ' successfully.'}`,
      });
    } catch (innerErr) {
      // Roll back blob refcount (and cloud object if just created) on DB failure
      await releaseBlobReference(blob._id).catch(() => {});
      if (createdNewBlob) {
        await deleteObject(blob.storageKey).catch(() => {});
      }
      throw innerErr;
    }
  } catch (err) {
    next(err);
  }
}

async function listFiles(req, res, next) {
  try {
    const query = { tenantId: req.tenantId };

    if (req.query.q && String(req.query.q).trim()) {
      const escaped = escapeRegex(String(req.query.q).trim());
      query.originalName = { $regex: escaped, $options: 'i' };
    }

    if (req.query.type && String(req.query.type).trim() && req.query.type !== 'all') {
      const ext = String(req.query.type).trim().toLowerCase();
      if (SYSTEM_CONFIG.ALLOWED_EXTENSIONS.includes(ext)) {
        query.extension = ext;
      } else {
        query.extension = '__none__';
      }
    }

    const sortFieldMap = {
      date: 'lastUploadedAt',
      name: 'normalizedName',
      size: 'sizeBytes',
    };
    const sortField = sortFieldMap[req.query.sort] || 'lastUploadedAt';
    const sortOrder = req.query.order === 'asc' ? 1 : -1;

    const files = await File.find(query)
      .sort({ [sortField]: sortOrder })
      .lean();

    res.status(200).json({
      files: files.map(serializeFile),
      total: files.length,
    });
  } catch (err) {
    next(err);
  }
}

async function getFileDetails(req, res, next) {
  try {
    const file = await File.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!file) {
      throw new AppError('File not found in your workspace.', 404, null, 'FILE_NOT_FOUND');
    }

    const [versions, activeShares] = await Promise.all([
      FileVersion.find({ fileId: file._id, tenantId: req.tenantId })
        .sort({ versionNumber: -1 })
        .lean(),
      ShareLink.countDocuments({
        fileId: file._id,
        tenantId: req.tenantId,
        expiresAt: { $gt: new Date() },
      }),
    ]);

    res.status(200).json({
      file: serializeFile(file),
      versions: versions.map((v) => ({
        id: v._id,
        versionNumber: v.versionNumber,
        originalName: v.originalName,
        extension: v.extension,
        mimeType: v.mimeType,
        sizeBytes: v.sizeBytes,
        sizeFormatted: formatBytes(v.sizeBytes),
        contentHash: v.contentHash,
        uploadedBy: v.uploadedBy,
        uploadedByName: v.uploadedByName,
        isDeduplicated: v.isDeduplicated,
        restoredFromVersion: v.restoredFromVersion,
        isCurrent: v.versionNumber === file.currentVersionNumber,
        createdAt: v.createdAt,
      })),
      activeShares,
      maxRetainedVersions: SYSTEM_CONFIG.MAX_RETAINED_VERSIONS,
    });
  } catch (err) {
    next(err);
  }
}

async function downloadFile(req, res, next) {
  try {
    const file = await File.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!file) {
      throw new AppError('File not found in your workspace.', 404, null, 'FILE_NOT_FOUND');
    }

    let version;
    if (req.query.version) {
      const requestedNum = Number(req.query.version);
      version = await FileVersion.findOne({
        fileId: file._id,
        tenantId: req.tenantId,
        versionNumber: requestedNum,
      });
    } else {
      version = await FileVersion.findById(file.currentVersionId);
    }

    if (!version) {
      throw new AppError('Requested file version is no longer available.', 404, null, 'VERSION_NOT_FOUND');
    }

    const buffer = await downloadObject(version.storageKey);
    const inline = req.query.inline === 'true' || req.query.inline === '1';

    await logActivity({
      tenantId: req.tenantId,
      userId: req.user._id,
      userName: req.user.name,
      action: 'download',
      fileName: file.originalName,
      fileId: file._id,
      details: `${inline ? 'Previewed' : 'Downloaded'} version v${version.versionNumber}`,
      metadata: { versionNumber: version.versionNumber, inline },
    });

    res.setHeader('Content-Type', version.mimeType);
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('Content-Disposition', safeContentDisposition(file.originalName, inline));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    res.status(200).send(buffer);
  } catch (err) {
    next(err);
  }
}

async function getFileVersions(req, res, next) {
  try {
    const file = await File.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!file) {
      throw new AppError('File not found in your workspace.', 404, null, 'FILE_NOT_FOUND');
    }

    const versions = await FileVersion.find({ fileId: file._id, tenantId: req.tenantId })
      .sort({ versionNumber: -1 })
      .lean();

    res.status(200).json({
      fileId: file._id,
      fileName: file.originalName,
      currentVersionNumber: file.currentVersionNumber,
      maxRetainedVersions: SYSTEM_CONFIG.MAX_RETAINED_VERSIONS,
      versions: versions.map((v) => ({
        id: v._id,
        versionNumber: v.versionNumber,
        originalName: v.originalName,
        sizeBytes: v.sizeBytes,
        sizeFormatted: formatBytes(v.sizeBytes),
        contentHash: v.contentHash,
        uploadedBy: v.uploadedBy,
        uploadedByName: v.uploadedByName,
        isDeduplicated: v.isDeduplicated,
        restoredFromVersion: v.restoredFromVersion,
        isCurrent: v.versionNumber === file.currentVersionNumber,
        createdAt: v.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function restoreVersion(req, res, next) {
  try {
    const file = await File.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!file) {
      throw new AppError('File not found in your workspace.', 404, null, 'FILE_NOT_FOUND');
    }

    const sourceVersion = await FileVersion.findOne({
      _id: req.params.versionId,
      fileId: file._id,
      tenantId: req.tenantId,
    });

    if (!sourceVersion) {
      throw new AppError('Selected version was not found or has expired.', 404, null, 'VERSION_NOT_FOUND');
    }

    if (sourceVersion.versionNumber === file.currentVersionNumber) {
      throw new AppError(`Version v${sourceVersion.versionNumber} is already the current version.`, 400);
    }

    const blob = await TenantBlob.findOne({
      _id: sourceVersion.blobId,
      tenantId: req.tenantId,
    });
    if (!blob) {
      throw new AppError('Backing cloud object for this version is unavailable.', 404);
    }

    // Ensure quota is still strictly valid (deduplicated blob adds 0 bytes; never bypasses quota)
    await assertQuotaAvailable(req.tenantId, 0);

    await TenantBlob.updateOne({ _id: blob._id }, { $inc: { refCount: 1 } });

    const nextVersionNumber = file.currentVersionNumber + 1;
    const restoredVersion = await FileVersion.create({
      tenantId: req.tenantId,
      fileId: file._id,
      versionNumber: nextVersionNumber,
      originalName: file.originalName,
      extension: sourceVersion.extension,
      mimeType: sourceVersion.mimeType,
      sizeBytes: sourceVersion.sizeBytes,
      contentHash: sourceVersion.contentHash,
      storageKey: sourceVersion.storageKey,
      blobId: blob._id,
      uploadedBy: req.user._id,
      uploadedByName: req.user.name,
      isDeduplicated: true,
      restoredFromVersion: sourceVersion.versionNumber,
    });

    file.currentVersionNumber = nextVersionNumber;
    file.currentVersionId = restoredVersion._id;
    file.sizeBytes = sourceVersion.sizeBytes;
    file.contentHash = sourceVersion.contentHash;
    file.extension = sourceVersion.extension;
    file.mimeType = sourceVersion.mimeType;
    file.lastUploadedAt = new Date();

    const retention = await enforceVersionRetention(file._id, req.tenantId);
    file.versionCount = retention.retainedCount;
    await file.save();

    await logActivity({
      tenantId: req.tenantId,
      userId: req.user._id,
      userName: req.user.name,
      action: 'restore',
      fileName: file.originalName,
      fileId: file._id,
      details: `Restored v${sourceVersion.versionNumber} as new current version v${nextVersionNumber}`,
      metadata: {
        restoredFromVersion: sourceVersion.versionNumber,
        newVersionNumber: nextVersionNumber,
        evictedVersions: retention.evictedVersions,
      },
    });

    const usage = await recordStorageSnapshot(req.tenantId, 'version_restore');

    res.status(200).json({
      file: serializeFile(file),
      restoredVersion: {
        id: restoredVersion._id,
        versionNumber: restoredVersion.versionNumber,
        restoredFromVersion: sourceVersion.versionNumber,
        sizeBytes: restoredVersion.sizeBytes,
        sizeFormatted: formatBytes(restoredVersion.sizeBytes),
      },
      evictedVersions: retention.evictedVersions,
      usage,
      message: `Restored v${sourceVersion.versionNumber} as current version v${nextVersionNumber}.`,
    });
  } catch (err) {
    next(err);
  }
}

async function deleteFile(req, res, next) {
  try {
    const file = await File.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!file) {
      throw new AppError('File not found in your workspace.', 404, null, 'FILE_NOT_FOUND');
    }

    // RBAC check: owners can delete any file; members can delete files they uploaded
    const isOwner = req.tenantRole === 'owner';
    const isUploader = String(file.uploadedBy) === String(req.user._id);
    if (!isOwner && !isUploader) {
      throw new AppError(
        'Only the file uploader or a workspace owner can delete this file.',
        403,
        null,
        'FORBIDDEN_DELETE'
      );
    }

    const versions = await FileVersion.find({ fileId: file._id, tenantId: req.tenantId }).lean();
    let freedBytes = 0;

    await FileVersion.deleteMany({ fileId: file._id, tenantId: req.tenantId });

    for (const v of versions) {
      const release = await releaseBlobReference(v.blobId);
      freedBytes += release.freedBytes;
    }

    await ShareLink.deleteMany({ fileId: file._id, tenantId: req.tenantId });
    await File.deleteOne({ _id: file._id, tenantId: req.tenantId });

    await logActivity({
      tenantId: req.tenantId,
      userId: req.user._id,
      userName: req.user.name,
      action: 'delete',
      fileName: file.originalName,
      fileId: null,
      details: `Deleted file and ${versions.length} retained version(s) (${formatBytes(freedBytes)} freed from cloud storage)`,
      metadata: {
        deletedVersions: versions.length,
        freedBytes,
      },
    });

    const usage = await recordStorageSnapshot(req.tenantId, 'file_delete');

    res.status(200).json({
      message: `"${file.originalName}" and ${versions.length} version(s) deleted. ${formatBytes(freedBytes)} freed immediately.`,
      deletedVersions: versions.length,
      freedBytes,
      freedFormatted: formatBytes(freedBytes),
      usage,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  uploadFile,
  listFiles,
  getFileDetails,
  downloadFile,
  getFileVersions,
  restoreVersion,
  deleteFile,
};
