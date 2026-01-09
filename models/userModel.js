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

module.exports = {
  ensureUser,
  getUser,
};
