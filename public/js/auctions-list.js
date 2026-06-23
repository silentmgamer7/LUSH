// ============================================================
// FILE: public/js/auctions-list.js
// PURPOSE: Powers the /auctions browse page — loads all active
//          auctions, supports category filter chips, and keeps
//          every card's countdown timer ticking live.
// ============================================================

(function () {
    let allAuctions = [];
    let currentCategory = 'all';
    let tickInterval = null;

    // Pre-select category from a URL like /auctions?category=art so
    // links from the navbar's "Auctions" dropdown land already filtered.
    function getCategoryFromUrl() {
        const params = new URLSearchParams(window.location.search);
        return params.get('category') || 'all';
    }

    async function load() {
        const mount = document.getElementById('auctionsList');
        const data = await BAU.api('/auctions/api/list?status=active');
        if (!data.ok) {
            mount.innerHTML = `<div class="empty-state"><h3>Couldn't load auctions</h3></div>`;
            return;
        }
        allAuctions = data.auctions;
        render();
    }

    function render() {
        const mount = document.getElementById('auctionsList');
        const filtered = currentCategory === 'all'
            ? allAuctions
            : allAuctions.filter(a => a.category === currentCategory);

        if (filtered.length === 0) {
            mount.innerHTML = `<div class="empty-state"><h3>No auctions here yet</h3><p>Try a different category, or be the first to list one.</p></div>`;
            return;
        }

        mount.innerHTML = filtered.map(AuctionHelpers.auctionCardHtml).join('');

        if (tickInterval) clearInterval(tickInterval);
        tickInterval = setInterval(() => {
            document.querySelectorAll('.auction-card').forEach(card => {
                const id = card.dataset.auctionId;
                const auction = filtered.find(a => String(a.id) === id);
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

    document.addEventListener('DOMContentLoaded', () => {
        currentCategory = getCategoryFromUrl();
        // Highlight the matching filter chip if the URL specified a category
        document.querySelectorAll('.filter-chip').forEach(c => {
            c.classList.toggle('active', c.dataset.cat === currentCategory);
        });
        load();
        document.getElementById('categoryFilters').addEventListener('click', (e) => {
            const chip = e.target.closest('.filter-chip');
            if (!chip) return;
            document.querySelectorAll('.filter-chip').forEach(c => c.classList.remove('active'));
            chip.classList.add('active');
            currentCategory = chip.dataset.cat;
            render();
        });
    });
})();
