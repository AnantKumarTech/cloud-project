const mongoose = require('mongoose');
const AppError = require('../utils/errors');

function notFoundHandler(req, res, next) {
  next(new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, null, 'NOT_FOUND'));
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';
  let details = err.details || null;
  let code = err.code || null;

  if (err instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = `Invalid identifier format for "${err.path}".`;
    code = 'INVALID_ID';
  } else if (err instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    const messages = Object.values(err.errors).map((e) => e.message);
    message = messages.join('. ');
    code = 'VALIDATION_ERROR';
  } else if (err && err.code === 11000) {
    statusCode = 409;
    const field = Object.keys(err.keyPattern || {})[0] || 'field';
    message = `A record with that ${field} already exists.`;
    code = 'DUPLICATE_KEY';
  }

  if (statusCode >= 500) {
    console.error(`[Error ${statusCode}] ${req.method} ${req.originalUrl}:`, err);
    if (process.env.NODE_ENV === 'production' && !err.isOperational) {
      message = 'An unexpected server error occurred. Please try again.';
      details = null;
    }
  }

  res.status(statusCode).json({
    error: message,
    ...(code ? { code } : {}),
    ...(details ? { details } : {}),
  });
}

module.exports = { notFoundHandler, errorHandler };
