const { db } = require('../config/firebase');
const { FieldValue } = require('firebase-admin/firestore');

const usersCollection = db.collection('users');

/**
 * 確保使用者已註冊，若不存在則建立新文件
 * @param {string} userId - LINE User ID
 * @returns {Promise<{isNew: boolean, user: object}>}
 */
async function ensureUser(userId) {
  const userRef = usersCollection.doc(userId);
  const userDoc = await userRef.get();

  if (!userDoc.exists) {
    const newUser = {
      userId: userId,
      displayName: '',
      avatarUrl: '',
      friendCode: '',      // 12碼數字好友代碼
      accountId: '',       // 英數混合帳號ID
      gameName: '',
      playStyle: '',
      friendList: [],
      mushroom_tickets: 3,
      role: 'member',
      createdAt: FieldValue.serverTimestamp(),
    };

    await userRef.set(newUser);

    return { isNew: true, user: newUser };
  }

  return { isNew: false, user: userDoc.data() };
}

/**
 * 取得使用者資料
 * @param {string} userId - LINE User ID
 * @returns {Promise<object|null>}
 */
async function getUser(userId) {
  const userDoc = await usersCollection.doc(userId).get();
  return userDoc.exists ? userDoc.data() : null;
}

/**
 * 更新使用者資料
 * @param {string} userId - LINE User ID
 * @param {object} data - 要更新的資料
 * @returns {Promise<void>}
 */
async function updateUser(userId, data) {
  const userRef = usersCollection.doc(userId);
  await userRef.update({
    ...data,
    updatedAt: FieldValue.serverTimestamp(),
  });
}

/**
 * 透過 friendCode 或 accountId 搜尋使用者
 * @param {string} query - 搜尋字串
 * @returns {Promise<object|null>}
 */
async function findUserByQuery(query) {
  // 先搜尋 friendCode
  let snapshot = await usersCollection
    .where('friendCode', '==', query)
    .limit(1)
    .get();

  if (!snapshot.empty) {
    return { user: snapshot.docs[0].data(), matchedField: 'friendCode' };
  }

  // 再搜尋 accountId
  snapshot = await usersCollection
    .where('accountId', '==', query)
    .limit(1)
    .get();

  if (!snapshot.empty) {
    return { user: snapshot.docs[0].data(), matchedField: 'accountId' };
  }

  return null;
}

/**
 * 新增好友到 friendList
 * @param {string} userId - 當前用戶 ID
 * @param {string} friendUserId - 要加入的好友 ID
 * @returns {Promise<{success: boolean, message: string}>}
 */
async function addFriend(userId, friendUserId) {
  const userRef = usersCollection.doc(userId);
  const userDoc = await userRef.get();

  if (!userDoc.exists) {
    return { success: false, message: '用戶不存在' };
  }

  const userData = userDoc.data();
  const friendList = userData.friendList || [];

  if (friendList.includes(friendUserId)) {
    return { success: false, message: '已經是好友了' };
  }

  if (userId === friendUserId) {
    return { success: false, message: '不能加自己為好友' };
  }

  await userRef.update({
    friendList: FieldValue.arrayUnion(friendUserId),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return { success: true, message: '好友新增成功' };
}

/**
 * 取得好友列表詳細資料
 * @param {string} userId - 用戶 ID
 * @returns {Promise<Array>}
 */
async function getFriendsList(userId) {
  const user = await getUser(userId);
  if (!user || !user.friendList || user.friendList.length === 0) {
    return [];
  }

  const friends = [];
  for (const friendId of user.friendList) {
    const friendData = await getUser(friendId);
    if (friendData) {
      friends.push({
        userId: friendData.userId,
        displayName: friendData.displayName,
        gameName: friendData.gameName,
        avatarUrl: friendData.avatarUrl,
        playStyle: friendData.playStyle,
        accountId: friendData.accountId,
        friendCode: friendData.friendCode,
        mushroom_tickets: friendData.mushroom_tickets || 0,
      });
    }
  }

  return friends;
}

/**
 * 儲存幽靈邀請 (對方尚未註冊)
 * @param {string} inviterId - 邀請者 ID
 * @param {string} query - 搜尋的代碼
 * @param {string} queryType - 'friendCode' 或 'accountId'
 */
async function saveGhostInvite(inviterId, query, queryType) {
  const ghostRef = db.collection('ghost_invites').doc();
  await ghostRef.set({
    inviterId,
    query,
    queryType,
    status: 'pending',
    createdAt: FieldValue.serverTimestamp(),
  });
  return ghostRef.id;
}

module.exports = {
  ensureUser,
  getUser,
  updateUser,
  findUserByQuery,
  addFriend,
  getFriendsList,
  saveGhostInvite,
};
