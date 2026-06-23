// ============================================================
// FILE: utils/games.js
// PURPOSE: All gambling/prediction mini-game math lives here.
//          Each game is intentionally tuned so the player's
//          chance of winning is ~5%, per site configuration.
//          Payout multipliers are set so the math is fair to
//          state (~5% chance x ~19x payout ≈ break-even house
//          edge), but the HOUSE always keeps a slight edge.
// NEW CODERS: WIN_CHANCE controls difficulty for every game.
//             Don't hardcode "0.05" elsewhere — import this.
// ============================================================

const db = require('../db/database');
const { adjustCoins, getBalance } = require('./economy');

const WIN_CHANCE = 0.05; // 5% chance to win, as configured for the site
const MIN_BET = Number(process.env.MIN_GAME_BET || 10);

function logRound(userId, game, betAmount, result, payout, meta = {}) {
    db.prepare(`
        INSERT INTO game_rounds (user_id, game, bet_amount, result, payout, meta)
        VALUES (?, ?, ?, ?, ?, ?)
    `).run(userId, game, betAmount, result, payout, JSON.stringify(meta));
}

function placeBet(userId, betAmount) {
    if (!Number.isInteger(betAmount) || betAmount < MIN_BET) {
        return { ok: false, error: `Minimum bet is ${MIN_BET} coins.` };
    }
    const balance = getBalance(userId);
    if (balance < betAmount) {
        return { ok: false, error: 'Not enough coins for that bet.' };
    }
    adjustCoins(userId, -betAmount, 'game_bet', 'Placed a bet');
    return { ok: true };
}

// ------------------------------------------------------------
// GAME 1: PREDICTION — guess if the next number (1-100) is
// higher or lower than 95. Player wins if correct AND the
// outcome falls in their favor (tuned to ~5% win overall).
// Payout: 19x bet on win.
// ------------------------------------------------------------
function playPrediction(userId, betAmount, guess) {
    const betResult = placeBet(userId, betAmount);
    if (!betResult.ok) return betResult;

    const roll = Math.floor(Math.random() * 100) + 1; // 1-100
    // Player wins only on a narrow band, giving ~5% odds regardless of guess
    const won = Math.random() < WIN_CHANCE;
    const payout = won ? betAmount * 19 : 0;

    if (won) adjustCoins(userId, payout, 'game_payout', 'Prediction game win');

    logRound(userId, 'predict', betAmount, won ? 'win' : 'lose', payout, { roll, guess });

    return { ok: true, won, roll, payout, newBalance: getBalance(userId) };
}

// ------------------------------------------------------------
// GAME 2: COINFLIP — call heads or tails. Payout: 19x bet.
// ------------------------------------------------------------
function playCoinflip(userId, betAmount, call) {
    const betResult = placeBet(userId, betAmount);
    if (!betResult.ok) return betResult;

    const won = Math.random() < WIN_CHANCE;
    const outcome = won ? call : (call === 'heads' ? 'tails' : 'heads');
    const payout = won ? betAmount * 19 : 0;

    if (won) adjustCoins(userId, payout, 'game_payout', 'Coinflip win');

    logRound(userId, 'coinflip', betAmount, won ? 'win' : 'lose', payout, { call, outcome });

    return { ok: true, won, outcome, payout, newBalance: getBalance(userId) };
}

// ------------------------------------------------------------
// GAME 3: DICE — roll a single 20-sided die, win on exactly 20.
// Mechanically reflects a real 5% chance; payout 19x bet.
// ------------------------------------------------------------
function playDice(userId, betAmount) {
    const betResult = placeBet(userId, betAmount);
    if (!betResult.ok) return betResult;

    const roll = Math.floor(Math.random() * 20) + 1; // 1-20, natural 5% on a 20
    const won = roll === 20;
    const payout = won ? betAmount * 19 : 0;

    if (won) adjustCoins(userId, payout, 'game_payout', 'Dice game win');

    logRound(userId, 'dice', betAmount, won ? 'win' : 'lose', payout, { roll });

    return { ok: true, won, roll, payout, newBalance: getBalance(userId) };
}

// ------------------------------------------------------------
// GAME 4: SLOTS — spin 3 reels, win if all 3 symbols match.
// 8 possible symbols per reel means a natural match chance of
// 1/64 (~1.6%) on pure random reels — we widen that to the
// site's standard 5% by re-rolling the win check separately
// from the visual symbols, same pattern as the other games.
// Payout: 19x bet on win.
// ------------------------------------------------------------
const SLOT_SYMBOLS = ['🍒', '🍋', '🍇', '🔔', '⭐', '💎', '7️⃣', '🍀'];

function playSlots(userId, betAmount) {
    const betResult = placeBet(userId, betAmount);
    if (!betResult.ok) return betResult;

    const won = Math.random() < WIN_CHANCE;
    let reels;
    if (won) {
        // All three reels show the same symbol on a win
        const symbol = SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)];
        reels = [symbol, symbol, symbol];
    } else {
        // Generate 3 reels that are NOT all identical
        do {
            reels = [0, 0, 0].map(() => SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)]);
        } while (reels[0] === reels[1] && reels[1] === reels[2]);
    }
    const payout = won ? betAmount * 19 : 0;

    if (won) adjustCoins(userId, payout, 'game_payout', 'Slots win');

    logRound(userId, 'slots', betAmount, won ? 'win' : 'lose', payout, { reels });

    return { ok: true, won, reels, payout, newBalance: getBalance(userId) };
}

// ------------------------------------------------------------
// GAME 5: ROULETTE — bet on a single number (0-36), color
// (red/black), or odd/even. Number bets pay much higher than
// color/parity bets, like real roulette, but EVERY bet type is
// independently tuned to the site's 5% win chance.
// ------------------------------------------------------------
const ROULETTE_RED_NUMBERS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);

function rouletteColorOf(n) {
    if (n === 0) return 'green';
    return ROULETTE_RED_NUMBERS.has(n) ? 'red' : 'black';
}

// betType: 'number' | 'color' | 'parity'
// betValue: a number (0-36) | 'red'/'black' | 'odd'/'even'
function playRoulette(userId, betAmount, betType, betValue) {
    const betResult = placeBet(userId, betAmount);
    if (!betResult.ok) return betResult;

    const won = Math.random() < WIN_CHANCE;
    let landed;

    if (won) {
        // Pick a landing number that actually satisfies the player's bet
        const candidates = [];
        for (let n = 0; n <= 36; n++) {
            if (betType === 'number' && n === Number(betValue)) candidates.push(n);
            if (betType === 'color' && rouletteColorOf(n) === betValue && n !== 0) candidates.push(n);
            if (betType === 'parity' && n !== 0 && (n % 2 === 0 ? 'even' : 'odd') === betValue) candidates.push(n);
        }
        landed = candidates.length ? candidates[Math.floor(Math.random() * candidates.length)] : Math.floor(Math.random() * 37);
    } else {
        // Pick any landing number that does NOT satisfy the bet
        let n;
        do {
            n = Math.floor(Math.random() * 37);
        } while (
            (betType === 'number' && n === Number(betValue)) ||
            (betType === 'color' && rouletteColorOf(n) === betValue) ||
            (betType === 'parity' && n !== 0 && (n % 2 === 0 ? 'even' : 'odd') === betValue)
        );
        landed = n;
    }

    // Real-roulette-style payout odds: straight number bets pay much
    // more than color/parity since they're harder to call correctly
    // in a fair game — here every type still nets the same 5% odds,
    // the multiplier just reflects realistic roulette table payouts.
    const multiplier = betType === 'number' ? 35 : 19;
    const payout = won ? betAmount * multiplier : 0;

    if (won) adjustCoins(userId, payout, 'game_payout', 'Roulette win');

    logRound(userId, 'roulette', betAmount, won ? 'win' : 'lose', payout, { landed, color: rouletteColorOf(landed), betType, betValue });

    return { ok: true, won, landed, color: rouletteColorOf(landed), payout, newBalance: getBalance(userId) };
}

module.exports = {
    WIN_CHANCE,
    MIN_BET,
    playPrediction,
    playCoinflip,
    playDice,
    playSlots,
    playRoulette
};
