import 'sweetalert2/dist/sweetalert2.min.css';
import { Swal, tanganiValidasiBrowser } from './modules/form-validation.js';
import './modules/password-visibility.js';

const adminShell = document.getElementById('admin-shell');
const sidebarToggle = document.getElementById('admin-sidebar-toggle');
const sidebar = document.getElementById('admin-sidebar');
const sidebarBackdrop = document.querySelector('[data-admin-sidebar-close]');
const mobileSidebar = window.matchMedia('(max-width: 900px)');
const tabletSidebar = window.matchMedia('(min-width: 901px) and (max-width: 1100px)');

const kelasSweetAlertAdmin = {
    popup: 'swal-admin-popup',
    title: 'swal-admin-title',
    htmlContainer: 'swal-admin-text',
    actions: 'swal-admin-actions',
    confirmButton: 'swal-admin-confirm',
    cancelButton: 'swal-admin-cancel',
};

tanganiValidasiBrowser('.admin-body form', kelasSweetAlertAdmin);

const statusFlash = document.body.dataset.adminStatus;
const pesanKesalahan = document.body.dataset.adminValidationErrors
    .split(/\r?\n/)
    .map((message) => message.trim())
    .filter(Boolean);

if (statusFlash || pesanKesalahan.length > 0) {
    const blokValidasi = document.querySelector('.admin-analysis-validation');
    const pesanValidasi = blokValidasi?.innerText.trim() || pesanKesalahan.join('\n');

    if (statusFlash) {
        document.querySelectorAll('[role="status"]').forEach((element) => {
            if (element.textContent.trim() === statusFlash) element.remove();
        });
    }

    document.querySelectorAll('.admin-analysis-validation, .admin-form-error').forEach((element) => {
        element.remove();
    });

    void Swal.fire({
        title: pesanValidasi ? 'Periksa kembali' : 'Berhasil',
        text: [pesanValidasi, statusFlash].filter(Boolean).join('\n'),
        icon: pesanValidasi ? 'error' : 'success',
        confirmButtonText: 'Tutup',
        buttonsStyling: false,
        customClass: kelasSweetAlertAdmin,
    });
}

const pasangKonfirmasiForm = (form, opsi) => {
    let konfirmasiTerbuka = false;
    let formulirDisetujui = false;

    form.addEventListener('submit', async (event) => {
        if (formulirDisetujui) {
            formulirDisetujui = false;
            return;
        }

        event.preventDefault();
        if (konfirmasiTerbuka) return;

        konfirmasiTerbuka = true;
        const submitter = event.submitter;
        const tombolSubmit = Array.from(form.querySelectorAll('button[type="submit"], input[type="submit"]'));
        const statusAwalTombol = tombolSubmit.map((button) => button.disabled);
        tombolSubmit.forEach((button) => {
            button.disabled = true;
        });

        try {
            const result = await Swal.fire({
                ...opsi,
                buttonsStyling: false,
                customClass: {
                    ...kelasSweetAlertAdmin,
                    confirmButton: opsi.icon === 'question' ? 'swal-admin-confirm' : 'swal-admin-danger',
                },
            });

            if (result.isConfirmed) {
                tombolSubmit.forEach((button, index) => {
                    button.disabled = statusAwalTombol[index];
                });
                formulirDisetujui = true;

                if (submitter instanceof HTMLButtonElement || submitter instanceof HTMLInputElement) {
                    form.requestSubmit(submitter);
                } else {
                    form.requestSubmit();
                }
            }
        } finally {
            konfirmasiTerbuka = false;
            tombolSubmit.forEach((button, index) => {
                button.disabled = statusAwalTombol[index];
            });
        }
    });
};

document.querySelectorAll('form[data-confirm-admin-action]').forEach((form) => {
    pasangKonfirmasiForm(form, {
        title: 'Konfirmasi tindakan',
        text: form.dataset.confirmAdminAction,
        icon: 'warning',
        confirmButtonText: 'Ya, lanjutkan',
        cancelButtonText: 'Batal',
        showCancelButton: true,
        reverseButtons: true,
        focusCancel: true,
    });
});

document.querySelectorAll('form[data-confirm-logout]').forEach((form) => {
    pasangKonfirmasiForm(form, {
        title: 'Keluar dari Akun?',
        text: 'Apakah kamu yakin ingin keluar dari akun A.I-Check?',
        icon: 'question',
        confirmButtonText: 'Ya, Keluar',
        cancelButtonText: 'Batal',
        showCancelButton: true,
        reverseButtons: true,
        focusCancel: true,
    });
});

if (adminShell && sidebarToggle && sidebar && sidebarBackdrop) {
    const syncExpandedState = () => {
        const expanded = mobileSidebar.matches
            ? adminShell.classList.contains('is-sidebar-open')
            : tabletSidebar.matches
                ? adminShell.classList.contains('is-sidebar-expanded')
                : !adminShell.classList.contains('is-sidebar-compact');

        sidebarToggle.setAttribute('aria-expanded', String(expanded));
        sidebarToggle.setAttribute(
            'aria-label',
            expanded ? 'Tutup atau perkecil navigasi Admin' : 'Buka navigasi Admin'
        );
    };

    const closeMobileSidebar = () => {
        adminShell.classList.remove('is-sidebar-open');
        syncExpandedState();
    };

    sidebarToggle.addEventListener('click', () => {
        if (mobileSidebar.matches) {
            adminShell.classList.toggle('is-sidebar-open');
        } else if (tabletSidebar.matches) {
            adminShell.classList.toggle('is-sidebar-expanded');
        } else {
            adminShell.classList.toggle('is-sidebar-compact');
        }

        syncExpandedState();
    });

    sidebarBackdrop.addEventListener('click', closeMobileSidebar);

    sidebar.addEventListener('click', (event) => {
        if (mobileSidebar.matches && event.target instanceof Element && event.target.closest('a')) {
            closeMobileSidebar();
        }
    });

    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && mobileSidebar.matches && !Swal.isVisible()) {
            closeMobileSidebar();
            sidebarToggle.focus();
        }
    });

    window.addEventListener('resize', syncExpandedState);
    syncExpandedState();
}
