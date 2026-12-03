@extends('app')

@section('title', 'A.I Check | Deteksi Gambar')

@section('content')
    {{-- Unggah gambar untuk diperiksa. --}}
    <section class="halaman-pemeriksaan" aria-labelledby="judul-pemeriksaan">
        <div class="container">
            <div class="judul-halaman-pemeriksaan">
                <h1 class="judul-pemeriksaan" id="judul-pemeriksaan">Deteksi Gambar</h1>
                @if ($quota)
                    <p class="ringkasan-kuota" id="ringkasan-kuota"
                        data-limit="{{ $quota['limit'] ?? 'unlimited' }}"
                        data-used="{{ $quota['used'] }}">
                        @if ($quota['limit'] === null)
                            Kuota analisis: tanpa batas
                        @else
                            {{ $quota['used'] }} dari {{ $quota['limit'] }} analisis terpakai dalam 7 hari berjalan
                            @if ($quota['resets_at'])
                                <span>Kuota bertambah {{ \Illuminate\Support\Carbon::parse($quota['resets_at'])->translatedFormat('d M Y, H:i') }}.</span>
                            @endif
                        @endif
                    </p>
                @elseif (auth()->guest())
                    <p class="ringkasan-kuota" id="ringkasan-kuota">{{ $trialUsed
                        ? 'Uji coba gratis sudah digunakan.'
                        : 'Coba 1 kali gratis tanpa akun.' }}</p>
                @endif
            </div>

            <p class="pesan-checker" id="pesan-checker" role="alert" aria-live="polite" hidden></p>

            <fieldset class="pilihan-mode-deteksi" id="pilihan-mode-deteksi" aria-label="Mode pemeriksaan">
                <label>
                    <input type="radio" name="analysis_mode" value="photo" checked>
                    <span>Foto</span>
                </label>
                <label>
                    <input type="radio" name="analysis_mode" value="poster">
                    <span>Poster</span>
                </label>
            </fieldset>

            <div id="kotak-upload" class="kotak-upload">
                <div class="area-upload" id="area-drop-gambar">
                    <span class="ikon-upload">@include('icon', ['name' => 'upload', 'style' => 'width:32px;height:32px'])</span>
                    <button type="button" class="btn btn-light-blue tombol-utama" id="tombol-pilih-gambar">{{ $trialUsed ? 'Masuk untuk analisis lagi' : 'Pilih Gambar' }}</button>
                    <p class="catatan-upload" id="petunjuk-format-gambar">JPEG, PNG, atau WebP · Maksimal {{ $uploadLimitMb }} MB</p>
                    <input type="file" id="input-gambar" accept="image/png,image/jpeg,image/webp"
                        aria-label="Pilih gambar untuk dianalisis" aria-describedby="petunjuk-format-gambar"
                        data-upload-url="{{ route(auth()->check() ? 'checker.analyses.store' : 'checker.trial') }}"
                        data-upload-limit-mb="{{ $uploadLimitMb }}"
                        @guest data-guest-trial="{{ $trialUsed ? 'used' : 'available' }}" @endguest
                        data-status-url="{{ route('checker.analyses.show', ['analysisId' => '__ANALYSIS_ID__']) }}"
                        data-history-url="{{ route('history') }}"
                        data-auth-url="{{ route('auth') }}" hidden>
                </div>
            </div>

            {{-- Pratinjau dan hasil pemeriksaan. --}}
            <div id="tampilan-hasil" class="tampilan-hasil" hidden>
                <div class="kartu-gambar">
                    <div class="area-pratinjau" id="area-pratinjau">
                        <img id="gambar-pratinjau" class="gambar-pratinjau" alt="Gambar yang akan dianalisis">
                        <span class="titik-marker titik-marker-satu" hidden></span>
                        <span class="titik-marker titik-marker-dua" hidden></span>
                        <span class="titik-marker titik-marker-tiga" hidden></span>
                    </div>
                    <div class="meta-gambar">
                        <div class="ringkasan-file"><p class="nama-file" id="nama-file">-</p><p class="ukuran-file" id="ukuran-file">-</p></div>
                        <button type="button" class="btn btn-secondary tombol-ganti-gambar" id="tombol-ganti-gambar">Ganti gambar</button>
                    </div>
                </div>

                <div class="panel-hasil" id="panel-hasil">
                    <div id="area-siap-analisis">
                        <div class="kemajuan-analisis" id="kemajuan-analisis" role="status" aria-live="polite" aria-busy="false" hidden>
                            <div class="kepala-kemajuan"><span id="status-kemajuan">Mengunggah gambar...</span><span id="nilai-kemajuan">0%</span></div>
                            <div class="lajur-progres" role="progressbar" aria-label="Kemajuan unggah" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><div class="isi-progres" id="isi-kemajuan" style="width:0%"></div></div>
                        </div>
                        <p id="tautan-riwayat-antrean" hidden><a class="billing-link" href="{{ route('history') }}">Buka Riwayat</a></p>
                        <button type="button" class="btn btn-primary btn-full tombol-analisis" id="tombol-analisis">@include('icon', ['name' => 'upload'])<span id="teks-tombol-analisis">Analisis gambar</span></button>
                    </div>

                    <div id="hasil-analisis" role="status" aria-live="polite" hidden></div>
                    <div class="aksi-hasil" id="aksi-hasil" hidden>
                        <button type="button" class="btn btn-primary" id="tombol-unggah-baru">
                            @include('icon', ['name' => 'upload'])
                            Analisis gambar lain
                        </button>
                        @auth
                            <a href="{{ route('history') }}" class="btn btn-secondary" id="tautan-riwayat-hasil" hidden>Lihat di Riwayat</a>
                        @endauth
                    </div>
                </div>
            </div>
        </div>
    </section>
@endsection
