// ============================================================
// FILE: routes/shop.js
// PURPOSE: The direct "buy it now" marketplace, separate from
//          timed auctions. Users list items for a fixed price;
//          other users buy instantly using coins.
// MOUNTED AT: app.use('/shop', require('./routes/shop'))
// ============================================================

const express = require('express');
const router = express.Router();
const db = require('../db/database');
const { requireAuth, apiRequireAuth } = require('../middleware/auth');
const { adjustCoins, getBalance, pushNotification, FEE_PERCENT } = require('../utils/economy');

// ---------------- GET /shop ----------------
router.get('/', (req, res) => {
    res.sendFile('shop.html', { root: 'views' });
});

// ---------------- GET /shop/api/list ----------------
router.get('/api/list', (req, res) => {
    const rows = db.prepare(`
        SELECT s.*, u.username AS seller_name
        FROM shop_items s JOIN users u ON u.id = s.seller_id
        WHERE s.status = 'available'
        ORDER BY s.created_at DESC
    `).all();
    res.json({ ok: true, items: rows });
});

// ---------------- GET /shop/sell (listing form) ----------------
router.get('/sell', requireAuth, (req, res) => {
    res.sendFile('shop-sell.html', { root: 'views' });
});

// ---------------- POST /shop/sell ----------------
router.post('/sell', requireAuth, (req, res) => {
    const { title, description, image_url, price, category } = req.body;
    const p = parseInt(price, 10);

    if (!title || !description || isNaN(p) || p <= 0) {
        return res.status(400).json({ ok: false, error: 'Please fill in all fields with a valid price.' });
    }

    db.prepare(`
        INSERT INTO shop_items (seller_id, title, description, image_url, price, category)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(req.user.id, title.trim(), description.trim(), image_url || '', p, category || 'general');

    res.json({ ok: true, redirect: '/shop' });
});

// ---------------- POST /shop/api/:id/buy ----------------
router.post('/api/:id/buy', apiRequireAuth, (req, res) => {
    const item = db.prepare('SELECT * FROM shop_items WHERE id = ?').get(req.params.id);
    if (!item) return res.status(404).json({ ok: false, error: 'Item not found.' });
    if (item.status !== 'available') return res.status(400).json({ ok: false, error: 'This item is no longer available.' });
    if (item.seller_id === req.user.id) return res.status(400).json({ ok: false, error: "You can't buy your own item." });

    const balance = getBalance(req.user.id);
    if (balance < item.price) {
        return res.status(400).json({ ok: false, error: 'Not enough coins. Visit the Coins page to top up.' });
    }

    const devFee = Math.floor((item.price * FEE_PERCENT) / 100);
    const sellerPayout = item.price - devFee;

    const txn = db.transaction(() => {
        adjustCoins(req.user.id, -item.price, 'shop_purchase', `Bought "${item.title}"`);
        adjustCoins(item.seller_id, sellerPayout, 'shop_sale', `Sold "${item.title}" (after ${FEE_PERCENT}% fee)`);
        db.prepare(`UPDATE shop_items SET status = 'sold' WHERE id = ?`).run(item.id);
        pushNotification(item.seller_id, `Your item "${item.title}" sold for ${item.price} coins! You received ${sellerPayout} coins after fees.`, '/shop');
        pushNotification(req.user.id, `You bought "${item.title}" for ${item.price} coins.`, '/shop');
    });
    txn();

    res.json({ ok: true });
});

module.exports = router;
