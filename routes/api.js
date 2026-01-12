const express = require('express');
const { upload, getImageUrl } = require('../utils/uploadTool');
// 引入 db (Firestore) 用於直接操作 ghost_invites 集合
const { db } = require('../config/firebase'); 
const {
  getUser,
  updateUser,
  ensureUser,
  findUserByQuery,
  addFriend,
  saveGhostInvite // 如果你的 userModel 沒這個，下面我們會直接用 db 操作
} = require('../models/userModel');

const router = express.Router();

router.use(express.json());

// --- Helper Functions (小兵模式: 錯誤隔離) ---

// 小兵 A: 抓取真實好友
async function fetchRealFriends(userId) {
  try {
    const myDoc = await getUser(userId);
    if (!myDoc || !myDoc.friendList || myDoc.friendList.length === 0) {
      return [];
    }

    // 平行抓取詳細資料
    const promises = myDoc.friendList.map(fid => getUser(fid));
    const results = await Promise.all(promises);

    return results
      .filter(f => f !== null)
      .map(f => ({
        userId: f.userId,
        displayName: f.displayName,
        gameName: f.gameName,
        avatarUrl: f.avatarUrl,
        playStyle: f.playStyle || 'casual',
        mushroom_tickets: f.mushroom_tickets || 0,
        socialScore: f.socialScore || 100,
        accountId: f.accountId,
        role: f.role || 'guest',
        type: 'friend', // 標記身分
        // 保留完整票券設定供前端判斷顏色
        ticketConfig: f.ticketConfig,
        scoreConfig: f.scoreConfig,
        postcardConfig: f.postcardConfig
      }));
  } catch (error) {
    console.error('[RealFriends Error] 抓取好友失敗:', error);
    // 這裡回傳空陣列，避免整個 API 掛掉
    return [];
  }
}

// 小兵 B: 抓取幽靈協尋 (新架構: 全域記錄 + subscribers)
async function fetchGhostInvites(userId) {
  try {
    // 新架構: 查詢 subscribers 陣列包含此用戶的記錄
    const snapshot = await db.collection('ghost_invites')
      .where('subscribers', 'array-contains', userId)
      .get();

    const ghosts = [];

    for (const doc of snapshot.docs) {
      const g = doc.data();

      ghosts.push({
        id: doc.id,
        odocId: doc.id,
        userId: 'ghost_' + doc.id,
        displayName: g.targetName || '未知玩家',
        gameName: g.targetName || '未知玩家',
        friendCode: g.friendCode || '',
        accountId: g.accountId || '',
        avatarUrl: null,
        playStyle: 'unknown',
        mushroom_tickets: 0,
        type: 'ghost',
        role: 'unknown',
        globalSearchCount: g.searchCount || 1 // 直接從文件讀取全域計數
      });
    }
    return ghosts;
  } catch (error) {
    console.warn('[GhostInvites Warning] 幽靈功能暫時失效:', error.message);
    return [];
  }
}

// --- Routes ---

// POST /api/upload - 上傳圖檔
router.post('/upload', upload.single('image'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ status: 'error', message: '請上傳圖片檔案' });
  }
  const imageUrl = getImageUrl(req.file.filename);
  res.json({ status: 'success', url: imageUrl });
});

// GET /api/user/profile/:userId
router.get('/user/profile/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const user = await getUser(userId);
    if (!user) return res.status(404).json({ status: 'error', message: '用戶不存在' });
    res.json({ status: 'success', user });
  } catch (error) {
    res.status(500).json({ status: 'error', message: '取得資料失敗' });
  }
});

// POST /api/user/profile
router.post('/user/profile', async (req, res) => {
  try {
    const { userId, ...updateData } = req.body;
    if (!userId) return res.status(400).json({ status: 'error', message: '缺少 userId' });
    
    await ensureUser(userId);
    await updateUser(userId, updateData);
    res.json({ status: 'success', message: '個人資料更新成功' });
  } catch (error) {
    res.status(500).json({ status: 'error', message: '更新資料失敗' });
  }
});

// GET /api/friend/search
router.get('/friend/search', async (req, res) => {
  try {
    const { query } = req.query;
    if (!query) return res.status(400).json({ status: 'error', message: '請提供搜尋字串' });

    const result = await findUserByQuery(query);

    if (!result) {
      return res.json({ status: 'not_found', message: '該用戶尚未註冊', query });
    }

    res.json({
      status: 'found',
      user: {
        userId: result.user.userId,
        displayName: result.user.displayName,
        gameName: result.user.gameName,
        avatarUrl: result.user.avatarUrl,
        playStyle: result.user.playStyle,
        accountId: result.user.accountId,
        friendCode: result.user.friendCode,
        role: result.user.role,
        scoreConfig: result.user.scoreConfig,
        postcardConfig: result.user.postcardConfig
      },
    });
  } catch (error) {
    console.error('Search error:', error);
    res.status(500).json({ status: 'error', message: '搜尋失敗' });
  }
});

// POST /api/friend/add
router.post('/friend/add', async (req, res) => {
  try {
    const { currentUserId, targetUserId } = req.body;
    const result = await addFriend(currentUserId, targetUserId);
    res.json({ status: result.success ? 'success' : 'error', message: result.message });
  } catch (error) {
    res.status(500).json({ status: 'error', message: '新增好友失敗' });
  }
});

// GET /api/friend/list/:userId - (新版：指揮官模式)
router.get('/friend/list/:userId', async (req, res) => {
  const { userId } = req.params;
  console.log(`[API] 請求列表: ${userId}`);

  // 使用 Promise.all 同時呼叫兩個小兵
  // 因為小兵內部有 try-catch，這裡不需要擔心其中一個失敗導致 crash
  const [realFriends, ghostFriends] = await Promise.all([
    fetchRealFriends(userId),
    fetchGhostInvites(userId)
  ]);

  console.log(`[API] 查詢結果: 好友 ${realFriends.length} 筆, 幽靈 ${ghostFriends.length} 筆`);

  // 合併列表 (幽靈排在後面，或者你想要怎麼排都可以)
  const allFriends = [...realFriends, ...ghostFriends];

  res.json({ status: 'success', friends: allFriends });
});

// POST /api/friend/ghost - 新增協尋紀錄 (全域記錄模式)
router.post('/friend/ghost', async (req, res) => {
  try {
    const { searcherId, targetName, friendCode, accountId } = req.body;

    // 驗證
    if (!searcherId) {
      return res.status(400).json({ status: 'error', message: '缺少用戶 ID' });
    }
    if (!targetName || !targetName.trim()) {
      return res.status(400).json({ status: 'error', message: '請填寫對方暱稱' });
    }
    if (!friendCode && !accountId) {
      return res.status(400).json({ status: 'error', message: '請填寫好友代碼或帳號 ID (至少一項)' });
    }

    const ghostCollection = db.collection('ghost_invites');
    let existingDoc = null;

    // 查找是否已存在此全域記錄 (用 accountId 或 friendCode 作為唯一識別)
    if (accountId) {
      const snapshot = await ghostCollection.where('accountId', '==', accountId).limit(1).get();
      if (!snapshot.empty) existingDoc = snapshot.docs[0];
    }
    if (!existingDoc && friendCode) {
      const snapshot = await ghostCollection.where('friendCode', '==', friendCode).limit(1).get();
      if (!snapshot.empty) existingDoc = snapshot.docs[0];
    }

    if (existingDoc) {
      // 全域記錄已存在
      const data = existingDoc.data();
      const subscribers = data.subscribers || [];

      // 檢查此用戶是否已訂閱
      if (subscribers.includes(searcherId)) {
        return res.json({ status: 'exists', message: '此玩家已在你的協尋名單中' });
      }

      // 將此用戶加入 subscribers，並增加 searchCount
      await existingDoc.ref.update({
        subscribers: [...subscribers, searcherId],
        searchCount: (data.searchCount || 1) + 1,
        // 如果有更完整的暱稱，更新它
        targetName: targetName.trim() || data.targetName,
        updatedAt: new Date().toISOString()
      });

      res.json({
        status: 'success',
        message: '已加入協尋名單 (全域記錄已存在)',
        ghostId: existingDoc.id,
        searchCount: (data.searchCount || 1) + 1
      });
    } else {
      // 建立新的全域記錄
      const docRef = await ghostCollection.add({
        targetName: targetName.trim(),
        friendCode: friendCode || null,
        accountId: accountId || null,
        subscribers: [searcherId], // 訂閱者陣列
        searchCount: 1,            // 全域查詢計數
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });

      res.json({
        status: 'success',
        message: '已加入協尋名單 (建立新記錄)',
        ghostId: docRef.id,
        searchCount: 1
      });
    }
  } catch (error) {
    console.error('Ghost add error:', error);
    res.status(500).json({ status: 'error', message: '儲存失敗' });
  }
});

// GET /api/ghost/suggest - 合併建議 (註冊用戶 + 幽靈記錄)
router.get('/ghost/suggest', async (req, res) => {
  try {
    const { q, currentUserId } = req.query;
    if (!q || q.length < 2) {
      return res.json({ status: 'success', suggestions: [] });
    }

    const queryLower = q.toLowerCase();
    const suggestions = [];

    // 平行查詢：註冊用戶 和 幽靈記錄
    const [usersSnapshot, ghostsSnapshot] = await Promise.all([
      db.collection('users').limit(50).get(),
      db.collection('ghost_invites').limit(100).get()
    ]);

    // 1. 搜尋註冊用戶
    usersSnapshot.forEach(doc => {
      const u = doc.data();
      const gameName = (u.gameName || '').toLowerCase();
      const displayName = (u.displayName || '').toLowerCase();
      const accountId = (u.accountId || '').toLowerCase();
      const friendCode = (u.friendCode || '').toLowerCase();

      if (gameName.includes(queryLower) ||
          displayName.includes(queryLower) ||
          accountId.includes(queryLower) ||
          friendCode.includes(queryLower)) {

        suggestions.push({
          type: 'user', // 標記為註冊用戶
          userId: u.userId,
          targetName: u.gameName || u.displayName || '玩家',
          friendCode: u.friendCode || '',
          accountId: u.accountId || '',
          avatarUrl: u.avatarUrl || null,
          playStyle: u.playStyle || 'casual'
        });
      }
    });

    // 2. 搜尋幽靈記錄 (去重)
    const ghostMap = new Map();
    ghostsSnapshot.forEach(doc => {
      const g = doc.data();
      const targetName = (g.targetName || '').toLowerCase();
      const friendCode = (g.friendCode || '').toLowerCase();
      const accountId = (g.accountId || '').toLowerCase();

      if (targetName.includes(queryLower) ||
          friendCode.includes(queryLower) ||
          accountId.includes(queryLower)) {

        const key = g.accountId || g.friendCode || g.targetName;
        if (!ghostMap.has(key)) {
          // 檢查此用戶是否已訂閱此幽靈
          const subscribers = g.subscribers || [];
          const isSubscribed = currentUserId ? subscribers.includes(currentUserId) : false;

          ghostMap.set(key, {
            type: 'ghost', // 標記為幽靈記錄
            ghostId: doc.id,
            targetName: g.targetName || '未知玩家',
            friendCode: g.friendCode || '',
            accountId: g.accountId || '',
            searchCount: g.searchCount || 1,
            isSubscribed: isSubscribed // 是否已在我的協尋清單
          });
        }
      }
    });

    // 合併幽靈建議 (排除已經是註冊用戶的)
    const userAccountIds = new Set(suggestions.filter(s => s.type === 'user').map(s => s.accountId));
    ghostMap.forEach((ghost) => {
      // 如果此幽靈的 accountId 已經是註冊用戶，跳過
      if (ghost.accountId && userAccountIds.has(ghost.accountId)) return;
      suggestions.push(ghost);
    });

    // 排序：註冊用戶優先，然後是幽靈
    suggestions.sort((a, b) => {
      if (a.type === 'user' && b.type === 'ghost') return -1;
      if (a.type === 'ghost' && b.type === 'user') return 1;
      return 0;
    });

    res.json({ status: 'success', suggestions: suggestions.slice(0, 15) });
  } catch (error) {
    console.error('Ghost suggest error:', error);
    res.json({ status: 'success', suggestions: [] });
  }
});

// GET /api/ghost/count - 取得某 ID 的全域協尋次數
router.get('/ghost/count', async (req, res) => {
  try {
    const { friendCode, accountId } = req.query;

    if (!friendCode && !accountId) {
      return res.json({ status: 'success', count: 0 });
    }

    let count = 0;

    // 查詢符合 friendCode 的數量
    if (friendCode) {
      const fcSnapshot = await db.collection('ghost_invites')
        .where('friendCode', '==', friendCode)
        .get();
      count += fcSnapshot.size;
    }

    // 查詢符合 accountId 的數量 (避免重複計算)
    if (accountId) {
      const aiSnapshot = await db.collection('ghost_invites')
        .where('accountId', '==', accountId)
        .get();
      // 如果同時有 friendCode，需要去重
      if (friendCode) {
        aiSnapshot.forEach(doc => {
          if (doc.data().friendCode !== friendCode) {
            count++;
          }
        });
      } else {
        count += aiSnapshot.size;
      }
    }

    res.json({ status: 'success', count });
  } catch (error) {
    console.error('Ghost count error:', error);
    res.json({ status: 'success', count: 0 });
  }
});

// DELETE /api/friend/ghost/:ghostId - 軟刪除 (從 subscribers 移除，保留全域記錄)
router.delete('/friend/ghost/:ghostId', async (req, res) => {
  try {
    const { ghostId } = req.params;
    const { searcherId } = req.body;

    if (!searcherId) {
      return res.status(400).json({ status: 'error', message: '缺少用戶 ID' });
    }

    const docRef = db.collection('ghost_invites').doc(ghostId);
    const doc = await docRef.get();

    if (!doc.exists) {
      return res.status(404).json({ status: 'error', message: '紀錄不存在' });
    }

    const data = doc.data();
    const subscribers = data.subscribers || [];

    // 檢查用戶是否在 subscribers 中
    if (!subscribers.includes(searcherId)) {
      return res.status(403).json({ status: 'error', message: '您未訂閱此協尋記錄' });
    }

    // 軟刪除：從 subscribers 移除此用戶，但保留記錄和 searchCount
    const newSubscribers = subscribers.filter(id => id !== searcherId);

    await docRef.update({
      subscribers: newSubscribers,
      updatedAt: new Date().toISOString()
      // 注意：不減少 searchCount，保留歷史興趣記錄
    });

    res.json({
      status: 'success',
      message: '已從你的協尋清單移除 (全域記錄保留)',
      remainingSubscribers: newSubscribers.length
    });
  } catch (error) {
    console.error('Ghost delete error:', error);
    res.status(500).json({ status: 'error', message: '刪除失敗' });
  }
});

// --- Battle / War Room Routes ---

// POST /api/battle/create - 建立新戰場 (目前僅實作 Casual Mode)
router.post('/battle/create', async (req, res) => {
  try {
    const { hostId, mode, remainingTime, currentIngameCount } = req.body;

    // 1. 基本驗證
    if (!hostId) {
      return res.status(400).json({ status: 'error', message: '缺少 Host ID' });
    }
    if (!remainingTime || isNaN(remainingTime)) {
      return res.status(400).json({ status: 'error', message: '時間格式錯誤' });
    }

    // 2. 確認主揪是否為註冊用戶
    const userDoc = await getUser(hostId); // 使用你在 userModel 寫好的 helper
    if (!userDoc) {
      return res.status(403).json({ status: 'error', message: '請先註冊個人檔案' });
    }

    // 3. 計算過期時間
    const now = new Date();
    const expiresAt = new Date(now.getTime() + remainingTime * 60000); // 分鐘轉毫秒

    // 4. 計算所需空位 (防呆：如果輸入 5 人，則需求為 0，這房間應該無效，但這裡先允許並設為 0)
    let maxSlots = 5;
    let requiredSlots = maxSlots - (parseInt(currentIngameCount) || 1);
    if (requiredSlots < 0) requiredSlots = 0;

    // 5. 建立資料物件
    const newBattle = {
      hostId: hostId,
      hostName: userDoc.displayName || userDoc.gameName || '未知主揪',
      hostAvatar: userDoc.avatarUrl || '',
      mode: mode || 'casual', // casual, power, postcard
      status: 'recruiting',   // recruiting, locked, finished
      createdAt: now.toISOString(),
      expiresAt: expiresAt.toISOString(),
      remainingTimeInitial: parseInt(remainingTime), // 紀錄初始輸入的時間供參考
      currentIngameCount: parseInt(currentIngameCount) || 1,
      maxSlots: maxSlots,
      requiredSlots: requiredSlots,
      participants: [hostId], // 主揪預設加入
      // 以下為 Power/Postcard 預留欄位，Casual 模式下可為空
      mushroomType: null,
      mushroomSize: null,
      targetScore: null,
      locationTitle: null
    };

    // 6. 寫入 Firestore
    const docRef = await db.collection('battles').add(newBattle);

    res.json({
      status: 'success',
      message: '開局成功',
      battleId: docRef.id
    });

  } catch (error) {
    console.error('Create battle error:', error);
    res.status(500).json({ status: 'error', message: '伺服器錯誤: ' + error.message });
  }
});

module.exports = router;