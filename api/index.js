/**
 * CampusDrive — Vercel Serverless Function Entrypoint
 *
 * Wraps the shared Express application factory (backend/app.js) with lazy,
 * globally cached MongoDB Atlas connection handling so the entire REST API,
 * /health, and /s/:token run as a single Vercel serverless function.
 *
 * NOTE: The standalone Node server (backend/server.js) still works unchanged
 * for local development or Render deployments.
 */

const createApp = require('../backend/app');

const app = createApp({ ensureDb: true });

module.exports = (req, res) => {
  // Preserve original rewritten path when Vercel forwards via vercel.json rewrites.
  if (req.headers['x-matched-path'] && req.url === '/api/index.js') {
    req.url = req.headers['x-matched-path'];
  }
  return app(req, res);
};
