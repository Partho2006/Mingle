const nodemailer = require('nodemailer');
const dotenv = require('dotenv');

dotenv.config();

// Create transporter for Gmail
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.EMAIL_USER, // your Gmail address
    pass: process.env.EMAIL_PASS, // app password if 2FA is enabled
  },
});

// Verify transporter connection
transporter.verify((error, success) => {
  if (error) {
    console.error('Gmail services not working:', error);
  } else {
    console.log('Gmail services are ready to take messages');
  }
});

// Function to send OTP email
const sendOtpEmail = async (email, otp) => {
  try {
    const html = `
      <div style="font-family: Arial, sans-serif; color: #333; line-height: 1.6;">
        <h2 style="color: #075e54;">🔐 Mingle Web Verification</h2>
        
        <p>Hi there,</p>
        
        <p>Your one-time password (OTP) to verify your WhatsApp Web account is:</p>
        
        <h1 style="background: #e0f7fa; color: #000; padding: 10px 20px; display: inline-block; border-radius: 5px; letter-spacing: 2px;">
          ${otp}
        </h1>

        <p><strong>This OTP is valid for the next 5 minutes.</strong> Please do not share this code with anyone.</p>

        <p>If you didn’t request this OTP, please ignore this email.</p>

        <p style="margin-top: 20px;">Thanks & Regards,<br/>Mingle Web Security Team</p>

        <hr style="margin: 30px 0;" />

        <small style="color: #777;">This is an automated message. Please do not reply.</small>
      </div>
    `;

    await transporter.sendMail({
      from: `Mingle Web <${process.env.EMAIL_USER}>`,
      to: email,
      subject: 'Your OTP for Mingle Web Verification',
      html,
    });

    console.log(`OTP sent successfully to ${email}`);
  } catch (error) {
    console.error(`Error sending OTP to ${email}:`, error);
    throw error; // let controller handle the error
  }
};

module.exports = { sendOtpEmail };
