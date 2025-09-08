const mongoose = require('mongoose');

const userSchema = new mongoose.Schema({
  phoneNumber: {
    type: String,
    sparse: true, // allows multiple null/undefined
  },
  phonesuffix: {
    type: String,
    sparse: true, // allows multiple null/undefined
  },
  username: {
    type: String,
    required: [true, 'Username is required'],
  },
  email: {
    type: String,
    match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email address.'],
    sparse: true, // allows multiple null/undefined
  },
  emailOtp: {
    type: String,
    sparse: true, // allows nulls
  },
  emailOtpexpires: {   // note lowercase 'e'
    type: Date,
  },
  profilePic: {
    type: String,
  },
  about: {
    type: String,
  },
  lastSeen: {
    type: Date,
  },
  isOnline: {
    type: Boolean,
    default: false,
  },
  isVerified: {
    type: Boolean,
    default: false,
  },
  agreed: {
    type: Boolean,
    default: false,
  },
}, { timestamps: true });

const User = mongoose.model('User', userSchema);
module.exports = User;
