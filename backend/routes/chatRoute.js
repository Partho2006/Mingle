const express = require('express');
const { authMiddleware } = require('../middleware/authMiddleware.js');
const chatController = require('../controllers/chatController.js');

const router = express.Router();

router.post('/send-message', authMiddleware, chatController.sendMessage);
router.get('/conversations', authMiddleware, chatController.getConversation);
router.get('/conversations/:conversationId/messages', authMiddleware, chatController.getMessages);
router.put('/messages/read', authMiddleware, chatController.markAsRead);
router.delete('/messages/:messageId', authMiddleware, chatController.deleteMessage);

module.exports = router;

