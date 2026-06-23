// ============================================================
// FILE: public/js/manager-panel.js
// PURPOSE: All logic for the Manager Panel (/manager). Managers
//          oversee auctions and shop listings (cancel, force-
//          settle, recategorize) and review staff reports.
//          They do NOT have access to user coin balances or
//          role changes — that's admin-only.
// ============================================================

(function () {
    const loaded = {};
    let categoryTargetId = null;

    // ---------------- AUCTIONS ----------------
    async function loadAuctions() {
        const data = await BAU.api('/manager/api/auctions');
        if (!data.ok) return;
        const tbody = document.querySelector('#auctionsTable tbody');
        tbody.innerHTML = data.auctions.map(a => `
            <tr>
                <td><a href="/auctions/${a.id}" target="_blank" style="color:var(--accent-gold)">${BAU.escapeHtml(a.title)}</a></td>
                <td>${BAU.escapeHtml(a.seller_name)}</td>
                <td class="mono-cell">🪙 ${a.current_bid.toLocaleString()}</td>
                <td>${a.category}</td>
                <td>${PanelCommon.statusPill(a.status)}</td>
                <td>${a.ends_at}</td>
                <td class="table-actions">
                    <button class="btn btn-sm btn-secondary recategorize-btn" data-id="${a.id}">Category</button>
                    ${a.status === 'active' ? `
                    <button class="btn btn-sm btn-secondary settle-btn" data-id="${a.id}">Settle</button>
                    <button class="btn btn-sm btn-danger cancel-auction-btn" data-id="${a.id}">Cancel</button>` : ''}
                </td>
            </tr>
        `).join('');
    }

    // ---------------- SHOP ----------------
    async function loadShop() {
        const data = await BAU.api('/manager/api/shop');
        if (!data.ok) return;
        const tbody = document.querySelector('#shopTable tbody');
        tbody.innerHTML = data.items.map(s => `
            <tr>
                <td>${BAU.escapeHtml(s.title)}</td>
                <td>${BAU.escapeHtml(s.seller_name)}</td>
                <td class="mono-cell">🪙 ${s.price.toLocaleString()}</td>
                <td>${PanelCommon.statusPill(s.status === 'available' ? 'active' : (s.status === 'sold' ? 'closed' : 'banned'))}</td>
                <td class="table-actions">
                    ${s.status === 'available' ? `<button class="btn btn-sm btn-danger remove-shop-btn" data-id="${s.id}">Remove</button>` : ''}
                </td>
            </tr>
        `).join('');
    }

    // ---------------- REPORTS ----------------
    async function loadReports() {
        const data = await BAU.api('/manager/api/reports');
        if (!data.ok) return;
        const tbody = document.querySelector('#reportsTable tbody');
        if (data.reports.length === 0) {
            tbody.innerHTML = `<tr><td colspan="5" style="text-align:center;color:var(--text-muted);">No reports yet.</td></tr>`;
            return;
        }
        tbody.innerHTML = data.reports.map(r => `
            <tr>
                <td>${BAU.escapeHtml(r.staff_name)}</td>
                <td>${BAU.escapeHtml(r.subject)}</td>
                <td style="white-space:normal;max-width:320px;">${BAU.escapeHtml(r.details)}</td>
                <td>${PanelCommon.statusPill(r.status)}</td>
                <td class="table-actions">
                    ${r.status === 'open' ? `<button class="btn btn-sm btn-secondary review-report-btn" data-id="${r.id}">Mark Reviewed</button>` : ''}
                </td>
            </tr>
        `).join('');
    }

    function onSectionOpen(section) {
        if (loaded[section]) return;
        loaded[section] = true;
        if (section === 'shop') loadShop();
        if (section === 'reports') loadReports();
    }

    document.addEventListener('DOMContentLoaded', () => {
        PanelCommon.initSidebar(onSectionOpen);
        loadAuctions();
        loaded.auctions = true;

        document.querySelector('.panel-main').addEventListener('click', async (e) => {
            const settleBtn = e.target.closest('.settle-btn');
            if (settleBtn) {
                const r = await BAU.api(`/manager/api/auctions/${settleBtn.dataset.id}/force-settle`, { method: 'POST' });
                BAU.toast(r.ok ? 'Auction settled.' : r.error, r.ok ? 'success' : 'error');
                loadAuctions();
                return;
            }

            const cancelBtn = e.target.closest('.cancel-auction-btn');
            if (cancelBtn) {
                await BAU.api(`/manager/api/auctions/${cancelBtn.dataset.id}/cancel`, { method: 'POST' });
                BAU.toast('Auction cancelled.', 'success');
                loadAuctions();
                return;
            }

            const recatBtn = e.target.closest('.recategorize-btn');
            if (recatBtn) {
                categoryTargetId = recatBtn.dataset.id;
                document.getElementById('categoryModal').classList.add('open');
                return;
            }

            const removeShopBtn = e.target.closest('.remove-shop-btn');
            if (removeShopBtn) {
                await BAU.api(`/manager/api/shop/${removeShopBtn.dataset.id}/remove`, { method: 'POST' });
                BAU.toast('Listing removed.', 'success');
                loadShop();
                return;
            }

            const reviewBtn = e.target.closest('.review-report-btn');
            if (reviewBtn) {
                await BAU.api(`/manager/api/reports/${reviewBtn.dataset.id}/review`, { method: 'POST' });
                loadReports();
                return;
            }
        });

        document.getElementById('confirmCategoryBtn').addEventListener('click', async () => {
            const category = document.getElementById('categorySelect').value;
            await BAU.api(`/manager/api/auctions/${categoryTargetId}/category`, { method: 'POST', body: { category } });
            BAU.toast('Category updated.', 'success');
            document.getElementById('categoryModal').classList.remove('open');
            loadAuctions();
        });
        document.getElementById('closeCategoryModal').addEventListener('click', () => {
            document.getElementById('categoryModal').classList.remove('open');
        });
    });
})();
