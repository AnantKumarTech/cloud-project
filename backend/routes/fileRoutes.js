const express = require('express');
const fileController = require('../controllers/fileController');
const shareController = require('../controllers/shareController');
const { authenticate, requireTenant } = require('../middleware/auth');
const { handleUpload } = require('../middleware/upload');

const router = express.Router();

router.use(authenticate, requireTenant);

router.post('/', handleUpload, fileController.uploadFile);
router.get('/', fileController.listFiles);
router.get('/:id', fileController.getFileDetails);
router.get('/:id/download', fileController.downloadFile);
router.get('/:id/versions', fileController.getFileVersions);
router.post('/:id/versions/:versionId/restore', fileController.restoreVersion);
router.delete('/:id', fileController.deleteFile);
router.post('/:id/share', shareController.createShareLink);
router.get('/:id/shares', shareController.listFileShares);

module.exports = router;
