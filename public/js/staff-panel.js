// ============================================================
// FILE: public/js/staff-panel.js
// PURPOSE: All logic for the Staff Panel (/staff). Staff can
//          look up users (read-only), see pending coin tickets
//          to help users complete them, and file reports that
//          go straight to managers and admins.
// ============================================================

(function () {
    const loaded = {};

    // ---------------- USER LOOKUP ----------------
    async function doLookup() {
        const username = document.getElementById('lookupInput').value.trim();
        const wrap = document.getElementById('lookupResultWrap');
        if (!username) { wrap.innerHTML = ''; return; }

        const data = await BAU.api(`/staff/api/lookup?username=${encodeURIComponent(username)}`);
        if (!data.ok || !data.user) {
            wrap.innerHTML = `<div class="card lookup-result"><p style="color:var(--text-muted);">No user found matching "${BAU.escapeHtml(username)}".</p></div>`;
            return;
        }
        const u = data.user;
        wrap.innerHTML = `
            <div class="card lookup-result">
                <div class="lookup-row"><span>Username</span><span>${BAU.escapeHtml(u.username)}</span></div>
                <div class="lookup-row"><span>Email</span><span>${BAU.escapeHtml(u.email)}</span></div>
                <div class="lookup-row"><span>Role</span><span>${u.role}</span></div>
                <div class="lookup-row"><span>Coins</span><span class="mono-cell">🪙 ${u.coins.toLocaleString()}</span></div>
                <div class="lookup-row"><span>Status</span><span>${PanelCommon.statusPill(u.banned ? 'banned' : 'active')}</span></div>
                <div class="lookup-row"><span>Joined</span><span>${u.created_at}</span></div>
            </div>
        `;
    }

    // ---------------- COIN TICKETS ----------------
    async function loadTickets() {
        const data = await BAU.api('/staff/api/coin-requests');
        if (!data.ok) return;
        const tbody = document.querySelector('#ticketsTable tbody');
        if (data.requests.length === 0) {
            tbody.innerHTML = `<tr><td colspan="3" style="text-align:center;color:var(--text-muted);">No pending tickets right now.</td></tr>`;
            return;
        }
        tbody.innerHTML = data.requests.map(r => `
            <tr>
                <td>${BAU.escapeHtml(r.username)}</td>
                <td>${r.type === 'buy' ? '💰 Buy' : '💸 Sell'}</td>
                <td>${BAU.timeAgo(r.created_at)}</td>
            </tr>
        `).join('');
    }

    // ---------------- FILE REPORT ----------------
    async function submitReport(e) {
        e.preventDefault();
        const subject = document.getElementById('reportSubject').value.trim();
        const details = document.getElementById('reportDetails').value.trim();
        const msgEl = document.getElementById('reportResultMsg');

        const data = await BAU.api('/staff/api/reports', { method: 'POST', body: { subject, details } });
        if (data.ok) {
            msgEl.textContent = data.message;
            msgEl.style.color = 'var(--accent-mint)';
            document.getElementById('reportForm').reset();
            loaded.myReports = false; // force refresh next time tab opens
        } else {
            msgEl.textContent = data.error;
            msgEl.style.color = 'var(--accent-red)';
        }
    }

    // ---------------- MY REPORTS ----------------
    async function loadMyReports() {
        const data = await BAU.api('/staff/api/reports/mine');
        if (!data.ok) return;
        const mount = document.getElementById('myReportsList');
        if (data.reports.length === 0) {
            mount.innerHTML = `<p style="color:var(--text-muted);">You haven't filed any reports yet.</p>`;
            return;
        }
        mount.innerHTML = data.reports.map(r => `
            <div class="panel-list-item">
                <div>
                    <div class="panel-list-item-title">${BAU.escapeHtml(r.subject)}</div>
                    <div class="panel-list-item-meta">${BAU.escapeHtml(r.details)}</div>
                    <div class="panel-list-item-meta">${BAU.timeAgo(r.created_at)}</div>
                </div>
                ${PanelCommon.statusPill(r.status)}
            </div>
        `).join('');
    }

    function onSectionOpen(section) {
        if (loaded[section]) return;
        loaded[section] = true;
        if (section === 'tickets') loadTickets();
        if (section === 'myReports') loadMyReports();
    }

    document.addEventListener('DOMContentLoaded', () => {
        PanelCommon.initSidebar(onSectionOpen);

        document.getElementById('lookupBtn').addEventListener('click', doLookup);
        document.getElementById('lookupInput').addEventListener('keydown', (e) => {
            if (e.key === 'Enter') doLookup();
        });

        document.getElementById('reportForm').addEventListener('submit', submitReport);
    });
})();
