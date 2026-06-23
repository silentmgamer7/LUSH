// ============================================================
// FILE: routes/site.js
// PURPOSE: General/static-ish pages — Home, About, Contact,
//          News, Leaderboard — plus shared APIs every page needs:
//          current user info (for navbar coin display) and
//          notifications (bell dropdown). Also includes the
//          public leaderboard API visible to all logged-in users.
// MOUNTED AT: app.use('/', require('./routes/site'))
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { apiRequireAuth } = require('../middleware/auth');

// ---------------- Page routes ----------------
router.get('/', (req, res) => res.sendFile('home.html', { root: 'views' }));
router.get('/about', (req, res) => res.sendFile('about.html', { root: 'views' }));
router.get('/contact', (req, res) => res.sendFile('contact.html', { root: 'views' }));
router.get('/news', (req, res) => res.sendFile('news.html', { root: 'views' }));
router.get('/leaderboard', (req, res) => res.sendFile('leaderboard.html', { root: 'views' }));

// ---------------- GET /api/news ----------------
router.get('/api/news', (req, res) => {
    const rows = db.prepare(`
        SELECT n.*, u.username AS author_name
        FROM news n JOIN users u ON u.id = n.author_id
        ORDER BY n.created_at DESC
        LIMIT 50
    `).all();
    res.json({ ok: true, news: rows });
});

// ---------------- POST /api/contact ----------------
router.post('/api/contact', (req, res) => {
    const { name, email, message } = req.body;
    if (!name || !email || !message) {
        return res.status(400).json({ ok: false, error: 'Please fill in all fields.' });
    }
    console.log(`[contact] Message from ${name} <${email}>: ${message}`);
    res.json({ ok: true, message: "Thanks! We've received your message." });
});

// ---------------- GET /api/me (current user, for navbar) ----------------
// Includes created_at so the account settings page can show join date.
router.get('/api/me', (req, res) => {
    if (!req.user) return res.json({ ok: true, user: null });
    const { id, username, email, role, coins, avatar_seed, created_at } = req.user;
    res.json({ ok: true, user: { id, username, email, role, coins, avatar_seed, created_at } });
});

// ---------------- GET /api/leaderboard (PUBLIC — all users can see) ----------------
// Shows top auction bidders, top game earners, and hottest live auctions.
// This is the public scoreboard visible from the Leaderboard page.
router.get('/api/leaderboard', (req, res) => {
    const topAuctionBidders = db.prepare(`
        SELECT u.username, MAX(a.current_bid) AS top_bid, COUNT(*) AS auctions_won
        FROM auctions a
        JOIN users u ON u.id = a.current_winner
        WHERE a.status = 'ended' AND a.current_winner IS NOT NULL
        GROUP BY a.current_winner
        ORDER BY top_bid DESC
        LIMIT 20
    `).all();

    const topGamers = db.prepare(`
        SELECT u.username,
               SUM(CASE WHEN g.result = 'win' THEN g.payout ELSE 0 END) AS total_won,
               COUNT(*) AS rounds_played
        FROM game_rounds g
        JOIN users u ON u.id = g.user_id
        GROUP BY g.user_id
        ORDER BY total_won DESC
        LIMIT 20
    `).all();

    const hotAuctions = db.prepare(`
        SELECT a.id, a.title, a.current_bid, a.ends_at, u.username AS seller_name,
               w.username AS winner_name
        FROM auctions a
        JOIN users u ON u.id = a.seller_id
        LEFT JOIN users w ON w.id = a.current_winner
        WHERE a.status = 'active'
        ORDER BY a.current_bid DESC
        LIMIT 10
    `).all();

    res.json({ ok: true, topAuctionBidders, topGamers, hotAuctions });
});

// ---------------- GET /api/notifications ----------------
router.get('/api/notifications', apiRequireAuth, (req, res) => {
    const rows = db.prepare(`
        SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT 30
    `).all(req.user.id);
    const unreadCount = rows.filter(r => !r.read).length;
    res.json({ ok: true, notifications: rows, unreadCount });
});

// ---------------- POST /api/notifications/read-all ----------------
router.post('/api/notifications/read-all', apiRequireAuth, (req, res) => {
    db.prepare(`UPDATE notifications SET read = 1 WHERE user_id = ?`).run(req.user.id);
    res.json({ ok: true });
});

module.exports = router;
