// ============================================================
// FILE: public/js/auction-create.js
// PURPOSE: Handles the "Start an Auction" form, including:
//          - live preview of the chosen photo/video before upload
//          - submitting as multipart/form-data (NOT JSON) since
//            this form now uploads real files, not a text URL
// NEW CODERS: file uploads can't go through BAU.api() (which
//             always sends JSON) — we build a FormData object
//             and call fetch() directly here instead.
// ============================================================

document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('createAuctionForm');
    if (!form) return;

    const photoInput = document.getElementById('photoInput');
    const videoInput = document.getElementById('videoInput');
    const photoPreview = document.getElementById('photoPreview');
    const videoPreview = document.getElementById('videoPreview');

    // ---------------- LIVE PREVIEWS ----------------
    photoInput.addEventListener('change', () => {
        const file = photoInput.files[0];
        if (!file) { photoPreview.classList.remove('show'); photoPreview.innerHTML = ''; return; }
        const url = URL.createObjectURL(file);
        photoPreview.innerHTML = `<img src="${url}" alt="Preview"><div class="file-name">${BAU.escapeHtml(file.name)} (${(file.size / 1024 / 1024).toFixed(1)}MB)</div>`;
        photoPreview.classList.add('show');
    });

    videoInput.addEventListener('change', () => {
        const file = videoInput.files[0];
        if (!file) { videoPreview.classList.remove('show'); videoPreview.innerHTML = ''; return; }
        const url = URL.createObjectURL(file);
        videoPreview.innerHTML = `<video src="${url}" controls></video><div class="file-name">${BAU.escapeHtml(file.name)} (${(file.size / 1024 / 1024).toFixed(1)}MB)</div>`;
        videoPreview.classList.add('show');
    });

    // ---------------- SUBMIT ----------------
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const errBox = document.getElementById('formError');
        errBox.style.display = 'none';

        if (!photoInput.files[0]) {
            errBox.textContent = 'Please upload at least one photo of your item.';
            errBox.style.display = 'block';
            return;
        }

        const btn = document.getElementById('submitBtn');
        btn.disabled = true;
        btn.textContent = 'Uploading...';

        // FormData lets us send files + text fields together as
        // multipart/form-data, which is what Multer expects server-side.
        const formData = new FormData();
        formData.append('title', document.getElementById('title').value.trim());
        formData.append('description', document.getElementById('description').value.trim());
        formData.append('starting_bid', document.getElementById('starting_bid').value);
        formData.append('category', document.getElementById('category').value);
        formData.append('duration_minutes', document.getElementById('duration_minutes').value);
        formData.append('photo', photoInput.files[0]);
        if (videoInput.files[0]) formData.append('video', videoInput.files[0]);

        try {
            const res = await fetch('/auctions/create', {
                method: 'POST',
                credentials: 'same-origin',
                body: formData
                // NOTE: no Content-Type header set manually — the browser
                // sets "multipart/form-data; boundary=..." automatically,
                // which is required for the file upload to parse correctly.
            });
            const data = await res.json();

            if (data.ok) {
                BAU.toast('Auction launched!', 'success');
                window.location.href = data.redirect;
            } else {
                errBox.textContent = data.error || 'Something went wrong.';
                errBox.style.display = 'block';
                btn.disabled = false;
                btn.textContent = 'Launch Auction';
            }
        } catch (err) {
            errBox.textContent = 'Upload failed. Check your connection and try again.';
            errBox.style.display = 'block';
            btn.disabled = false;
            btn.textContent = 'Launch Auction';
        }
    });
});
