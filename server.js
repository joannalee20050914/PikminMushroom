require('dotenv').config();
const express = require('express');
const path = require('path');
const linebotRouter = require('./routes/linebot');

const app = express();
const PORT = process.env.PORT || 3000;

// Serve static files from public directory
app.use(express.static(path.join(__dirname, 'public')));

// LINE Bot webhook routes
app.use('/linebot', linebotRouter);

// Health check endpoint
app.get('/', (req, res) => {
  res.send('Pikmin Bloom Match Bot is running!');
});

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});
