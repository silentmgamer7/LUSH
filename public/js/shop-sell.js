// ============================================================
// FILE: public/js/shop-sell.js
// PURPOSE: Handles submission of the "List an Item" shop form.
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('sellForm');
    if (!form) return;

    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = document.getElementById('formError');
        errBox.style.display = 'none';
        const btn = document.getElementById('submitBtn');
        btn.disabled = true;
        btn.textContent = 'Listing...';

        const payload = {
            title: document.getElementById('title').value.trim(),
            description: document.getElementById('description').value.trim(),
            image_url: document.getElementById('image_url').value.trim(),
            price: document.getElementById('price').value,
            category: document.getElementById('category').value
        };

        const data = await BAU.api('/shop/sell', { method: 'POST', body: payload });
        if (data.ok) {
            BAU.toast('Item listed!', 'success');
            window.location.href = data.redirect;
        } else {
            errBox.textContent = data.error || 'Something went wrong.';
            errBox.style.display = 'block';
            btn.disabled = false;
            btn.textContent = 'List Item';
        }
    });
});
