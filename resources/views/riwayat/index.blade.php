
@extends('app')

@section('title', 'A.I Check | Riwayat')

@section('content')
{{-- Daftar riwayat pemeriksaan. --}}
<section class="halaman-riwayat">
    <div class="container">
        <div class="kepala-halaman-riwayat">
            <div>
                <h1 class="judul-halaman-riwayat">Riwayat</h1>
            </div>

            <button
                type="button"
                class="btn btn-danger-outline no-print"
                id="tombol-hapus-riwayat"
            >
                @include('icon', ['name' => 'trash', 'class' => 'icon-sm'])
                Hapus semua
            </button>
        </div>

        {{-- Statistik riwayat --}}
        <div class="kartu-statistik-riwayat">
            <div class="kartu-statistik">
                <div class="label-statistik">Total analisis</div>
                <div class="nilai-statistik" id="total-analisis">0</div>
            </div>

            <div class="kartu-statistik">
                <div class="label-statistik">Buatan A.I</div>
                <div class="nilai-statistik" id="analisis-ai">0</div>
            </div>

            <div class="kartu-statistik">
                <div class="label-statistik">Tidak Buatan A.I</div>
                <div class="nilai-statistik" id="analisis-tanpa-ai">0</div>
            </div>

            <div class="kartu-statistik" id="statistik-belum-pasti" hidden>
                <div class="label-statistik">Belum bisa dipastikan</div>
                <div class="nilai-statistik" id="analisis-belum-pasti">0</div>
            </div>
        </div>

        {{-- Pencarian, filter, dan pengurutan --}}
        <div class="filter-riwayat no-print">
            <div class="pencarian-riwayat">
                <span class="ikon-pencarian-riwayat" aria-hidden="true">
                    @include('icon', ['name' => 'search'])
                </span>

                <input
                    type="search"
                    id="pencarian-riwayat"
                    class="form-control"
                    aria-label="Cari riwayat berdasarkan nama file, kategori, atau ID analisis"
                    placeholder="Cari nama file, kategori, atau ID..."
                >
            </div>

            <select
                id="filter-riwayat"
                class="form-control"
                aria-label="Filter riwayat berdasarkan hasil"
            >
                <option value="all">Semua hasil</option>
                <option value="ai">Buatan A.I</option>
                <option value="tanpa-ai">Tidak Buatan A.I</option>
                <option value="belum-pasti">Belum bisa dipastikan</option>
                <option value="review">Hasil belum tersedia</option>
            </select>

            <select
                id="urutan-riwayat"
                class="form-control"
                aria-label="Urutkan riwayat"
            >
                <option value="newest">Terbaru</option>
                <option value="oldest">Terlama</option>
            </select>
        </div>

        {{-- Daftar riwayat analisis --}}
        <div
            class="daftar-riwayat"
            id="daftar-riwayat"
            data-analyses="{{ json_encode($analyses, JSON_HEX_TAG | JSON_HEX_APOS | JSON_HEX_AMP | JSON_HEX_QUOT) }}"
            data-delete-url="{{ route('history.destroy', ['analysisId' => '__ID__']) }}"
            data-delete-all-url="{{ route('history.destroy-all') }}"
            aria-live="polite"
        >
            <div class="kosong-riwayat">
                <p>Memuat riwayat analisis...</p>
            </div>
        </div>
        <nav class="billing-pagination no-print" id="paginasi-riwayat" aria-label="Halaman riwayat" hidden>
            <button class="btn btn-secondary" type="button" id="riwayat-sebelumnya">Sebelumnya</button>
            <span id="nomor-halaman-riwayat" aria-live="polite"></span>
            <button class="btn btn-secondary" type="button" id="riwayat-berikutnya">Berikutnya</button>
        </nav>
    </div>
</section>

{{-- Modal detail riwayat --}}
<div class="modal-detail-riwayat detail-modal" id="modal-detail-riwayat" hidden>
    <div class="panel-detail-riwayat">
        <div class="kepala-detail-riwayat">
            <div>
                <div class="label-detail-riwayat">Detail analisis</div>
                <h2 class="judul-detail-riwayat" id="judul-detail-riwayat">-</h2>
            </div>

            <button
                type="button"
                class="auth-close"
                id="tombol-tutup-detail"
            >
                @include('icon', ['name' => 'close'])
            </button>
        </div>

        {{-- Gambar yang dianalisis --}}
        <div class="gambar-detail-wrapper">
            <img
                id="gambar-detail-riwayat"
                class="gambar-detail-riwayat"
                alt="Gambar yang dianalisis"
                hidden
            >

            <p
                id="pesan-gambar-detail-riwayat"
                class="pesan-gambar-detail-riwayat"
                hidden
            >
                Pratinjau gambar tidak tersedia.
            </p>
        </div>

        {{-- Hasil deteksi --}}
        <div class="skor-detail-riwayat">
            <div class="kotak-skor-detail">
                <div class="ringkasan-skor-detail">
                    <div>
                        <div class="label-skor-detail">Hasil Deteksi</div>
                        <div class="nilai-skor-detail" id="nilai-ai-detail">-</div>
                    </div>
                    <div id="probabilitas-detail-riwayat" hidden>
                        <div class="label-skor-detail">Probabilitas AI</div>
                        <div class="nilai-skor-detail" id="nilai-probabilitas-detail">-</div>
                    </div>
                </div>
                <p class="catatan-skor-detail" id="catatan-hasil-detail" hidden></p>
            </div>
        </div>

        {{-- Informasi analisis --}}
        <div class="info-detail-riwayat">
            <div class="baris-info-detail">
                <span>Status</span>
                <strong id="status-detail-riwayat">-</strong>
            </div>

            <div class="baris-info-detail">
                <span>Waktu pemeriksaan</span>
                <strong id="tanggal-detail-riwayat">-</strong>
            </div>

            <div class="baris-info-detail">
                <span>ID analisis</span>
                <strong id="id-detail-riwayat">-</strong>
            </div>
            <div class="baris-info-detail">
                <span>Basis deteksi</span>
                <strong id="basis-detail-riwayat">-</strong>
            </div>
            <div class="baris-info-detail">
                <span>Metadata</span>
                <strong id="metadata-detail-riwayat">-</strong>
            </div>
        </div>

        <div class="peringatan-detail-riwayat">
            @include('icon', ['name' => 'info', 'class' => 'icon-sm'])
            Jangan anggap hasil sebagai bukti pasti mengenai asal atau riwayat gambar.
        </div>

        <button
            type="button"
            class="btn btn-primary tombol-simpan-laporan"
            id="tombol-simpan-laporan"
        >
            @include('icon', ['name' => 'download', 'class' => 'icon-sm'])
            Simpan laporan
        </button>
    </div>
</div>
@endsection
