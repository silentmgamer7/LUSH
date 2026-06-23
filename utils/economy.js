// ============================================================
// FILE: utils/economy.js
// PURPOSE: The "money code." Every place coins move between
//          users lives here so there's exactly ONE place to
//          audit for bugs or exploits. Auctions, games, and
//          admin coin grants all call into these functions
//          instead of touching the `users` table directly.
// NEW CODERS: never edit a user's `coins` column anywhere
//             else in the app — always go through here so the
//             `transactions` table stays an accurate history.
// ============================================================

require('dotenv').config();
const db = require('../db/database');

const FEE_PERCENT = Number(process.env.AUCTION_FEE_PERCENT || 3);

// ------------------------------------------------------------
// SQLite's datetime('now') and our own ends_at values are stored
// as "YYYY-MM-DD HH:MM:SS" in UTC, with NO timezone marker. The
// native `new Date("YYYY-MM-DD HH:MM:SS")` parses that as LOCAL
// time in Node, which silently breaks auction end-time checks on
// any server not running in UTC. This helper forces a correct
// UTC parse — used everywhere we compare ends_at against "now".
// ------------------------------------------------------------
function parseSqliteUtc(sqliteDateStr) {
    return new Date(sqliteDateStr.replace(' ', 'T') + 'Z').getTime();
}

// ---- low level: change a user's balance + log it ----
function adjustCoins(userId, amount, type, note = '') {
    db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(amount, userId);
    db.prepare(`
        INSERT INTO transactions (user_id, type, amount, note)
        VALUES (?, ?, ?, ?)
    `).run(userId, type, amount, note);
}

function getBalance(userId) {
    const row = db.prepare('SELECT coins FROM users WHERE id = ?').get(userId);
    return row ? row.coins : 0;
}

function pushNotification(userId, message, link = '') {
    db.prepare(`
        INSERT INTO notifications (user_id, message, link)
        VALUES (?, ?, ?)
    `).run(userId, message, link);
}

// ------------------------------------------------------------
// PLACE A BID
// Coins are "held" (deducted) the moment a bid is placed.
// If someone outbids you, your held coins are refunded
// automatically. This prevents users bidding more than they
// have and guarantees the seller always gets paid on win.
// ------------------------------------------------------------
function placeBid(auctionId, userId, amount) {
    const auction = db.prepare('SELECT * FROM auctions WHERE id = ?').get(auctionId);
    if (!auction) return { ok: false, error: 'Auction not found.' };
    if (auction.status !== 'active') return { ok: false, error: 'This auction is not active.' };
    if (parseSqliteUtc(auction.ends_at) <= Date.now()) return { ok: false, error: 'This auction has already ended.' };
    if (auction.seller_id === userId) return { ok: false, error: "You can't bid on your own auction." };
    if (amount <= auction.current_bid) return { ok: false, error: `Bid must be higher than ${auction.current_bid} coins.` };

    const balance = getBalance(userId);
    if (balance < amount) return { ok: false, error: 'Not enough coins. Visit the Coins page to top up.' };

    const txn = db.transaction(() => {
        // Refund the previous highest bidder (if any)
        if (auction.current_winner) {
            adjustCoins(auction.current_winner, auction.current_bid, 'bid_refund', `Outbid on "${auction.title}"`);
            pushNotification(auction.current_winner, `You were outbid on "${auction.title}". Your ${auction.current_bid} coins were refunded.`, `/auctions/${auctionId}`);
        }

        // Hold the new bidder's coins
        adjustCoins(userId, -amount, 'bid_hold', `Bid on "${auction.title}"`);

        db.prepare(`
            UPDATE auctions SET current_bid = ?, current_winner = ? WHERE id = ?
        `).run(amount, userId, auctionId);

        db.prepare(`
            INSERT INTO bids (auction_id, user_id, amount) VALUES (?, ?, ?)
        `).run(auctionId, userId, amount);
    });
    txn();

    return { ok: true };
}

// ------------------------------------------------------------
// SETTLE AN AUCTION (called by the background scheduler when
// ends_at has passed, OR manually by admin/manager)
// - Winner: coins already held -> paid to seller minus dev fee
// - Losers: any of their earlier outbid amounts already
//   refunded in real time by placeBid(), so nothing more to do
// - No bids at all: nothing happens, auction just closes
// ------------------------------------------------------------
function settleAuction(auctionId) {
    const auction = db.prepare('SELECT * FROM auctions WHERE id = ?').get(auctionId);
    if (!auction || auction.settled) return { ok: false, error: 'Already settled or not found.' };

    const txn = db.transaction(() => {
        if (auction.current_winner) {
            const totalHeld = auction.current_bid;
            const devFee = Math.floor((totalHeld * FEE_PERCENT) / 100);
            const sellerPayout = totalHeld - devFee;

            // Pay seller (coins were already taken from winner at bid time)
            adjustCoins(auction.seller_id, sellerPayout, 'auction_sale_payout', `Sold "${auction.title}"`);

            // Track dev fee as a transaction note against the seller's record for auditing.
            db.prepare(`
                INSERT INTO transactions (user_id, type, amount, note)
                VALUES (?, 'dev_fee', ?, ?)
            `).run(auction.seller_id, -devFee, `${FEE_PERCENT}% platform fee on "${auction.title}"`);

            pushNotification(auction.current_winner, `Congrats! You won the auction "${auction.title}" for ${totalHeld} coins.`, `/auctions/${auctionId}`);
            pushNotification(auction.seller_id, `Your auction "${auction.title}" sold for ${totalHeld} coins. You received ${sellerPayout} coins after the ${FEE_PERCENT}% platform fee.`, `/auctions/${auctionId}`);
        } else {
            pushNotification(auction.seller_id, `Your auction "${auction.title}" ended with no bids.`, `/auctions/${auctionId}`);
        }

        db.prepare(`UPDATE auctions SET status = 'ended', settled = 1 WHERE id = ?`).run(auctionId);
    });
    txn();

    return { ok: true };
}

// ------------------------------------------------------------
// AUTO-SETTLE SWEEP — call this on an interval (see server.js).
// Finds any active auction whose end time has passed and
// settles it automatically, notifying everyone involved.
// ------------------------------------------------------------
function sweepExpiredAuctions() {
    const expired = db.prepare(`
        SELECT id FROM auctions
        WHERE status = 'active' AND settled = 0 AND ends_at <= datetime('now')
    `).all();

    expired.forEach(row => settleAuction(row.id));
    return expired.length;
}

module.exports = {
    adjustCoins,
    getBalance,
    pushNotification,
    placeBid,
    settleAuction,
    sweepExpiredAuctions,
    parseSqliteUtc,
    FEE_PERCENT
};
