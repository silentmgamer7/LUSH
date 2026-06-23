// ============================================================
// FILE: public/js/games.js
// PURPOSE: Drives every gambling mini-game on /games:
//          Prediction, Coinflip, Dice, Slots, Roulette, and the
//          shared live Plane Crash. Each instant game:
//          1. Validates the bet amount client-side (min 10)
//          2. Calls the matching /games/api/* endpoint
//          3. Plays a realistic animation matched to the result
//          4. Reveals win/lose, updates navbar coin balance
//          Plane Crash works differently — see the dedicated
//          section below, driven by Socket.IO broadcasts from
//          the single shared round running on the server.
// NEW CODERS: actual win/lose odds are decided SERVER-SIDE in
//             utils/games.js / utils/planeCrash.js — animations
//             here are cosmetic and always resolve to match the
//             real result already returned by the server. Odds
//             are intentionally never shown to the player.
// ============================================================

(function () {
    let predictGuess = 'high';
    let coinflipCall = 'heads';
    let rouletteType = 'color';
    let rouletteValue = 'red';
    let MIN_BET = 10;

    const SLOT_SYMBOLS = ['🍒', '🍋', '🍇', '🔔', '⭐', '💎', '7️⃣', '🍀'];

    // ---------------- TAB SWITCHING ----------------
    function initTabs() {
        document.getElementById('gameTabs').addEventListener('click', (e) => {
            const tab = e.target.closest('.game-tab');
            if (!tab) return;
            document.querySelectorAll('.game-tab').forEach(t => t.classList.remove('active'));
            document.querySelectorAll('.game-panel').forEach(p => p.classList.remove('active'));
            tab.classList.add('active');
            document.getElementById(`panel-${tab.dataset.game}`).classList.add('active');
        });

        // Deep-link support: /games#slots opens the Slots tab directly
        const hash = window.location.hash.replace('#', '');
        if (hash) {
            const tab = document.querySelector(`.game-tab[data-game="${hash}"]`);
            if (tab) tab.click();
        }
    }

    function initChoiceButtons() {
        document.querySelectorAll('#panel-predict .choice-row').forEach(row => {
            row.addEventListener('click', (e) => {
                const btn = e.target.closest('.choice-btn');
                if (!btn) return;
                row.querySelectorAll('.choice-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                if (btn.dataset.guess) predictGuess = btn.dataset.guess;
            });
        });
        document.querySelectorAll('#panel-coinflip .choice-row').forEach(row => {
            row.addEventListener('click', (e) => {
                const btn = e.target.closest('.choice-btn');
                if (!btn) return;
                row.querySelectorAll('.choice-btn').forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                if (btn.dataset.call) coinflipCall = btn.dataset.call;
            });
        });
    }

    function requireLogin() {
        if (!BAU.getUser()) {
            BAU.toast('Log in to play.', 'error');
            window.location.href = '/login';
            return true;
        }
        return false;
    }

    function validBet(betInputId, resultElId) {
        const val = parseInt(document.getElementById(betInputId).value, 10);
        const resultEl = document.getElementById(resultElId);
        if (isNaN(val) || val < MIN_BET) {
            resultEl.textContent = `Minimum bet is ${MIN_BET} coins.`;
            resultEl.className = 'game-result lose';
            return null;
        }
        const me = BAU.getUser();
        if (me && val > me.coins) {
            resultEl.textContent = 'Not enough coins for that bet.';
            resultEl.className = 'game-result lose';
            return null;
        }
        return val;
    }

    function celebrateWin(message) {
        const overlay = document.getElementById('gameWinOverlay');
        const burst = document.getElementById('gameWinBurst');
        document.getElementById('gameWinMessage').textContent = message;
        burst.innerHTML = '';
        for (let i = 0; i < 50; i++) {
            const p = document.createElement('div');
            p.className = 'ember-particle';
            p.style.left = Math.random() * 100 + '%';
            p.style.animationDelay = (Math.random() * 0.7) + 's';
            p.style.background = Math.random() > 0.5 ? 'var(--accent-gold)' : 'var(--accent-blaze)';
            burst.appendChild(p);
        }
        overlay.classList.add('show');
        setTimeout(() => overlay.classList.remove('show'), 2600);
    }

    // ---------------- PREDICTION ----------------
    async function playPredict() {
        if (requireLogin()) return;
        const bet = validBet('predictBet', 'predictResultMsg');
        if (bet === null) return;

        const btn = document.getElementById('predictPlayBtn');
        btn.disabled = true;
        const wheel = document.getElementById('predictWheel');
        const numEl = document.getElementById('predictResultNum');
        wheel.classList.remove('spinning');
        void wheel.offsetWidth;
        wheel.classList.add('spinning');

        const data = await BAU.api('/games/api/predict', { method: 'POST', body: { bet, guess: predictGuess } });
        await new Promise(r => setTimeout(r, 2200));
        wheel.classList.remove('spinning');

        const resultEl = document.getElementById('predictResultMsg');
        if (!data.ok) {
            resultEl.textContent = data.error;
            resultEl.className = 'game-result lose';
            btn.disabled = false;
            return;
        }

        numEl.textContent = data.roll;

        if (data.won) {
            resultEl.textContent = `🎉 Landed on ${data.roll}! You won 🪙 ${data.payout}!`;
            resultEl.className = 'game-result win';
            celebrateWin(`+🪙 ${data.payout} COINS!`);
        } else {
            resultEl.textContent = `Landed on ${data.roll}. No win this time — try again!`;
            resultEl.className = 'game-result lose';
        }
        btn.disabled = false;
        BAU.init();
    }

    // ---------------- COINFLIP ----------------
    async function playCoinflip() {
        if (requireLogin()) return;
        const bet = validBet('coinflipBet', 'coinflipResultMsg');
        if (bet === null) return;

        const btn = document.getElementById('coinflipPlayBtn');
        btn.disabled = true;
        const coin = document.getElementById('coinFlip3d');
        coin.classList.remove('flipping');
        void coin.offsetWidth;
        coin.classList.add('flipping');

        const data = await BAU.api('/games/api/coinflip', { method: 'POST', body: { bet, call: coinflipCall } });
        await new Promise(r => setTimeout(r, 1850));

        const resultEl = document.getElementById('coinflipResultMsg');
        if (!data.ok) {
            resultEl.textContent = data.error;
            resultEl.className = 'game-result lose';
            btn.disabled = false;
            return;
        }

        coin.style.transform = data.outcome === 'heads' ? 'rotateY(0deg)' : 'rotateY(180deg)';

        if (data.won) {
            resultEl.textContent = `🎉 It landed on ${data.outcome}! You won 🪙 ${data.payout}!`;
            resultEl.className = 'game-result win';
            celebrateWin(`+🪙 ${data.payout} COINS!`);
        } else {
            resultEl.textContent = `It landed on ${data.outcome}. Better luck next flip!`;
            resultEl.className = 'game-result lose';
        }
        btn.disabled = false;
        BAU.init();
    }

    // ---------------- DICE ----------------
    async function playDice() {
        if (requireLogin()) return;
        const bet = validBet('diceBet', 'diceResultMsg');
        if (bet === null) return;

        const btn = document.getElementById('dicePlayBtn');
        btn.disabled = true;
        const cube = document.getElementById('diceCube');
        cube.classList.remove('rolling');
        void cube.offsetWidth;
        cube.classList.add('rolling');

        const data = await BAU.api('/games/api/dice', { method: 'POST', body: { bet } });
        await new Promise(r => setTimeout(r, 950));

        const resultEl = document.getElementById('diceResultMsg');
        if (!data.ok) {
            resultEl.textContent = data.error;
            resultEl.className = 'game-result lose';
            btn.disabled = false;
            return;
        }

        document.getElementById('diceResultNum').textContent = data.roll;

        if (data.won) {
            resultEl.textContent = `🎉 Natural 20! You won 🪙 ${data.payout}!`;
            resultEl.className = 'game-result win';
            celebrateWin(`+🪙 ${data.payout} COINS!`);
        } else {
            resultEl.textContent = `Rolled ${data.roll}. Needed a 20 — try again!`;
            resultEl.className = 'game-result lose';
        }
        btn.disabled = false;
        BAU.init();
    }

    // ---------------- SLOTS ----------------
    // Builds a long vertical strip of random symbols ending in the
    // server-determined final 3 symbols, then animates it scrolling
    // upward and decelerating to a stop — like a real slot reel.
    function buildReelStrip(stripEl, finalSymbol) {
        const symbolsInStrip = 24;
        let html = '';
        for (let i = 0; i < symbolsInStrip - 1; i++) {
            html += `<div class="slot-symbol">${SLOT_SYMBOLS[Math.floor(Math.random() * SLOT_SYMBOLS.length)]}</div>`;
        }
        html += `<div class="slot-symbol">${finalSymbol}</div>`;
        stripEl.innerHTML = html;
        stripEl.style.transform = 'translateY(0)';
        return symbolsInStrip;
    }

    async function playSlots() {
        if (requireLogin()) return;
        const bet = validBet('slotsBet', 'slotsResultMsg');
        if (bet === null) return;

        const btn = document.getElementById('slotsPlayBtn');
        btn.disabled = true;
        document.getElementById('slotsResultMsg').textContent = '';
        document.getElementById('slotsResultMsg').className = 'game-result';

        const data = await BAU.api('/games/api/slots', { method: 'POST', body: { bet } });
        if (!data.ok) {
            document.getElementById('slotsResultMsg').textContent = data.error;
            document.getElementById('slotsResultMsg').className = 'game-result lose';
            btn.disabled = false;
            return;
        }

        // Spin each reel with a slightly staggered stop time, like a
        // real machine — reel 1 stops first, then 2, then 3.
        const strips = [document.getElementById('slotStrip0'), document.getElementById('slotStrip1'), document.getElementById('slotStrip2')];
        const stopDelays = [1000, 1450, 1900];

        strips.forEach((strip, i) => {
            const count = buildReelStrip(strip, data.reels[i]);
            strip.classList.remove('settling');
            strip.classList.add('spinning');
            setTimeout(() => {
                strip.classList.remove('spinning');
                strip.classList.add('settling');
                const finalOffset = (count - 1) * 86;
                strip.style.transform = `translateY(-${finalOffset}px)`;
            }, stopDelays[i]);
        });

        await new Promise(r => setTimeout(r, stopDelays[2] + 1150));

        const resultEl = document.getElementById('slotsResultMsg');
        const machine = document.querySelector('.slot-machine');
        if (data.won) {
            machine.classList.remove('win-glow');
            void machine.offsetWidth;
            machine.classList.add('win-glow');
            resultEl.textContent = `🎉 ${data.reels.join(' ')} — JACKPOT! You won 🪙 ${data.payout}!`;
            resultEl.className = 'game-result win';
            celebrateWin(`+🪙 ${data.payout} COINS!`);
        } else {
            resultEl.textContent = `${data.reels.join(' ')} — no match. Try again!`;
            resultEl.className = 'game-result lose';
        }
        btn.disabled = false;
        BAU.init();
    }

    // ---------------- ROULETTE ----------------
    function initRouletteControls() {
        const typeRow = document.getElementById('rouletteTypeRow');
        const valueWrap = document.getElementById('rouletteValueWrap');
        const valueRow = document.getElementById('rouletteValueRow');

        typeRow.addEventListener('click', (e) => {
            const btn = e.target.closest('.choice-btn');
            if (!btn) return;
            typeRow.querySelectorAll('.choice-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            rouletteType = btn.dataset.type;

            if (rouletteType === 'color') {
                valueRow.innerHTML = `
                    <button class="choice-btn active" data-value="red">🔴 Red</button>
                    <button class="choice-btn" data-value="black">⚫ Black</button>`;
                rouletteValue = 'red';
            } else if (rouletteType === 'parity') {
                valueRow.innerHTML = `
                    <button class="choice-btn active" data-value="odd">Odd</button>
                    <button class="choice-btn" data-value="even">Even</button>`;
                rouletteValue = 'odd';
            } else {
                valueRow.innerHTML = `<input type="number" id="rouletteNumberInput" min="0" max="36" value="7" style="text-align:center;">`;
                rouletteValue = '7';
            }
        });

        valueWrap.addEventListener('click', (e) => {
            const btn = e.target.closest('.choice-btn');
            if (!btn) return;
            valueRow.querySelectorAll('.choice-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            rouletteValue = btn.dataset.value;
        });

        valueWrap.addEventListener('input', (e) => {
            if (e.target.id === 'rouletteNumberInput') rouletteValue = e.target.value;
        });
    }

    // Roulette has 37 pockets (0-36) arranged around the wheel.
    // We rotate the wheel so the landing pocket ends up under the
    // fixed top pointer, plus several extra full spins for drama.
    const ROULETTE_ORDER = [0,32,15,19,4,21,2,25,17,34,6,27,13,36,11,30,8,23,10,5,24,16,33,1,20,14,31,9,22,18,29,7,28,12,35,3,26];

    async function playRoulette() {
        if (requireLogin()) return;
        const bet = validBet('rouletteBet', 'rouletteResultMsg');
        if (bet === null) return;

        const btn = document.getElementById('roulettePlayBtn');
        btn.disabled = true;
        document.getElementById('rouletteResultBadge').style.display = 'none';

        const data = await BAU.api('/games/api/roulette', { method: 'POST', body: { bet, betType: rouletteType, betValue: rouletteValue } });
        if (!data.ok) {
            document.getElementById('rouletteResultMsg').textContent = data.error;
            document.getElementById('rouletteResultMsg').className = 'game-result lose';
            btn.disabled = false;
            return;
        }

        const wheel = document.getElementById('rouletteWheel');
        const ball = document.getElementById('rouletteBall');
        const pocketIndex = ROULETTE_ORDER.indexOf(data.landed);
        const pocketDeg = (360 / 37) * pocketIndex;
        // Spin several full rotations then land precisely on the pocket
        const finalDeg = 360 * 6 + (360 - pocketDeg);
        const ballFinalDeg = -(360 * 8 + pocketDeg);

        wheel.style.setProperty('--roulette-final-deg', finalDeg + 'deg');
        ball.style.setProperty('--roulette-ball-final-deg', ballFinalDeg + 'deg');
        wheel.classList.remove('spinning');
        ball.classList.remove('spinning');
        void wheel.offsetWidth;
        wheel.classList.add('spinning');
        ball.classList.add('spinning');

        await new Promise(r => setTimeout(r, 3700));

        const badge = document.getElementById('rouletteResultBadge');
        badge.style.display = 'inline-block';
        badge.className = `roulette-result-badge ${data.color}`;
        badge.textContent = `${data.landed} ${data.color.toUpperCase()}`;

        const resultEl = document.getElementById('rouletteResultMsg');
        if (data.won) {
            resultEl.textContent = `🎉 Ball landed on ${data.landed}! You won 🪙 ${data.payout}!`;
            resultEl.className = 'game-result win';
            celebrateWin(`+🪙 ${data.payout} COINS!`);
        } else {
            resultEl.textContent = `Ball landed on ${data.landed} (${data.color}). Try again!`;
            resultEl.className = 'game-result lose';
        }
        btn.disabled = false;
        BAU.init();
    }

    // ================================================================
    // PLANE CRASH — shared LIVE round, driven by Socket.IO broadcasts
    // from the single running game engine on the server
    // (utils/planeCrash.js). Every visitor watching this tab sees
    // the exact same plane, multiplier, and crash point in real time.
    // ================================================================
    let planeSocket = null;
    let planeJoinedThisRound = false;
    let planeCashedOutThisRound = false;

    function planeSetPhaseLabel(text) {
        document.getElementById('planePhaseLabel').textContent = text;
    }

    function planeResetVisuals() {
        const icon = document.getElementById('planeIcon');
        icon.classList.remove('crashed-anim');
        icon.style.left = '30px';
        icon.style.bottom = '30px';
        document.getElementById('planeTrail').style.width = '4px';
        document.getElementById('planeTrail').style.height = '4px';
        const multEl = document.getElementById('planeMultiplier');
        multEl.textContent = '1.00x';
        multEl.className = 'plane-multiplier';
        document.getElementById('planeCountdownFill').style.width = '100%';
    }

    function planeUpdatePosition(multiplier) {
        // Map multiplier (1x - ~10x typical range) to a flight path
        // across the sky scene, climbing up and to the right.
        const progress = Math.min(1, (multiplier - 1) / 9);
        const left = 30 + progress * 75; // percent-ish via px approximation below
        const stage = document.getElementById('planeSky');
        const w = stage.clientWidth;
        const h = stage.clientHeight;
        const x = 30 + progress * (w - 90);
        const y = 30 + progress * (h - 90);

        const icon = document.getElementById('planeIcon');
        icon.style.left = x + 'px';
        icon.style.bottom = y + 'px';

        const trail = document.getElementById('planeTrail');
        trail.style.width = x + 'px';
        trail.style.height = y + 'px';
        trail.style.borderBottomLeftRadius = '0';
        trail.style.transform = `scaleY(1)`;
        trail.style.borderBottom = '3px dashed rgba(255,184,0,0.5)';
        trail.style.clipPath = `polygon(0 100%, 0 calc(100% - ${y}px), ${x}px calc(100% - ${y}px), ${x}px 100%)`;
    }

    function planeRenderPlayers(playersInfo) {
        // playersInfo is optional array from crash results; while
        // flying we just track joins via chips appended live.
    }

    function initPlaneCrashSocket() {
        if (typeof io === 'undefined') return; // socket.io script not loaded
        planeSocket = io();
        planeSocket.emit('watch-plane-crash');

        // Sync to whatever round is already happening when the page loads
        BAU.api('/games/api/plane-crash/state').then(data => {
            if (!data.ok) return;
            const s = data.state;
            if (s.phase === 'waiting') {
                planeSetPhaseLabel('Betting open — place your bet!');
            } else if (s.phase === 'flying') {
                planeSetPhaseLabel('In flight! Cash out before it crashes.');
                document.getElementById('planeMultiplier').textContent = s.multiplier.toFixed(2) + 'x';
                planeUpdatePosition(s.multiplier);
            } else {
                planeSetPhaseLabel('Round just crashed — next one starting soon...');
            }
        });

        planeSocket.on('plane-phase', (payload) => {
            const joinBtn = document.getElementById('crashJoinBtn');
            const cashoutBtn = document.getElementById('crashCashoutBtn');
            const resultEl = document.getElementById('crashResultMsg');

            if (payload.phase === 'waiting') {
                planeJoinedThisRound = false;
                planeCashedOutThisRound = false;
                planeResetVisuals();
                planeSetPhaseLabel('Betting open — place your bet!');
                document.getElementById('planePlayers').innerHTML = '';
                joinBtn.style.display = 'block';
                joinBtn.disabled = false;
                joinBtn.textContent = 'Place Bet — Joins Next Round';
                cashoutBtn.style.display = 'none';
                resultEl.textContent = '';
                resultEl.className = 'game-result';

                // Animate the countdown bar draining over the waiting window
                const fill = document.getElementById('planeCountdownFill');
                fill.style.transition = 'none';
                fill.style.width = '100%';
                void fill.offsetWidth;
                fill.style.transition = `width ${payload.waitingMs}ms linear`;
                fill.style.width = '0%';

            } else if (payload.phase === 'flying') {
                planeSetPhaseLabel('In flight! Cash out before it crashes.');
                joinBtn.style.display = 'none';
                if (planeJoinedThisRound && !planeCashedOutThisRound) {
                    cashoutBtn.style.display = 'block';
                    cashoutBtn.disabled = false;
                    cashoutBtn.textContent = 'Cash Out Now 💰';
                }

            } else if (payload.phase === 'crashed') {
                const icon = document.getElementById('planeIcon');
                icon.classList.add('crashed-anim');
                const multEl = document.getElementById('planeMultiplier');
                multEl.textContent = payload.crashPoint.toFixed(2) + 'x';
                multEl.className = 'plane-multiplier crashed';
                planeSetPhaseLabel(`Crashed at ${payload.crashPoint.toFixed(2)}x`);
                cashoutBtn.style.display = 'none';
                joinBtn.style.display = 'block';
                joinBtn.disabled = true;
                joinBtn.textContent = 'Round over — waiting for next round...';

                if (planeJoinedThisRound && !planeCashedOutThisRound) {
                    resultEl.textContent = `The plane crashed at ${payload.crashPoint.toFixed(2)}x before you cashed out. Better luck next round!`;
                    resultEl.className = 'game-result lose';
                }

                if (payload.results) {
                    document.getElementById('planePlayers').innerHTML = payload.results.map(p => `
                        <span class="plane-player-chip ${p.status}">${BAU.escapeHtml(p.username)} — 🪙${p.bet}${p.cashedOutAt ? ' @ ' + p.cashedOutAt.toFixed(2) + 'x' : ''}</span>
                    `).join('');
                }

                BAU.init();
            }
        });

        planeSocket.on('plane-tick', (payload) => {
            const multEl = document.getElementById('planeMultiplier');
            multEl.textContent = payload.multiplier.toFixed(2) + 'x';
            planeUpdatePosition(payload.multiplier);
        });

        planeSocket.on('plane-player-joined', (payload) => {
            const players = document.getElementById('planePlayers');
            const chip = document.createElement('span');
            chip.className = 'plane-player-chip';
            chip.textContent = `${payload.username} — 🪙${payload.bet}`;
            players.appendChild(chip);
        });

        planeSocket.on('plane-cashout', (payload) => {
            const me = BAU.getUser();
            if (me && payload.username === me.username) {
                planeCashedOutThisRound = true;
                document.getElementById('crashCashoutBtn').style.display = 'none';
                const resultEl = document.getElementById('crashResultMsg');
                resultEl.textContent = `🎉 Cashed out at ${payload.multiplier.toFixed(2)}x! You won 🪙 ${payload.payout}!`;
                resultEl.className = 'game-result win';
                celebrateWin(`+🪙 ${payload.payout} COINS!`);
                BAU.init();
            }
        });
    }

    async function planeJoin() {
        if (requireLogin()) return;
        const bet = validBet('crashBet', 'crashResultMsg');
        if (bet === null) return;
        const autoCashout = document.getElementById('crashAutoCashout').value || null;

        const btn = document.getElementById('crashJoinBtn');
        btn.disabled = true;
        btn.textContent = 'Joining...';

        const data = await BAU.api('/games/api/plane-crash/join', { method: 'POST', body: { bet, autoCashout } });
        if (data.ok) {
            planeJoinedThisRound = true;
            btn.textContent = "You're in! Waiting for takeoff...";
            document.getElementById('crashResultMsg').textContent = '';
            BAU.init();
        } else {
            document.getElementById('crashResultMsg').textContent = data.error;
            document.getElementById('crashResultMsg').className = 'game-result lose';
            btn.disabled = false;
            btn.textContent = 'Place Bet — Joins Next Round';
        }
    }

    async function planeCashOut() {
        const btn = document.getElementById('crashCashoutBtn');
        btn.disabled = true;
        btn.textContent = 'Cashing out...';
        const data = await BAU.api('/games/api/plane-crash/cashout', { method: 'POST' });
        if (!data.ok) {
            document.getElementById('crashResultMsg').textContent = data.error;
            document.getElementById('crashResultMsg').className = 'game-result lose';
            btn.disabled = false;
            btn.textContent = 'Cash Out Now 💰';
        }
        // success case is handled by the 'plane-cashout' socket event
        // so every viewer (not just this one) sees it happen live
    }

    document.addEventListener('DOMContentLoaded', async () => {
        // Fetch min bet (NOT odds) so every input's hint stays accurate
        // even if the admin changes MIN_GAME_BET in .env later.
        const config = await BAU.api('/games/api/config');
        if (config.ok) MIN_BET = config.minBet;

        initTabs();
        initChoiceButtons();
        initRouletteControls();
        initPlaneCrashSocket();

        document.getElementById('predictPlayBtn').addEventListener('click', playPredict);
        document.getElementById('coinflipPlayBtn').addEventListener('click', playCoinflip);
        document.getElementById('dicePlayBtn').addEventListener('click', playDice);
        document.getElementById('slotsPlayBtn').addEventListener('click', playSlots);
        document.getElementById('roulettePlayBtn').addEventListener('click', playRoulette);
        document.getElementById('crashJoinBtn').addEventListener('click', planeJoin);
        document.getElementById('crashCashoutBtn').addEventListener('click', planeCashOut);
    });
})();
