/**
 * 資料庫填充腳本 - 建立測試用假帳號
 * 執行方式: node utils/seedUsers.js
 */

require('dotenv').config();
const admin = require('firebase-admin');
const path = require('path');

// 初始化 Firebase
const serviceAccount = require(path.join(__dirname, '..', 'serviceAccountKey.json'));

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const db = admin.firestore();
const { FieldValue } = admin.firestore;

// 我的 User ID (從環境變數讀取)
const MY_USER_ID = process.env.MY_USER_ID;

if (!MY_USER_ID) {
  console.error('❌ 錯誤: 請在 .env 檔案中設定 MY_USER_ID');
  console.log('範例: MY_USER_ID=Uxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx');
  process.exit(1);
}

// 測試用戶資料
const testUsers = [
  {
    id: 'dummy_user_a',
    data: {
      userId: 'dummy_user_a',
      displayName: '用戶A',
      gameName: '佛系小花',
      playStyle: 'casual',
      mushroom_tickets: 2,
      socialScore: 102,
      avatarUrl: 'https://placehold.co/200x200/E3F2FD/1565C0?text=A',
      friendCode: '111111111111',
      accountId: 'UserA_Test',
      friendList: [],
      role: 'member',
      createdAt: FieldValue.serverTimestamp(),
    },
    isFriend: true, // 要加為我的好友
  },
  {
    id: 'dummy_user_b',
    data: {
      userId: 'dummy_user_b',
      displayName: '用戶B',
      gameName: '高分獵人',
      playStyle: 'score',
      mushroom_tickets: 3,
      socialScore: 120,
      avatarUrl: 'https://placehold.co/200x200/FFEBEE/C62828?text=B',
      friendCode: '222222222222',
      accountId: 'UserB_Test',
      friendList: [],
      role: 'member',
      createdAt: FieldValue.serverTimestamp(),
    },
    isFriend: false, // 不加為好友，用於測試搜尋
  },
  {
    id: 'dummy_user_c',
    data: {
      userId: 'dummy_user_c',
      displayName: '用戶C',
      gameName: '明信片控',
      playStyle: 'postcard',
      mushroom_tickets: 5,
      socialScore: 99,
      avatarUrl: 'https://placehold.co/200x200/FFFDE7/F57F17?text=C',
      friendCode: '333333333333',
      accountId: 'UserC_Test',
      friendList: [],
      role: 'member',
      createdAt: FieldValue.serverTimestamp(),
    },
    isFriend: true, // 要加為我的好友
  },
];

async function seed() {
  console.log('🌱 開始填充測試資料...\n');
  console.log(`📍 我的 User ID: ${MY_USER_ID}\n`);

  const usersCollection = db.collection('users');
  const friendIds = [];

  // 1. 建立/更新測試用戶
  for (const user of testUsers) {
    console.log(`👤 建立用戶: ${user.data.displayName} (${user.id})`);

    // 如果是好友，先把我加到他的 friendList
    if (user.isFriend) {
      user.data.friendList = [MY_USER_ID];
      friendIds.push(user.id);
    }

    await usersCollection.doc(user.id).set(user.data, { merge: true });
    console.log(`   ✅ ${user.data.gameName} - ${user.data.playStyle} - 蘑菇次數: ${user.data.mushroom_tickets}`);

    if (user.isFriend) {
      console.log(`   🤝 已設為雙向好友`);
    } else {
      console.log(`   ⏸️  保持為非好友 (用於搜尋測試)`);
    }
    console.log('');
  }

  // 2. 更新我的 friendList
  console.log(`📝 更新我的好友列表...`);
  const myUserRef = usersCollection.doc(MY_USER_ID);
  const myUserDoc = await myUserRef.get();

  if (myUserDoc.exists) {
    // 合併現有好友列表
    await myUserRef.update({
      friendList: FieldValue.arrayUnion(...friendIds),
      updatedAt: FieldValue.serverTimestamp(),
    });
    console.log(`   ✅ 已將 ${friendIds.length} 位測試用戶加入我的好友列表`);
  } else {
    // 如果我的用戶資料不存在，建立一個
    await myUserRef.set({
      userId: MY_USER_ID,
      displayName: '',
      friendList: friendIds,
      mushroom_tickets: 3,
      role: 'member',
      createdAt: FieldValue.serverTimestamp(),
    });
    console.log(`   ✅ 已建立我的用戶資料並加入好友`);
  }

  console.log('\n✨ 資料填充完成！\n');
  console.log('📋 測試資料摘要:');
  console.log('─'.repeat(40));
  console.log(`   好友: 用戶A (casual), 用戶C (postcard)`);
  console.log(`   非好友: 用戶B (score) - 可用 "222222222222" 或 "UserB_Test" 搜尋`);
  console.log('─'.repeat(40));

  process.exit(0);
}

seed().catch((error) => {
  console.error('❌ 發生錯誤:', error);
  process.exit(1);
});
