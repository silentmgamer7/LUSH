// ============================================================
// FILE: public/js/auth.js
// PURPOSE: Handles form submission for both login.html and
//          signup.html. Detects which form is present on the
//          page and wires up the right handler. Shows inline
//          errors instead of browser alert() popups.
// ============================================================

(function () {
    const theme = (function () {
        try { return localStorage.getItem('lush_theme') || 'dark'; } catch (e) { return 'dark'; }
    })();
    document.documentElement.setAttribute('data-theme', theme);

    function showError(message) {
        const box = document.getElementById('formError');
        box.textContent = message;
        box.style.display = 'block';
    }

    function hideError() {
        document.getElementById('formError').style.display = 'none';
    }

    async function postJson(url, body) {
        const res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'same-origin',
            body: JSON.stringify(body)
        });
        return res.json();
    }

    const signupForm = document.getElementById('signupForm');
    if (signupForm) {
        signupForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideError();
            const btn = document.getElementById('submitBtn');
            btn.disabled = true;
            btn.textContent = 'Creating account...';

            const payload = {
                username: document.getElementById('username').value.trim(),
                email: document.getElementById('email').value.trim(),
                password: document.getElementById('password').value,
                confirmPassword: document.getElementById('confirmPassword').value
            };

            const data = await postJson('/signup', payload);
            if (data.ok) {
                window.location.href = data.redirect || '/';
            } else {
                showError(data.error || 'Something went wrong. Please try again.');
                btn.disabled = false;
                btn.textContent = 'Create Account';
            }
        });
    }

    const loginForm = document.getElementById('loginForm');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            hideError();
            const btn = document.getElementById('submitBtn');
            btn.disabled = true;
            btn.textContent = 'Logging in...';

            const payload = {
                username: document.getElementById('username').value.trim(),
                password: document.getElementById('password').value
            };

            const data = await postJson('/login', payload);
            if (data.ok) {
                window.location.href = data.redirect || '/';
            } else {
                showError(data.error || 'Something went wrong. Please try again.');
                btn.disabled = false;
                btn.textContent = 'Log In';
            }
        });
    }
})();
