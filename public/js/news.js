// ============================================================
// FILE: public/js/news.js
// PURPOSE: Loads and renders news posts on the News page.
// ============================================================

document.addEventListener('DOMContentLoaded', async () => {
    const mount = document.getElementById('newsList');
    const data = await BAU.api('/api/news');

    if (!data.ok || data.news.length === 0) {
        mount.innerHTML = `<div class="empty-state"><h3>No news yet</h3><p>Check back soon for updates.</p></div>`;
        return;
    }

    mount.innerHTML = data.news.map(n => `
        <article class="news-item">
            <h3>${BAU.escapeHtml(n.title)}</h3>
            <div class="news-meta">By ${BAU.escapeHtml(n.author_name)} &middot; ${BAU.timeAgo(n.created_at)}</div>
            <p class="news-body">${BAU.escapeHtml(n.body)}</p>
        </article>
    `).join('');
});
