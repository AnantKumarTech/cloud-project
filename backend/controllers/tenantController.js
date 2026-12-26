const Tenant = require('../models/Tenant');
const Membership = require('../models/Membership');
const AppError = require('../utils/errors');
const { generateInviteCode, slugifyTenantName } = require('../utils/formatters');
const {
  getTenantUsageWithHistory,
  recordStorageSnapshot,
} = require('../services/quotaService');

async function generateUniqueInviteCode() {
  for (let i = 0; i < 10; i += 1) {
    const code = generateInviteCode();
    const exists = await Tenant.exists({ inviteCode: code });
    if (!exists) return code;
  }
  throw new AppError('Could not generate a unique invite code. Please try again.', 500);
}

async function createTenant(req, res, next) {
  try {
    const name = String(req.body.name || '').trim();
    const description = String(req.body.description || '').trim();
    const category = ['Club', 'Department', 'Society', 'Lab', 'Other'].includes(req.body.category)
      ? req.body.category
      : 'Club';

    if (name.length < 2 || name.length > 80) {
      throw new AppError('Organization name must be between 2 and 80 characters.', 400);
    }

    const inviteCode = await generateUniqueInviteCode();
    const slug = slugifyTenantName(name);

    const tenant = await Tenant.create({
      name,
      slug,
      description: description.slice(0, 280),
      category,
      inviteCode,
      ownerId: req.user._id,
    });

    await Membership.create({
      userId: req.user._id,
      tenantId: tenant._id,
      role: 'owner',
    });

    req.user.activeTenantId = tenant._id;
    await req.user.save();

    await recordStorageSnapshot(tenant._id, 'workspace_created');

    res.status(201).json({
      tenant: {
        id: tenant._id,
        name: tenant.name,
        slug: tenant.slug,
        category: tenant.category,
        description: tenant.description,
        inviteCode: tenant.inviteCode,
        role: 'owner',
        createdAt: tenant.createdAt,
      },
      message: 'Workspace created successfully.',
    });
  } catch (err) {
    next(err);
  }
}

async function joinTenant(req, res, next) {
  try {
    const inviteCode = String(req.body.inviteCode || '')
      .trim()
      .toUpperCase();

    if (!inviteCode) {
      throw new AppError('Invitation code is required.', 400);
    }

    const tenant = await Tenant.findOne({ inviteCode });
    if (!tenant) {
      throw new AppError('Invalid invitation code. Please check with your club owner.', 404, null, 'INVALID_INVITE_CODE');
    }

    let membership = await Membership.findOne({
      userId: req.user._id,
      tenantId: tenant._id,
    });

    let alreadyMember = false;
    if (membership) {
      alreadyMember = true;
    } else {
      membership = await Membership.create({
        userId: req.user._id,
        tenantId: tenant._id,
        role: 'member',
      });
    }

    req.user.activeTenantId = tenant._id;
    await req.user.save();

    res.status(alreadyMember ? 200 : 201).json({
      tenant: {
        id: tenant._id,
        name: tenant.name,
        slug: tenant.slug,
        category: tenant.category,
        description: tenant.description,
        role: membership.role,
        inviteCode: membership.role === 'owner' ? tenant.inviteCode : undefined,
        createdAt: tenant.createdAt,
      },
      alreadyMember,
      message: alreadyMember
        ? `Switched to ${tenant.name}. You are already a member.`
        : `Successfully joined ${tenant.name}!`,
    });
  } catch (err) {
    next(err);
  }
}

async function switchTenant(req, res, next) {
  try {
    const tenantId = String(req.body.tenantId || '').trim();
    if (!tenantId) {
      throw new AppError('Target workspace ID is required.', 400);
    }

    const membership = await Membership.findOne({
      userId: req.user._id,
      tenantId,
    });
    if (!membership) {
      throw new AppError('Access denied. You are not a member of that workspace.', 403, null, 'TENANT_ISOLATION_DENIED');
    }

    req.user.activeTenantId = membership.tenantId;
    await req.user.save();

    const tenant = await Tenant.findById(membership.tenantId);
    res.status(200).json({
      tenant: {
        id: tenant._id,
        name: tenant.name,
        slug: tenant.slug,
        category: tenant.category,
        description: tenant.description,
        role: membership.role,
        inviteCode: membership.role === 'owner' ? tenant.inviteCode : undefined,
      },
      message: `Switched active workspace to ${tenant.name}.`,
    });
  } catch (err) {
    next(err);
  }
}

async function getCurrentTenant(req, res, next) {
  try {
    const memberCount = await Membership.countDocuments({ tenantId: req.tenantId });
    res.status(200).json({
      tenant: {
        id: req.tenant._id,
        name: req.tenant.name,
        slug: req.tenant.slug,
        category: req.tenant.category,
        description: req.tenant.description,
        role: req.tenantRole,
        memberCount,
        inviteCode: req.tenantRole === 'owner' ? req.tenant.inviteCode : undefined,
        createdAt: req.tenant.createdAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/tenants/:id/usage
 * Strictly validates the requested tenant :id against the authenticated user's
 * verified active tenant membership. Cross-tenant access always returns 403.
 */
async function getTenantUsage(req, res, next) {
  try {
    const requestedTenantId = String(req.params.id || '').trim();
    if (requestedTenantId !== String(req.tenantId)) {
      const memberOfTarget = await Membership.exists({
        userId: req.user._id,
        tenantId: requestedTenantId,
      });
      if (!memberOfTarget) {
        throw new AppError(
          'Access denied. You cannot view usage statistics for another organization.',
          403,
          null,
          'TENANT_ISOLATION_DENIED'
        );
      }
      throw new AppError(
        'Switch to this workspace before requesting its usage statistics.',
        403,
        null,
        'WRONG_ACTIVE_TENANT'
      );
    }

    const usage = await getTenantUsageWithHistory(req.tenantId, 40);
    res.status(200).json(usage);
  } catch (err) {
    next(err);
  }
}

async function regenerateInviteCode(req, res, next) {
  try {
    const newCode = await generateUniqueInviteCode();
    req.tenant.inviteCode = newCode;
    await req.tenant.save();

    res.status(200).json({
      inviteCode: newCode,
      message: 'Invitation code regenerated. Previous code is no longer valid.',
    });
  } catch (err) {
    next(err);
  }
}

async function listMembers(req, res, next) {
  try {
    const memberships = await Membership.find({ tenantId: req.tenantId })
      .populate('userId', 'name email createdAt')
      .sort({ role: -1, createdAt: 1 })
      .lean();

    const members = memberships
      .filter((m) => m.userId)
      .map((m) => ({
        membershipId: m._id,
        userId: m.userId._id,
        name: m.userId.name,
        email: m.userId.email,
        role: m.role,
        joinedAt: m.createdAt,
        isCurrentUser: String(m.userId._id) === String(req.user._id),
      }));

    res.status(200).json({
      members,
      total: members.length,
      currentUserRole: req.tenantRole,
      inviteCode: req.tenantRole === 'owner' ? req.tenant.inviteCode : undefined,
    });
  } catch (err) {
    next(err);
  }
}

async function updateMemberRole(req, res, next) {
  try {
    const { memberId } = req.params;
    const role = String(req.body.role || '').trim();

    if (!['owner', 'member'].includes(role)) {
      throw new AppError('Role must be either "owner" or "member".', 400);
    }

    const membership = await Membership.findOne({
      _id: memberId,
      tenantId: req.tenantId,
    }).populate('userId', 'name email');

    if (!membership) {
      throw new AppError('Member not found in this workspace.', 404);
    }

    if (String(membership.userId._id) === String(req.tenant.ownerId) && role !== 'owner') {
      throw new AppError('The primary workspace creator cannot be demoted from owner.', 400);
    }

    membership.role = role;
    await membership.save();

    res.status(200).json({
      member: {
        membershipId: membership._id,
        userId: membership.userId._id,
        name: membership.userId.name,
        email: membership.userId.email,
        role: membership.role,
      },
      message: `${membership.userId.name}'s role updated to ${role}.`,
    });
  } catch (err) {
    next(err);
  }
}

async function removeMember(req, res, next) {
  try {
    const { memberId } = req.params;
    const membership = await Membership.findOne({
      _id: memberId,
      tenantId: req.tenantId,
    }).populate('userId', 'name email');

    if (!membership) {
      throw new AppError('Member not found in this workspace.', 404);
    }

    if (String(membership.userId._id) === String(req.tenant.ownerId)) {
      throw new AppError('The primary workspace owner cannot be removed.', 400);
    }

    await Membership.deleteOne({ _id: membership._id });

    res.status(200).json({
      message: `${membership.userId.name} has been removed from ${req.tenant.name}.`,
    });
  } catch (err) {
    next(err);
  }
}

module.exports = {
  createTenant,
  joinTenant,
  switchTenant,
  getCurrentTenant,
  getTenantUsage,
  regenerateInviteCode,
  listMembers,
  updateMemberRole,
  removeMember,
};
