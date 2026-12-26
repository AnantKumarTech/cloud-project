const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const SYSTEM_CONFIG = require('./config/systemConfig');
const { getGitCommitHash } = require('./utils/formatters');
const { isConfigured: isStorageConfigured } = require('./services/storageService');
const authRoutes = require('./routes/authRoutes');
const tenantRoutes = require('./routes/tenantRoutes');
const fileRoutes = require('./routes/fileRoutes');
const activityRoutes = require('./routes/activityRoutes');
const shareController = require('./controllers/shareController');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

function buildAllowedOrigins() {
  const origins = new Set(['http://localhost:5173', 'http://localhost:4173', 'http://127.0.0.1:5173']);
  if (process.env.FRONTEND_URL) {
    origins.add(process.env.FRONTEND_URL.trim().replace(/\/+$/, ''));
  }
  if (process.env.ALLOWED_ORIGINS) {
    process.env.ALLOWED_ORIGINS.split(',')
      .map((o) => o.trim().replace(/\/+$/, ''))
      .filter(Boolean)
      .forEach((o) => origins.add(o));
  }
  return origins;
}

function createApp() {
  const app = express();
  const allowedOrigins = buildAllowedOrigins();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        const normalized = origin.replace(/\/+$/, '');
        if (allowedOrigins.has(normalized) || /^https:\/\/[a-z0-9-]+\.vercel\.app$/i.test(normalized)) {
          return callback(null, true);
        }
        if (process.env.NODE_ENV !== 'production') {
          return callback(null, true);
        }
        return callback(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
      exposedHeaders: ['Content-Disposition', 'Content-Length', 'Content-Type'],
    })
  );

  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: true, limit: '1mb' }));

  // General API rate limiter
  const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 180,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    message: { error: 'Too many requests. Please slow down.' },
  });
  app.use('/api', apiLimiter);

  // Mandatory hackathon health endpoint
  app.get('/health', (req, res) => {
    res.status(200).json({
      roll_no: SYSTEM_CONFIG.ROLL_NO,
      problem: SYSTEM_CONFIG.PROBLEM_NUMBER,
      commit: getGitCommitHash(),
    });
  });

  // Public non-sensitive system configuration so frontend stays synced
  app.get('/api/config', (req, res) => {
    res.status(200).json({
      appName: SYSTEM_CONFIG.APP_NAME,
      problemNumber: SYSTEM_CONFIG.PROBLEM_NUMBER,
      maxTenantStorageMB: SYSTEM_CONFIG.MAX_TENANT_STORAGE_MB,
      maxTenantStorageBytes: SYSTEM_CONFIG.MAX_TENANT_STORAGE_BYTES,
      shareLinkExpiryMinutes: SYSTEM_CONFIG.SHARE_LINK_EXPIRY_MINUTES,
      maxRetainedVersions: SYSTEM_CONFIG.MAX_RETAINED_VERSIONS,
      allowedExtensions: SYSTEM_CONFIG.ALLOWED_EXTENSIONS,
      deduplicationEnabled: SYSTEM_CONFIG.DEDUPLICATION_ENABLED,
      storageConfigured: isStorageConfigured(),
    });
  });

  // Public expiring share links (no login required)
  const shareLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 60,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => process.env.NODE_ENV === 'test',
    message: { error: 'Too many share link requests. Please try again shortly.' },
  });
  app.get('/api/share/:token', shareLimiter, shareController.getShareMetadata);
  app.get('/s/:token', shareLimiter, shareController.downloadSharedFile);

  // Authenticated REST API routes
  app.use('/api/auth', authRoutes);
  app.use('/api/tenants', tenantRoutes);
  app.use('/api/files', fileRoutes);
  app.use('/api/activities', activityRoutes);

  // Root info response
  app.get('/', (req, res) => {
    res.status(200).json({
      name: 'CampusDrive API',
      status: 'running',
      problem: SYSTEM_CONFIG.PROBLEM_NUMBER,
      health: '/health',
    });
  });

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}

module.exports = createApp;
