// ============================================================
// FILE: utils/upload.js
// PURPOSE: Configures Multer (the file-upload middleware) for
//          auction listings. Sellers attach ONE photo and
//          OPTIONALLY one video when creating an auction, so
//          bidders can actually see the item before bidding.
// USED BY: routes/auctions.js — see the `handleAuctionUpload`
//          export plugged in as middleware on the
//          POST /auctions/create route.
// NEW CODERS: files are saved to /public/uploads/photos and
//             /public/uploads/videos with a random-ish unique
//             filename (timestamp + random number) so two
//             sellers uploading "photo.jpg" never collide.
//             Limits and allowed types are set below — change
//             MAX_PHOTO_MB / MAX_VIDEO_MB if you need bigger files.
// ============================================================

const multer = require('multer');
const path = require('path');
const fs = require('fs');

const MAX_PHOTO_MB = 8;
const MAX_VIDEO_MB = 60;

const PHOTO_DIR = path.join(__dirname, '..', 'public', 'uploads', 'photos');
const VIDEO_DIR = path.join(__dirname, '..', 'public', 'uploads', 'videos');

// Make sure the folders exist (in case someone deleted them)
[PHOTO_DIR, VIDEO_DIR].forEach(dir => {
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});

const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime', 'video/ogg'];

function uniqueFilename(originalName) {
    const ext = path.extname(originalName).toLowerCase();
    const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
    return unique + ext;
}

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        if (file.fieldname === 'photo') return cb(null, PHOTO_DIR);
        if (file.fieldname === 'video') return cb(null, VIDEO_DIR);
        cb(new Error('Unexpected upload field.'));
    },
    filename: (req, file, cb) => cb(null, uniqueFilename(file.originalname))
});

function fileFilter(req, file, cb) {
    if (file.fieldname === 'photo') {
        if (!ALLOWED_PHOTO_TYPES.includes(file.mimetype)) {
            return cb(new Error('Photo must be a JPG, PNG, WEBP, or GIF file.'));
        }
    }
    if (file.fieldname === 'video') {
        if (!ALLOWED_VIDEO_TYPES.includes(file.mimetype)) {
            return cb(new Error('Video must be an MP4, WEBM, MOV, or OGG file.'));
        }
    }
    cb(null, true);
}

// Accepts exactly one 'photo' field and one optional 'video' field.
// req.files.photo[0] / req.files.video[0] after this middleware runs.
const auctionUpload = multer({
    storage,
    fileFilter,
    limits: { fileSize: MAX_VIDEO_MB * 1024 * 1024 } // multer applies one global limit; we double-check photo size below
}).fields([
    { name: 'photo', maxCount: 1 },
    { name: 'video', maxCount: 1 }
]);

// Wraps multer so oversized/invalid uploads come back as a clean
// JSON error instead of crashing the request.
function handleAuctionUpload(req, res, next) {
    auctionUpload(req, res, (err) => {
        if (err) {
            return res.status(400).json({ ok: false, error: err.message || 'Upload failed.' });
        }
        // Extra manual check: photo must stay under MAX_PHOTO_MB even
        // though multer's shared limit allows up to MAX_VIDEO_MB.
        const photo = req.files && req.files.photo && req.files.photo[0];
        if (photo && photo.size > MAX_PHOTO_MB * 1024 * 1024) {
            fs.unlinkSync(photo.path);
            return res.status(400).json({ ok: false, error: `Photo must be under ${MAX_PHOTO_MB}MB.` });
        }
        next();
    });
}

module.exports = { handleAuctionUpload, MAX_PHOTO_MB, MAX_VIDEO_MB };
