const multer = require('multer');
const SYSTEM_CONFIG = require('../config/systemConfig');
const AppError = require('../utils/errors');

// Store uploaded files strictly in memory before streaming directly to Supabase Storage.
// Never write user uploads to the backend server's local disk.
const storage = multer.memoryStorage();

const uploadSingleFile = multer({
  storage,
  limits: {
    fileSize: SYSTEM_CONFIG.MAX_SINGLE_UPLOAD_BYTES,
    files: 1,
  },
}).single('file');

function handleUpload(req, res, next) {
  uploadSingleFile(req, res, (err) => {
    if (err instanceof multer.MulterError) {
      if (err.code === 'LIMIT_FILE_SIZE') {
        return next(
          new AppError(
            `File exceeds maximum single-file upload limit of ${SYSTEM_CONFIG.MAX_TENANT_STORAGE_MB} MB.`,
            413,
            {
              maxAllowedBytes: SYSTEM_CONFIG.MAX_TENANT_STORAGE_BYTES,
              maxAllowedFormatted: `${SYSTEM_CONFIG.MAX_TENANT_STORAGE_MB} MB`,
            },
            'FILE_TOO_LARGE'
          )
        );
      }
      return next(new AppError(`Upload error: ${err.message}`, 400, null, 'UPLOAD_ERROR'));
    }
    if (err) return next(err);
    next();
  });
}

module.exports = { handleUpload };
