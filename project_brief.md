# 專案名稱：集合啦！蘑菇皮友會 (Pikmin Bloom Match Bot)

## 1. 專案目標
開發一個 LINE Bot 結合 LIFF (Web View)，解決 Pikmin Bloom 玩家「找人打蘑菇」與「次數浪費」的問題。

## 2. 開發階段 (Phase 1)
目前處於「專案初始化」與「連線測試」階段。
**當前目標：**
1. 建立完整的專案目錄結構。
2. 完成 Git 初始化並上傳至 GitHub。
3. 實作一個最簡單的 **Line Echo Bot (鸚鵡機器人)**，確認 Webhook 有通。

## 3. 技術堆疊 (Tech Stack)
- **Runtime:** Node.js (Express.js)
- **Database:** Firebase Firestore (預計使用，本階段先安裝 SDK 即可)
- **Frontend:** HTML/CSS/JS (LIFF 頁面，本階段先留空目錄)
- **Version Control:** Git + GitHub

## 4. 預期檔案結構
- `server.js` (或 `index.js`): 主程式入口
- `routes/linebot.js`: 處理 Webhook
- `public/`: 靜態網頁 (LIFF 用)
- `.gitignore`: 必須包含 node_modules, .env, .DS_Store