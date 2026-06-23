// ============================================================
// FILE: public/js/contact.js
// PURPOSE: Handles the Contact Us form submission and points
//          the "Join our Discord" button at the configured
//          Discord invite link.
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('contactForm');
    const result = document.getElementById('contactResult');
    const discordLink = document.getElementById('discordLink');

    if (discordLink) discordLink.href = BAU.DISCORD_LINK;

    if (form) {
        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            const btn = document.getElementById('contactSubmit');
            btn.disabled = true;
            btn.textContent = 'Sending...';

            const payload = {
                name: document.getElementById('name').value.trim(),
                email: document.getElementById('email').value.trim(),
                message: document.getElementById('message').value.trim()
            };

            const data = await BAU.api('/api/contact', { method: 'POST', body: payload });
            btn.disabled = false;
            btn.textContent = 'Send Message';

            if (data.ok) {
                result.textContent = data.message;
                result.style.color = 'var(--accent-mint)';
                form.reset();
            } else {
                result.textContent = data.error || 'Something went wrong.';
                result.style.color = 'var(--accent-red)';
            }
        });
    }
});
