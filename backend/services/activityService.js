const ActivityLog = require('../models/ActivityLog');

async function logActivity({
  tenantId,
  userId = null,
  userName,
  action,
  fileName,
  fileId = null,
  details = '',
  metadata = {},
}) {
  try {
    return await ActivityLog.create({
      tenantId,
      userId,
      userName: userName || 'System',
      action,
      fileName,
      fileId,
      details,
      metadata,
    });
  } catch (err) {
    console.error('[ActivityLog] Failed to record activity:', err.message);
    return null;
  }
}

module.exports = { logActivity };
