// ============================================================
// FILE: routes/auctions.js
// PURPOSE: Everything auction-related — browsing live auctions,
//          viewing one auction's detail/bid page, creating new
//          auctions (sellers), and placing bids (buyers).
//          The actual coin math is delegated to utils/economy.js
//          so this file only handles HTTP request/response shape.
// MOUNTED AT: app.use('/auctions', require('./routes/auctions'))
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { requireAuth, apiRequireAuth } = require('../middleware/auth');
const { placeBid } = require('../utils/economy');
const { handleAuctionUpload } = require('../utils/upload');

const MIN_AUCTION_BID = Number(process.env.MIN_AUCTION_BID || 500);

// ---------------- GET /auctions (list/browse page) ----------------
router.get('/', (req, res) => {
    res.sendFile('auctions.html', { root: 'views' });
});

// ---------------- GET /api/auctions (data for the list page) ----------------
router.get('/api/list', (req, res) => {
    const category = req.query.category;
    const status = req.query.status || 'active';
    let rows;
    if (category && category !== 'all') {
        rows = db.prepare(`
            SELECT a.*, u.username AS seller_name
            FROM auctions a JOIN users u ON u.id = a.seller_id
            WHERE a.status = ? AND a.category = ?
            ORDER BY a.ends_at ASC
        `).all(status, category);
    } else {
        rows = db.prepare(`
            SELECT a.*, u.username AS seller_name
            FROM auctions a JOIN users u ON u.id = a.seller_id
            WHERE a.status = ?
            ORDER BY a.ends_at ASC
        `).all(status);
    }
    res.json({ ok: true, auctions: rows });
});

// ---------------- GET /auctions/create (form page) ----------------
router.get('/create', requireAuth, (req, res) => {
    res.sendFile('auction-create.html', { root: 'views' });
});

// ---------------- POST /auctions/create ----------------
// REQUIRES a photo upload (so bidders can always see the item)
// and ACCEPTS an optional video upload for a closer look.
// handleAuctionUpload (Multer) runs first and populates
// req.files.photo[0] / req.files.video[0] before this handler runs.
router.post('/create', requireAuth, handleAuctionUpload, (req, res) => {
    const { title, description, starting_bid, category, duration_minutes } = req.body;

    const photoFile = req.files && req.files.photo && req.files.photo[0];
    const videoFile = req.files && req.files.video && req.files.video[0];

    // A photo is mandatory so every listing is visible to bidders.
    if (!photoFile) {
        return res.status(400).json({ ok: false, error: 'Please upload at least one photo of your item.' });
    }
    if (!title || !description || !starting_bid || !duration_minutes) {
        // Clean up the file we just saved since the listing won't be created
        cleanupUploadedFiles(photoFile, videoFile);
        return res.status(400).json({ ok: false, error: 'Please fill in all required fields.' });
    }
    const start = parseInt(starting_bid, 10);
    const duration = parseInt(duration_minutes, 10);
    if (isNaN(start) || start < MIN_AUCTION_BID) {
        cleanupUploadedFiles(photoFile, videoFile);
        return res.status(400).json({ ok: false, error: `Starting bid must be at least ${MIN_AUCTION_BID} coins.` });
    }
    if (isNaN(duration) || duration < 1 || duration > 43200) {
        cleanupUploadedFiles(photoFile, videoFile);
        return res.status(400).json({ ok: false, error: 'Duration must be between 1 minute and 30 days.' });
    }

    const endsAt = new Date(Date.now() + duration * 60000).toISOString().slice(0, 19).replace('T', ' ');

    // Files are saved by Multer under /public/uploads/..., so the
    // URL bidders load is just the public path to that file.
    const imageUrl = `/uploads/photos/${photoFile.filename}`;
    const videoUrl = videoFile ? `/uploads/videos/${videoFile.filename}` : '';

    const info = db.prepare(`
        INSERT INTO auctions (seller_id, title, description, image_url, video_url, starting_bid, current_bid, category, ends_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(req.user.id, title.trim(), description.trim(), imageUrl, videoUrl, start, start, category || 'general', endsAt);

    res.json({ ok: true, redirect: `/auctions/${info.lastInsertRowid}` });
});

// Helper: deletes uploaded files if validation fails after upload,
// so rejected listings don't leave orphan files on disk.
function cleanupUploadedFiles(photoFile, videoFile) {
    const fs = require('fs');
    [photoFile, videoFile].forEach(f => {
        if (f && f.path) {
            fs.unlink(f.path, () => {}); // best-effort, ignore errors
        }
    });
}

// ---------------- GET /auctions/api/:id (detail data) ----------------
// IMPORTANT: this must be declared BEFORE the generic '/:id' page
// route below — otherwise Express matches "/auctions/api/5" to
// '/:id' (with id="api") instead of to this route. Route order
// matters in Express: more specific paths must come first.
router.get('/api/:id', (req, res) => {
    const auction = db.prepare(`
        SELECT a.*, u.username AS seller_name, w.username AS current_winner_name
        FROM auctions a
        JOIN users u ON u.id = a.seller_id
        LEFT JOIN users w ON w.id = a.current_winner
        WHERE a.id = ?
    `).get(req.params.id);

    if (!auction) return res.status(404).json({ ok: false, error: 'Auction not found.' });

    const bids = db.prepare(`
        SELECT b.amount, b.created_at, u.username
        FROM bids b JOIN users u ON u.id = b.user_id
        WHERE b.auction_id = ?
        ORDER BY b.created_at DESC
        LIMIT 20
    `).all(req.params.id);

    res.json({ ok: true, auction, bids });
});

// ---------------- POST /auctions/api/:id/bid ----------------
router.post('/api/:id/bid', apiRequireAuth, (req, res) => {
    const amount = parseInt(req.body.amount, 10);
    if (isNaN(amount) || amount <= 0) {
        return res.status(400).json({ ok: false, error: 'Enter a valid bid amount.' });
    }

    const result = placeBid(req.params.id, req.user.id, amount);
    if (!result.ok) return res.status(400).json(result);

    // Broadcast the new bid to anyone watching this auction live
    const io = req.app.get('io');
    if (io) {
        const auction = db.prepare('SELECT * FROM auctions WHERE id = ?').get(req.params.id);
        io.to(`auction-${req.params.id}`).emit('new-bid', {
            auctionId: Number(req.params.id),
            currentBid: auction.current_bid,
            bidder: req.user.username
        });
    }

    res.json({ ok: true });
});

// ---------------- GET /auctions/:id (detail page) ----------------
// Generic catch-all — must be declared LAST among GET routes on
// this router so it doesn't swallow '/create' or '/api/...' paths.
router.get('/:id', (req, res, next) => {
    if (req.params.id === 'create') return next();
    res.sendFile('auction-detail.html', { root: 'views' });
});

module.exports = router;
