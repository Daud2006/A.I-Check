import Swal from 'sweetalert2';

export { Swal };

const pesanValidasi = (field) => {
    if (field.name === 'terms') {
        return 'Anda harus menyetujui Syarat Penggunaan dan Kebijakan Privasi terlebih dahulu.';
    }

    if (field.validity.valueMissing) {
        return {
            email: 'Email wajib diisi.',
            name: 'Nama wajib diisi.',
            password: 'Kata sandi wajib diisi.',
            password_confirmation: 'Konfirmasi kata sandi wajib diisi.',
        }[field.name] || field.validationMessage || 'Kolom ini wajib diisi.';
    }

    if (field.type === 'email' && field.validity.typeMismatch) {
        return 'Masukkan alamat email yang valid.';
    }

    if (field.validity.tooShort) {
        const label = field.name === 'password_confirmation'
            ? 'Konfirmasi kata sandi'
            : field.name === 'name' ? 'Nama' : 'Kata sandi';

        return `${label} minimal ${field.minLength} karakter.`;
    }

    return field.validationMessage || 'Periksa kembali data yang dimasukkan.';
};

export const tanganiValidasiBrowser = (selector, customClass = {}) => {
    const formDenganNotifikasiTerbuka = new WeakSet();

    document.addEventListener('invalid', (event) => {
        const field = event.target;
        if (
            !(
                field instanceof HTMLInputElement
                || field instanceof HTMLSelectElement
                || field instanceof HTMLTextAreaElement
            )
        ) {
            return;
        }

        const form = field.form;
        if (!form || !form.matches(selector)) return;

        event.preventDefault();
        if (formDenganNotifikasiTerbuka.has(form)) return;

        formDenganNotifikasiTerbuka.add(form);

        void Swal.fire({
            title: 'Periksa kembali',
            text: pesanValidasi(field),
            icon: 'warning',
            confirmButtonText: 'Mengerti',
            buttonsStyling: false,
            customClass,
        }).then(() => {
            formDenganNotifikasiTerbuka.delete(form);
            if (field.isConnected && !field.disabled) {
                field.focus({ preventScroll: true });
            }
        });
    }, true);
};
