// ============================================================
// FILE: public/js/home.js
// PURPOSE: Homepage logic.
//   - Logged IN  → personalized greeting + coin balance,
//     NO generic Browse/Play/Manage buttons (per spec) —
//     shows live activity instead: live bids + plane crash status
//   - Logged OUT → sign-up / log-in CTAs only
//   - Always: live auction cards + shop stat counter
// ============================================================

(function () {
    function paintWelcome() {
        const heading = document.getElementById('welcomeHeading');
        const sub = document.getElementById('welcomeSub');
        const actions = document.getElementById('heroActions');
        const u = BAU.getUser();

        if (u) {
            heading.textContent = `Welcome back, ${u.username}!`;
            sub.textContent = `Balance: 💵 ${u.coins.toLocaleString()} coins.`;
            // NO generic browse/play/manage buttons — show live panel instead
            actions.innerHTML = '';
        } else {
            heading.textContent = 'LUSH — Bid. Win. Play.';
            sub.textContent = 'The live marketplace and coin games hub. Sign up free and start in minutes.';
            actions.innerHTML = `
                <a href="/signup" class="btn btn-primary">Create Free Account</a>
                <a href="/login" class="btn btn-secondary">Log In</a>
            `;
        }
    }

    async function loadFeaturedAuctions() {
        const mount = document.getElementById('featuredAuctions');
        const data = await BAU.api('/auctions/api/list?status=active');
        if (!data.ok || data.auctions.length === 0) {
            mount.innerHTML = `<div class="empty-state"><h3>No live auctions right now</h3><p>Check back soon, or <a href="/auctions/create" style="color:var(--accent-gold)">be the first to list an item</a>.</p></div>`;
            const el = document.getElementById('statAuctions');
            if (el) el.textContent = '0';
            return;
        }
        const featured = data.auctions.slice(0, 6);
        mount.innerHTML = featured.map(AuctionHelpers.auctionCardHtml).join('');
        const el = document.getElementById('statAuctions');
        if (el) el.textContent = data.auctions.length;

        setInterval(() => {
            document.querySelectorAll('.auction-card').forEach(card => {
                const id = card.dataset.auctionId;
                const auction = featured.find(a => String(a.id) === id);
                if (!auction) return;
                const cd = AuctionHelpers.getCountdown(auction.ends_at);
                const timerEl = card.querySelector('.card-timer');
                if (timerEl) {
                    timerEl.textContent = `⏱ ${cd.text}`;
                    timerEl.classList.toggle('ending-soon', cd.isEndingSoon);
                }
            });
        }, 1000);
    }

    async function loadShopStat() {
        const data = await BAU.api('/shop/api/list');
        const el = document.getElementById('statShop');
        if (el) el.textContent = data.ok ? data.items.length : '0';
    }

    // Live Plane Crash status banner (shows phase + multiplier)
    function startPlaneCrashWidget() {
        const widget = document.getElementById('planeCrashWidget');
        if (!widget) return;

        const socket = window.io ? io() : null;
        if (!socket) return;

        socket.emit('watch-plane-crash');

        // Sync to current round on join
        BAU.api('/games/api/plane-crash/state').then(data => {
            if (data.ok) updateCrashWidget(data.state, widget);
        });

        socket.on('plane-phase', d => updateCrashWidget(d, widget));
        socket.on('plane-tick', d => {
            const mult = widget.querySelector('.crash-live-mult');
            if (mult) mult.textContent = d.multiplier.toFixed(2) + 'x';
        });
    }

    function updateCrashWidget(state, widget) {
        if (!state) return;
        const { phase, multiplier, crashPoint } = state;
        if (phase === 'waiting') {
            widget.innerHTML = `<span class="crash-badge waiting">⏳ Waiting for players…</span><a href="/games#crash" class="btn btn-primary btn-sm" style="margin-left:12px;">Join Round →</a>`;
        } else if (phase === 'flying') {
            widget.innerHTML = `<span class="crash-badge flying">✈️ Flying —</span><span class="crash-live-mult" style="font-family:var(--font-mono);color:var(--accent-mint);font-weight:700;font-size:1.1rem;margin:0 8px;">${(multiplier||1).toFixed(2)}x</span><a href="/games#crash" class="btn btn-primary btn-sm" style="margin-left:8px;">Cash Out →</a>`;
        } else if (phase === 'crashed') {
            widget.innerHTML = `<span class="crash-badge crashed">💥 Crashed at ${crashPoint}x</span>`;
        }
    }

    document.addEventListener('DOMContentLoaded', async () => {
        await new Promise(r => setTimeout(r, 80));
        paintWelcome();
        loadFeaturedAuctions();
        loadShopStat();
        startPlaneCrashWidget();
    });
})();
