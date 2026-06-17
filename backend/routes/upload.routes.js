const express = require('express');
const router = express.Router();
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { authenticate, authorize } = require('../middleware/auth.middleware');
const { pool } = require('../config/db');
const { cloudinary, isConfigured: cloudinaryReady } = require('../config/cloudinary');

const FOLDERS = {
  avatars:     'foodash/avatars',
  restaurants: 'foodash/restaurants',
  menu:        'foodash/menu',
  covers:      'foodash/covers',
};

const ALLOWED_TYPES = /jpeg|jpg|png|webp/;
const MAX_SIZE = parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024;

const fileFilter = (req, file, cb) => {
  const extOk  = ALLOWED_TYPES.test(path.extname(file.originalname).toLowerCase());
  const mimeOk = ALLOWED_TYPES.test(file.mimetype);
  if (extOk && mimeOk) cb(null, true);
  else cb(new Error('Only images (JPEG, PNG, WebP) are allowed'));
};

const makeCloudinaryStorage = () => {
  const { CloudinaryStorage } = require('multer-storage-cloudinary');
  return new CloudinaryStorage({
    cloudinary,
    params: async (req) => {
      const type = req.params.type || 'misc';
      const transformations = {
        avatars:     [{ width: 200,  height: 200,  crop: 'fill', gravity: 'face', quality: 'auto' }],
        restaurants: [{ width: 800,  height: 400,  crop: 'fill', quality: 'auto:good' }],
        covers:      [{ width: 1200, height: 500,  crop: 'fill', quality: 'auto:good' }],
        menu:        [{ width: 600,  height: 600,  crop: 'fill', quality: 'auto:good' }],
      };
      return {
        folder:          FOLDERS[type] || 'foodash/misc',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
        transformation:  transformations[type] || [{ quality: 'auto' }],
        public_id:       `${Date.now()}-${Math.round(Math.random() * 1e9)}`,
      };
    },
  });
};

const makeLocalStorage = () => {
  Object.keys(FOLDERS).forEach((key) => {
    const dir = `uploads/${key}`;
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });
  return multer.diskStorage({
    destination: (req, file, cb) => {
      const type = req.params.type || 'misc';
      const dir = `uploads/${type}`;
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename: (req, file, cb) => {
      const unique = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
      cb(null, `${unique}${path.extname(file.originalname).toLowerCase()}`);
    },
  });
};

const storage = cloudinaryReady ? makeCloudinaryStorage() : makeLocalStorage();
const upload  = multer({ storage, fileFilter, limits: { fileSize: MAX_SIZE } });

function getFileUrl(req, file) {
  if (cloudinaryReady) return file.path;
  const type = req.params?.type || 'misc';
  return `/uploads/${type}/${file.filename}`;
}

async function deleteOldCloudinaryImage(url) {
  if (!cloudinaryReady || !url || !url.includes('cloudinary')) return;
  try {
    const parts   = url.split('/');
    const fname   = parts[parts.length - 1].split('.')[0];
    const folder  = parts.slice(-3, -1).join('/');
    await cloudinary.uploader.destroy(`${folder}/${fname}`);
  } catch (err) {
    console.error('Cloudinary delete error:', err.message);
  }
}

// POST /api/upload/avatars
router.post('/avatars', authenticate, upload.single('file'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No file provided' });
    const url = getFileUrl(req, req.file);
    const { rows } = await pool.query('SELECT avatar_url FROM users WHERE id = $1', [req.user.id]);
    await deleteOldCloudinaryImage(rows[0]?.avatar_url);
    await pool.query('UPDATE users SET avatar_url = $1 WHERE id = $2', [url, req.user.id]);
    res.json({ success: true, data: { url } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message || 'Upload failed' });
  }
});

// POST /api/upload/menu  — returns URL only, caller saves to menu_item
router.post('/menu', authenticate, authorize('restaurant_owner', 'admin'), upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No file provided' });
  res.json({ success: true, data: { url: getFileUrl(req, req.file) } });
});

// POST /api/upload/restaurants  — logo
router.post('/restaurants', authenticate, authorize('restaurant_owner', 'admin'), upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No file provided' });
  res.json({ success: true, data: { url: getFileUrl(req, req.file) } });
});

// POST /api/upload/covers  — banner/cover photo
router.post('/covers', authenticate, authorize('restaurant_owner', 'admin'), upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ success: false, message: 'No file provided' });
  res.json({ success: true, data: { url: getFileUrl(req, req.file) } });
});

// POST /api/upload/multiple  — up to 10 images at once
router.post('/multiple', authenticate, authorize('restaurant_owner', 'admin'),
  multer({ storage, fileFilter, limits: { fileSize: MAX_SIZE } }).array('files', 10),
  (req, res) => {
    if (!req.files?.length) return res.status(400).json({ success: false, message: 'No files provided' });
    const urls = req.files.map((f) => {
      if (cloudinaryReady) return f.path;
      return `/uploads/menu/${f.filename}`;
    });
    res.json({ success: true, data: { urls } });
  }
);

module.exports = router;
