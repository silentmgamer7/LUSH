// ============================================================
// FILE: public/js/panel-common.js
// PURPOSE: Shared sidebar tab-switching logic used identically
//          by admin-panel.js, manager-panel.js, and staff-panel.js.
//          Each panel's own JS file is responsible for loading
//          data into a section the FIRST time it's opened.
// ============================================================

window.PanelCommon = (function () {
    function initSidebar(onSectionOpen) {
        document.querySelectorAll('.panel-nav-item').forEach(item => {
            item.addEventListener('click', () => {
                document.querySelectorAll('.panel-nav-item').forEach(i => i.classList.remove('active'));
                document.querySelectorAll('.panel-section').forEach(s => s.classList.remove('active'));
                item.classList.add('active');
                const sectionEl = document.getElementById(`section-${item.dataset.section}`);
                if (sectionEl) sectionEl.classList.add('active');
                if (onSectionOpen) onSectionOpen(item.dataset.section);
            });
        });
    }

    function statusPill(status) {
        return `<span class="status-pill ${status}">${status}</span>`;
    }

    return { initSidebar, statusPill };
})();
