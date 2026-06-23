// ============================================================
// FILE: utils/planeCrash.js
// PURPOSE: The "Plane Crash" game engine. Unlike the other
//          instant-resolve games, this one runs as a SHARED,
//          LIVE, repeating round that every connected user
//          watches and can join — like a real casino crash game.
//
// HOW A ROUND WORKS:
//   1. WAITING  (betting window, ~10s) — players place a bet
//      and optionally an auto-cashout multiplier. Coins are
//      taken immediately when a bet is placed (held by the house
//      for the round).
//   2. FLYING   — a multiplier climbs from 1.00x. Players can
//      manually click "Cash Out" any time while flying to lock
//      in their current multiplier as their payout. Auto-cashout
//      targets fire automatically when the multiplier reaches them.
//   3. CRASHED  — the plane "crashes" at a random point. Anyone
//      still in the round (didn't cash out before the crash)
//      loses their bet. Everyone who cashed out before the crash
//      point gets paid (bet × the multiplier they cashed out at).
//   4. Short pause, then the cycle repeats forever.
//
// FAIRNESS: the crash point is generated so that, in aggregate,
// players cashing out successfully happens about WIN_CHANCE of
// the time relative to typical target multipliers — same 5%
// site-wide odds as the other games, just expressed through a
// continuously-climbing multiplier instead of a single instant
// roll. See generateCrashPoint() below for the exact math.
//
// REAL-TIME: every phase change and multiplier tick is pushed to
// all connected browsers over Socket.IO (the `io` instance is
// injected via initPlaneCrash(io) from server.js), so every user
// watching literally sees the same plane, in real time, together.
// ============================================================

const db = require('../db/database');
const { adjustCoins, getBalance, pushNotification } = require('./economy');

const WIN_CHANCE = 0.05; // same site-wide odds as the other games
const WAITING_MS = 10000;      // 10s betting window
const TICK_MS = 100;            // multiplier updates every 100ms
const POST_CRASH_PAUSE_MS = 4000; // pause before next round starts
const MAX_MULTIPLIER_CAP = 50;   // safety ceiling so a round can't run forever

let ioRef = null;
let phase = 'waiting';       // 'waiting' | 'flying' | 'crashed'
let roundId = 0;
let phaseStartedAt = Date.now();
let crashPoint = 1.0;
let currentMultiplier = 1.0;
let tickTimer = null;
let phaseTimer = null;

// players currently in the active/upcoming round:
// Map<userId, { username, bet, autoCashout, cashedOutAt: number|null, status: 'in'|'cashed'|'lost' }>
let players = new Map();

function initPlaneCrash(io) {
    ioRef = io;
    startWaitingPhase();
}

// ------------------------------------------------------------
// Generates how high the multiplier climbs before crashing.
// Uses a standard "provably fair"-style curve: higher
// multipliers are exponentially less likely, which naturally
// produces roughly a 5% chance of reaching any "typical" cashout
// target players are likely to set (around 2x-3x), matching the
// site's stated 5% win chance on the other games.
// ------------------------------------------------------------
function generateCrashPoint() {
    // r is uniform(0,1); 0.95/r gives a long-tail distribution
    // where low multipliers are common and high ones are rare.
    // This is tuned so P(crash >= 2x) is roughly 5%.
    const r = Math.max(0.0001, Math.random());
    let point = (0.95 * WIN_CHANCE) / r + 1;
    point = Math.min(point, MAX_MULTIPLIER_CAP);
    return Math.round(point * 100) / 100;
}

function broadcast(event, payload) {
    if (ioRef) ioRef.to('plane-crash-room').emit(event, payload);
}

// ------------------------------------------------------------
// PHASE 1: WAITING — betting window open
// ------------------------------------------------------------
function startWaitingPhase() {
    roundId += 1;
    phase = 'waiting';
    phaseStartedAt = Date.now();
    currentMultiplier = 1.0;
    players = new Map();

    broadcast('plane-phase', {
        phase: 'waiting',
        roundId,
        waitingMs: WAITING_MS,
        startedAt: phaseStartedAt
    });

    clearTimeout(phaseTimer);
    phaseTimer = setTimeout(startFlyingPhase, WAITING_MS);
}

// ------------------------------------------------------------
// PHASE 2: FLYING — multiplier climbs, players can cash out
// ------------------------------------------------------------
function startFlyingPhase() {
    phase = 'flying';
    phaseStartedAt = Date.now();
    crashPoint = generateCrashPoint();

    broadcast('plane-phase', {
        phase: 'flying',
        roundId,
        startedAt: phaseStartedAt
    });

    clearInterval(tickTimer);
    tickTimer = setInterval(() => {
        const elapsedSec = (Date.now() - phaseStartedAt) / 1000;
        // Multiplier climbs roughly exponentially, like a real
        // crash-game curve: starts slow, accelerates.
        currentMultiplier = Math.min(
            MAX_MULTIPLIER_CAP,
            Math.pow(Math.E, 0.18 * elapsedSec)
        );
        currentMultiplier = Math.round(currentMultiplier * 100) / 100;

        // Fire any auto-cashouts that were reached this tick
        players.forEach((p, userId) => {
            if (p.status === 'in' && p.autoCashout && currentMultiplier >= p.autoCashout) {
                cashOutPlayer(userId, p.autoCashout, true);
            }
        });

        if (currentMultiplier >= crashPoint) {
            crashNow();
            return;
        }

        broadcast('plane-tick', { roundId, multiplier: currentMultiplier });
    }, TICK_MS);
}

// ------------------------------------------------------------
// PHASE 3: CRASHED — settle everyone still "in"
// ------------------------------------------------------------
function crashNow() {
    clearInterval(tickTimer);
    phase = 'crashed';
    phaseStartedAt = Date.now();
    currentMultiplier = crashPoint;

    const results = [];
    players.forEach((p, userId) => {
        if (p.status === 'in') {
            p.status = 'lost';
            // Bet was already taken at bet time — nothing further
            // to deduct; they simply don't get a payout.
            pushNotification(userId, `Plane Crash: the plane crashed at ${crashPoint.toFixed(2)}x before you cashed out. You lost 🪙 ${p.bet}.`, '/games#crash');
        }
        results.push({
            username: p.username,
            bet: p.bet,
            status: p.status,
            cashedOutAt: p.cashedOutAt
        });
    });

    broadcast('plane-phase', {
        phase: 'crashed',
        roundId,
        crashPoint,
        results
    });

    clearTimeout(phaseTimer);
    phaseTimer = setTimeout(startWaitingPhase, POST_CRASH_PAUSE_MS);
}

// ------------------------------------------------------------
// Called by a manual "Cash Out" click, or automatically by the
// flying-phase tick loop when a player's auto-cashout target hits.
// ------------------------------------------------------------
function cashOutPlayer(userId, atMultiplier, isAuto = false) {
    const p = players.get(userId);
    if (!p || p.status !== 'in') return { ok: false, error: 'You are not in this round.' };
    if (phase !== 'flying') return { ok: false, error: 'The round is not currently flying.' };

    p.status = 'cashed';
    p.cashedOutAt = atMultiplier;
    const payout = Math.floor(p.bet * atMultiplier);
    adjustCoins(userId, payout, 'game_payout', `Plane Crash cash-out at ${atMultiplier.toFixed(2)}x`);

    broadcast('plane-cashout', {
        roundId,
        username: p.username,
        multiplier: atMultiplier,
        payout,
        auto: isAuto
    });

    return { ok: true, payout, multiplier: atMultiplier };
}

// ------------------------------------------------------------
// PUBLIC API used by routes/games.js
// ------------------------------------------------------------

// Place a bet during the waiting phase only.
function joinRound(userId, username, betAmount, autoCashout) {
    if (phase !== 'waiting') {
        return { ok: false, error: 'Betting is closed for this round — wait for the next one.' };
    }
    if (players.has(userId)) {
        return { ok: false, error: 'You already placed a bet this round.' };
    }
    if (!Number.isInteger(betAmount) || betAmount < Number(process.env.MIN_GAME_BET || 10)) {
        return { ok: false, error: `Minimum bet is ${process.env.MIN_GAME_BET || 10} coins.` };
    }
    const balance = getBalance(userId);
    if (balance < betAmount) {
        return { ok: false, error: 'Not enough coins for that bet.' };
    }
    const auto = autoCashout && autoCashout > 1 ? Number(autoCashout) : null;

    adjustCoins(userId, -betAmount, 'game_bet', 'Plane Crash bet');
    players.set(userId, {
        username,
        bet: betAmount,
        autoCashout: auto,
        cashedOutAt: null,
        status: 'in'
    });

    broadcast('plane-player-joined', {
        roundId,
        username,
        bet: betAmount,
        playerCount: players.size
    });

    return { ok: true, newBalance: getBalance(userId) };
}

// Manual cash-out request from a player while flying.
function requestCashOut(userId) {
    return cashOutPlayer(userId, currentMultiplier, false);
}

// Snapshot of current round state — sent to anyone who just
// opened the Games page mid-round so their UI matches everyone else's.
function getState() {
    return {
        phase,
        roundId,
        multiplier: currentMultiplier,
        waitingMs: WAITING_MS,
        phaseStartedAt,
        playerCount: players.size
    };
}

module.exports = { initPlaneCrash, joinRound, requestCashOut, getState, WIN_CHANCE };
