const express = require('express');
const { authMiddleware } = require('../middleware/authMiddleware.js');
const statusController = require('../controllers/statusController.js');

const router = express.Router();

router.post('/', authMiddleware, statusController.createStatus);
router.get('/', authMiddleware, statusController.getStatus);
router.put('/:statusId/view', authMiddleware, statusController.viewStatus);
router.delete('/:statusId', authMiddleware, statusController.deleteStatus);

module.exports = router;
