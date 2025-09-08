const express = require('express');
const { sendOtp, verifyOtp, updateProfile, logout, checkAuthenticated, getAllUsers } = require('../controllers/authController.js');
const { authMiddleware } = require('../middleware/authMiddleware.js');
const { multerMiddleware } = require('../config/cloudinaryConfig.js');

const router = express.Router();

router.post('/send-otp', sendOtp);
router.post('/verify-otp', verifyOtp);
router.get('/logout', logout);

// protected route
router.put(
  '/update-profile',
  authMiddleware,
  multerMiddleware,
  (req, res, next) => {
    console.log("🔑 From router after authMiddleware:", req.user);
    next();
  },
  updateProfile
);
router.get('/check-authenticated', authMiddleware, checkAuthenticated);
router.get('/users', authMiddleware, getAllUsers);

module.exports = router;

