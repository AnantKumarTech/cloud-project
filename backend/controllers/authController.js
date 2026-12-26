const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Membership = require('../models/Membership');
const Tenant = require('../models/Tenant');
const SYSTEM_CONFIG = require('../config/systemConfig');
const AppError = require('../utils/errors');
const { signAuthToken } = require('../middleware/auth');
const { computeTenantStorageSummary } = require('../services/quotaService');

async function buildAuthPayload(user) {
  const memberships = await Membership.find({ userId: user._id })
    .populate('tenantId', 'name slug description category inviteCode ownerId createdAt')
    .sort({ createdAt: 1 })
    .lean();

  const validMemberships = memberships.filter((m) => m.tenantId);

  let activeMembership = validMemberships.find(
    (m) => user.activeTenantId && String(m.tenantId._id) === String(user.activeTenantId)
  );
  if (!activeMembership && validMemberships.length > 0) {
    activeMembership = validMemberships[0];
    user.activeTenantId = activeMembership.tenantId._id;
    await user.save();
  }

  const workspaces = validMemberships.map((m) => ({
    tenantId: m.tenantId._id,
    name: m.tenantId.name,
    slug: m.tenantId.slug,
    category: m.tenantId.category,
    description: m.tenantId.description,
    role: m.role,
    inviteCode: m.role === 'owner' ? m.tenantId.inviteCode : undefined,
    createdAt: m.tenantId.createdAt,
  }));

  const activeTenant = activeMembership
    ? {
        id: activeMembership.tenantId._id,
        name: activeMembership.tenantId.name,
        slug: activeMembership.tenantId.slug,
        category: activeMembership.tenantId.category,
        description: activeMembership.tenantId.description,
        role: activeMembership.role,
        inviteCode: activeMembership.role === 'owner' ? activeMembership.tenantId.inviteCode : undefined,
        createdAt: activeMembership.tenantId.createdAt,
      }
    : null;

  const usage = activeTenant ? await computeTenantStorageSummary(activeTenant.id) : null;

  return {
    user: user.toSafeJSON(),
    activeTenant,
    workspaces,
    usage,
  };
}

async function register(req, res, next) {
  try {
    const name = String(req.body.name || '').trim();
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (name.length < 2 || name.length > 80) {
      throw new AppError('Name must be between 2 and 80 characters.', 400, null, 'VALIDATION_ERROR');
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AppError('Please provide a valid email address.', 400, null, 'VALIDATION_ERROR');
    }
    if (password.length < 8) {
      throw new AppError('Password must be at least 8 characters long.', 400, null, 'VALIDATION_ERROR');
    }

    const existing = await User.findOne({ email });
    if (existing) {
      throw new AppError('An account with this email already exists.', 409, null, 'EMAIL_EXISTS');
    }

    const passwordHash = await bcrypt.hash(password, SYSTEM_CONFIG.BCRYPT_SALT_ROUNDS);
    const user = await User.create({ name, email, passwordHash });

    const token = signAuthToken(user);
    const payload = await buildAuthPayload(user);

    res.status(201).json({ token, ...payload });
  } catch (err) {
    next(err);
  }
}

async function login(req, res, next) {
  try {
    const email = String(req.body.email || '').trim().toLowerCase();
    const password = String(req.body.password || '');

    if (!email || !password) {
      throw new AppError('Email and password are required.', 400, null, 'VALIDATION_ERROR');
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      throw new AppError('Invalid email or password.', 401, null, 'INVALID_CREDENTIALS');
    }

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) {
      throw new AppError('Invalid email or password.', 401, null, 'INVALID_CREDENTIALS');
    }

    const token = signAuthToken(user);
    const payload = await buildAuthPayload(user);

    res.status(200).json({ token, ...payload });
  } catch (err) {
    next(err);
  }
}

async function logout(req, res, next) {
  try {
    req.user.tokenVersion = (req.user.tokenVersion || 0) + 1;
    await req.user.save();
    res.status(200).json({ message: 'Logged out successfully.' });
  } catch (err) {
    next(err);
  }
}

async function getMe(req, res, next) {
  try {
    const payload = await buildAuthPayload(req.user);
    res.status(200).json(payload);
  } catch (err) {
    next(err);
  }
}

async function updateProfile(req, res, next) {
  try {
    const name = String(req.body.name || '').trim();
    if (name.length < 2 || name.length > 80) {
      throw new AppError('Name must be between 2 and 80 characters.', 400, null, 'VALIDATION_ERROR');
    }
    req.user.name = name;
    await req.user.save();

    const payload = await buildAuthPayload(req.user);
    res.status(200).json({ message: 'Profile updated successfully.', ...payload });
  } catch (err) {
    next(err);
  }
}

async function changePassword(req, res, next) {
  try {
    const currentPassword = String(req.body.currentPassword || '');
    const newPassword = String(req.body.newPassword || '');

    if (!currentPassword || !newPassword) {
      throw new AppError('Current password and new password are required.', 400);
    }
    if (newPassword.length < 8) {
      throw new AppError('New password must be at least 8 characters long.', 400);
    }

    const user = await User.findById(req.user._id).select('+passwordHash');
    const valid = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!valid) {
      throw new AppError('Current password is incorrect.', 401, null, 'INVALID_CREDENTIALS');
    }

    user.passwordHash = await bcrypt.hash(newPassword, SYSTEM_CONFIG.BCRYPT_SALT_ROUNDS);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    const token = signAuthToken(user);
    res.status(200).json({ message: 'Password updated successfully.', token });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateProfile,
  changePassword,
};
