const express = require('express');
const router = express.Router();
const {db} = require('../config/firebase'); 

// ==========================================
// 1. 個人資料相關 (對應 profile.ejs)
// ==========================================

// GET: 載入個人資料
router.get('/user/profile/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    const doc = await db.collection('users').doc(userId).get();
    
    if (doc.exists) {
      let userData = doc.data();
      
      // 取得今天的台北日期字串
      const todayStr = new Date().toLocaleDateString('zh-TW', { timeZone: 'Asia/Taipei' });

      // 👉 核心懶漢檢查：有開啟自動更新 (預設為 true)，且資料庫日期不是今天
      if (userData.autoRefresh !== false && userData.lastRefreshDate !== todayStr) {
        console.log(`🔄 [系統] 觸發午夜刷新: 玩家 ${userId} 的次數已重置為 3`); 
        
        userData.ticketCount = 3;             // 攔截並修改要傳給前端的資料
        userData.lastRefreshDate = todayStr;  // 更新日期

        // 同步寫回 Firebase，確保資料庫狀態一致
        await db.collection('users').doc(userId).set({
          ticketCount: 3,
          lastRefreshDate: todayStr
        }, { merge: true });
      }

      res.json({ status: 'success', user: doc.data() });

    } else {
      res.json({ status: 'not_found', user: null });
    }
  } catch (error) {
    console.error('Load profile error:', error);
    res.status(500).json({ status: 'error', message: error.message });
  }
});

// POST: 儲存或更新個人資料
router.post('/user/profile', async (req, res) => {
  try {
    const { userId, displayName, avatarUrl, gameName, accountId } = req.body;
    
    // 使用 set 搭配 merge: true，確保只更新有傳入的欄位，不會洗掉原有資料
    await db.collection('users').doc(userId).set({
      userId,
      displayName,
      avatarUrl,
      gameName,
      accountId,
      updatedAt: new Date()
    }, { merge: true });

    res.json({ status: 'success', message: '資料更新成功' });
  } catch (error) {
    console.error('Save profile error:', error);
    res.status(500).json({ status: 'error', message: error.message });
  }
});



// POST: 處理圖片上傳 (MVP 暫存版)
// profile.ejs 有呼叫 /api/upload，這裡提供一個基礎回應避免前端報錯 404
router.post('/upload', async (req, res) => {
  try {
    // 實務上這裡需要 multer 中介軟體來解析 FormData 並上傳至雲端空間 (如 Firebase Storage)
    // 為了讓 MVP 流程能跑通，這裡暫時回傳一個預設的圖片網址
    res.json({ status: 'success', url: 'https://via.placeholder.com/150' });
  } catch (error) {
    res.status(500).json({ status: 'error', message: '上傳失敗' });
  }
});

// POST: 獨立更新打菇次數 (自動儲存用)
router.post('/user/ticket', async (req, res) => {
  try {
    const { userId, ticketCount, autoRefresh } = req.body;
    
    // 檢查參數是否都有正確傳入
    if (!userId || typeof ticketCount !== 'number') {
      return res.status(400).json({ status: 'error', message: '參數錯誤或缺少' });
    }
    // 取得今天的台北日期字串，例如 "2026/02/26"
    const todayStr = new Date().toLocaleDateString('zh-TW', { timeZone: 'Asia/Taipei' });


    // 這裡繼續使用 set 搭配 merge: true
    // 這樣即使這是一個全新註冊、還沒按過任何儲存按鈕的帳號，也不會因為找不到文件而報錯
    await db.collection('users').doc(userId).set({
      ticketCount: ticketCount,
      autoRefresh: autoRefresh !== undefined ? autoRefresh : true,
      updatedAt: new Date()
    }, { merge: true });

    res.json({ status: 'success' });
  } catch (error) {
    console.error('Update ticket error:', error);
    res.status(500).json({ status: 'error', message: error.message });
  }
});

// ==========================================
// 2. 好友系統相關 (對應 friends.ejs)
// ==========================================

// GET: 獲取真實好友列表
router.get('/friend/list/:userId', async (req, res) => {
  try {
    const { userId } = req.params;
    
    // 假設好友關係儲存在 users/{userId}/friends 集合中
    const friendsSnap = await db.collection('users').doc(userId).collection('friends').get();
    const friendsList = [];
    
    // 根據好友清單中的 ID，去 users 集合抓取對應的詳細資料
    for (const doc of friendsSnap.docs) {
      const friendId = doc.id;
      const userSnap = await db.collection('users').doc(friendId).get();
      
      if (userSnap.exists) {
        const userData = userSnap.data();
        // MVP 3: 確保有 ticketCount 屬性，預設為 3
        userData.ticketCount = userData.ticketCount !== undefined ? userData.ticketCount : 3;
        friendsList.push(userData);
      }
    }

    res.json({ status: 'success', friends: friendsList });
  } catch (error) {
    console.error('Load friends error:', error);
    res.status(500).json({ status: 'error', message: error.message });
  }
});

// GET: 搜尋單一玩家 (用於「查詢/加入」按鈕)
router.get('/friend/search', async (req, res) => {
  try {
    const { query } = req.query;
    if (!query) return res.json({ status: 'error', message: '缺少查詢條件' });

    // 同時檢查 accountId 與 gameName (完全比對)
    const byIdSnap = await db.collection('users').where('accountId', '==', query).get();
    const byNameSnap = await db.collection('users').where('gameName', '==', query).get();

    let foundUser = null;
    if (!byIdSnap.empty) {
      foundUser = byIdSnap.docs[0].data();
    } else if (!byNameSnap.empty) {
      foundUser = byNameSnap.docs[0].data();
    }

    if (foundUser) {
      res.json({ status: 'found', user: foundUser });
    } else {
      res.json({ status: 'not_found' });
    }
  } catch (error) {
    console.error('Search friend error:', error);
    res.status(500).json({ status: 'error', message: error.message });
  }
});

// POST: 新增真實好友
router.post('/friend/add', async (req, res) => {
  try {
    const { currentUserId, targetUserId } = req.body;
    if (!currentUserId || !targetUserId) throw new Error('缺少使用者 ID');

    // 實作雙向加入：在雙方的 friends 集合中互相建立文件
    const now = new Date();
    await db.collection('users').doc(currentUserId).collection('friends').doc(targetUserId).set({
      addedAt: now
    });
    await db.collection('users').doc(targetUserId).collection('friends').doc(currentUserId).set({
      addedAt: now
    });

    res.json({ status: 'success', message: '已成功加入好友！' });
  } catch (error) {
    console.error('Add friend error:', error);
    res.status(500).json({ status: 'error', message: error.message });
  }
});

// ==========================================
// 3. 搜尋建議相關 (對應 friends.ejs 的 Autocomplete)
// ==========================================

// GET: 搜尋建議 (僅搜尋已註冊的真實用戶)
router.get('/ghost/suggest', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.length < 1) return res.json({ status: 'success', suggestions: [] });

    // 透過 accountId進行前綴搜尋
    const usersById = db.collection('users')
      .where('accountId', '>=', q)
      .where('accountId', '<=', q + '\uf8ff')
      .limit(5)
      .get();
      
    const usersByGameName = db.collection('users')
      .where('gameName', '>=', q)
      .where('gameName', '<=', q + '\uf8ff')
      .limit(5)
      .get();

    const [uIdSnap, uGameNameSnap] = await Promise.all([
      usersById, usersByGameName
    ]);

    const suggestionsMap = new Map();

    const addItems = (snapshot) => {
      snapshot.forEach(doc => {
        const data = doc.data();
        const key = data.accountId;
        
        if (key && !suggestionsMap.has(key)) {
          suggestionsMap.set(key, {
            accountId: data.accountId,
            targetName: data.gameName || '未設定遊戲暱稱'
          });
        }
      });
    };

    addItems(uIdSnap);
    addItems(uGameNameSnap);

    const suggestions = Array.from(suggestionsMap.values());
    res.json({ status: 'success', suggestions });

  } catch (error) {
    console.error('Suggest error:', error);
    res.status(500).json({ status: 'error', suggestions: [] });
  }
});

// ====== 檔案最底部：匯出 router ======
module.exports = router;