const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const { uploadFileToCloudinary } = require('../config/cloudinaryConfig');
const response = require('../utils/responseHandler');

// Send a message (text, image, or video)
exports.sendMessage = async (req, res) => {
  try {
    const { senderId, receiverId, content, messageStatus } = req.body;
    const file = req.file;

    const participants = [senderId, receiverId].sort();
    //check if conversation exists
    let conversation = await Conversation.findOne({ participants: participants });

    if (!conversation) {
      conversation = new Conversation({ participants });
      await conversation.save();
    };

    let imageOrvideoUrl = null;
    let contentType = null;

    //handle file upload
    if (file) {
      const uploadFile = await uploadFileToCloudinary(file);

      if (!uploadFile?.secure_url) {
        return res.status(400).json({ message: 'File upload failed' });
      }
      imageOrvideoUrl = uploadFile?.secure_url;

      if (file.mimetype.startsWith('image')) {
        contentType = 'image';
      } else if (file.mimetype.startsWith('video')) {
        contentType = 'video';
      } else {
        return response(res, 400, 'Unsupported file type');
      }
    } else if (content?.trim()) {
      contentType = 'text';
    } else {
      return response(res, 400, 'Message content or file is required');
    }

    const message = new Message({
      conversation: conversation._id,
      sender: senderId,
      receiver: receiverId,
      content,
      contentType,
      imageOrvideoUrl,
      messageStatus
    });

    await message.save();
    conversation.latestMessage = message?._id;

    if (message?.content) {
      conversation.lastMessage = message?._id;
    }
    conversation.unreadCount += 1;
    await conversation.save();

    const populatedMessage = await Message.findOne({ _id: message._id })
      .populate('sender', 'username profilePicture')
      .populate('receiver', 'username profilePicture');

    //emit socket event
    if (req.io && req.socketUserMap) {
      const receiverSocketId = req.socketUserMap.get(receiverId);
      if (receiverSocketId) {
        req.io.to(receiverSocketId).emit('receive_message', populatedMessage);
        message.messageStatus = "delivered";
        await message.save();
      }
    }

    return response(res, 201, 'Message sent successfully', populatedMessage);
  } catch (error) {
    console.error(error);
    return response(res, 500, 'Internal server error');
  }
}

//Get all conversations
exports.getConversation = async (req, res) => {
  const userId = req.user.userId;

  try {
    let conversations = await Conversation.find({
      participants: userId
    })
      .populate('participants', 'username profilePic lastSeen isOnline')
      .populate({
        path: 'lastMessage',
        options: { sort: { createdAt: -1 } },
        populate: {
          path: 'sender receiver',
          select: 'username profilePic'
        }
      })
      .sort({ updatedAt: -1 })
      .lean(); // convert mongoose docs to plain JS objects

    // Add conversationId field for frontend clarity
    conversations = conversations.map(conv => ({
      conversationId: conv._id,
      ...conv
    }));

    return response(res, 200, 'Conversations fetched successfully', conversations);
  } catch (error) {
    console.error('Error in getConversation:', error);
    return response(res, 500, 'Internal server error');
  }
};


//Get all messages in a specific conversation
exports.getMessages = async (req, res) => {
  const { conversationId } = req.params;
  const userId = req.user.userId;

  try {
    const conversation = await Conversation.findById(conversationId);
    if (!conversation) {
      return response(res, 404, 'Conversation not found');
    }

    // Check if the user is part of the conversation
    if (!conversation.participants.some(p => p.toString() === userId)) {
      return response(res, 403, 'Access denied');
    }

    // Fetch messages
    const messages = await Message.find({ conversation: conversationId })
      .populate('sender', 'username profilePic')
      .populate('receiver', 'username profilePic')
      .sort({ createdAt: -1 }); // latest first

    // Mark messages as seen
    await Message.updateMany(
      {
        conversation: conversationId,
        receiver: userId,
        messageStatus: { $in: ['send', 'delivered'] }
      },
      { $set: { messageStatus: 'seen' } }
    );

    // Reset unread count
    conversation.readCount = 0;
    await conversation.save();

    return response(res, 200, 'Messages fetched successfully', messages);
  } catch (error) {
    console.error('Error in getMessages:', error);
    return response(res, 500, 'Internal server error');
  }
};

// Mark messages as read in a conversation
exports.markAsRead = async (req, res) => {
  const { messageId } = req.body;
  const userId = req.user.userId;

  try {
    //get messages to be marked as read
    let messages = await Message.find({
      _id: { $in: messageId },
      receiver: userId,
    });

    await Message.updateMany(
      { _id: { $in: messageId }, receiver: userId, },
      { $set: { messageStatus: 'read' } }
    );

    //notify original user
    if (req.io && req.socketUserMap) {
      for (const message of messages) {
        const senderSocketId = req.socketUserMap.get(message.sender.toString());
        if (senderSocketId) {
          const updateMessage = {
            _id: message._id,
            messageStatus: 'read',
          };
          req.io.to(senderSocketId).emit('message_read', updateMessage);
          await message.save();
        }
      }
    }
    return response(res, 200, 'Messages marked as read', messages);
  } catch (error) {
    console.error(error);
    return response(res, 500, 'Internal server error');
  }
};

//delete a message
exports.deleteMessage = async (req, res) => {
  const { messageId } = req.params;
  const userId = req.user.userId;

  try {
    const message = await Message.findById(messageId);
    if (!message) {
      return response(res, 404, 'Message not found');
    }
    if (message.sender.toString() !== userId) {
      return response(res, 403, 'You can only delete your own messages');
    }
    await Message.deleteOne();

    //emit socket event
    if (req.io && req.socketUserMap) {
      const receiverSocketId = req.socketUserMap.get(message.receiver.toString());
      if (receiverSocketId) {
        req.io.to(receiverSocketId).emit('message_deleted', messageId);
      };
    }
    return response(res, 200, 'Message deleted successfully');
  } catch (error) {
    console.error(error);
    return response(res, 500, 'Internal server error');
  }
};