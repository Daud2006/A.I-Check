<!DOCTYPE html>
<html lang="id">

<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="description" content="A.I Check - pemeriksaan visual gambar berbasis AI.">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title>@yield('title', 'A.I Check')</title>
    <link rel="icon" href="{{ asset('logo-ai-check.svg') }}" type="image/svg+xml">
    @vite(['resources/css/app.css', 'resources/js/app.js'])
</head>

<body
    data-logout-success="{{ session()->pull('logout_success', false) ? 'true' : 'false' }}"
    data-flash-status="{{ session('status') && !request()->routeIs('profile') ? session('status') : '' }}"
>
    <div class="kerangka-situs">
        {{-- Header --}}
        <header class="bagian-header">
            <div class="container isi-header">
                <a href="{{ route('home') }}" class="logo-website" aria-label="A.I-Check, Beranda">
                    <img class="tanda-logo" src="{{ asset('logo-ai-check.svg') }}" alt="" width="40" height="40">
                    <span>A.I-Check</span>
                </a>

                <nav class="menu-navigasi" aria-label="Navigasi utama">
                    <a href="{{ route('home') }}"
                        class="tautan-menu {{ request()->routeIs('home') ? 'is-active' : '' }}" @if (request()->routeIs('home')) aria-current="page" @endif>Beranda</a>
                    <a href="{{ route('checker') }}"
                        class="tautan-menu {{ request()->routeIs('checker') ? 'is-active' : '' }}" @if (request()->routeIs('checker')) aria-current="page" @endif>Deteksi Gambar</a>
                    <a href="{{ route('history') }}"
                        class="tautan-menu {{ request()->routeIs('history') ? 'is-active' : '' }}" @if (request()->routeIs('history')) aria-current="page" @endif>Riwayat</a>
                    <a href="{{ route('about') }}"
                        class="tautan-menu {{ request()->routeIs('about') ? 'is-active' : '' }}" @if (request()->routeIs('about')) aria-current="page" @endif>Tentang</a>
                </nav>

                <div class="aksi-header">
                    <a href="{{ route('plans.index') }}" class="btn btn-subscribe"
                        @if (request()->routeIs('plans.index')) aria-current="page" @endif>Premium</a>

                    @auth
                    @include('partials.menu-akun', ['accountUser' => auth()->user()])
                    @else
                    <button type="button" class="btn btn-primary" data-auth-open="login">
                        Masuk
                    </button>
                    @endauth
                </div>

                <button type="button" class="tombol-menu-mobile" id="pembuka-menu-mobile" aria-label="Buka menu"
                    aria-expanded="false" aria-controls="menu-mobile">
                    @include('icon', ['name' => 'menu'])
                </button>
            </div>

            <div class="menu-mobile" id="menu-mobile">
                <a href="{{ route('home') }}" class="tautan-menu-mobile {{ request()->routeIs('home') ? 'is-active' : '' }}" @if (request()->routeIs('home')) aria-current="page" @endif>Beranda</a>
                <a href="{{ route('checker') }}" class="tautan-menu-mobile {{ request()->routeIs('checker') ? 'is-active' : '' }}" @if (request()->routeIs('checker')) aria-current="page" @endif>Deteksi Gambar</a>
                <a href="{{ route('history') }}" class="tautan-menu-mobile {{ request()->routeIs('history') ? 'is-active' : '' }}" @if (request()->routeIs('history')) aria-current="page" @endif>Riwayat</a>
                <a href="{{ route('about') }}" class="tautan-menu-mobile {{ request()->routeIs('about') ? 'is-active' : '' }}" @if (request()->routeIs('about')) aria-current="page" @endif>Tentang</a>

                <a href="{{ route('plans.index') }}" class="btn btn-subscribe btn-full"
                    @if (request()->routeIs('plans.index')) aria-current="page" @endif>Premium</a>

                @auth
                @include('partials.menu-akun', ['accountUser' => auth()->user()])
                @else
                <button type="button" class="btn btn-primary btn-full" data-auth-open="login">Masuk</button>
                @endauth
            </div>
        </header>

        <main class="konten-utama">
            @if (session('status') && !request()->routeIs('profile'))
                <p role="status" aria-live="polite">{{ session('status') }}</p>
            @endif
            @yield('content')
        </main>

        {{-- Footer --}}
        <footer class="bagian-footer">
            <div class="container isi-footer">
                <a class="logo-website logo-footer" href="{{ route('home') }}" aria-label="A.I-Check, Beranda">
                    <img class="tanda-logo" src="{{ asset('logo-ai-check.svg') }}" alt="" width="40" height="40">
                    <span>A.I-Check</span>
                </a>
                <nav class="tautan-footer" aria-label="Informasi situs">
                    <a class="tautan-dokumen" href="{{ route('about') }}">Tentang</a>
                    <a class="tautan-dokumen" href="{{ route('legal.terms') }}">Syarat Penggunaan</a>
                    <a class="tautan-dokumen" href="{{ route('legal.privacy') }}">Kebijakan Privasi</a>
                </nav>
            </div>
        </footer>
    </div>

    {{-- Modal masuk dan daftar. --}}
    <div class="modal-otorisasi" id="modal-otorisasi" aria-hidden="true"
        data-auth-initial-mode="{{ session('auth_mode', 'login') }}"
        data-auth-open-on-load="{{ session()->has('auth_mode') && $errors->any() ? 'true' : 'false' }}"
        data-auth-validation-message="{{ session()->has('auth_mode') && $errors->any() ? $errors->first() : '' }}">
        <div class="panel-otorisasi" role="dialog" aria-modal="true" aria-labelledby="judul-modal">
            <div class="kepala-modal">
                <span class="ikon-modal" id="ikon-modal">@include('icon', ['name' => 'lock'])</span>
                <button type="button" class="tombol-tutup-modal" data-auth-close aria-label="Tutup">@include('icon',
                    ['name' => 'close'])</button>
            </div>

            <h2 class="judul-modal" id="judul-modal">Selamat datang kembali</h2>
            <p class="deskripsi-modal" id="deskripsi-modal">Masuk untuk menyimpan dan menyinkronkan riwayat analisis.
            </p>

            <form class="formulir-otorisasi" id="formulir-masuk" method="POST" action="{{ route('login') }}">
                @csrf
                @if (session()->has('auth_mode') && $errors->any() && session('auth_mode') === 'login')
                    <div class="alert-error" role="alert" data-auth-validation-fallback>{{ $errors->first() }}</div>
                @endif
                <label class="kolom-formulir">
                    <span class="label-formulir">Email</span>
                    <input class="form-control" type="email" name="email" value="{{ old('email') }}" required
                        autocomplete="email" placeholder="nama@email.com">
                </label>
                <div class="kolom-formulir">
                    <label class="label-formulir" for="auth-login-password">Kata sandi</label>
                    <div class="bungkus-sandi">
                        <input id="auth-login-password" class="form-control" type="password" name="password" required
                            autocomplete="current-password" placeholder="Minimal 8 karakter">
                        <button class="tombol-lihat-sandi" type="button" data-password-toggle
                            aria-controls="auth-login-password" aria-label="Tampilkan kata sandi"
                            title="Tampilkan kata sandi" aria-pressed="false">
                            <span data-password-eye="hidden">@include('icon', ['name' => 'eye-off', 'class' => 'icon-sm'])</span>
                            <span data-password-eye="visible" hidden>@include('icon', ['name' => 'eye', 'class' => 'icon-sm'])</span>
                        </button>
                    </div>
                </div>
                <div class="baris-formulir">
                    <label class="cek-formulir"><input type="checkbox" name="remember" value="1"> Ingat saya</label>
                    <button type="button" class="tautan-formulir" style="border:0;background:none;"
                        data-auth-mode="forgot">Lupa kata sandi?</button>
                </div>
                <button class="btn btn-primary btn-full" type="submit">Masuk</button>
            </form>

            <form class="formulir-otorisasi" id="formulir-daftar" method="POST" action="{{ route('register') }}" hidden>
                @csrf
                @if (session()->has('auth_mode') && $errors->any() && session('auth_mode') === 'register')
                    <div class="alert-error" role="alert" data-auth-validation-fallback>{{ $errors->first() }}</div>
                @endif
                <label class="kolom-formulir"><span class="label-formulir">Nama lengkap</span><input
                        class="form-control" type="text" name="name" value="{{ old('name') }}" required minlength="3"
                        autocomplete="name"
                        placeholder="Masukkan nama lengkap"></label>
                <label class="kolom-formulir"><span class="label-formulir">Alamat email</span><input
                        class="form-control" type="email" name="email" value="{{ old('email') }}" required
                        autocomplete="email" placeholder="nama@email.com">
                    <small class="auth-field-help">Gunakan alamat email yang benar, aktif, dan dapat Anda akses. Email ini akan digunakan untuk pemulihan akun jika Anda lupa password.</small>
                </label>
                <div class="kolom-formulir">
                    <label class="label-formulir" for="auth-register-password">Kata sandi</label>
                    <div class="bungkus-sandi">
                        <input id="auth-register-password" class="form-control" type="password" name="password" required
                            minlength="8" autocomplete="new-password" placeholder="Minimal 8 karakter">
                        <button class="tombol-lihat-sandi" type="button" data-password-toggle
                            aria-controls="auth-register-password" aria-label="Tampilkan kata sandi"
                            title="Tampilkan kata sandi" aria-pressed="false">
                            <span data-password-eye="hidden">@include('icon', ['name' => 'eye-off', 'class' => 'icon-sm'])</span>
                            <span data-password-eye="visible" hidden>@include('icon', ['name' => 'eye', 'class' => 'icon-sm'])</span>
                        </button>
                    </div>
                </div>
                <div class="kolom-formulir">
                    <label class="label-formulir" for="auth-register-password-confirmation">Konfirmasi kata sandi</label>
                    <div class="bungkus-sandi">
                        <input id="auth-register-password-confirmation" class="form-control" type="password"
                            name="password_confirmation" required minlength="8" autocomplete="new-password"
                            placeholder="Ulangi kata sandi">
                        <button class="tombol-lihat-sandi" type="button" data-password-toggle
                            aria-controls="auth-register-password-confirmation" aria-label="Tampilkan kata sandi"
                            title="Tampilkan kata sandi" aria-pressed="false">
                            <span data-password-eye="hidden">@include('icon', ['name' => 'eye-off', 'class' => 'icon-sm'])</span>
                            <span data-password-eye="visible" hidden>@include('icon', ['name' => 'eye', 'class' => 'icon-sm'])</span>
                        </button>
                    </div>
                </div>
                <div class="cek-formulir">
                    <input type="checkbox" id="persetujuan-daftar" name="terms" value="1" aria-describedby="dokumen-persetujuan" required>
                    <div>
                        <label for="persetujuan-daftar">Saya menyetujui</label>
                        <span id="dokumen-persetujuan">
                            <a class="tautan-dokumen" href="{{ route('legal.terms') }}" target="_blank" rel="noopener">Syarat Penggunaan</a>
                            dan <a class="tautan-dokumen" href="{{ route('legal.privacy') }}" target="_blank" rel="noopener">Kebijakan Privasi</a>.
                        </span>
                    </div>
                </div>
                <button class="btn btn-primary btn-full" type="submit">Buat akun</button>
            </form>

            <form class="formulir-otorisasi" id="formulir-lupa-password"
                data-send-otp-url="{{ route('password.otp.send') }}"
                data-reset-password-url="{{ route('password.otp.reset') }}" hidden>
                <label class="kolom-formulir">
                    <span class="label-formulir">Email</span>
                    <div class="baris-email-otp">
                        <input class="form-control" type="email" name="email" required maxlength="255"
                            autocomplete="email" placeholder="nama@email.com">
                        <button class="btn btn-secondary" type="button" data-auth-send-otp>Kirim OTP</button>
                    </div>
                </label>
                <label class="kolom-formulir">
                    <span class="label-formulir">OTP</span>
                    <input class="form-control" type="text" name="otp" required maxlength="64"
                        autocomplete="one-time-code" autocapitalize="none" spellcheck="false"
                        placeholder="Masukkan kode OTP dari email">
                </label>
                <div class="kolom-formulir">
                    <label class="label-formulir" for="auth-reset-password">Password Baru</label>
                    <div class="bungkus-sandi">
                        <input id="auth-reset-password" class="form-control" type="password" name="password" required
                            minlength="8" autocomplete="new-password" placeholder="Masukkan password baru">
                        <button class="tombol-lihat-sandi" type="button" data-password-toggle
                            aria-controls="auth-reset-password" aria-label="Tampilkan kata sandi"
                            title="Tampilkan kata sandi" aria-pressed="false">
                            <span data-password-eye="hidden">@include('icon', ['name' => 'eye-off', 'class' => 'icon-sm'])</span>
                            <span data-password-eye="visible" hidden>@include('icon', ['name' => 'eye', 'class' => 'icon-sm'])</span>
                        </button>
                    </div>
                </div>
                <div class="kolom-formulir">
                    <label class="label-formulir" for="auth-reset-password-confirmation">Konfirmasi Password Baru</label>
                    <div class="bungkus-sandi">
                        <input id="auth-reset-password-confirmation" class="form-control" type="password"
                            name="password_confirmation" required minlength="8" autocomplete="new-password"
                            placeholder="Ulangi password baru">
                        <button class="tombol-lihat-sandi" type="button" data-password-toggle
                            aria-controls="auth-reset-password-confirmation" aria-label="Tampilkan kata sandi"
                            title="Tampilkan kata sandi" aria-pressed="false">
                            <span data-password-eye="hidden">@include('icon', ['name' => 'eye-off', 'class' => 'icon-sm'])</span>
                            <span data-password-eye="visible" hidden>@include('icon', ['name' => 'eye', 'class' => 'icon-sm'])</span>
                        </button>
                    </div>
                </div>
                <button class="btn btn-primary btn-full" type="submit" data-auth-reset-password>Ubah</button>
            </form>

            <div class="bagian-bawah-modal">
                <span id="teks-bawah-modal">Belum punya akun?</span>
                <button type="button" id="pengalih-mode-otorisasi" data-auth-mode="register">Daftar gratis</button>
            </div>
        </div>
    </div>

</body>

</html>
