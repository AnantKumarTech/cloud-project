const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Membership = require('../models/Membership');
const Tenant = require('../models/Tenant');
const AppError = require('../utils/errors');

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new AppError('Server JWT_SECRET is not configured.', 500, null, 'SERVER_CONFIG_ERROR');
  }
  return secret;
}

function signAuthToken(user) {
  return jwt.sign(
    {
      sub: String(user._id),
      tv: user.tokenVersion || 0,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

/**
 * Verifies JWT signature, loads user from MongoDB, and verifies tokenVersion
 * so server-side logout immediately invalidates previously issued tokens.
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;

    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401, null, 'AUTH_REQUIRED'));
    }

    let payload;
    try {
      payload = jwt.verify(token, getJwtSecret());
    } catch (err) {
      const msg =
        err.name === 'TokenExpiredError'
          ? 'Your session has expired. Please log in again.'
          : 'Invalid authentication token.';
      return next(new AppError(msg, 401, null, 'INVALID_TOKEN'));
    }

    const user = await User.findById(payload.sub);
    if (!user) {
      return next(new AppError('User account no longer exists.', 401, null, 'USER_NOT_FOUND'));
    }

    if ((user.tokenVersion || 0) !== (payload.tv || 0)) {
      return next(new AppError('Session has been revoked. Please log in again.', 401, null, 'TOKEN_REVOKED'));
    }

    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/**
 * Resolves the active tenant strictly from the authenticated user's verified
 * server-side Membership document. Never trusts tenantId from request body/query/params.
 */
async function requireTenant(req, res, next) {
  try {
    if (!req.user) {
      return next(new AppError('Authentication required.', 401));
    }

    let membership = null;

    if (req.user.activeTenantId) {
      membership = await Membership.findOne({
        userId: req.user._id,
        tenantId: req.user.activeTenantId,
      });
    }

    if (!membership) {
      membership = await Membership.findOne({ userId: req.user._id }).sort({ createdAt: 1 });
      if (membership) {
        req.user.activeTenantId = membership.tenantId;
        await req.user.save();
      }
    }

    if (!membership) {
      return next(
        new AppError(
          'You are not a member of any organization yet. Create or join a workspace first.',
          403,
          null,
          'TENANT_REQUIRED'
        )
      );
    }

    const tenant = await Tenant.findById(membership.tenantId);
    if (!tenant) {
      return next(new AppError('Active workspace no longer exists.', 404, null, 'TENANT_NOT_FOUND'));
    }

    req.tenant = tenant;
    req.tenantId = tenant._id;
    req.membership = membership;
    req.tenantRole = membership.role;
    next();
  } catch (err) {
    next(err);
  }
}

function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.tenantRole || !allowedRoles.includes(req.tenantRole)) {
      return next(
        new AppError(
          'You do not have permission to perform this action. Owner role required.',
          403,
          null,
          'FORBIDDEN_ROLE'
        )
      );
    }
    next();
  };
}

module.exports = {
  signAuthToken,
  authenticate,
  requireTenant,
  requireRole,
};
