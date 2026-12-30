require('dotenv').config();
const createApp = require('./app');
const connectDB = require('./config/db');
const { ensureBucket, isConfigured } = require('./services/storageService');
const { getGitCommitHash } = require('./utils/formatters');

const PORT = Number(process.env.PORT) || 5000;
const app = createApp({ ensureDb: true });

async function startServer() {
  try {
    await connectDB();

    if (isConfigured()) {
      await ensureBucket().catch((err) => {
        console.warn('[Storage] Bucket check warning (will retry on first request):', err.message);
      });
      console.log('[Storage] Supabase Storage configured.');
    } else {
      console.warn(
        '[Storage] WARNING: SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing. File uploads/downloads require Supabase Storage.'
      );
    }

    app.listen(PORT, () => {
      console.log(`[Server] CampusDrive API running on port ${PORT} (commit: ${getGitCommitHash()})`);
    });
  } catch (err) {
    console.error('[Server] Fatal startup error:', err.message);
    process.exit(1);
  }
}

// Export the Express app for Vercel Services (framework: "express"),
// and only bind a local port when executed directly outside Vercel.
if (require.main === module && !process.env.VERCEL) {
  startServer();
}

module.exports = app;
