// 引入你現有的 Firebase 設定檔
const {db} = require('./config/firebase'); 

// 準備我們的假人清單 (包含你可能有興趣的動漫元素來當作好記的測試目標)
const fakeUsers = [
  {
    userId: 'test_user_001',
    displayName: '小孤獨',
    gameName: 'Bocchi',
    accountId: 'bocchiRock',
    avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=Bocchi', // 用隨機機器人頭像代替
    ticketCount: 3
  },
  {
    userId: 'test_user_002',
    displayName: '磷葉石',
    gameName: 'Phos',
    accountId: 'gem5566',
    avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=Phos',
    ticketCount: 1
  },
  {
    userId: 'test_user_003',
    displayName: '電次',
    gameName: 'Denji',
    accountId: 'chainsaw88',
    avatarUrl: 'https://api.dicebear.com/7.x/bottts/svg?seed=Denji',
    ticketCount: 0
  },
  {
    userId: 'test_user_004',
    displayName: '路人玩家',
    gameName: 'Player123',
    accountId: 'mario99',
    avatarUrl: '',
    ticketCount: 3
  }
];

async function seedDatabase() {
  console.log('⏳ 開始寫入假資料...');
  try {
    // 遍歷陣列，一筆一筆寫入 Firestore
    for (const user of fakeUsers) {
      // 故意也將這些假人互相加為好友，方便測試好友列表
      await db.collection('users').doc(user.userId).set(user);
      console.log(`✅ 已建立玩家: ${user.gameName} (ID: ${user.accountId})`);
    }
    
    console.log('🎉 假資料建立完成！可以開始測試了。');
    process.exit(0); // 執行完畢後自動結束程式
  } catch (error) {
    console.error('❌ 建立失敗:', error);
    process.exit(1);
  }
}

// 執行函式
seedDatabase();