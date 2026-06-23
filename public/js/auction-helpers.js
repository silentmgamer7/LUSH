// ============================================================
// FILE: public/js/auction-helpers.js
// PURPOSE: Shared helper functions for anything that displays
//          auctions — used by home.js, auctions.js, and
//          auction-detail.js so the card markup and countdown
//          math only exist in ONE place.
// ============================================================

window.AuctionHelpers = (function () {

    // Returns {text, msLeft, isEndingSoon, isEnded}
    function getCountdown(endsAtStr) {
        // SQLite datetime('now') is UTC without a 'Z' suffix — append it
        // so JS Date parses it as UTC, not local time.
        const endsAt = new Date(endsAtStr.replace(' ', 'T') + 'Z').getTime();
        const now = Date.now();
        const msLeft = endsAt - now;

        if (msLeft <= 0) return { text: 'Ended', msLeft: 0, isEndingSoon: false, isEnded: true };

        const totalSec = Math.floor(msLeft / 1000);
        const days = Math.floor(totalSec / 86400);
        const hours = Math.floor((totalSec % 86400) / 3600);
        const mins = Math.floor((totalSec % 3600) / 60);
        const secs = totalSec % 60;

        let text;
        if (days > 0) text = `${days}d ${hours}h left`;
        else if (hours > 0) text = `${hours}h ${mins}m left`;
        else if (mins > 0) text = `${mins}m ${secs}s left`;
        else text = `${secs}s left`;

        return { text, msLeft, isEndingSoon: msLeft < 5 * 60 * 1000, isEnded: false };
    }

    function auctionCardHtml(a) {
        const cd = getCountdown(a.ends_at);
        const img = a.image_url
            ? `<img src="${a.image_url}" alt="${BAU.escapeHtml(a.title)}">`
            : `📦`;
        const videoBadge = a.video_url ? `<span class="video-badge" title="Includes a video">🎬</span>` : '';
        return `
        <a href="/auctions/${a.id}" class="auction-card" data-auction-id="${a.id}">
            <div class="card-image">${img}${videoBadge}</div>
            <div class="card-body">
                <div class="card-timer ${cd.isEndingSoon ? 'ending-soon' : ''}">⏱ ${cd.text}</div>
                <div class="card-title">${BAU.escapeHtml(a.title)}</div>
                <div class="card-seller">Sold by ${BAU.escapeHtml(a.seller_name)}</div>
                <div class="card-price-row">
                    <div>
                        <div class="card-price-label">Current Bid</div>
                        <div class="card-price">🪙 ${a.current_bid.toLocaleString()}</div>
                    </div>
                    <span class="badge badge-live">● Live</span>
                </div>
            </div>
        </a>`;
    }

    function shopCardHtml(s) {
        const img = s.image_url
            ? `<img src="${s.image_url}" alt="${BAU.escapeHtml(s.title)}">`
            : `🛍️`;
        return `
        <div class="shop-card" data-item-id="${s.id}">
            <div class="card-image">${img}</div>
            <div class="card-body">
                <div class="card-title">${BAU.escapeHtml(s.title)}</div>
                <div class="card-seller">Sold by ${BAU.escapeHtml(s.seller_name)}</div>
                <div class="card-desc">${BAU.escapeHtml(s.description)}</div>
                <div class="card-price-row">
                    <div>
                        <div class="card-price-label">Price</div>
                        <div class="card-price">🪙 ${s.price.toLocaleString()}</div>
                    </div>
                    <button class="btn btn-primary btn-sm buy-shop-btn" data-id="${s.id}">Buy Now</button>
                </div>
            </div>
        </div>`;
    }

    return { getCountdown, auctionCardHtml, shopCardHtml };
})();
