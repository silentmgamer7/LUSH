// ============================================================
// FILE: routes/games.js
// PURPOSE: API endpoints for every gambling/prediction mini-game.
//          Frontend (public/js/games.js) calls these, plays the
//          win/lose animation, then updates the coin balance
//          shown in the navbar.
// MOUNTED AT: app.use('/games', require('./routes/games'))
// NEW CODERS: actual win odds are NEVER sent to the frontend —
//             only the result of each round. This is intentional
//             per site policy (odds aren't advertised to players).
// ============================================================

const express = require('express');
const router = express.Router();
const { apiRequireAuth } = require('../middleware/auth');
const { playPrediction, playCoinflip, playDice, playSlots, playRoulette, MIN_BET } = require('../utils/games');
const { joinRound, requestCashOut, getState } = require('../utils/planeCrash');

// ---------------- GET /games (hub page) ----------------
router.get('/', (req, res) => {
    res.sendFile('games.html', { root: 'views' });
});

// ---------------- GET /games/api/config ----------------
// Returns ONLY the minimum bet — no odds/payout info is exposed.
router.get('/api/config', (req, res) => {
    res.json({ ok: true, minBet: MIN_BET });
});

// ---------------- POST /games/api/predict ----------------
router.post('/api/predict', apiRequireAuth, (req, res) => {
    const bet = parseInt(req.body.bet, 10);
    const guess = req.body.guess === 'high' ? 'high' : 'low';
    const result = playPrediction(req.user.id, bet, guess);
    res.status(result.ok ? 200 : 400).json(result);
});

// ---------------- POST /games/api/coinflip ----------------
router.post('/api/coinflip', apiRequireAuth, (req, res) => {
    const bet = parseInt(req.body.bet, 10);
    const call = req.body.call === 'tails' ? 'tails' : 'heads';
    const result = playCoinflip(req.user.id, bet, call);
    res.status(result.ok ? 200 : 400).json(result);
});

// ---------------- POST /games/api/dice ----------------
router.post('/api/dice', apiRequireAuth, (req, res) => {
    const bet = parseInt(req.body.bet, 10);
    const result = playDice(req.user.id, bet);
    res.status(result.ok ? 200 : 400).json(result);
});

// ---------------- POST /games/api/slots ----------------
router.post('/api/slots', apiRequireAuth, (req, res) => {
    const bet = parseInt(req.body.bet, 10);
    const result = playSlots(req.user.id, bet);
    res.status(result.ok ? 200 : 400).json(result);
});

// ---------------- POST /games/api/roulette ----------------
router.post('/api/roulette', apiRequireAuth, (req, res) => {
    const bet = parseInt(req.body.bet, 10);
    const betType = req.body.betType; // 'number' | 'color' | 'parity'
    const betValue = req.body.betValue;
    if (!['number', 'color', 'parity'].includes(betType)) {
        return res.status(400).json({ ok: false, error: 'Invalid bet type.' });
    }
    const result = playRoulette(req.user.id, bet, betType, betValue);
    res.status(result.ok ? 200 : 400).json(result);
});

// ================================================================
// PLANE CRASH — shared live round. These endpoints talk to the
// single running round engine in utils/planeCrash.js. The actual
// multiplier ticks/phase changes are pushed to clients over
// Socket.IO (see server.js) — these HTTP routes only handle a
// player joining a round with a bet, or cashing out mid-flight.
// ================================================================

// ---------------- GET /games/api/plane-crash/state ----------------
// Lets a browser that just opened the page sync to the round
// already in progress, instead of waiting for the next tick.
router.get('/api/plane-crash/state', (req, res) => {
    res.json({ ok: true, state: getState() });
});

// ---------------- POST /games/api/plane-crash/join ----------------
router.post('/api/plane-crash/join', apiRequireAuth, (req, res) => {
    const bet = parseInt(req.body.bet, 10);
    const autoCashout = req.body.autoCashout ? parseFloat(req.body.autoCashout) : null;
    const result = joinRound(req.user.id, req.user.username, bet, autoCashout);
    res.status(result.ok ? 200 : 400).json(result);
});

// ---------------- POST /games/api/plane-crash/cashout ----------------
router.post('/api/plane-crash/cashout', apiRequireAuth, (req, res) => {
    const result = requestCashOut(req.user.id);
    res.status(result.ok ? 200 : 400).json(result);
});

module.exports = router;
