const express = require('express');
const { upload, getImageUrl } = require('../utils/uploadTool');
const { getUser, updateUser, ensureUser } = require('../models/userModel');

const router = express.Router();

// JSON body parser for this router
router.use(express.json());

// POST /api/upload - 上傳單一圖檔
router.post('/upload', upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ status: 'error', message: '請上傳圖片檔案' });
  }

  const imageUrl = getImageUrl(req.file.filename);

  res.json({
    status: 'success',
    url: imageUrl,
  });
});

// GET /api/user/profile/:userId - 取得用戶資料
router.get('/user/profile/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await getUser(userId);

    if (!user) {
      return res.status(404).json({ status: 'error', message: '用戶不存在' });
    }

    res.json({
      status: 'success',
      user: user,
    });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ status: 'error', message: '取得資料失敗' });
  }
});

// POST /api/user/profile - 更新用戶資料
router.post('/user/profile', async (req, res) => {
  try {
    const { userId, avatarUrl, displayName } = req.body;

    if (!userId) {
      return res.status(400).json({ status: 'error', message: '缺少 userId' });
    }

    // 確保用戶存在
    await ensureUser(userId);

    // 準備更新資料
    const updateData = {};
    if (avatarUrl) updateData.avatarUrl = avatarUrl;
    if (displayName) updateData.displayName = displayName;

    // 更新用戶資料
    await updateUser(userId, updateData);

    res.json({
      status: 'success',
      message: '個人資料更新成功',
    });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ status: 'error', message: '更新資料失敗' });
  }
});

module.exports = router;
