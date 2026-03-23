import multer from 'multer';
import path from 'path';
import fs from 'fs';
import { v4 as uuidv4 } from 'uuid';

const UPLOAD_BASE = process.env.UPLOAD_DIR || 'uploads';

const visitPhotoDir = path.join(UPLOAD_BASE, 'visits');
fs.mkdirSync(visitPhotoDir, { recursive: true });
const avatarDir = path.join(UPLOAD_BASE, 'avatars');
fs.mkdirSync(avatarDir, { recursive: true });

const visitStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, visitPhotoDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, `${uuidv4()}${ext}`);
  },
});

const avatarStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, avatarDir),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, `${req.user.userId}${ext}`);
  },
});

const imageFilter: multer.Options['fileFilter'] = (_req, file, cb) => {
  if (file.mimetype.startsWith('image/')) cb(null, true);
  else cb(new Error('Only image files allowed'));
};

export const uploadVisitPhoto = multer({
  storage: visitStorage,
  fileFilter: imageFilter,
  limits: { fileSize: 10 * 1024 * 1024 },
}).single('photo');

export const uploadAvatar = multer({
  storage: avatarStorage,
  fileFilter: imageFilter,
  limits: { fileSize: 2 * 1024 * 1024 },
}).single('avatar');
