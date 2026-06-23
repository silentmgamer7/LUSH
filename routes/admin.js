// ============================================================
// FILE: routes/admin.js
// PURPOSE: ADMIN PANEL — the highest permission level.
//          Admins can: view/ban/unban users, change any user's
//          role, manually credit/debit coins (this is how coin
//          purchases are actually fulfilled, per the manual
//          Discord-ticket flow), view the coin leaderboard
//          (admin-only, as required), manage auctions/shop/news
//          site-wide, and view staff reports.
// MOUNTED AT: app.use('/admin', require('./routes/admin'))
// GUARD: every route below requires role === 'admin'
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { requireAuth, requireRole, apiRequireRole } = require('../middleware/auth');
const { adjustCoins, settleAuction, pushNotification } = require('../utils/economy');

// All page routes below require an authenticated admin
router.use(requireAuth, requireRole('admin'));

// ---------------- GET /admin (dashboard page) ----------------
router.get('/', (req, res) => {
    res.sendFile('admin-panel.html', { root: 'views' });
});

// ====================== API: DASHBOARD STATS ======================
router.get('/api/stats', apiRequireRole('admin'), (req, res) => {
    const totalUsers = db.prepare('SELECT COUNT(*) c FROM users').get().c;
    const totalAuctions = db.prepare('SELECT COUNT(*) c FROM auctions').get().c;
    const activeAuctions = db.prepare(`SELECT COUNT(*) c FROM auctions WHERE status = 'active'`).get().c;
    const totalShopItems = db.prepare('SELECT COUNT(*) c FROM shop_items').get().c;
    const totalCoinsInEconomy = db.prepare('SELECT COALESCE(SUM(coins),0) c FROM users').get().c;
    const openReports = db.prepare(`SELECT COUNT(*) c FROM staff_reports WHERE status = 'open'`).get().c;
    const pendingCoinRequests = db.prepare(`SELECT COUNT(*) c FROM coin_requests WHERE status = 'pending'`).get().c;
    const totalDevFees = Math.abs(db.prepare(`SELECT COALESCE(SUM(amount),0) c FROM transactions WHERE type = 'dev_fee'`).get().c);

    res.json({
        ok: true,
        stats: { totalUsers, totalAuctions, activeAuctions, totalShopItems, totalCoinsInEconomy, openReports, pendingCoinRequests, totalDevFees }
    });
});

// ====================== API: USERS ======================
router.get('/api/users', apiRequireRole('admin'), (req, res) => {
    const rows = db.prepare(`SELECT id, username, email, role, coins, banned, created_at FROM users ORDER BY created_at DESC`).all();
    res.json({ ok: true, users: rows });
});

// Admin-only leaderboard (sorted by coins, descending)
router.get('/api/leaderboard', apiRequireRole('admin'), (req, res) => {
    const rows = db.prepare(`SELECT username, coins, role FROM users ORDER BY coins DESC LIMIT 100`).all();
    res.json({ ok: true, leaderboard: rows });
});

// Manually adjust a user's coin balance — THIS is how coin
// purchase/sale tickets from Discord get fulfilled.
router.post('/api/users/:id/coins', apiRequireRole('admin'), (req, res) => {
    const amount = parseInt(req.body.amount, 10);
    const note = req.body.note || 'Manual adjustment by admin';
    if (isNaN(amount) || amount === 0) {
        return res.status(400).json({ ok: false, error: 'Enter a non-zero whole number.' });
    }
    const target = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
    if (!target) return res.status(404).json({ ok: false, error: 'User not found.' });

    adjustCoins(target.id, amount, amount > 0 ? 'admin_credit' : 'admin_debit', note);
    pushNotification(target.id, `An admin ${amount > 0 ? 'added' : 'removed'} ${Math.abs(amount)} coins to your account. (${note})`, '/coins');

    res.json({ ok: true });
});

// Change a user's role
router.post('/api/users/:id/role', apiRequireRole('admin'), (req, res) => {
    const { role } = req.body;
    if (!['user', 'staff', 'manager', 'admin'].includes(role)) {
        return res.status(400).json({ ok: false, error: 'Invalid role.' });
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id);
    res.json({ ok: true });
});

// Ban / unban a user
router.post('/api/users/:id/ban', apiRequireRole('admin'), (req, res) => {
    const banned = req.body.banned ? 1 : 0;
    db.prepare('UPDATE users SET banned = ? WHERE id = ?').run(banned, req.params.id);
    res.json({ ok: true });
});

// ====================== API: AUCTIONS (full control) ======================
router.get('/api/auctions', apiRequireRole('admin'), (req, res) => {
    const rows = db.prepare(`
        SELECT a.*, u.username AS seller_name FROM auctions a JOIN users u ON u.id = a.seller_id ORDER BY a.created_at DESC
    `).all();
    res.json({ ok: true, auctions: rows });
});

router.post('/api/auctions/:id/cancel', apiRequireRole('admin'), (req, res) => {
    db.prepare(`UPDATE auctions SET status = 'cancelled' WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
});

router.post('/api/auctions/:id/force-settle', apiRequireRole('admin'), (req, res) => {
    const result = settleAuction(req.params.id);
    res.json(result);
});

// ====================== API: COIN REQUESTS (tickets log) ======================
router.get('/api/coin-requests', apiRequireRole('admin'), (req, res) => {
    const rows = db.prepare(`
        SELECT cr.*, u.username FROM coin_requests cr JOIN users u ON u.id = cr.user_id
        ORDER BY cr.created_at DESC LIMIT 100
    `).all();
    res.json({ ok: true, requests: rows });
});

router.post('/api/coin-requests/:id/resolve', apiRequireRole('admin'), (req, res) => {
    db.prepare(`UPDATE coin_requests SET status = 'resolved' WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
});

// ====================== API: STAFF REPORTS ======================
router.get('/api/reports', apiRequireRole('admin'), (req, res) => {
    const rows = db.prepare(`
        SELECT r.*, u.username AS staff_name FROM staff_reports r JOIN users u ON u.id = r.staff_id
        ORDER BY r.created_at DESC
    `).all();
    res.json({ ok: true, reports: rows });
});

router.post('/api/reports/:id/close', apiRequireRole('admin'), (req, res) => {
    db.prepare(`UPDATE staff_reports SET status = 'closed' WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
});

// ====================== API: NEWS ======================
router.post('/api/news', apiRequireRole('admin'), (req, res) => {
    const { title, body } = req.body;
    if (!title || !body) return res.status(400).json({ ok: false, error: 'Title and body required.' });
    db.prepare(`INSERT INTO news (author_id, title, body) VALUES (?, ?, ?)`).run(req.user.id, title, body);
    res.json({ ok: true });
});

router.delete('/api/news/:id', apiRequireRole('admin'), (req, res) => {
    db.prepare('DELETE FROM news WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
});

// ====================== API: USER HISTORY (transactions + game rounds) ======================
// Used by Admin Panel -> Users -> "History" button on each user row.
// Returns the last 100 coin transactions and the last 100 game rounds.
router.get('/api/users/:id/history', apiRequireRole('admin'), (req, res) => {
    const transactions = db.prepare(`
        SELECT * FROM transactions WHERE user_id = ?
        ORDER BY created_at DESC LIMIT 100
    `).all(req.params.id);

    const games = db.prepare(`
        SELECT * FROM game_rounds WHERE user_id = ?
        ORDER BY created_at DESC LIMIT 100
    `).all(req.params.id);

    const bids = db.prepare(`
        SELECT b.*, a.title AS auction_title
        FROM bids b JOIN auctions a ON a.id = b.auction_id
        WHERE b.user_id = ?
        ORDER BY b.created_at DESC LIMIT 50
    `).all(req.params.id);

    res.json({ ok: true, transactions, games, bids });
});

// ====================== API: USER INVENTORY ======================
// Shows every auction the user has won + every shop item they bought.
router.get('/api/users/:id/inventory', apiRequireRole('admin'), (req, res) => {
    const wonAuctions = db.prepare(`
        SELECT a.id, a.title, a.current_bid AS amount_paid, a.ends_at, a.image_url
        FROM auctions a
        WHERE a.current_winner = ? AND a.status = 'ended'
        ORDER BY a.ends_at DESC
    `).all(req.params.id);

    const purchases = db.prepare(`
        SELECT t.amount, t.note, t.created_at
        FROM transactions t
        WHERE t.user_id = ? AND t.type = 'shop_purchase'
        ORDER BY t.created_at DESC
    `).all(req.params.id);

    res.json({ ok: true, wonAuctions, purchases });
});

// ====================== API: FORCE-RESET USER PASSWORD ======================
// Admin can directly reset any user's password without needing their email.
router.post('/api/users/:id/reset-password', apiRequireRole('admin'), (req, res) => {
    const { newPassword } = req.body;
    if (!newPassword || newPassword.length < 6) {
        return res.status(400).json({ ok: false, error: 'New password must be at least 6 characters.' });
    }
    const bcrypt = require('bcryptjs');
    const hash = bcrypt.hashSync(newPassword, 10);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.params.id);
    res.json({ ok: true });
});

module.exports = router;
