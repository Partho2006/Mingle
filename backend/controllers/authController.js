const User = require('../models/User.js');
const otpGenerator = require('../utils/otpGenerator.js');
const response = require('../utils/responseHandler.js');
const { sendOtpEmail } = require('../service/emailService.js');
const generateToken = require('../utils/generateToken.js');
const twilioService = require('../service/twilioService.js'); 
const { uploadToCloudinary } = require('../config/cloudinaryConfig.js');

// ===================== SEND OTP =====================
const sendOtp = async (req, res) => {
  const { phoneNumber, phonesuffix, email } = req.body;
  const otp = otpGenerator();
  const expiry = new Date(Date.now() + 5 * 60 * 1000); // 5 min expiry

  try {
    // ---- EMAIL OTP ----
    if (email) {
      let user = await User.findOne({ email });
      if (!user) {
        user = new User({
          email,
          username: email.split('@')[0] || `user_${Date.now()}`,
        });
      }

      user.emailOtp = otp;
      user.emailOtpexpires = expiry; // matches schema
      await user.save();

      await sendOtpEmail(email, otp);
      return response(res, 200, 'OTP sent to email', { email });
    }

    // ---- PHONE OTP ----
    if (!phoneNumber || !phonesuffix) {
      return response(res, 400, 'Phone number and suffix are required');
    }

    const fullPhoneNumber = `${phonesuffix}${phoneNumber}`;

    // Use updateOne with upsert to avoid duplicate key errors
    await User.updateOne(
      { phoneNumber },
      {
        $setOnInsert: { username: `user_${phoneNumber}`, phonesuffix },
      },
      { upsert: true }
    );

    // Send OTP via Twilio
    try {
      await twilioService.sendOtpToPhone(fullPhoneNumber);
    } catch (err) {
      console.error('Twilio error:', err);
      return response(res, 500, 'Failed to send OTP via phone');
    }

    return response(res, 200, 'OTP sent to phone', { phoneNumber });
  } catch (error) {
    console.error('Error in OTP generation:', error);
    return response(res, 500, 'Internal server error');
  }
};

// ===================== VERIFY OTP =====================
const verifyOtp = async (req, res) => {
  const { phoneNumber, phonesuffix, email, otp } = req.body;

  try {
    let user;

    // ---- EMAIL OTP ----
    if (email) {
      user = await User.findOne({ email });
      if (!user) return response(res, 404, 'User not found');

      const now = new Date();
      if (!user.emailOtp || String(user.emailOtp) !== String(otp) || now > new Date(user.emailOtpexpires)) {
        return response(res, 400, 'Invalid or expired OTP');
      }

      user.isVerified = true;
      user.emailOtp = null;
      user.emailOtpexpires = null;
      await user.save();
    } else {
      // ---- PHONE OTP ----
      if (!phoneNumber || !phonesuffix) {
        return response(res, 400, 'Phone number and suffix are required');
      }

      const fullPhoneNumber = `${phonesuffix}${phoneNumber}`;
      user = await User.findOne({ phoneNumber });
      if (!user) return response(res, 404, 'User not found');

      let result;
      try {
        result = await twilioService.verifyOtp(fullPhoneNumber, otp);
      } catch (err) {
        console.error('Twilio verification error:', err);
        return response(res, 500, 'Failed to verify OTP via phone');
      }

      if (result.status !== 'approved') return response(res, 400, 'Invalid OTP');
      user.isVerified = true;
      await user.save();
    }

    // ---- JWT TOKEN ----
    const token = generateToken(user._id);

    // Sanitize user object before sending
    const { emailOtp, emailOtpexpires, ...safeUser } = user.toObject();

    res.cookie('auth_token', token, {
      httpOnly: true,
      maxAge: 365 * 24 * 60 * 60 * 1000, // 1 year
    });

    return response(res, 200, 'OTP verified successfully', { user: safeUser, token });
  } catch (error) {
    console.error('Error in OTP verification:', error);
    return response(res, 500, 'Internal server error');
  }
};

// ===================== UPDATE PROFILE =====================
const updateProfile = async (req, res) => {
  const { username, agreed, about } = req.body;
  const userId = req.user?.userId; // now this exists

  try {
    const user = await User.findById(userId);
    if (!user) {
      return response(res, 404, 'User not found');
    }

    const file = req.file;
    if (file) {
      const uploadResult = await uploadToCloudinary(file);
      if (uploadResult?.secure_url) user.profilePic = uploadResult.secure_url;
    } else if (req.body.profilePic) {
      user.profilePic = req.body.profilePic;
    }

    if (username) user.username = username;
    if (typeof agreed !== 'undefined') user.agreed = agreed;
    if (about) user.about = about;

    await user.save();
    return response(res, 200, 'Profile updated successfully', { user });
  } catch (error) {
    console.error('Error updating profile:', error);
    return response(res, 500, 'Internal server error');
  }
};

//==================Logout User==================
const logout = (req, res) => {
  try {
    res.cookie('auth_token', '', {expires: new Date(0)});
    return response(res, 200, 'Logged out successfully');
  } catch (error) {
    console.error(error);
    return response(res, 500, 'Internal server error');
  }
};

//=============== Check Authentication Status ===============
const checkAuthenticated = async (req, res) => {
  try {
    const userId = req.user.userId;
  if (!userId) {
    return response(res, 401, 'Unautherized user: Please login before accessing our app');
  }
  const user = await User.findById(userId);
  if (!user) {
    return response(res, 404, 'User not found');
  }

  return response(res, 200, 'User is authenticated'); 
  } catch (error) {
    console.error(error);
    return response(res, 500, 'Internal server error');
  }
}

//============== Get All Users =============
const getAllUsers = async(req, res) => {
  const loggedinUser = req.user.userId;
  try {
    const users = await User.find({_id: {$ne: loggedinUser}}).select(
      'username profilePic phoneNumber about lastSeen isOnline'
    ).lean();

    const usersWithConversation = await Promise.all(users.map(async(user) => {
      const conversation = await Conversation.findOne({
        participants: { $all: [loggedinUser, user._id] }
      }).populate({
        path: 'latestMessage',
        select: 'content createdAt sender receiver',
      }).lean();

      return {
        ...user,
        conversation: conversation || null,
      };
    }));
    return response(res, 200, 'Users fetched successfully', { users: usersWithConversation });
  } catch (error) {
    console.error(error);
    return response(res, 500, 'Internal server error');
  }
}

module.exports = { sendOtp, verifyOtp, updateProfile, logout, checkAuthenticated, getAllUsers };
