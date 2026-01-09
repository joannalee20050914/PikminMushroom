const express = require('express');
const line = require('@line/bot-sdk');
const { ensureUser } = require('../models/userModel');

const router = express.Router();

const config = {
  channelAccessToken: process.env.LINE_CHANNEL_ACCESS_TOKEN,
  channelSecret: process.env.LINE_CHANNEL_SECRET,
};

const client = new line.messagingApi.MessagingApiClient({
  channelAccessToken: config.channelAccessToken,
});

// Webhook endpoint
router.post('/webhook', line.middleware(config), (req, res) => {
  Promise.all(req.body.events.map(handleEvent))
    .then((result) => res.json(result))
    .catch((err) => {
      console.error(err);
      res.status(500).end();
    });
});

// Handle LINE events
async function handleEvent(event) {
  if (event.type !== 'message' || event.message.type !== 'text') {
    return Promise.resolve(null);
  }

  const userId = event.source.userId;

  try {
    const { isNew, user } = await ensureUser(userId);

    let replyText;
    if (isNew) {
      replyText = '歡迎加入蘑菇皮友會！您的資料已建立。';
    } else {
      replyText = `您目前剩餘蘑菇次數：${user.mushroom_tickets} 次`;
    }

    return client.replyMessage({
      replyToken: event.replyToken,
      messages: [
        {
          type: 'text',
          text: replyText,
        },
      ],
    });
  } catch (error) {
    console.error('Error handling event:', error);
    return client.replyMessage({
      replyToken: event.replyToken,
      messages: [
        {
          type: 'text',
          text: '系統發生錯誤，請稍後再試。',
        },
      ],
    });
  }
}

module.exports = router;
