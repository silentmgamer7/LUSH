// ============================================================
// FILE: public/js/auction-detail.js
// PURPOSE: Powers the single auction page:
//          - loads auction + bid history
//          - live-updates the current bid via Socket.IO when
//            ANY user (including others in different tabs) bids
//          - submits the logged-in user's bid
//          - runs the countdown + ember progress bar
//          - shows an animated celebration when the auction ends
//            and the viewer is the winner
// ============================================================

(function () {
    const auctionId = window.location.pathname.split('/').pop();
    let auction = null;
    let totalDurationMs = 1;
    let countdownInterval = null;
    let socket = null;

    async function load() {
        const data = await BAU.api(`/auctions/api/${auctionId}`);
        if (!data.ok) {
            document.getElementById('loadingState').innerHTML = `<h3>Auction not found</h3>`;
            return;
        }
        auction = data.auction;
        totalDurationMs = new Date(auction.ends_at.replace(' ', 'T') + 'Z').getTime() - new Date(auction.created_at.replace(' ', 'T') + 'Z').getTime();

        document.getElementById('loadingState').style.display = 'none';
        document.getElementById('detailGrid').style.display = 'grid';

        renderStatic();
        renderBidHistory(data.bids);
        startCountdown();
        connectSocket();
    }

    function renderStatic() {
        document.title = `${auction.title} — LUSH`;
        const imgMount = document.getElementById('detailImage');
        renderMedia('photo');

        // Only show the photo/video tab switcher if a video was uploaded.
        const mediaTabs = document.getElementById('mediaTabs');
        if (auction.video_url) {
            mediaTabs.style.display = 'flex';
        } else {
            mediaTabs.style.display = 'none';
        }

        document.getElementById('itemTitle').textContent = auction.title;
        document.getElementById('itemSeller').textContent = `Sold by ${auction.seller_name}`;
        document.getElementById('itemDesc').textContent = auction.description;
        document.getElementById('currentBidAmount').textContent = `🪙 ${auction.current_bid.toLocaleString()}`;

        const winnerRow = document.getElementById('currentWinnerRow');
        winnerRow.textContent = auction.current_winner_name ? `Highest bidder: ${auction.current_winner_name}` : 'No bids yet';

        const me = BAU.getUser();
        const bidWrap = document.getElementById('bidFormWrap');
        const statusBadge = document.getElementById('statusBadge');

        if (auction.status !== 'active') {
            statusBadge.textContent = '● Ended';
            statusBadge.className = 'badge';
            bidWrap.innerHTML = `<p class="bid-hint">This auction has ended.</p>`;
        } else if (!me) {
            bidWrap.innerHTML = `<p class="bid-hint">You need to <a href="/login" style="color:var(--accent-gold)">log in</a> to place a bid.</p>`;
        } else if (me.id === auction.seller_id) {
            bidWrap.innerHTML = `<p class="bid-hint">This is your own listing — you can't bid on it.</p>`;
        } else {
            document.getElementById('bidAmount').min = auction.current_bid + 1;
            document.getElementById('bidAmount').placeholder = `More than ${auction.current_bid}`;
        }
    }

    // Switches the main visual between the uploaded photo and video.
    function renderMedia(type) {
        const imgMount = document.getElementById('detailImage');
        if (type === 'video' && auction.video_url) {
            imgMount.innerHTML = `<video src="${auction.video_url}" controls playsinline></video>`;
        } else if (auction.image_url) {
            imgMount.innerHTML = `<img src="${auction.image_url}" alt="${BAU.escapeHtml(auction.title)}">`;
        } else {
            imgMount.innerHTML = '📦';
        }
    }

    function renderBidHistory(bids) {
        const mount = document.getElementById('bidHistoryList');
        if (!bids || bids.length === 0) {
            mount.innerHTML = `<p class="empty-mini">No bids yet — be the first!</p>`;
            return;
        }
        mount.innerHTML = bids.map(b => `
            <div class="bid-history-item">
                <span>${BAU.escapeHtml(b.username)}</span>
                <span class="bid-history-amount">🪙 ${b.amount.toLocaleString()}</span>
                <span class="bid-history-time">${BAU.timeAgo(b.created_at)}</span>
            </div>
        `).join('');
    }

    function startCountdown() {
        if (countdownInterval) clearInterval(countdownInterval);
        countdownInterval = setInterval(() => {
            const cd = AuctionHelpers.getCountdown(auction.ends_at);
            document.getElementById('countdownDisplay').textContent = cd.text;

            const pct = Math.max(0, Math.min(100, (cd.msLeft / totalDurationMs) * 100));
            const fill = document.getElementById('emberFill');
            fill.style.width = pct + '%';

            if (cd.isEnded && auction.status === 'active') {
                clearInterval(countdownInterval);
                document.getElementById('countdownDisplay').textContent = 'Auction ended — settling...';
                // The server-side scheduler settles within 15s; reload shortly after
                setTimeout(() => load(), 4000);
            }
        }, 1000);
    }

    function connectSocket() {
        socket = io();
        socket.emit('watch-auction', auctionId);

        socket.on('new-bid', (payload) => {
            if (String(payload.auctionId) !== String(auctionId)) return;
            auction.current_bid = payload.currentBid;
            auction.current_winner_name = payload.bidder;

            const amountEl = document.getElementById('currentBidAmount');
            amountEl.textContent = `🪙 ${payload.currentBid.toLocaleString()}`;
            amountEl.classList.remove('bump');
            void amountEl.offsetWidth; // restart animation
            amountEl.classList.add('bump');

            document.getElementById('currentWinnerRow').textContent = `Highest bidder: ${payload.bidder}`;

            BAU.api(`/auctions/api/${auctionId}`).then(data => {
                if (data.ok) renderBidHistory(data.bids);
            });
        });
    }

    async function placeBid() {
        const input = document.getElementById('bidAmount');
        const amount = parseInt(input.value, 10);
        const hint = document.getElementById('bidHint');
        hint.className = 'bid-hint';

        if (isNaN(amount) || amount <= 0) {
            hint.textContent = 'Enter a valid bid amount.';
            hint.classList.add('error');
            return;
        }

        const btn = document.getElementById('placeBidBtn');
        btn.disabled = true;
        btn.textContent = 'Placing bid...';

        const data = await BAU.api(`/auctions/api/${auctionId}/bid`, { method: 'POST', body: { amount } });

        btn.disabled = false;
        btn.textContent = 'Place Bid 🔥';

        if (data.ok) {
            input.value = '';
            hint.textContent = 'Bid placed! Watching for outbids...';
            BAU.toast('Bid placed!', 'success');
            // Refresh navbar coin pill
            BAU.init();
        } else {
            hint.textContent = data.error;
            hint.classList.add('error');
        }
    }

    document.addEventListener('DOMContentLoaded', async () => {
        await new Promise(r => setTimeout(r, 80));
        await load();

        document.getElementById('auctionDetailSection').addEventListener('click', (e) => {
            if (e.target.id === 'placeBidBtn') placeBid();

            const mediaTab = e.target.closest('.media-tab');
            if (mediaTab) {
                document.querySelectorAll('.media-tab').forEach(t => t.classList.remove('active'));
                mediaTab.classList.add('active');
                renderMedia(mediaTab.dataset.media);
            }
        });
    });
})();
