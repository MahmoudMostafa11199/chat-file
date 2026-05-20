const express = require('express');
const cors = require('cors');
require('dotenv').config();

const { connectMongo } = require('./config/db');
const chatRoutes = require('./routes/chatRoute');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());
app.use(express.static('public')); // serve frontend from /public

// ── Routes
app.use(chatRoutes);

// ── Start
connectMongo()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Server running → http://localhost:${PORT}`);
    });
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });
