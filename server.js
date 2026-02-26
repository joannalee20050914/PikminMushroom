console.log('>>> 正在啟動新版 EJS 伺服器... <<<');
require('dotenv').config();
const express = require('express');
const path = require('path');
const linebotRouter = require('./routes/linebot');
const apiRouter = require('./routes/api');

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true}));

const PORT = process.env.PORT || 3000;

// 1. 設定 View Engine 為 EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// 2. Serve static files (CSS, Images, JS)
// 放在這裡讓 public 資料夾內的檔案 (如 /css/style.css) 可以被讀取
app.use(express.static(path.join(__dirname, 'public')));

// 3. 頁面路由 (Page Routes)
// 這裡將 URL 對應到你的 .ejs 檔案

// 首頁 -> 個人檔案 (profile.ejs)
app.get('/', (req, res) => {
  // page 參數是用來控制底部導航列哪個按鈕亮起 (active)
  res.render('profile', { page: 'profile' });
});

// 好友列表 (friends.ejs)
app.get('/friends', (req, res) => {
  res.render('friends', { page: 'friends' });
});

// 邀請方/主揪介面 (invite.ejs) - 未來功能
app.get('/invite', (req, res) => {
  res.render('invite', { page: 'invite' });
});

// 加入方/打手介面 (battle.ejs) - 未來功能
app.get('/battle', (req, res) => {
  // 假設這頁對應導航列的 'battle' 按鈕
  res.render('battle', { page: 'battle' });
});

// 4. 功能路由 (API & Webhook)
app.use('/linebot', linebotRouter);
app.use('/api', apiRouter);

app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
});