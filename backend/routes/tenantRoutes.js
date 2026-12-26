const express = require('express');
const tenantController = require('../controllers/tenantController');
const { authenticate, requireTenant, requireRole } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate);

// Creating, joining, or switching workspaces does not require an existing active tenant
router.post('/', tenantController.createTenant);
router.post('/join', tenantController.joinTenant);
router.post('/switch', tenantController.switchTenant);

// Workspace-scoped routes
router.get('/current', requireTenant, tenantController.getCurrentTenant);
router.get('/members', requireTenant, tenantController.listMembers);
router.get('/:id/usage', requireTenant, tenantController.getTenantUsage);

// Owner-only management routes
router.post(
  '/invite/regenerate',
  requireTenant,
  requireRole('owner'),
  tenantController.regenerateInviteCode
);
router.patch(
  '/members/:memberId/role',
  requireTenant,
  requireRole('owner'),
  tenantController.updateMemberRole
);
router.delete(
  '/members/:memberId',
  requireTenant,
  requireRole('owner'),
  tenantController.removeMember
);

module.exports = router;
