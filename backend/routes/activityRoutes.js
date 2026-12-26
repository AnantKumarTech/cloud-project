const express = require('express');
const activityController = require('../controllers/activityController');
const { authenticate, requireTenant } = require('../middleware/auth');

const router = express.Router();

router.use(authenticate, requireTenant);
router.get('/', activityController.listActivities);

module.exports = router;
