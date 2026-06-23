// ============================================================
// FILE: public/js/admin-panel.js
// PURPOSE: All logic for the Admin Panel (/admin). This is the
//          highest permission level — admins can see everything
//          a manager or staff member can, plus: adjust any
//          user's coins, change roles, ban/unban, view the
//          coin leaderboard, and manage news.
// NEW CODERS: each "load_____()" function fetches from one
//             admin API route and renders one table. They're
//             called lazily (only when that sidebar tab opens)
//             to keep the initial page load fast.
// ============================================================

(function () {
    const loaded = {}; // tracks which sections have been fetched already

    // ---------------- OVERVIEW ----------------
    async function loadOverview() {
        const data = await BAU.api('/admin/api/stats');
        if (!data.ok) return;
        const s = data.stats;
        document.getElementById('statGrid').innerHTML = `
            <div class="stat-card"><div class="num">${s.totalUsers}</div><div class="label">Total Users</div></div>
            <div class="stat-card"><div class="num">${s.activeAuctions}</div><div class="label">Active Auctions</div></div>
            <div class="stat-card"><div class="num">${s.totalAuctions}</div><div class="label">All-Time Auctions</div></div>
            <div class="stat-card"><div class="num">${s.totalShopItems}</div><div class="label">Shop Listings</div></div>
            <div class="stat-card"><div class="num">🪙 ${s.totalCoinsInEconomy.toLocaleString()}</div><div class="label">Coins in Economy</div></div>
            <div class="stat-card"><div class="num">🪙 ${s.totalDevFees.toLocaleString()}</div><div class="label">Platform Fees Earned</div></div>
            <div class="stat-card"><div class="num">${s.openReports}</div><div class="label">Open Staff Reports</div></div>
            <div class="stat-card"><div class="num">${s.pendingCoinRequests}</div><div class="label">Pending Coin Tickets</div></div>
        `;
    }

    // ---------------- USERS ----------------
    let allUsers = [];
    async function loadUsers() {
        const data = await BAU.api('/admin/api/users');
        if (!data.ok) return;
        allUsers = data.users;
        renderUsers(allUsers);
    }

    function renderUsers(users) {
        const tbody = document.querySelector('#usersTable tbody');
        tbody.innerHTML = users.map(u => `
            <tr data-uid="${u.id}">
                <td>${BAU.escapeHtml(u.username)}</td>
                <td>${BAU.escapeHtml(u.email)}</td>
                <td>
                    <select class="role-select" data-uid="${u.id}">
                        ${['user', 'staff', 'manager', 'admin'].map(r => `<option value="${r}" ${r === u.role ? 'selected' : ''}>${r}</option>`).join('')}
                    </select>
                </td>
                <td class="mono-cell">🪙 ${u.coins.toLocaleString()}</td>
                <td>${PanelCommon.statusPill(u.banned ? 'banned' : 'active')}</td>
                <td class="table-actions">
                    <button class="btn btn-sm btn-secondary adjust-coins-btn" data-uid="${u.id}" data-uname="${BAU.escapeHtml(u.username)}">🪙 Adjust</button>
                    <button class="btn btn-sm ${u.banned ? 'btn-secondary' : 'btn-danger'} ban-btn" data-uid="${u.id}" data-banned="${u.banned}">${u.banned ? 'Unban' : 'Ban'}</button>
                </td>
            </tr>
        `).join('');
    }

    function initUserSearch() {
        document.getElementById('userSearch').addEventListener('input', (e) => {
            const q = e.target.value.toLowerCase();
            renderUsers(allUsers.filter(u => u.username.toLowerCase().includes(q) || u.email.toLowerCase().includes(q)));
        });
    }

    // ---------------- COIN ADJUST MODAL ----------------
    let adjustTargetId = null;
    function openAdjustModal(uid, uname) {
        adjustTargetId = uid;
        document.getElementById('adjustUsername').textContent = uname;
        document.getElementById('adjustAmount').value = '';
        document.getElementById('adjustNote').value = '';
        document.getElementById('coinAdjustModal').classList.add('open');
    }

    async function confirmAdjust() {
        const amount = parseInt(document.getElementById('adjustAmount').value, 10);
        const note = document.getElementById('adjustNote').value.trim() || 'Manual adjustment by admin';
        if (isNaN(amount) || amount === 0) {
            BAU.toast('Enter a non-zero amount.', 'error');
            return;
        }
        const data = await BAU.api(`/admin/api/users/${adjustTargetId}/coins`, { method: 'POST', body: { amount, note } });
        if (data.ok) {
            BAU.toast('Coins updated!', 'success');
            document.getElementById('coinAdjustModal').classList.remove('open');
            loadUsers();
            loadOverview();
        } else {
            BAU.toast(data.error, 'error');
        }
    }

    // ---------------- LEADERBOARD ----------------
    async function loadLeaderboard() {
        const data = await BAU.api('/admin/api/leaderboard');
        if (!data.ok) return;
        const tbody = document.querySelector('#leaderboardTable tbody');
        tbody.innerHTML = data.leaderboard.map((u, i) => `
            <tr>
                <td>${i + 1}</td>
                <td>${BAU.escapeHtml(u.username)}</td>
                <td>${u.role}</td>
                <td class="mono-cell">🪙 ${u.coins.toLocaleString()}</td>
            </tr>
        `).join('');
    }

    // ---------------- AUCTIONS ----------------
    async function loadAuctions() {
        const data = await BAU.api('/admin/api/auctions');
        if (!data.ok) return;
        const tbody = document.querySelector('#auctionsTable tbody');
        tbody.innerHTML = data.auctions.map(a => `
            <tr>
                <td><a href="/auctions/${a.id}" target="_blank" style="color:var(--accent-gold)">${BAU.escapeHtml(a.title)}</a></td>
                <td>${BAU.escapeHtml(a.seller_name)}</td>
                <td class="mono-cell">🪙 ${a.current_bid.toLocaleString()}</td>
                <td>${PanelCommon.statusPill(a.status)}</td>
                <td>${a.ends_at}</td>
                <td class="table-actions">
                    ${a.status === 'active' ? `<button class="btn btn-sm btn-secondary settle-btn" data-id="${a.id}">Force Settle</button>
                    <button class="btn btn-sm btn-danger cancel-auction-btn" data-id="${a.id}">Cancel</button>` : ''}
                </td>
            </tr>
        `).join('');
    }

    // ---------------- COIN REQUESTS ----------------
    async function loadCoinRequests() {
        const data = await BAU.api('/admin/api/coin-requests');
        if (!data.ok) return;
        const tbody = document.querySelector('#coinRequestsTable tbody');
        tbody.innerHTML = data.requests.map(r => `
            <tr>
                <td>${BAU.escapeHtml(r.username)}</td>
                <td>${r.type === 'buy' ? '💰 Buy' : '💸 Sell'}</td>
                <td>${PanelCommon.statusPill(r.status)}</td>
                <td>${BAU.timeAgo(r.created_at)}</td>
                <td class="table-actions">
                    ${r.status === 'pending' ? `<button class="btn btn-sm btn-secondary resolve-request-btn" data-id="${r.id}">Mark Resolved</button>` : ''}
                </td>
            </tr>
        `).join('');
    }

    // ---------------- REPORTS ----------------
    async function loadReports() {
        const data = await BAU.api('/admin/api/reports');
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
                    ${r.status !== 'closed' ? `<button class="btn btn-sm btn-secondary close-report-btn" data-id="${r.id}">Close</button>` : ''}
                </td>
            </tr>
        `).join('');
    }

    // ---------------- NEWS ----------------
    async function loadNewsManage() {
        const data = await BAU.api('/api/news');
        if (!data.ok) return;
        document.getElementById('newsManageList').innerHTML = data.news.map(n => `
            <div class="panel-list-item">
                <div>
                    <div class="panel-list-item-title">${BAU.escapeHtml(n.title)}</div>
                    <div class="panel-list-item-meta">By ${BAU.escapeHtml(n.author_name)} &middot; ${BAU.timeAgo(n.created_at)}</div>
                </div>
                <button class="btn btn-sm btn-danger delete-news-btn" data-id="${n.id}">Delete</button>
            </div>
        `).join('') || `<p style="color:var(--text-muted);">No news posts yet.</p>`;
    }

    // ---------------- SECTION DISPATCH ----------------
    function onSectionOpen(section) {
        if (loaded[section]) return;
        loaded[section] = true;
        if (section === 'users') loadUsers();
        if (section === 'leaderboard') loadLeaderboard();
        if (section === 'auctions') loadAuctions();
        if (section === 'coinRequests') loadCoinRequests();
        if (section === 'reports') loadReports();
        if (section === 'news') loadNewsManage();
    }

    // ---------------- EVENT WIRING ----------------
    document.addEventListener('DOMContentLoaded', () => {
        PanelCommon.initSidebar(onSectionOpen);
        loadOverview();
        loaded.overview = true;
        initUserSearch();

        document.querySelector('.panel-main').addEventListener('click', async (e) => {
            const adjustBtn = e.target.closest('.adjust-coins-btn');
            if (adjustBtn) return openAdjustModal(adjustBtn.dataset.uid, adjustBtn.dataset.uname);

            const banBtn = e.target.closest('.ban-btn');
            if (banBtn) {
                const banned = banBtn.dataset.banned === '1' ? false : true;
                await BAU.api(`/admin/api/users/${banBtn.dataset.uid}/ban`, { method: 'POST', body: { banned } });
                BAU.toast(banned ? 'User banned.' : 'User unbanned.', 'success');
                loadUsers();
                return;
            }

            const settleBtn = e.target.closest('.settle-btn');
            if (settleBtn) {
                const r = await BAU.api(`/admin/api/auctions/${settleBtn.dataset.id}/force-settle`, { method: 'POST' });
                BAU.toast(r.ok ? 'Auction settled.' : r.error, r.ok ? 'success' : 'error');
                loadAuctions();
                return;
            }

            const cancelBtn = e.target.closest('.cancel-auction-btn');
            if (cancelBtn) {
                await BAU.api(`/admin/api/auctions/${cancelBtn.dataset.id}/cancel`, { method: 'POST' });
                BAU.toast('Auction cancelled.', 'success');
                loadAuctions();
                return;
            }

            const resolveBtn = e.target.closest('.resolve-request-btn');
            if (resolveBtn) {
                await BAU.api(`/admin/api/coin-requests/${resolveBtn.dataset.id}/resolve`, { method: 'POST' });
                loadCoinRequests();
                return;
            }

            const closeReportBtn = e.target.closest('.close-report-btn');
            if (closeReportBtn) {
                await BAU.api(`/admin/api/reports/${closeReportBtn.dataset.id}/close`, { method: 'POST' });
                loadReports();
                return;
            }

            const deleteNewsBtn = e.target.closest('.delete-news-btn');
            if (deleteNewsBtn) {
                await BAU.api(`/admin/api/news/${deleteNewsBtn.dataset.id}`, { method: 'DELETE' });
                loadNewsManage();
                return;
            }
        });

        document.querySelector('.panel-main').addEventListener('change', async (e) => {
            const roleSelect = e.target.closest('.role-select');
            if (roleSelect) {
                await BAU.api(`/admin/api/users/${roleSelect.dataset.uid}/role`, { method: 'POST', body: { role: roleSelect.value } });
                BAU.toast('Role updated.', 'success');
            }
        });

        document.getElementById('confirmAdjustBtn').addEventListener('click', confirmAdjust);
        document.getElementById('closeAdjustModal').addEventListener('click', () => {
            document.getElementById('coinAdjustModal').classList.remove('open');
        });

        document.getElementById('newsForm').addEventListener('submit', async (e) => {
            e.preventDefault();
            const title = document.getElementById('newsTitle').value.trim();
            const body = document.getElementById('newsBody').value.trim();
            const data = await BAU.api('/admin/api/news', { method: 'POST', body: { title, body } });
            if (data.ok) {
                BAU.toast('News published!', 'success');
                e.target.reset();
                loadNewsManage();
            } else {
                BAU.toast(data.error, 'error');
            }
        });
    });
})();
