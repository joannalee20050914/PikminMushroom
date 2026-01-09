const multer = require('multer');
const path = require('path');

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, './public/uploads/');
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    const filename = Date.now() + ext;
    cb(null, filename);
  },
});

const upload = multer({ storage });

/**
 * 產生圖片的公開網址
 * @param {string} filename - 檔案名稱
 * @returns {string} 完整的圖片網址
 */
function getImageUrl(filename) {
  return `${process.env.BASE_URL}/uploads/${filename}`;
}

module.exports = {
  upload,
  getImageUrl,
};
