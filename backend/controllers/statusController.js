const Status = require('../models/Status');
const { uploadFileToCloudinary } = require('../config/cloudinaryConfig');
const response = require('../utils/responseHandler');

// Create a status (text, image, or video)
exports.createStatus = async (req, res) => {
    try {
        const { content, contentType } = req.body;
        const userId = req.user.userId;
        const file = req.file;

        let mediaUrl = null;
        let finalContent = contentType || 'text';

        // Handle file upload
        if (file) {
            const uploadFile = await uploadFileToCloudinary(file);

            if (!uploadFile?.secure_url) {
                return res.status(400).json({ message: 'File upload failed' });
            }
            mediaUrl = uploadFile.secure_url;

            if (file.mimetype.startsWith('image')) {
                finalContent = 'image';
            } else if (file.mimetype.startsWith('video')) {
                finalContent = 'video';
            } else {
                return response(res, 400, 'Unsupported file type');
            }
        } else if (content?.trim()) {
            finalContent = 'text';
        } else {
            return response(res, 400, 'Message content or file is required');
        }

        // Expire after 24 hours
        const expiresAt = new Date();
        expiresAt.setHours(expiresAt.getHours() + 24);

        const status = new Status({
            user: userId,
            content: mediaUrl || content,
            contentType: finalContent,
            expiresAt
        });

        await status.save();

        const populatedStatus = await Status.findById(status._id)
            .populate('user', 'username profilePicture')
            .populate('viewers', 'username profilePicture');

        //emit socket event
        if (req.io && req.socketUserMap) {
            //broadcast to all users
            for (const [connectedUserId, socketId] of req.socketUserMap) {
                if (connectedUserId !== userId) {
                    req.io.to(socketId).emit('new_status', populatedStatus);
                }};
        }

        return response(res, 201, 'Status created successfully', populatedStatus);
    } catch (error) {
        console.error(error);
        return response(res, 500, 'Internal server error');
    }
};

// Get all active statuses
exports.getStatus = async (req, res) => {
    try {
        const statuses = await Status.find({
            expiresAt: { $gt: new Date() },
        })
            .populate('user', 'username profilePicture')
            .populate('viewers', 'username profilePicture')
            .sort({ createdAt: -1 });

        return response(res, 200, 'Status fetched successfully', statuses);
    } catch (error) {
        console.error(error);
        return response(res, 500, 'Internal server error');
    }
};

// View a status
exports.viewStatus = async (req, res) => {
    const { statusId } = req.params;
    const userId = req.user.userId; // ✅ fixed
    try {
        const status = await Status.findById(statusId);
        if (!status) {
            return response(res, 404, 'Status not found');
        }
        if (!status.viewers.includes(userId)) {
            status.viewers.push(userId);
            await status.save();
        }

        const updatedStatus = await Status.findById(statusId)
            .populate('user', 'username profilePicture')
            .populate('viewers', 'username profilePicture');

        //emit socket event
        if (req.io && req.socketUserMap) {
            //broadcast to all users
            const statusOwnerSocketId = req.socketUserMap.get(status.user._id.toString());
            if (statusOwnerSocketId) {
                const viewData = {
                    statusId,
                    viewerId: userId,
                    totalViewers: updatStatus.viewers.length,
                    viewers: updatStatus.viewers
                };
                res.io.to(statusOwnerSocketId).emit('status_viewed', viewData);
            } else {
                console.log('status owner not connected');
            }
        } else {
            console.log('User already viewed the status1')
        }
        return response(res, 200, 'Status viewed successfully', updatedStatus);
    } catch (error) {
        console.error(error);
        return response(res, 500, 'Internal server error');
    }
};

// Delete a status
exports.deleteStatus = async (req, res) => {
    const { statusId } = req.params;
    const userId = req.user.userId; // ✅ fixed
    try {
        const status = await Status.findById(statusId);
        if (!status) {
            return response(res, 404, 'Status not found');
        }
        if (status.user.toString() !== userId) {
            return response(res, 403, 'Not authorized to delete this status');
        }

        await status.deleteOne();

        //emit socket event
        if (req.io && req.socketUserMap) {
            for (const [connectedUserId, socketId] of req.socketUserMap) {
                if (connectedUserId !== userId) {
                    req.io.to(socketId).emit('status_deleted', statusId);
                }};
        }
        return response(res, 200, 'Status deleted successfully');
    } catch (error) {
        console.error(error);
        return response(res, 500, 'Internal server error');
    }
};
