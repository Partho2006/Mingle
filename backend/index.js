const express = require('express');
const cookieParser = require('cookie-parser');
const cors = require('cors');
const dotenv = require('dotenv');
const connectDB = require('./config/dbConnect');
const bodyParser = require('body-parser');
const authRoutes = require('./routes/authRoute');
const chatRoutes = require('./routes/chatRoute');
const initializeSocket = require('./service/socketService');
const statusRoute = require('./routes/statusRoute');
const http = require('http');

dotenv.config();

const PORT = process.env.PORT || 5000;
const app = express();

const corsOption = {
  origin:process.env.FRONTEND_URL,
  credentials:true
};
app.use(cors(corsOption));

// Middlewares
app.use(express.json()); 
app.use(cookieParser()); 
app.use(bodyParser.urlencoded({ extended: true })); 

//create server
const server = http.createServer(app)
const io = initializeSocket(server)

//apply socket middleware
app.use((req,res,next) => {
  req.io = io;
  req.socketUserMap = io.socketUserMap;
  next();
});

// Database connection
connectDB();

// Routes
app.use('/api/user', authRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/status', statusRoute)

server.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
