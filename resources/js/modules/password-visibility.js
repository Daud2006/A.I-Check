document.querySelectorAll('[data-password-toggle]').forEach((button) => {
    const inputId = button.getAttribute('aria-controls');
    const input = inputId ? document.getElementById(inputId) : null;
    const hiddenEye = button.querySelector('[data-password-eye="hidden"]');
    const visibleEye = button.querySelector('[data-password-eye="visible"]');

    if (
        !(input instanceof HTMLInputElement)
        || input.type !== 'password'
        || !hiddenEye
        || !visibleEye
    ) {
        return;
    }

    button.addEventListener('click', () => {
        const showPassword = input.type === 'password';

        input.type = showPassword ? 'text' : 'password';
        button.setAttribute('aria-pressed', String(showPassword));
        button.setAttribute(
            'aria-label',
            showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
        );
        button.title = showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi';
        hiddenEye.toggleAttribute('hidden', showPassword);
        visibleEye.toggleAttribute('hidden', !showPassword);
    });
});
