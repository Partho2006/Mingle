const { response } = require('../utils/responseHandler'); // make sure you are importing your response helper
const jwt = require('jsonwebtoken');

const authMiddleware = (req, res, next) => {
    const auth_token = req.cookies?.auth_token;
    if (!auth_token) {
        return response(res, 401, 'No token provided');
    }

    try {
        const decoded = jwt.verify(auth_token, process.env.JWT_SECRET);
        console.log("Decoded JWT:", decoded);
        
        // decoded now contains { userId }
        req.user = decoded;
        next();
    } catch (error) {
        console.error('JWT verification error:', error);
        return response(res, 401, 'Invalid or expired token');
    }
};

module.exports = { authMiddleware };
