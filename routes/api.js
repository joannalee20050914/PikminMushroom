const express = require('express');
const { upload, getImageUrl } = require('../utils/uploadTool');
const {
  getUser,
  updateUser,
  ensureUser,
  findUserByQuery,
  addFriend,
  saveGhostInvite
} = require('../models/userModel');

const router = express.Router();

router.use(express.json());

// POST /api/upload - 上傳圖檔
router.post('/upload', upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ status: 'error', message: '請上傳圖片檔案' });
  }
  const imageUrl = getImageUrl(req.file.filename);
  res.json({ status: 'success', url: imageUrl });
});

// GET /api/user/profile/:userId - 取得用戶資料
router.get('/user/profile/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await getUser(userId);
    if (!user) {
      return res.status(404).json({ status: 'error', message: '用戶不存在' });
    }
    res.json({ status: 'success', user });
  } catch (error) {
    console.error('Get profile error:', error);
    res.status(500).json({ status: 'error', message: '取得資料失敗' });
  }
});

// POST /api/user/profile - 更新用戶資料
router.post('/user/profile', async (req, res) => {
  try {
    const { userId, avatarUrl, displayName, friendCode, accountId, gameName, playStyle } = req.body;

    if (!userId) {
      return res.status(400).json({ status: 'error', message: '缺少 userId' });
    }

    await ensureUser(userId);

    const updateData = {};
    if (avatarUrl !== undefined) updateData.avatarUrl = avatarUrl;
    if (displayName !== undefined) updateData.displayName = displayName;
    if (friendCode !== undefined) updateData.friendCode = friendCode;
    if (accountId !== undefined) updateData.accountId = accountId;
    if (gameName !== undefined) updateData.gameName = gameName;
    if (playStyle !== undefined) updateData.playStyle = playStyle;

    await updateUser(userId, updateData);

    res.json({ status: 'success', message: '個人資料更新成功' });
  } catch (error) {
    console.error('Update profile error:', error);
    res.status(500).json({ status: 'error', message: '更新資料失敗' });
  }
});

// GET /api/friend/search - 搜尋好友
router.get('/friend/search', async (req, res) => {
  try {
    const { query } = req.query;

    if (!query) {
      return res.status(400).json({ status: 'error', message: '請提供搜尋字串' });
    }

    const result = await findUserByQuery(query);

    if (!result) {
      return res.json({
        status: 'not_found',
        message: '該用戶尚未註冊',
        query: query,
      });
    }

    res.json({
      status: 'found',
      matchedField: result.matchedField,
      user: {
        userId: result.user.userId,
        displayName: result.user.displayName,
        gameName: result.user.gameName,
        avatarUrl: result.user.avatarUrl,
        playStyle: result.user.playStyle,
        accountId: result.user.accountId,
        friendCode: result.user.friendCode,
      },
    });
  } catch (error) {
    console.error('Friend search error:', error);
    res.status(500).json({ status: 'error', message: '搜尋失敗' });
  }
});

// POST /api/friend/add - 新增好友
router.post('/friend/add', async (req, res) => {
  try {
    const { currentUserId, targetUserId } = req.body;

    if (!currentUserId || !targetUserId) {
      return res.status(400).json({ status: 'error', message: '缺少必要參數' });
    }

    const result = await addFriend(currentUserId, targetUserId);

    res.json({
      status: result.success ? 'success' : 'error',
      message: result.message,
    });
  } catch (error) {
    console.error('Add friend error:', error);
    res.status(500).json({ status: 'error', message: '新增好友失敗' });
  }
});

// GET /api/friend/list/:userId - 取得好友列表詳細資料 (含除錯 LOG)
router.get('/friend/list/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    console.log(`[API] 正在請求好友列表: ${userId}`); // Debug log
    
    // 1. 先抓我自己的資料，看 friendList 有誰
    const myDoc = await getUser(userId);
    
    if (!myDoc) {
        console.log(`[API] 找不到用戶: ${userId}`);
        return res.json({ status: 'success', friends: [] });
    }

    if (!myDoc.friendList || myDoc.friendList.length === 0) {
      console.log(`[API] 用戶 ${userId} 的 friendList 是空的`);
      return res.json({ status: 'success', friends: [] });
    }

    console.log(`[API] 找到 ${myDoc.friendList.length} 個好友 ID，開始讀取詳細資料...`);

    // 2. 根據 friendList 裡面的 ID，一個一個去抓對方的資料
    const friendPromises = myDoc.friendList.map(async (fid) => {
      const fDoc = await getUser(fid);
      return fDoc; 
    });

    const friendsRaw = await Promise.all(friendPromises);

    // 3. 過濾掉找不到的並整理格式
    const friends = friendsRaw
      .filter(f => f !== null)
      .map(f => ({
        userId: f.userId,
        displayName: f.displayName,
        gameName: f.gameName,
        avatarUrl: f.avatarUrl,
        playStyle: f.playStyle || 'casual',
        mushroom_tickets: f.mushroom_tickets || 0,
        socialScore: f.socialScore || 100,
        accountId: f.accountId
      }));
    
    console.log(`[API] 成功回傳 ${friends.length} 位好友資料`);
    res.json({ status: 'success', friends });

  } catch (error) {
    console.error('[API] Get friend list error:', error);
    res.status(500).json({ status: 'error', message: '取得好友失敗' });
  }
});

// POST /api/friend/ghost - 儲存幽靈邀請
router.post('/friend/ghost', async (req, res) => {
  try {
    const { inviterId, query, queryType } = req.body;

    if (!inviterId || !query) {
      return res.status(400).json({ status: 'error', message: '缺少必要參數' });
    }

    const type = queryType || (/^\d+$/.test(query) ? 'friendCode' : 'accountId');
    const ghostId = await saveGhostInvite(inviterId, query, type);

    res.json({
      status: 'success',
      message: '已記錄邀請，當對方加入時會通知您',
      ghostId: ghostId,
      queryType: type,
    });
  } catch (error) {
    console.error('Ghost invite error:', error);
    res.status(500).json({ status: 'error', message: '儲存邀請失敗' });
  }
});

module.exports = router;