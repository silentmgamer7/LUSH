// ============================================================
// FILE: routes/auth.js
// PURPOSE: Handles account creation (signup), login, and logout.
//          These pages are deliberately kept clean/standalone —
//          NO admin/staff/manager panel links appear here, as
//          requested. New users always start with role='user'
//          and coins=0.
// MOUNTED AT: app.use('/', require('./routes/auth'))
// ============================================================

const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const db = require('../db/database');
const { sendPasswordReset } = require('../utils/mailer');
const { requireAuth, apiRequireAuth } = require('../middleware/auth');

const RESET_TOKEN_EXPIRY_MINUTES = 30;

// ---------------- GET /signup ----------------
router.get('/signup', (req, res) => {
    if (req.session.userId) return res.redirect('/');
    res.sendFile('signup.html', { root: 'views' });
});

// ---------------- POST /signup ----------------
router.post('/signup', (req, res) => {
    const { username, email, password, confirmPassword } = req.body;

    if (!username || !email || !password || !confirmPassword) {
        return res.status(400).json({ ok: false, error: 'All fields are required.' });
    }
    if (username.length < 3 || username.length > 20) {
        return res.status(400).json({ ok: false, error: 'Username must be 3-20 characters.' });
    }
    if (!/^[a-zA-Z0-9_]+$/.test(username)) {
        return res.status(400).json({ ok: false, error: 'Username can only contain letters, numbers, and underscores.' });
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
        return res.status(400).json({ ok: false, error: 'Enter a valid email address.' });
    }
    if (password.length < 6) {
        return res.status(400).json({ ok: false, error: 'Password must be at least 6 characters.' });
    }
    if (password !== confirmPassword) {
        return res.status(400).json({ ok: false, error: 'Passwords do not match.' });
    }

    const existing = db.prepare('SELECT id FROM users WHERE username = ? OR email = ?').get(username, email);
    if (existing) {
        return res.status(400).json({ ok: false, error: 'That username or email is already taken.' });
    }

    const hash = bcrypt.hashSync(password, 10);

    // New users always start at 0 coins, role 'user', as required.
    const info = db.prepare(`
        INSERT INTO users (username, email, password_hash, role, coins)
        VALUES (?, ?, ?, 'user', 0)
    `).run(username, email, hash);

    req.session.userId = info.lastInsertRowid;

    db.prepare(`INSERT INTO notifications (user_id, message, link) VALUES (?, ?, ?)`)
        .run(info.lastInsertRowid, 'Welcome to LUSH! Your account starts with 0 coins — visit the Coins page to top up.', '/coins');

    res.json({ ok: true, redirect: '/' });
});

// ---------------- GET /login ----------------
router.get('/login', (req, res) => {
    if (req.session.userId) return res.redirect('/');
    res.sendFile('login.html', { root: 'views' });
});

// ---------------- POST /login ----------------
router.post('/login', (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ ok: false, error: 'Enter your username and password.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ? OR email = ?').get(username, username);
    if (!user) {
        return res.status(400).json({ ok: false, error: 'Invalid username or password.' });
    }
    if (user.banned) {
        return res.status(403).json({ ok: false, error: 'This account has been suspended.' });
    }

    const valid = bcrypt.compareSync(password, user.password_hash);
    if (!valid) {
        return res.status(400).json({ ok: false, error: 'Invalid username or password.' });
    }

    req.session.userId = user.id;

    // Send role-appropriate landing page
    let redirect = '/';
    res.json({ ok: true, redirect });
});

// ---------------- POST /logout ----------------
router.post('/logout', (req, res) => {
    req.session.destroy(() => {
        res.redirect('/login');
    });
});

// ================================================================
// FORGOT PASSWORD — sends a time-limited reset link by email.
// ================================================================

// ---------------- GET /forgot-password ----------------
router.get('/forgot-password', (req, res) => {
    if (req.session.userId) return res.redirect('/');
    res.sendFile('forgot-password.html', { root: 'views' });
});

// ---------------- POST /forgot-password ----------------
router.post('/forgot-password', async (req, res) => {
    const { email } = req.body;
    if (!email) {
        return res.status(400).json({ ok: false, error: 'Enter your email address.' });
    }

    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

    // IMPORTANT: always respond with the same success message whether
    // or not the email exists. This prevents attackers from using this
    // form to discover which emails have accounts on the site.
    const genericSuccess = { ok: true, message: "If that email is registered, we've sent a password reset link to it." };

    if (!user) {
        return res.json(genericSuccess);
    }

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + RESET_TOKEN_EXPIRY_MINUTES * 60000).toISOString().slice(0, 19).replace('T', ' ');

    db.prepare(`
        INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES (?, ?, ?)
    `).run(user.id, token, expiresAt);

    const baseUrl = process.env.APP_BASE_URL || `${req.protocol}://${req.get('host')}`;
    const resetUrl = `${baseUrl}/reset-password?token=${token}`;

    const result = await sendPasswordReset(user.email, user.username, resetUrl);
    if (!result.ok) {
        // Email genuinely failed to send (e.g. SMTP not configured) —
        // surface this specific error rather than the generic message,
        // since the user has a real account and deserves to know.
        return res.status(500).json({ ok: false, error: result.error });
    }

    res.json(genericSuccess);
});

// ---------------- GET /reset-password ----------------
router.get('/reset-password', (req, res) => {
    res.sendFile('reset-password.html', { root: 'views' });
});

// ---------------- POST /reset-password ----------------
router.post('/reset-password', (req, res) => {
    const { token, password, confirmPassword } = req.body;

    if (!token || !password || !confirmPassword) {
        return res.status(400).json({ ok: false, error: 'All fields are required.' });
    }
    if (password.length < 6) {
        return res.status(400).json({ ok: false, error: 'Password must be at least 6 characters.' });
    }
    if (password !== confirmPassword) {
        return res.status(400).json({ ok: false, error: 'Passwords do not match.' });
    }

    const row = db.prepare(`
        SELECT * FROM password_reset_tokens
        WHERE token = ? AND used = 0 AND expires_at > datetime('now')
    `).get(token);

    if (!row) {
        return res.status(400).json({ ok: false, error: 'This reset link is invalid or has expired. Please request a new one.' });
    }

    const hash = bcrypt.hashSync(password, 10);
    const txn = db.transaction(() => {
        db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, row.user_id);
        db.prepare('UPDATE password_reset_tokens SET used = 1 WHERE id = ?').run(row.id);
        // Invalidate any OTHER outstanding reset tokens for this user too,
        // so an old leaked link can't be used after a successful reset.
        db.prepare(`UPDATE password_reset_tokens SET used = 1 WHERE user_id = ? AND id != ?`).run(row.user_id, row.id);
    });
    txn();

    res.json({ ok: true, message: 'Your password has been reset. You can now log in.' });
});

// ================================================================
// ACCOUNT SETTINGS — change password while logged in.
// ================================================================

// ---------------- GET /account ----------------
router.get('/account', requireAuth, (req, res) => {
    res.sendFile('account.html', { root: 'views' });
});

// ---------------- POST /account/change-password ----------------
router.post('/account/change-password', apiRequireAuth, (req, res) => {
    const { currentPassword, newPassword, confirmPassword } = req.body;

    if (!currentPassword || !newPassword || !confirmPassword) {
        return res.status(400).json({ ok: false, error: 'All fields are required.' });
    }
    if (newPassword.length < 6) {
        return res.status(400).json({ ok: false, error: 'New password must be at least 6 characters.' });
    }
    if (newPassword !== confirmPassword) {
        return res.status(400).json({ ok: false, error: 'New passwords do not match.' });
    }

    const valid = bcrypt.compareSync(currentPassword, req.user.password_hash);
    if (!valid) {
        return res.status(400).json({ ok: false, error: 'Current password is incorrect.' });
    }

    const hash = bcrypt.hashSync(newPassword, 10);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(hash, req.user.id);

    res.json({ ok: true, message: 'Password updated successfully.' });
});

module.exports = router;
