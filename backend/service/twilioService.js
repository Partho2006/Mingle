const twilio = require('twilio');

const accountSid = process.env.TWILIO_ACCOUNT_SID;
const authToken = process.env.TWILIO_AUTH_TOKEN;
const serviceSid = process.env.TWILIO_SERVICE_SID;

if (!accountSid || !authToken || !serviceSid) {
    throw new Error("Twilio env variables are missing! Check .env");
}

const client = twilio(accountSid, authToken);

/**
 * Send OTP to a phone number using Twilio Verify
 * @param {string} phoneNumber - e.g. '+911234567890'
 */
const sendOtpToPhone = async (phoneNumber) => {
    try {
        if (!phoneNumber) throw new Error('Phone number is required');

        const response = await client.verify
            .services(serviceSid)
            .verifications.create({
                to: phoneNumber,
                channel: 'sms',
            });

        return response;
    } catch (error) {
        console.error('Error sending OTP to phone:', error);
        throw error;
    }
};

/**
 * Verify OTP sent to a phone number
 * @param {string} phoneNumber - same number OTP was sent to
 * @param {string} otp - the OTP code entered by user
 */
const verifyOtp = async (phoneNumber, otp) => {
    try {
        if (!phoneNumber || !otp) throw new Error('Phone number and OTP are required');

        const response = await client.verify
            .services(serviceSid)
            .verificationChecks.create({
                to: phoneNumber,
                code: otp,
            });

        return response;
    } catch (error) {
        console.error('Error verifying OTP:', error);
        throw new Error('Error verifying OTP');
    }
};

// Export both functions
module.exports = { sendOtpToPhone, verifyOtp };
