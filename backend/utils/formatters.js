const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const { execSync } = require('child_process');
const SYSTEM_CONFIG = require('../config/systemConfig');

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const k = 1024;
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), units.length - 1);
  const value = bytes / Math.pow(k, i);
  return `${value >= 100 || i === 0 ? value.toFixed(0) : value.toFixed(2)} ${units[i]}`;
}

function getExtension(filename = '') {
  const ext = path.extname(String(filename)).toLowerCase().replace(/^\./, '');
  return ext;
}

function sanitizeFilename(filename = '') {
  const base = path.basename(String(filename)).replace(/[\r\n\0]/g, '').trim();
  const cleaned = base.replace(/[<>:"/\\|?*]+/g, '_').replace(/\s+/g, ' ');
  return cleaned.slice(0, 180) || 'untitled';
}

function normalizeFilename(filename = '') {
  return sanitizeFilename(filename).toLowerCase();
}

function escapeRegex(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function computeSha256(buffer) {
  return crypto.createHash('sha256').update(buffer).digest('hex');
}

/**
 * Inspect file header magic bytes to reject spoofed file extensions.
 */
function hasValidMagicBytes(buffer, ext) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;

  switch (ext) {
    case 'pdf':
      // %PDF
      return buffer.subarray(0, 4).toString('ascii') === '%PDF';
    case 'png':
      // 89 50 4E 47 0D 0A 1A 0A
      return (
        buffer.length >= 8 &&
        buffer[0] === 0x89 &&
        buffer[1] === 0x50 &&
        buffer[2] === 0x4e &&
        buffer[3] === 0x47 &&
        buffer[4] === 0x0d &&
        buffer[5] === 0x0a &&
        buffer[6] === 0x1a &&
        buffer[7] === 0x0a
      );
    case 'jpg':
    case 'jpeg':
      // FF D8 FF
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case 'docx':
      // DOCX is a ZIP archive starting with PK\x03\x04 (or PK\x05\x06 / PK\x07\x08)
      return (
        buffer[0] === 0x50 &&
        buffer[1] === 0x4b &&
        (buffer[2] === 0x03 || buffer[2] === 0x05 || buffer[2] === 0x07) &&
        (buffer[3] === 0x04 || buffer[3] === 0x06 || buffer[3] === 0x08)
      );
    default:
      return false;
  }
}

function validateUploadedFileType(file) {
  const ext = getExtension(file.originalname);

  if (!SYSTEM_CONFIG.ALLOWED_EXTENSIONS.includes(ext)) {
    return {
      valid: false,
      ext,
      reason: `Unsupported file type ".${ext || 'unknown'}". Allowed formats: ${SYSTEM_CONFIG.ALLOWED_EXTENSIONS.map((e) => e.toUpperCase()).join(', ')}.`,
    };
  }

  const allowedMimes = SYSTEM_CONFIG.ALLOWED_MIME_TYPES[ext] || [];
  const mime = String(file.mimetype || '').toLowerCase();
  if (mime && !allowedMimes.includes(mime)) {
    return {
      valid: false,
      ext,
      reason: `Invalid MIME type "${mime}" for .${ext.toUpperCase()} file.`,
    };
  }

  if (!hasValidMagicBytes(file.buffer, ext)) {
    return {
      valid: false,
      ext,
      reason: `File content does not match the .${ext.toUpperCase()} format signature.`,
    };
  }

  const canonicalMime =
    ext === 'pdf'
      ? 'application/pdf'
      : ext === 'png'
      ? 'image/png'
      : ext === 'docx'
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : 'image/jpeg';

  return { valid: true, ext, mimeType: canonicalMime };
}

function generateInviteCode(length = SYSTEM_CONFIG.INVITE_CODE_LENGTH) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(length);
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

function generateShareToken() {
  return crypto.randomBytes(SYSTEM_CONFIG.SHARE_TOKEN_BYTES).toString('base64url');
}

function slugifyTenantName(name = '') {
  const base = String(name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base || 'workspace'}-${suffix}`;
}

let cachedCommitHash = null;

function getGitCommitHash() {
  if (cachedCommitHash) return cachedCommitHash;

  const envCommit =
    process.env.RENDER_GIT_COMMIT ||
    process.env.GIT_COMMIT_HASH ||
    process.env.VERCEL_GIT_COMMIT_SHA ||
    process.env.COMMIT_SHA;

  if (envCommit && /^[0-9a-f]{7,40}$/i.test(envCommit.trim())) {
    cachedCommitHash = envCommit.trim();
    return cachedCommitHash;
  }

  const commitFile = path.join(__dirname, '..', '.git-commit');
  try {
    if (fs.existsSync(commitFile)) {
      const content = fs.readFileSync(commitFile, 'utf8').trim();
      if (/^[0-9a-f]{7,40}$/i.test(content)) {
        cachedCommitHash = content;
        return cachedCommitHash;
      }
    }
  } catch (_) {
    // ignore read errors and fallback to git command
  }

  try {
    const hash = execSync('git rev-parse HEAD', {
      cwd: path.join(__dirname, '..'),
      stdio: ['ignore', 'pipe', 'ignore'],
    })
      .toString()
      .trim();
    if (/^[0-9a-f]{7,40}$/i.test(hash)) {
      cachedCommitHash = hash;
      return cachedCommitHash;
    }
  } catch (_) {
    // git not available in runtime image
  }

  return 'unknown';
}

function safeContentDisposition(filename, inline = false) {
  const clean = sanitizeFilename(filename).replace(/"/g, '');
  const encoded = encodeURIComponent(clean);
  const type = inline ? 'inline' : 'attachment';
  return `${type}; filename="${clean}"; filename*=UTF-8''${encoded}`;
}

module.exports = {
  formatBytes,
  getExtension,
  sanitizeFilename,
  normalizeFilename,
  escapeRegex,
  computeSha256,
  hasValidMagicBytes,
  validateUploadedFileType,
  generateInviteCode,
  generateShareToken,
  slugifyTenantName,
  getGitCommitHash,
  safeContentDisposition,
};
