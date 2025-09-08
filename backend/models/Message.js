const mongoose = require('mongoose');

const messageSchema = new mongoose.Schema({
    conversation: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Conversation',
    },
    sender: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    receiver: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
        required: true,
    },
    content: {
        type: String,
    },
    contentType: {
        type: String,
        enum: ['text', 'image', 'video'],
        default: 'text',
    },
    imageOrvideoUrl: {
        type: String,
    },
    reactions: [{
        type: {type: mongoose.Schema.Types.ObjectId, ref: 'User'},
        emoji: String,
    }],
    messageStatus: {
        type: String, 
        enum: ['send', 'delivered', 'read'],
        default: 'send',
    }
},{timestamps: true});

const Message = mongoose.model('Message', messageSchema);
module.exports = Message;