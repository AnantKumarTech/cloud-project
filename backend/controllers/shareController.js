const File = require('../models/File');
const FileVersion = require('../models/FileVersion');
const ShareLink = require('../models/ShareLink');
const Tenant = require('../models/Tenant');
const SYSTEM_CONFIG = require('../config/systemConfig');
const AppError = require('../utils/errors');
const {
  formatBytes,
  generateShareToken,
  safeContentDisposition,
} = require('../utils/formatters');
const { downloadObject } = require('../services/storageService');
const { logActivity } = require('../services/activityService');

function getFrontendBaseUrl(req) {
  const configured = process.env.FRONTEND_URL;
  if (configured) return configured.trim().replace(/\/+$/, '');
  const origin = req.headers.origin;
  if (origin) return origin.replace(/\/+$/, '');
  const host = req.headers['x-forwarded-host'] || req.headers.host;
  if (host) {
    const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0].trim();
    return `${proto}://${String(host).split(',')[0].trim()}`;
  }
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim().replace(/\/+$/, '')}`;
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL.trim().replace(/\/+$/, '')}`;
  }
  return 'http://localhost:5173';
}

async function createShareLink(req, res, next) {
  try {
    const file = await File.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!file) {
      throw new AppError('File not found in your workspace.', 404, null, 'FILE_NOT_FOUND');
    }

    const token = generateShareToken();
    const expiresAt = new Date(Date.now() + SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MS);

    const shareLink = await ShareLink.create({
      token,
      tenantId: req.tenantId,
      fileId: file._id,
      versionNumber: file.currentVersionNumber,
      createdBy: req.user._id,
      createdByName: req.user.name,
      expiresAt,
    });

    const frontendBase = getFrontendBaseUrl(req);
    const shareUrl = `${frontendBase}/s/${token}`;

    await logActivity({
      tenantId: req.tenantId,
      userId: req.user._id,
      userName: req.user.name,
      action: 'share',
      fileName: file.originalName,
      fileId: file._id,
      details: `Created ${SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES}-minute expiring share link (v${file.currentVersionNumber})`,
      metadata: { expiresAt, versionNumber: file.currentVersionNumber },
    });

    res.status(201).json({
      token: shareLink.token,
      shareUrl,
      apiDownloadUrl: `/s/${shareLink.token}`,
      fileName: file.originalName,
      versionNumber: shareLink.versionNumber,
      expiresAt: shareLink.expiresAt,
      expiresInMinutes: SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES,
      expiresInSeconds: SYSTEM_CONFIG.SHARE_LINK_EXPIRY_SECONDS,
      message: `Share link created. Valid for exactly ${SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES} minutes.`,
    });
  } catch (err) {
    next(err);
  }
}

async function listFileShares(req, res, next) {
  try {
    const file = await File.findOne({ _id: req.params.id, tenantId: req.tenantId });
    if (!file) {
      throw new AppError('File not found in your workspace.', 404);
    }

    const frontendBase = getFrontendBaseUrl(req);
    const links = await ShareLink.find({ fileId: file._id, tenantId: req.tenantId })
      .sort({ createdAt: -1 })
      .limit(10)
      .lean();

    const now = Date.now();
    res.status(200).json({
      shares: links.map((link) => ({
        id: link._id,
        token: link.token,
        shareUrl: `${frontendBase}/s/${link.token}`,
        versionNumber: link.versionNumber,
        createdByName: link.createdByName,
        downloadCount: link.downloadCount,
        expiresAt: link.expiresAt,
        isExpired: new Date(link.expiresAt).getTime() <= now,
        createdAt: link.createdAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

async function resolveValidShare(token) {
  if (!token || typeof token !== 'string' || token.length < 16) {
    throw new AppError('Invalid share link token.', 404, null, 'SHARE_NOT_FOUND');
  }

  const shareLink = await ShareLink.findOne({ token });
  if (!shareLink) {
    throw new AppError('This share link does not exist or has been removed.', 404, null, 'SHARE_NOT_FOUND');
  }

  if (new Date() > new Date(shareLink.expiresAt)) {
    throw new AppError(
      `This share link has expired. Share links are valid for ${SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES} minutes.`,
      410,
      {
        expired: true,
        expiredAt: shareLink.expiresAt,
        expiryMinutes: SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES,
      },
      'SHARE_LINK_EXPIRED'
    );
  }

  const file = await File.findOne({ _id: shareLink.fileId, tenantId: shareLink.tenantId });
  if (!file) {
    throw new AppError('The shared file has been deleted and is no longer available.', 410, {
      deleted: true,
    }, 'FILE_DELETED');
  }

  const version = await FileVersion.findOne({
    fileId: file._id,
    tenantId: shareLink.tenantId,
    versionNumber: shareLink.versionNumber,
  }) || await FileVersion.findById(file.currentVersionId);

  if (!version) {
    throw new AppError('The shared file version is no longer available.', 410, {
      deleted: true,
    }, 'FILE_UNAVAILABLE');
  }

  return { shareLink, file, version };
}

async function getShareMetadata(req, res, next) {
  try {
    const { shareLink, file, version } = await resolveValidShare(req.params.token);
    const tenant = await Tenant.findById(shareLink.tenantId).select('name category').lean();
    const remainingSeconds = Math.max(
      0,
      Math.floor((new Date(shareLink.expiresAt).getTime() - Date.now()) / 1000)
    );

    res.status(200).json({
      fileName: file.originalName,
      extension: version.extension,
      mimeType: version.mimeType,
      sizeBytes: version.sizeBytes,
      sizeFormatted: formatBytes(version.sizeBytes),
      versionNumber: version.versionNumber,
      workspaceName: tenant?.name || 'CampusDrive Workspace',
      workspaceCategory: tenant?.category || 'Club',
      sharedByName: shareLink.createdByName,
      downloadCount: shareLink.downloadCount,
      expiresAt: shareLink.expiresAt,
      remainingSeconds,
      canPreview: ['pdf', 'png', 'jpg', 'jpeg'].includes(version.extension),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Public endpoint: GET /s/:token
 * Proxies bytes securely from private Supabase Storage without exposing permanent URLs.
 * Returns HTTP 410 Gone once the 10-minute TTL expires.
 */
async function downloadSharedFile(req, res, next) {
  try {
    const { shareLink, file, version } = await resolveValidShare(req.params.token);
    const buffer = await downloadObject(version.storageKey);
    const inline = req.query.inline === 'true' || req.query.inline === '1';

    if (!inline) {
      await ShareLink.updateOne({ _id: shareLink._id }, { $inc: { downloadCount: 1 } });
    }

    await logActivity({
      tenantId: shareLink.tenantId,
      userId: null,
      userName: 'Public Share Link',
      action: 'download',
      fileName: file.originalName,
      fileId: file._id,
      details: `${inline ? 'Previewed' : 'Downloaded'} via expiring share link (v${version.versionNumber})`,
      metadata: { viaShareLink: true, versionNumber: version.versionNumber, inline },
    });

    res.setHeader('Content-Type', version.mimeType);
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('Content-Disposition', safeContentDisposition(file.originalName, inline));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(buffer);
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createShareLink,
  listFileShares,
  getShareMetadata,
  downloadSharedFile,
};
