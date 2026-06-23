// ============================================================
// FILE: routes/manager.js
// PURPOSE: MANAGER PANEL — manages auctions (categories, force-
//          settling stuck auctions, cancelling problem listings)
//          and shop items. Managers can also see staff reports
//          escalated to them, but cannot edit user roles or
//          coin balances directly (that stays admin-only).
// MOUNTED AT: app.use('/manager', require('./routes/manager'))
// GUARD: requires role 'manager' OR 'admin' (admins can do
//        everything a manager can, plus more elsewhere)
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { requireAuth, requireRole, apiRequireRole } = require('../middleware/auth');
const { settleAuction } = require('../utils/economy');

router.use(requireAuth, requireRole('manager', 'admin'));

// ---------------- GET /manager (dashboard page) ----------------
router.get('/', (req, res) => {
    res.sendFile('manager-panel.html', { root: 'views' });
});

// ====================== API: AUCTION OVERSIGHT ======================
router.get('/api/auctions', apiRequireRole('manager', 'admin'), (req, res) => {
    const rows = db.prepare(`
        SELECT a.*, u.username AS seller_name FROM auctions a JOIN users u ON u.id = a.seller_id
        ORDER BY a.created_at DESC
    `).all();
    res.json({ ok: true, auctions: rows });
});

router.post('/api/auctions/:id/cancel', apiRequireRole('manager', 'admin'), (req, res) => {
    db.prepare(`UPDATE auctions SET status = 'cancelled' WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
});

router.post('/api/auctions/:id/force-settle', apiRequireRole('manager', 'admin'), (req, res) => {
    const result = settleAuction(req.params.id);
    res.json(result);
});

// Update an auction's category (organizational control)
router.post('/api/auctions/:id/category', apiRequireRole('manager', 'admin'), (req, res) => {
    const { category } = req.body;
    if (!category) return res.status(400).json({ ok: false, error: 'Category required.' });
    db.prepare('UPDATE auctions SET category = ? WHERE id = ?').run(category, req.params.id);
    res.json({ ok: true });
});

// ====================== API: SHOP OVERSIGHT ======================
router.get('/api/shop', apiRequireRole('manager', 'admin'), (req, res) => {
    const rows = db.prepare(`
        SELECT s.*, u.username AS seller_name FROM shop_items s JOIN users u ON u.id = s.seller_id
        ORDER BY s.created_at DESC
    `).all();
    res.json({ ok: true, items: rows });
});

router.post('/api/shop/:id/remove', apiRequireRole('manager', 'admin'), (req, res) => {
    db.prepare(`UPDATE shop_items SET status = 'removed' WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
});

// ====================== API: REPORTS VISIBLE TO MANAGERS ======================
router.get('/api/reports', apiRequireRole('manager', 'admin'), (req, res) => {
    const rows = db.prepare(`
        SELECT r.*, u.username AS staff_name FROM staff_reports r JOIN users u ON u.id = r.staff_id
        ORDER BY r.created_at DESC
    `).all();
    res.json({ ok: true, reports: rows });
});

router.post('/api/reports/:id/review', apiRequireRole('manager', 'admin'), (req, res) => {
    db.prepare(`UPDATE staff_reports SET status = 'reviewed' WHERE id = ?`).run(req.params.id);
    res.json({ ok: true });
});

module.exports = router;
