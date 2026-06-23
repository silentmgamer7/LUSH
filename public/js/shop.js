// ============================================================
// FILE: public/js/shop.js
// PURPOSE: Powers the /shop browse page — loads items and
//          wires up the "Buy Now" button on each card.
// ============================================================

(function () {
    async function load() {
        const mount = document.getElementById('shopList');
        const data = await BAU.api('/shop/api/list');
        if (!data.ok || data.items.length === 0) {
            mount.innerHTML = `<div class="empty-state"><h3>No items listed yet</h3><p>Be the first to list something in the shop.</p></div>`;
            return;
        }
        mount.innerHTML = data.items.map(AuctionHelpers.shopCardHtml).join('');
    }

    async function buyItem(id, btn) {
        const me = BAU.getUser();
        if (!me) {
            window.location.href = '/login';
            return;
        }
        btn.disabled = true;
        const originalText = btn.textContent;
        btn.textContent = 'Buying...';

        const data = await BAU.api(`/shop/api/${id}/buy`, { method: 'POST' });

        if (data.ok) {
            BAU.toast('Purchase successful!', 'success');
            await BAU.init(); // refresh navbar coin balance
            load();
        } else {
            BAU.toast(data.error || 'Purchase failed.', 'error');
            btn.disabled = false;
            btn.textContent = originalText;
        }
    }

    document.addEventListener('DOMContentLoaded', () => {
        load();
        document.getElementById('shopList').addEventListener('click', (e) => {
            const btn = e.target.closest('.buy-shop-btn');
            if (!btn) return;
            buyItem(btn.dataset.id, btn);
        });
    });
})();
