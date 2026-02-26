// GET /api/ghost/suggest - 搜尋建議 (升級版：混合搜尋 真實用戶 + 幽靈紀錄)
router.get('/ghost/suggest', async (req, res) => {
  try {
    const { q } = req.query;
    if (!q || q.length < 1) return res.json({ status: 'success', suggestions: [] });

    // 為了符合 Firestore 查詢限制，我們主要搜尋 AccountID 與 暱稱
    
    // --- 1. 搜尋「已註冊用戶 (users)」 ---
    const usersById = db.collection('users')
      .where('accountId', '>=', q)
      .where('accountId', '<=', q + '\uf8ff')
      .limit(3)
      .get();
      
    // 注意：Firestore 不支援同時對不同欄位做 Range Filter，這裡簡化為只搜 ID 與 顯示名稱
    // 如果要搜 friendCode，建議另外發一個 query
    const usersByName = db.collection('users')
      .where('displayName', '>=', q)
      .where('displayName', '<=', q + '\uf8ff')
      .limit(3)
      .get();

    // --- 2. 搜尋「幽靈紀錄 (ghost_invites)」 ---
    const ghostsById = db.collection('ghost_invites')
      .where('accountId', '>=', q)
      .where('accountId', '<=', q + '\uf8ff')
      .limit(5)
      .get();

    const ghostsByName = db.collection('ghost_invites')
      .where('targetName', '>=', q)
      .where('targetName', '<=', q + '\uf8ff')
      .limit(5)
      .get();

    // 平行執行所有查詢
    const [uIdSnap, uNameSnap, gIdSnap, gNameSnap] = await Promise.all([
      usersById, usersByName, ghostsById, ghostsByName
    ]);

    const suggestionsMap = new Map();

    // Helper: 處理資料並加入 Map (去重)
    const addItems = (snapshot, type) => {
      snapshot.forEach(doc => {
        const data = doc.data();
        // 優先使用 accountId 作為 Key，沒有則用 friendCode
        const key = data.accountId || data.friendCode;
        
        // 過濾掉沒有 ID 的資料 (無法加入)
        if (key && !suggestionsMap.has(key)) {
          suggestionsMap.set(key, {
            accountId: data.accountId,
            friendCode: data.friendCode,
            // 真實用戶用 displayName / gameName，幽靈用 targetName
            targetName: type === 'user' ? (data.displayName || data.gameName) : (data.targetName),
            type: type // 標記是 'user' 還是 'ghost'，前端 CSS 會用到 (.tag-user / .tag-ghost)
          });
        }
      });
    };

    // 先加入真實用戶 (優先顯示)
    addItems(uIdSnap, 'user');
    addItems(uNameSnap, 'user');
    
    // 再加入幽靈紀錄
    addItems(gIdSnap, 'ghost');
    addItems(gNameSnap, 'ghost');

    const suggestions = Array.from(suggestionsMap.values());
    res.json({ status: 'success', suggestions });

  } catch (error) {
    console.error('Suggest error:', error);
    res.status(500).json({ status: 'error', suggestions: [] });
  }
});