const jwt = require('jsonwebtoken');

const generateToken = (user) => {
  // Include userId in payload so middleware and controller match
  return jwt.sign(
    { userId: user._id.toString() },
    process.env.JWT_SECRET,
    { expiresIn: '1y' }
  );
};

module.exports = generateToken;
