// ============================================================
// FILE: routes/staff.js
// PURPOSE: STAFF PANEL — front-line support. Staff can look up
//          users to help them, view recent coin requests
//          (tickets) waiting on Discord, and file a report which
//          immediately becomes visible in BOTH the Manager panel
//          and the Admin panel (as required).
// MOUNTED AT: app.use('/staff', require('./routes/staff'))
// GUARD: requires role 'staff', 'manager', or 'admin'
//        (higher roles can always do what lower roles can)
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { requireAuth, requireRole, apiRequireRole } = require('../middleware/auth');

router.use(requireAuth, requireRole('staff', 'manager', 'admin'));

// ---------------- GET /staff (dashboard page) ----------------
router.get('/', (req, res) => {
    res.sendFile('staff-panel.html', { root: 'views' });
});

// ====================== API: LOOK UP A USER (read-only help tool) ======================
router.get('/api/lookup', apiRequireRole('staff', 'manager', 'admin'), (req, res) => {
    const q = req.query.username || '';
    const user = db.prepare(`
        SELECT id, username, email, role, coins, banned, created_at FROM users WHERE username LIKE ?
    `).get(`%${q}%`);
    if (!user) return res.json({ ok: true, user: null });
    res.json({ ok: true, user });
});

// ====================== API: PENDING COIN TICKETS (so staff can help) ======================
router.get('/api/coin-requests', apiRequireRole('staff', 'manager', 'admin'), (req, res) => {
    const rows = db.prepare(`
        SELECT cr.*, u.username FROM coin_requests cr JOIN users u ON u.id = cr.user_id
        WHERE cr.status = 'pending'
        ORDER BY cr.created_at DESC LIMIT 50
    `).all();
    res.json({ ok: true, requests: rows });
});

// ====================== API: FILE A REPORT (-> manager + admin) ======================
router.post('/api/reports', apiRequireRole('staff', 'manager', 'admin'), (req, res) => {
    const { subject, details } = req.body;
    if (!subject || !details) {
        return res.status(400).json({ ok: false, error: 'Subject and details are required.' });
    }
    db.prepare(`INSERT INTO staff_reports (staff_id, subject, details) VALUES (?, ?, ?)`)
        .run(req.user.id, subject.trim(), details.trim());
    res.json({ ok: true, message: 'Report sent to managers and admins.' });
});

// View my own past reports
router.get('/api/reports/mine', apiRequireRole('staff', 'manager', 'admin'), (req, res) => {
    const rows = db.prepare(`
        SELECT * FROM staff_reports WHERE staff_id = ? ORDER BY created_at DESC
    `).all(req.user.id);
    res.json({ ok: true, reports: rows });
});

module.exports = router;
