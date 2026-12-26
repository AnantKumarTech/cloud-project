const ActivityLog = require('../models/ActivityLog');
const { escapeRegex } = require('../utils/formatters');

async function listActivities(req, res, next) {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 30));
    const skip = (page - 1) * limit;

    const filter = { tenantId: req.tenantId };
    if (
      req.query.action &&
      ['upload', 'download', 'share', 'restore', 'delete'].includes(req.query.action)
    ) {
      filter.action = req.query.action;
    }

    if (req.query.q && String(req.query.q).trim()) {
      const rx = new RegExp(escapeRegex(String(req.query.q).trim()), 'i');
      filter.$or = [{ fileName: rx }, { userName: rx }, { details: rx }];
    }

    const [activities, total] = await Promise.all([
      ActivityLog.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      ActivityLog.countDocuments(filter),
    ]);

    res.status(200).json({
      activities: activities.map((a) => ({
        id: a._id,
        userId: a.userId,
        userName: a.userName,
        tenantId: a.tenantId,
        action: a.action,
        fileName: a.fileName,
        fileId: a.fileId,
        details: a.details,
        metadata: a.metadata,
        createdAt: a.createdAt,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { listActivities };
