/**
 * CampusDrive — Central System Configuration
 * Cloud Hackathon 2026 | Problem 3
 *
 * All mandatory platform limits live in this single source of truth.
 * Never scatter quota, expiry, version, or file-type constants across files.
 */

const MAX_TENANT_STORAGE_MB = 15;
const SHARE_LINK_EXPIRY_MINUTES = 10;
const MAX_RETAINED_VERSIONS = 3;

const ALLOWED_EXTENSIONS = Object.freeze(['pdf', 'png', 'jpg', 'jpeg', 'docx']);

const ALLOWED_MIME_TYPES = Object.freeze({
  pdf: ['application/pdf'],
  png: ['image/png'],
  jpg: ['image/jpeg', 'image/jpg'],
  jpeg: ['image/jpeg', 'image/jpg'],
  docx: [
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/octet-stream', // Some browsers send octet-stream for .docx; verified via magic bytes
  ],
});

const SYSTEM_CONFIG = Object.freeze({
  APP_NAME: 'CampusDrive',
  PROBLEM_NUMBER: 3,

  // Student roll number returned by GET /health (configure via ROLL_NO env var)
  get ROLL_NO() {
    return process.env.ROLL_NO || 'YOUR_ROLL_NUMBER';
  },

  // Storage quota per tenant: 15 MB
  MAX_TENANT_STORAGE_MB,
  MAX_TENANT_STORAGE_BYTES: MAX_TENANT_STORAGE_MB * 1024 * 1024, // 15,728,640 bytes
  MAX_SINGLE_UPLOAD_BYTES: MAX_TENANT_STORAGE_MB * 1024 * 1024,

  // Expiring share links: 10 minutes
  SHARE_LINK_EXPIRY_MINUTES,
  SHARE_LINK_EXPIRY_SECONDS: SHARE_LINK_EXPIRY_MINUTES * 60, // 600 seconds
  SHARE_LINK_EXPIRY_MS: SHARE_LINK_EXPIRY_MINUTES * 60 * 1000, // 600,000 ms

  // Version retention: keep only the latest 3 versions per file
  MAX_RETAINED_VERSIONS,

  // Allowed file types
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,

  // Bonus feature: SHA-256 content deduplication scoped strictly per tenant
  DEDUPLICATION_ENABLED: true,

  // Auth / Rate limiting defaults
  BCRYPT_SALT_ROUNDS: 12,
  INVITE_CODE_LENGTH: 8,
  SHARE_TOKEN_BYTES: 32, // 256-bit cryptographically random token
});

module.exports = SYSTEM_CONFIG;
