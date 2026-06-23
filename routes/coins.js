// ============================================================
// FILE: routes/coins.js
// PURPOSE: The "Coins" page. Coins are NOT sold automatically
//          in code (gambling-adjacent payments must be human-
//          verified). Instead: user clicks Buy or Sell, sees
//          instructions + QR (for buy) or Discord info (for
//          sell), and we log a "coin_request" ticket so staff/
//          admin can see who's waiting in their panel.
//          Admin then manually credits/debits coins after
//          verifying payment outside of this code, using the
//          Admin Panel's "Adjust Coins" tool.
// MOUNTED AT: app.use('/coins', require('./routes/coins'))
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { requireAuth, apiRequireAuth } = require('../middleware/auth');

const DISCORD_LINK = process.env.DISCORD_LINK || 'https://discord.gg/mvSG5nV7p9';

// ---------------- GET /coins ----------------
router.get('/', requireAuth, (req, res) => {
    res.sendFile('coins.html', { root: 'views' });
});

// ---------------- POST /coins/api/request ----------------
// body: { type: 'buy' | 'sell' }
router.post('/api/request', apiRequireAuth, (req, res) => {
    const { type } = req.body;
    if (!['buy', 'sell'].includes(type)) {
        return res.status(400).json({ ok: false, error: 'Invalid request type.' });
    }

    db.prepare(`INSERT INTO coin_requests (user_id, type) VALUES (?, ?)`).run(req.user.id, type);

    if (type === 'buy') {
        res.json({
            ok: true,
            message: 'Take a screenshot, create a ticket on Discord, send it there, and wait patiently. THANK YOU!',
            discord: DISCORD_LINK
        });
    } else {
        res.json({
            ok: true,
            message: 'Create a ticket on Discord and wait patiently. THANK YOU!',
            discord: DISCORD_LINK
        });
    }
});

module.exports = router;
