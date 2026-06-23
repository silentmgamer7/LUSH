// ============================================================
// FILE: public/js/common.js
// PURPOSE: Powers everything in the shared navbar/footer that
//          appears on EVERY page: the live clock, dark/light
//          theme toggle, login state (shows coin balance + 
//          avatar menu if logged in, Login/Signup buttons if
//          not), the notification bell, and toast popups.
//          Also injects the navbar + footer HTML itself so we
//          don't repeat the same markup in 17 different files.
// NEW CODERS: BAU = "BlazeAuction" namespace. All shared
//             helpers (BAU.toast, BAU.api, etc.) live here so
//             other page scripts can call them.
// ============================================================

window.BAU = (function () {

    const DISCORD_LINK = document.body.dataset.discord || 'https://discord.gg/mvSG5nV7p9';

    // ---------------- THEME ----------------
    function initTheme() {
        const saved = localStorage_safe_get('lush_theme') || 'dark';
        document.documentElement.setAttribute('data-theme', saved);
    }

    function toggleTheme() {
        const current = document.documentElement.getAttribute('data-theme');
        const next = current === 'dark' ? 'light' : 'dark';
        document.documentElement.setAttribute('data-theme', next);
        localStorage_safe_set('lush_theme', next);
        const btn = document.getElementById('themeToggleBtn');
        if (btn) btn.textContent = next === 'dark' ? '☀️' : '🌙';
    }

    // This is a standalone Node/Express site served from a real
    // domain, not a sandboxed artifact — localStorage works fine
    // here. Wrapped defensively in case of privacy modes blocking it.
    function localStorage_safe_get(key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    }
    function localStorage_safe_set(key, val) {
        try { localStorage.setItem(key, val); } catch (e) {}
    }

    // ---------------- LIVE CLOCK ----------------
    function startClock() {
        const el = document.getElementById('liveClock');
        if (!el) return;
        function tick() {
            const now = new Date();
            const h = String(now.getHours()).padStart(2, '0');
            const m = String(now.getMinutes()).padStart(2, '0');
            const s = String(now.getSeconds()).padStart(2, '0');
            const dateStr = now.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
            el.innerHTML = `<span class="dot"></span><span>${dateStr} &middot; ${h}:${m}:${s}</span>`;
        }
        tick();
        setInterval(tick, 1000);
    }

    // ---------------- TOASTS ----------------
    function toast(message, type = 'info') {
        let container = document.querySelector('.toast-container');
        if (!container) {
            container = document.createElement('div');
            container.className = 'toast-container';
            document.body.appendChild(container);
        }
        const el = document.createElement('div');
        el.className = `toast ${type}`;
        el.textContent = message;
        container.appendChild(el);
        setTimeout(() => {
            el.style.opacity = '0';
            el.style.transform = 'translateX(30px)';
            el.style.transition = 'all 250ms ease';
            setTimeout(() => el.remove(), 260);
        }, 3800);
    }

    // ---------------- API HELPER ----------------
    async function api(url, options = {}) {
        const opts = Object.assign({
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin'
        }, options);
        if (opts.body && typeof opts.body !== 'string') {
            opts.body = JSON.stringify(opts.body);
        }
        const res = await fetch(url, opts);
        let data;
        try { data = await res.json(); } catch (e) { data = { ok: false, error: 'Unexpected server response.' }; }
        return data;
    }

    // ---------------- NAVBAR INJECTION ----------------
    let currentUser = null;

    async function loadUser() {
        const data = await api('/api/me');
        currentUser = data.user || null;
        return currentUser;
    }

    // Static list of games — used to build the "Games" nav dropdown.
    // Keep this in sync with the tabs on views/games.html.
    function gameList() {
        return [
            { href: '/games#predict', label: '🎯 Prediction' },
            { href: '/games#coinflip', label: '🪙 Coinflip' },
            { href: '/games#dice', label: '🎲 Dice' },
            { href: '/games#slots', label: '🎰 Slots' },
            { href: '/games#roulette', label: '🔴 Roulette' },
            { href: '/games#crash', label: '✈️ Plane Crash' }
        ];
    }

    // Static list of auction categories — used to build the
    // "Auctions" nav dropdown. Keep in sync with category values
    // used in routes/auctions.js and views/auctions.html filters.
    function auctionCategoryList() {
        return [
            { href: '/auctions', label: 'All Auctions' },
            { href: '/auctions?category=general', label: 'General' },
            { href: '/auctions?category=electronics', label: 'Electronics' },
            { href: '/auctions?category=collectibles', label: 'Collectibles' },
            { href: '/auctions?category=gaming', label: 'Gaming' },
            { href: '/auctions?category=art', label: 'Art' },
            { href: '/auctions?category=other', label: 'Other' }
        ];
    }

    function navLinkList() {
        return [
            { href: '/', label: 'Home' },
            { href: '/about', label: 'About' },
            { href: '/shop', label: 'Shop' },
            { href: '/news', label: 'News', newsDot: true },
            { href: '/contact', label: 'Contact Us' }
        ];
    }

    // Returns EVERY panel a user's role can reach. Admins see all
    // three (Admin/Manager/Staff) since admin access is the
    // superset of manager and staff capabilities; managers and
    // staff only see their own panel.
    function panelLinks(role) {
        if (role === 'admin') {
            return [
                { href: '/admin', label: '🛠️ Admin Panel' },
                { href: '/manager', label: '📋 Manager Panel' },
                { href: '/staff', label: '🎧 Staff Panel' }
            ];
        }
        if (role === 'manager') return [{ href: '/manager', label: '📋 Manager Panel' }];
        if (role === 'staff') return [{ href: '/staff', label: '🎧 Staff Panel' }];
        return [];
    }

    function renderNavbar() {
        const mount = document.getElementById('navbarMount');
        if (!mount) return;

        const path = window.location.pathname;

        // "Auctions" dropdown — lists every category
        const auctionsActive = path.startsWith('/auctions') ? ' active' : '';
        const auctionsDropdown = `
            <div class="nav-dropdown">
                <button class="nav-link-item nav-dropdown-trigger${auctionsActive}">Auctions <span class="caret">▾</span></button>
                <div class="nav-dropdown-menu">
                    ${auctionCategoryList().map(c => `<a href="${c.href}">${c.label}</a>`).join('')}
                    <div class="nav-dropdown-divider"></div>
                    <a href="/auctions/create">➕ Start an Auction</a>
                </div>
            </div>`;

        // "Games" dropdown — lists every individual game
        const gamesActive = path.startsWith('/games') ? ' active' : '';
        const gamesDropdown = `
            <div class="nav-dropdown">
                <button class="nav-link-item nav-dropdown-trigger${gamesActive}">Games <span class="caret">▾</span></button>
                <div class="nav-dropdown-menu">
                    ${gameList().map(g => `<a href="${g.href}">${g.label}</a>`).join('')}
                </div>
            </div>`;

        // Final nav order: Home, About, Auctions(dropdown), Shop, Games(dropdown), News, Contact
        const navHtml = `
            <a href="/" class="nav-link-item${path === '/' ? ' active' : ''}">Home</a>
            <a href="/about" class="nav-link-item${path.startsWith('/about') ? ' active' : ''}">About</a>
            ${auctionsDropdown}
            <a href="/shop" class="nav-link-item${path.startsWith('/shop') ? ' active' : ''}">Shop</a>
            ${gamesDropdown}
            <a href="/news" class="nav-link-item${path.startsWith('/news') ? ' active' : ''}">News<span class="nav-dot" id="newsNavDot" style="display:none"></span></a>
            <a href="/contact" class="nav-link-item${path.startsWith('/contact') ? ' active' : ''}">Contact Us</a>
        `;

        let rightHtml = '';
        if (currentUser) {
            const pLinks = panelLinks(currentUser.role);
            rightHtml = `
                <a href="/coins" class="coin-pill" title="Your coin balance">💵 ${currentUser.coins.toLocaleString()}</a>
                <div class="notif-wrap">
                    <button class="notif-btn" id="notifBtn">🔔<span class="notif-badge" id="notifBadge" style="display:none">0</span></button>
                    <div class="notif-dropdown" id="notifDropdown">
                        <div class="notif-item">Loading...</div>
                    </div>
                </div>
                <div class="avatar-menu">
                    <button class="avatar-btn" id="avatarBtn">${currentUser.username.charAt(0).toUpperCase()}</button>
                    <div class="avatar-dropdown" id="avatarDropdown">
                        <div class="role-tag">${currentUser.role.toUpperCase()}</div>
                        <a href="/coins">💵 Coins</a>
                        <a href="/account">⚙️ Account Settings</a>
                        ${pLinks.length ? `<div class="avatar-dropdown-divider"></div>${pLinks.map(p => `<a href="${p.href}">${p.label}</a>`).join('')}` : ''}
                        <div class="avatar-dropdown-divider"></div>
                        <button id="logoutBtn">🚪 Logout</button>
                    </div>
                </div>
            `;
        } else {
            rightHtml = `
                <a href="/login" class="btn btn-ghost btn-sm">Log In</a>
                <a href="/signup" class="btn btn-primary btn-sm">Sign Up</a>
            `;
        }

        // The navbar is position:fixed (removed from normal document
        // flow), so we inject a "navbar-spacer" div right after it —
        // a plain block sized to the navbar's height in CSS — so page
        // content below never gets hidden underneath the fixed bar.
        mount.innerHTML = `
        <nav class="navbar">
            <div class="nav-inner" id="navInner">
                <a href="/" class="logo"><span class="logo-lush">LUSH</span></a>
                <div class="nav-links">${navHtml}</div>
                <div class="nav-right">
                    <div class="live-clock" id="liveClock"></div>
                    <button class="theme-toggle" id="themeToggleBtn">🌙</button>
                    ${rightHtml}
                    <button class="nav-mobile-toggle" id="mobileToggle">☰</button>
                </div>
            </div>
        </nav>
        <div class="navbar-spacer"></div>`;

        // theme icon correct on load
        const themeBtn = document.getElementById('themeToggleBtn');
        if (themeBtn) themeBtn.textContent = document.documentElement.getAttribute('data-theme') === 'dark' ? '☀️' : '🌙';
        themeBtn.addEventListener('click', toggleTheme);

        document.getElementById('mobileToggle').addEventListener('click', () => {
            document.getElementById('navInner').classList.toggle('mobile-open');
        });

        // Auctions / Games dropdowns: click to open/close (works on
        // both desktop and touch devices, unlike hover-only menus).
        document.querySelectorAll('.nav-dropdown-trigger').forEach(trigger => {
            trigger.addEventListener('click', (e) => {
                e.stopPropagation();
                const menu = trigger.nextElementSibling;
                const isOpen = menu.classList.contains('open');
                document.querySelectorAll('.nav-dropdown-menu').forEach(m => m.classList.remove('open'));
                if (!isOpen) menu.classList.add('open');
            });
        });
        document.addEventListener('click', () => {
            document.querySelectorAll('.nav-dropdown-menu').forEach(m => m.classList.remove('open'));
        });

        if (currentUser) {
            const avatarBtn = document.getElementById('avatarBtn');
            const avatarDropdown = document.getElementById('avatarDropdown');
            avatarBtn.addEventListener('click', (e) => {
                e.stopPropagation();
                avatarDropdown.classList.toggle('open');
                document.getElementById('notifDropdown')?.classList.remove('open');
            });
            document.getElementById('logoutBtn').addEventListener('click', async () => {
                await fetch('/logout', { method: 'POST' });
                window.location.href = '/login';
            });

            const notifBtn = document.getElementById('notifBtn');
            const notifDropdown = document.getElementById('notifDropdown');
            notifBtn.addEventListener('click', async (e) => {
                e.stopPropagation();
                notifDropdown.classList.toggle('open');
                avatarDropdown.classList.remove('open');
                if (notifDropdown.classList.contains('open')) {
                    await loadNotifications();
                }
            });

            document.addEventListener('click', () => {
                avatarDropdown.classList.remove('open');
                notifDropdown.classList.remove('open');
            });

            refreshNotifBadge();
        }

        checkNewsDot();
        startClock();
    }

    // ---------------- NEWS "NEW POST" DOT ----------------
    // Compares the newest news post's timestamp against the last
    // time this browser visited /news (stored in localStorage).
    // If there's anything newer, show a small dot on the News nav
    // link. Visiting /news marks everything as seen.
    async function checkNewsDot() {
        const dotEl = document.getElementById('newsNavDot');
        if (!dotEl) return;

        const data = await api('/api/news');
        if (!data.ok || !data.news || data.news.length === 0) return;

        const latestTimestamp = data.news[0].created_at; // API returns newest first
        const lastSeen = localStorage_safe_get('lush_news_last_seen');

        const isNew = !lastSeen || new Date(latestTimestamp + 'Z').getTime() > new Date(lastSeen).getTime();
        dotEl.style.display = isNew ? 'inline-block' : 'none';

        // If we're currently ON the news page, mark everything as
        // seen immediately so the dot clears for next time.
        if (window.location.pathname.startsWith('/news')) {
            localStorage_safe_set('lush_news_last_seen', new Date().toISOString());
            dotEl.style.display = 'none';
        }
    }

    async function loadNotifications() {
        const data = await api('/api/notifications');
        const dropdown = document.getElementById('notifDropdown');
        if (!dropdown) return;
        if (!data.notifications || data.notifications.length === 0) {
            dropdown.innerHTML = `<div class="notif-item">No notifications yet.</div>`;
        } else {
            dropdown.innerHTML = data.notifications.map(n => `
                <div class="notif-item ${n.read ? '' : 'unread'}">
                    ${escapeHtml(n.message)}
                    <div class="notif-time">${timeAgo(n.created_at)}</div>
                </div>
            `).join('');
        }
        await api('/api/notifications/read-all', { method: 'POST' });
        const badge = document.getElementById('notifBadge');
        if (badge) badge.style.display = 'none';
    }

    async function refreshNotifBadge() {
        const data = await api('/api/notifications');
        const badge = document.getElementById('notifBadge');
        if (!badge) return;
        if (data.unreadCount > 0) {
            badge.style.display = 'flex';
            badge.textContent = data.unreadCount > 9 ? '9+' : data.unreadCount;
        }
    }

    function timeAgo(dateStr) {
        const diff = (Date.now() - new Date(dateStr + 'Z').getTime()) / 1000;
        if (diff < 60) return 'just now';
        if (diff < 3600) return Math.floor(diff / 60) + 'm ago';
        if (diff < 86400) return Math.floor(diff / 3600) + 'h ago';
        return Math.floor(diff / 86400) + 'd ago';
    }

    function escapeHtml(str) {
        const div = document.createElement('div');
        div.textContent = str;
        return div.innerHTML;
    }

    // ---------------- FOOTER INJECTION ----------------
    function renderFooter() {
        const mount = document.getElementById('footerMount');
        if (!mount) return;
        mount.innerHTML = `
        <footer class="site-footer">
            <div class="footer-inner">
                <div class="footer-col footer-about">
                    <div class="logo"><span class="logo-lush">LUSH</span></div>
                    <p>Buy, sell, bid, and play — The premium marketplace &amp; live gaming arena.</p>
                    <div class="social-row">
                        <a class="social-icon" href="https://facebook.com" target="_blank" rel="noopener" aria-label="Facebook">${icons.facebook}</a>
                        <a class="social-icon" href="https://instagram.com" target="_blank" rel="noopener" aria-label="Instagram">${icons.instagram}</a>
                        <a class="social-icon" href="https://youtube.com" target="_blank" rel="noopener" aria-label="YouTube">${icons.youtube}</a>
                        <a class="social-icon" href="${DISCORD_LINK}" target="_blank" rel="noopener" aria-label="Discord">${icons.discord}</a>
                    </div>
                </div>
                <div class="footer-col">
                    <h4>Explore</h4>
                    <a href="/auctions">Auctions</a>
                    <a href="/shop">Shop</a>
                    <a href="/games">Games</a>
                    <a href="/news">News</a>
                </div>
                <div class="footer-col">
                    <h4>Account</h4>
                    <a href="/coins">Coins</a>
                    ${currentUser
                        ? `<a href="/account">Account Settings</a>`
                        : `<a href="/login">Log In</a><a href="/signup">Sign Up</a>`}
                </div>
                <div class="footer-col">
                    <h4>Company</h4>
                    <a href="/about">About</a>
                    <a href="/contact">Contact Us</a>
                    <a href="${DISCORD_LINK}" target="_blank" rel="noopener">Discord Support</a>
                </div>
            </div>
            <div class="footer-bottom">&copy; ${new Date().getFullYear()} LUSH. All coins are virtual and hold no real-world cash value outside platform use.</div>
        </footer>`;
    }

    const icons = {
        facebook: `<svg viewBox="0 0 24 24"><path d="M22 12c0-5.52-4.48-10-10-10S2 6.48 2 12c0 4.99 3.66 9.13 8.44 9.88v-6.99H7.9v-2.89h2.54V9.84c0-2.51 1.49-3.89 3.78-3.89 1.1 0 2.24.2 2.24.2v2.46h-1.26c-1.24 0-1.63.77-1.63 1.56v1.87h2.78l-.45 2.89h-2.33V21.9C18.34 21.13 22 16.99 22 12z"/></svg>`,
        instagram: `<svg viewBox="0 0 24 24"><path d="M12 2c2.72 0 3.06.01 4.12.06 1.07.05 1.79.22 2.43.46.66.26 1.21.6 1.76 1.15.5.5.9 1.1 1.15 1.76.24.64.41 1.36.46 2.43.05 1.06.06 1.4.06 4.12s-.01 3.06-.06 4.12c-.05 1.07-.22 1.79-.46 2.43a4.9 4.9 0 0 1-1.15 1.76 4.9 4.9 0 0 1-1.76 1.15c-.64.24-1.36.41-2.43.46-1.06.05-1.4.06-4.12.06s-3.06-.01-4.12-.06c-1.07-.05-1.79-.22-2.43-.46a4.9 4.9 0 0 1-1.76-1.15 4.9 4.9 0 0 1-1.15-1.76c-.24-.64-.41-1.36-.46-2.43C2.01 15.06 2 14.72 2 12s.01-3.06.06-4.12c.05-1.07.22-1.79.46-2.43.26-.66.6-1.21 1.15-1.76A4.9 4.9 0 0 1 5.43 2.54c.64-.24 1.36-.41 2.43-.46C8.94 2.01 9.28 2 12 2zm0 1.8c-2.67 0-2.99.01-4.04.06-.87.04-1.34.18-1.66.3-.42.16-.71.36-1.02.67-.31.31-.5.6-.67 1.02-.12.32-.26.79-.3 1.66C4.27 8.7 4.26 9.01 4.26 12s.01 3.3.06 4.35c.04.87.18 1.34.3 1.66.16.42.36.71.67 1.02.31.31.6.5 1.02.67.32.12.79.26 1.66.3 1.05.05 1.37.06 4.04.06s2.99-.01 4.04-.06c.87-.04 1.34-.18 1.66-.3.42-.16.71-.36 1.02-.67.31-.31.5-.6.67-1.02.12-.32.26-.79.3-1.66.05-1.05.06-1.37.06-4.35s-.01-3.3-.06-4.35c-.04-.87-.18-1.34-.3-1.66a2.7 2.7 0 0 0-.67-1.02 2.7 2.7 0 0 0-1.02-.67c-.32-.12-.79-.26-1.66-.3C14.99 3.81 14.67 3.8 12 3.8zm0 3.06A5.14 5.14 0 1 1 12 17.14 5.14 5.14 0 0 1 12 6.86zm0 1.8a3.34 3.34 0 1 0 0 6.68 3.34 3.34 0 0 0 0-6.68zm5.34-2a1.2 1.2 0 1 1 0 2.4 1.2 1.2 0 0 1 0-2.4z"/></svg>`,
        youtube: `<svg viewBox="0 0 24 24"><path d="M21.58 7.2s-.21-1.49-.87-2.15c-.83-.87-1.76-.87-2.19-.92C15.44 4 12 4 12 4h-.01s-3.44 0-6.51.13c-.43.05-1.36.05-2.19.92-.66.66-.87 2.15-.87 2.15S2.2 8.94 2.2 10.68v1.63c0 1.74.22 3.48.22 3.48s.21 1.49.87 2.15c.83.87 1.92.84 2.41.93 1.75.17 7.3.22 7.3.22s3.44-.01 6.51-.14c.43-.06 1.36-.06 2.19-.93.66-.66.87-2.15.87-2.15s.22-1.74.22-3.48v-1.63c0-1.74-.22-3.48-.22-3.48zM9.94 14.6V8.78l5.6 2.92-5.6 2.9z"/></svg>`,
        discord: `<svg viewBox="0 0 24 24"><path d="M20.32 5.36A19.8 19.8 0 0 0 15.4 3.9c-.21.38-.46.9-.63 1.3a18.3 18.3 0 0 0-5.54 0c-.17-.41-.42-.92-.64-1.3a19.8 19.8 0 0 0-4.92 1.46C1.5 9.36.8 13.24 1.15 17.06a19.9 19.9 0 0 0 5.99 3.03c.48-.66.91-1.36 1.28-2.1-.7-.27-1.37-.59-2-.97.17-.12.33-.25.49-.38a14.2 14.2 0 0 0 10.18 0c.16.13.32.26.49.38-.63.38-1.3.7-2 .97.37.74.8 1.44 1.28 2.1a19.85 19.85 0 0 0 5.99-3.03c.42-4.43-.72-8.27-3.53-11.7zM8.68 14.6c-.86 0-1.56-.8-1.56-1.78s.69-1.79 1.56-1.79 1.58.81 1.56 1.79c0 .98-.69 1.78-1.56 1.78zm6.64 0c-.86 0-1.56-.8-1.56-1.78s.69-1.79 1.56-1.79 1.58.81 1.56 1.79c0 .98-.68 1.78-1.56 1.78z"/></svg>`
    };

    // ---------------- INIT ----------------
    async function init() {
        initTheme();
        await loadUser();
        renderNavbar();
        renderFooter();
        document.body.classList.add('bau-ready');
    }

    return { init, toast, api, getUser: () => currentUser, escapeHtml, timeAgo, DISCORD_LINK };
})();

document.addEventListener('DOMContentLoaded', () => { BAU.init(); });
