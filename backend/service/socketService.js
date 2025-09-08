const { Server } = require('socket.io');
const User = require('../models/User');
const Message = require('../models/Message');
const { response } = require('express');


//Map to store online users-> userId, socketId
const onlineUsers = new Map();

//Map to track typing users-> useriId -> conversation: boolean
const typingUsers = new Map();

const initializeSocket = (server) => {
    const io = new Server(server, {
        cors: {
            origin: process.env.FRONTEND_URL,
            credentials: true,
            methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
        },
        pingTimeout: 60000, //disconnect inactive users after 60s
    });

    //when new socket connection is established
    io.on('connection', (socket) => {
        console.log(`User conected: ${socket.id}`);
        let userId = null;

        //handle user connection and mark them online
        socket.on('user_connected', async (connectingUserId) => {
            try {
                userid = connectingUserId;
                onlineUsers.set(userId, socket.id);
                socket.join(userId); //for personal emits

                //update user status in db
                await User.findByIdAndUpdate(userId, {
                    isOnline: true,
                    lastSeen: new Date(),
                });

                //notify all that a spefic user is online
                io.emit('user_status', { userId, isOnline: true });
            } catch (error) {
                console.error(error);
                return response(res, 500, 'Internal server error');
            }
        });
        //return online status of requested user
        socket.on('get_user_status', (requestedUserId, callback) => {
            const isOnline = onlineUsers.has(requestedUserId);
            callback({
                userId: requestedUserId,
                isOnline,
                lastSeen: isOnline ? new Date() : null,
            })
        });
        //Forward message to receiver if online
        socket.on('send_message', async (message) => {
            try {
                const receiverSocketId = onlineUsers.get(message.receiver?._id);
                if (receiverSocketId) {
                    io.to(receiverSocketId).emit("receiver_message", message);
                }
            } catch (error) {
                console.error("Error sending message", error);
                socket.emit('message_error', { error: 'Failed to send message' });
            }
        });
        //update message as read and notify sender
        socket.on('message_read', async ({ messageIds, senderId }) => {
            try {
                await Message.updateMany(
                    { _id: { $in: messageIds } },
                    { $set: { messageStatus: 'read' } },
                )

                const senderSocketId = onlineUsers.get(senderId.Id);
                if (senderSocketId) {
                    messageIds.forEach((messageId) => {
                        io.to(senderSocketId).emit('message_status_update', {
                            messageId,
                            messageStatus: 'read',
                        });
                    });
                }
            } catch (error) {
                console.error('Error updating message read status', error);
            }
        });
        //handle typing start eent and auto-stop 
        socket.on('typing_start', ({ conversationId, receiverId }) => {
            if (!userId || !conversationId || !receiverId) return;

            if (!typingUsers.has(userId)) typingUsers.set(userId);

            const userTyping = typingUser.get(userId);
            userTyping[conversationId] = true;

            //clear any existing time-out
            if (userTyping[`${conversationId}_timeout`]) {
                clearTimeout(userTyping[`${conversationId}_timeout`]);
            }

            //auto stop after 3s
            userTyping[`${conversationId}_timeout`] = setTimeout(() => {
                userTyping[conversationId] = false;
                socket.io(receiverId).emit('user_typing', {
                    userId,
                    conversationId,
                    isTyping: false
                });
            }, 3000)
            //Notify receiver
            socket.io(receiverId).emit('user_typing', {
                userId,
                conversationId,
                isTyping: true
            });
        });

        socket.on('typing_user', ({ conversationId, }) => {
            if (!userId || !conversationId || !receiverId) return;

            if (!typingUsers.has(userId)) {
                const userTyping = typingUsers.get(userId);
                userTyping[conversationId] = false;

                if (userTyping[`${conversationId}_timeout`]) {
                    clearTimeout(userTyping[`${conversationId}_timeout`]);
                    delete userTyping[`${conversationId}_timeout`];
                };
            };
            socket.io(receiverId).emit('user_typing', {
                userId,
                conversationId,
                isTyping: false
            });
        });
        //add or update reaction
        socket.on('add_reaction', async ({ messageId, emoji, userId, reactionUserId }) => {
            try {
                const message = await Message.findById(messageId);
                if (!message) return;
                const exitingIndex = message.reactions.findIndex(
                    (r) => r.user.toString() === reactionUserId
                )
                if (exitingIndex > -1) {
                    const exiting = message.reactions(exitingIndex);
                    if (exiting.emoji === emoji) {
                        //remove same emoji
                        message.reactions.splice(exitingIndex, 1);
                    } else {
                        //change emoji
                        message.reactions[exitingIndex].emoji = emoji;
                    }
                } else {
                    message.reactions.push({ user: reactionUserId, emoji });
                }
                await message.save();
                const populateMessage = await Message.findOne(message?._id).populate('sender', 'username profilePicture').populate('receiver', 'username profilePicture').populate('reactions.user', 'username');

                const reactionUpdate = {
                    messageId,
                    reaction: populatedMessage.reactions
                }
                const senderSocket = onlineUsers.get(populatedMessage.sender._id.toString());
                const receiverSocket = onlineUsers.get(populatedMessage.receiver._id.toString());
                if (senderSocket) io.to(senderSocket).emit('reaction_update', reactionUpdated);
                if (receiverSocket) io.to(receiverSocket).emit('reaction_update', receiverSocket);
            } catch (error) {
                console.error(error)
                return response(res, 400, 'Error handling reaction!')
            }
        });
        //handle disconnect and mark user offline
        const handleDisconnection = async () => {
            if (!userId) return ;
            try {
                onlineUsers.delete(userId);

                //clear all typing timeout
                if (typingUsers.has(userId)) {
                    const userTyping = typingUser.get(userId);
                    Object.keys(userTyping).forEach((key) => {
                        if (key.endsWith('_timeout')) clearTimeout(userTyping[key]);
                    });
                };

                await User.findByIdAndUpdate(userId,{
                    isOnline:false,
                    lastSeen:new Date(),
                });

                io.emit('user_status',{
                    userId,
                    isOnline:false,
                    lastSeen:new Date()
                });

                socket.leave(userId),
                console.log(`User ${userId} disconnected`);
            } catch (error) {
                console.error(error);
                return response(res, 400, 'Error handling disconnection!')
            }
        }
        //diconnect event
        socket.on('disconnect', handleDisconnected)
    });
    //attach the online user map to the socket server for external use
    io.socketUserMap = onlineUsers;
    return io;
};
module.exports = initializeSocket;