// ============================================================
// FILE: public/js/coins.js
// PURPOSE: Powers the /coins page. Shows balance, calculates
//          and displays a payment-bill breakdown on the "Buy"
//          modal (amount + 3% fee), and shows the sell modal.
//          No real payment is processed here — it all happens
//          via Discord ticket as described in the modal text.
// ============================================================

document.addEventListener('DOMContentLoaded', async () => {
    await new Promise(r => setTimeout(r, 80));
    const me = BAU.getUser();
    if (!me) { window.location.href = '/login'; return; }

    // Update balance display with dollar icon
    document.getElementById('balanceNum').textContent = me.coins.toLocaleString();

    // Set Discord links
    [document.getElementById('buyDiscordLink'), document.getElementById('sellDiscordLink')].forEach(el => {
        if (el) el.href = BAU.DISCORD_LINK;
    });

    const FEE_PERCENT = 3;

    // ---- BUY COIN ----
    document.getElementById('buyCoinBtn').addEventListener('click', async () => {
        const rawAmt = parseInt(document.getElementById('buyAmountInput').value, 10);
        const coins = isNaN(rawAmt) || rawAmt < 100 ? 1000 : rawAmt;

        const fee = Math.ceil(coins * FEE_PERCENT / 100);
        const total = coins + fee;

        document.getElementById('billCoins').textContent = `${coins.toLocaleString()} coins`;
        document.getElementById('billFee').textContent = `${fee.toLocaleString()} coins`;
        document.getElementById('billTotal').textContent = `${total.toLocaleString()} coins`;

        // Log the request server-side so staff/admin see it in the panel
        await BAU.api('/coins/api/request', { method: 'POST', body: { type: 'buy' } });

        document.getElementById('buyModalOverlay').classList.add('open');
    });

    // ---- SELL COIN ----
    document.getElementById('sellCoinBtn').addEventListener('click', async () => {
        await BAU.api('/coins/api/request', { method: 'POST', body: { type: 'sell' } });
        document.getElementById('sellModalOverlay').classList.add('open');
    });

    // ---- MODAL CLOSE ----
    document.getElementById('closeBuyModal').addEventListener('click', () => {
        document.getElementById('buyModalOverlay').classList.remove('open');
    });
    document.getElementById('closeSellModal').addEventListener('click', () => {
        document.getElementById('sellModalOverlay').classList.remove('open');
    });
    ['buyModalOverlay', 'sellModalOverlay'].forEach(id => {
        document.getElementById(id).addEventListener('click', e => {
            if (e.target.id === id) document.getElementById(id).classList.remove('open');
        });
    });
});
