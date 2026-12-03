
import Swal from 'sweetalert2';
import 'sweetalert2/dist/sweetalert2.min.css';
import {
    formatEngineDuration,
    predictionExplanation,
} from './prediction-explanation.js';

const daftarRiwayat = document.getElementById('daftar-riwayat');

if (daftarRiwayat) {
    const tokenCsrf = document.querySelector('meta[name="csrf-token"]')?.content;
    const urlHapus = daftarRiwayat.dataset.deleteUrl;
    const urlHapusSemua = daftarRiwayat.dataset.deleteAllUrl;
    const pencarianRiwayat = document.getElementById('pencarian-riwayat');
    const filterRiwayat = document.getElementById('filter-riwayat');
    const urutanRiwayat = document.getElementById('urutan-riwayat');
    const tombolHapusSemua = document.getElementById('tombol-hapus-riwayat');
    const modalDetailRiwayat = document.getElementById('modal-detail-riwayat');
    const paginasi = document.getElementById('paginasi-riwayat');
    const sebelumnya = document.getElementById('riwayat-sebelumnya');
    const berikutnya = document.getElementById('riwayat-berikutnya');
    const nomorHalaman = document.getElementById('nomor-halaman-riwayat');
    const ukuranHalaman = 12;

    let riwayat = [];
    let halaman = 1;
    let idRiwayatAktif = null;
    let itemRiwayatAktif = null;
    let sedangMenghapus = false;
    let sedangMenyiapkanLaporan = false;

    // Mengubah skor menjadi angka yang valid.
    // Mendukung angka maupun string desimal dari Laravel.
    const skorNumerik = (item) => {
        if (item.score === null || item.score === undefined || item.score === '') {
            return null;
        }

        const score = Number(item.score);

        return Number.isFinite(score) && score >= 0 && score <= 1
            ? score
            : null;
    };

    const nilaiSkor = (item) => {
        const score = skorNumerik(item);

        return score !== null
            ? `${(score * 100).toFixed(2)}%`
            : '';
    };

    const tampilkanNotifikasi = (icon, title, text = '') => Swal.fire({
        toast: true,
        position: 'top-end',
        icon,
        title,
        text,
        showConfirmButton: false,
        timer: 3600,
        timerProgressBar: true,
        customClass: {
            popup: 'swal-riwayat-toast',
        },
    });

    const pesanStatus = (status) => ({
        pending: 'Menunggu analisis',
        processing: 'Sedang dianalisis',
        completed: 'Selesai',
        failed: 'Gagal',
    }[status] || 'Status tidak diketahui');

    const isiBarisOpsional = (id, value) => {
        const element = document.getElementById(id);
        const text = typeof value === 'string' ? value.trim() : '';

        element.textContent = text;
        element.closest('.baris-info-detail').hidden = text === '';
    };

    const labelHasil = (item) => {
        if (item.status !== 'completed') {
            return pesanStatus(item.status);
        }

        return {
            'AI-GENERATED': 'AI-GENERATED',
            'AI-EDITED': 'AI-EDITED',
            REAL: 'REAL',
            UNCERTAIN: 'UNCERTAIN',
        }[item.label] || 'Hasil tidak tersedia';
    };

    const waktuAnalisis = (value) => {
        if (!value) return '';

        const date = new Date(value);

        return Number.isNaN(date.getTime())
            ? ''
            : new Intl.DateTimeFormat('id-ID', {
                dateStyle: 'medium',
                timeStyle: 'short',
            }).format(date);
    };

    const kelasStatus = (item) => {
        if (item.status !== 'completed') {
            return 'status-review';
        }

        if (
            item.label === 'AI-GENERATED'
            || item.label === 'AI-EDITED'
        ) {
            return 'status-ai';
        }

        if (item.label === 'REAL') {
            return 'status-real';
        }

        if (item.label === 'UNCERTAIN') {
            return 'status-uncertain';
        }

        return 'status-review';
    };

    const aturModalDetail = (terbuka) => {
        if (!modalDetailRiwayat) return;

        modalDetailRiwayat.classList.toggle('is-open', terbuka);
        modalDetailRiwayat.hidden = !terbuka;
        if (!terbuka) {
            idRiwayatAktif = null;
            itemRiwayatAktif = null;
        }
    };

    const buatIkon = () => {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('class', 'icon');
        svg.setAttribute('viewBox', '0 0 24 24');

        const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        rect.setAttribute('x', '3');
        rect.setAttribute('y', '3');
        rect.setAttribute('width', '18');
        rect.setAttribute('height', '18');
        rect.setAttribute('rx', '3');
        svg.append(rect);

        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', '8.5');
        circle.setAttribute('cy', '8.5');
        circle.setAttribute('r', '1.5');
        svg.append(circle);

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', 'M21 15l-5-5L5 21');
        svg.append(path);

        return svg;
    };

    const buatTombolIkon = (kelas, title, label, pathData) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = `icon-button ${kelas}`;
        button.title = title;
        button.setAttribute('aria-label', label);

        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('aria-hidden', 'true');
        svg.setAttribute('class', 'icon icon-sm');
        svg.setAttribute('viewBox', '0 0 24 24');

        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', pathData);
        svg.append(path);
        button.append(svg);

        return button;
    };

    const buatKeadaanKosong = (title, message) => {
        const container = document.createElement('div');
        container.className = 'kosong-riwayat';

        const content = document.createElement('div');

        const heading = document.createElement('h2');
        heading.textContent = title;

        const description = document.createElement('p');
        description.textContent = message;

        content.append(heading, description);
        container.append(content);

        return container;
    };

    const bukaDetailRiwayat = (item) => {
        idRiwayatAktif = item.id;
        itemRiwayatAktif = item;

        document.getElementById('judul-detail-riwayat').textContent = item.name;

        document.getElementById('label-hasil-detail').textContent =
            'Hasil Deteksi';

        document.getElementById('nilai-ai-detail').textContent =
            item.status === 'completed'
                ? labelHasil(item)
                : pesanStatus(item.status);

        const scoreValue = document.getElementById('nilai-manusia-detail');
        const scoreIsAvailable = item.status === 'completed' && skorNumerik(item) !== null;
        scoreValue.textContent = scoreIsAvailable ? nilaiSkor(item) : '';
        scoreValue.closest('.kotak-skor-detail').hidden = !scoreIsAvailable;

        document.getElementById('status-detail-riwayat').textContent =
            pesanStatus(item.status);

        isiBarisOpsional('tanggal-detail-riwayat', waktuAnalisis(item.date));

        document.getElementById('id-detail-riwayat').textContent =
            `#${String(item.id).slice(-6)}`;

        const details = item.details && typeof item.details === 'object'
            ? item.details
            : {};
        const explanation = predictionExplanation(item.label, details);
        const simpleExplanationAvailable = item.status === 'completed'
            && explanation.simple !== '';
        const technicalExplanationAvailable = item.status === 'completed'
            && explanation.technical !== '';
        const simpleExplanation = document.getElementById('penjelasan-sederhana-riwayat');
        const technicalExplanation = document.getElementById('penjelasan-teknis-riwayat');
        simpleExplanation.textContent = simpleExplanationAvailable ? explanation.simple : '';
        technicalExplanation.textContent = technicalExplanationAvailable ? explanation.technical : '';
        simpleExplanation.closest('section').hidden = !simpleExplanationAvailable;
        technicalExplanation.closest('section').hidden = !technicalExplanationAvailable;
        const formatProbabilitas = (value) => (
            typeof value === 'number'
            && Number.isFinite(value)
            && value >= 0
            && value <= 1
                ? `${(value * 100).toFixed(2)}%`
                : null
        );
        const modelScores = details.per_model
            && typeof details.per_model === 'object'
            && !Array.isArray(details.per_model)
            ? Object.entries(details.per_model)
                .filter(([, score]) => formatProbabilitas(score) !== null)
                .map(([model, score]) => `${model}: ${formatProbabilitas(score)}`)
                .join(' · ')
            : '';

        isiBarisOpsional(
            'durasi-engine-detail-riwayat',
            formatEngineDuration(details.elapsed_ms) || '',
        );

        const threshold = formatProbabilitas(details.threshold);
        const lowThreshold = formatProbabilitas(details.low_threshold);
        const thresholdDetails = [
            lowThreshold ? `REAL ≤ ${lowThreshold}` : '',
            threshold ? `AI-GENERATED ≥ ${threshold}` : '',
        ].filter(Boolean).join(' · ');
        isiBarisOpsional('ambang-detail-riwayat', thresholdDetails);

        const metadataEvidence = details.metadata_says_ai === true
            ? `Penanda provenance AI dikenali${typeof details.metadata_generator === 'string' && details.metadata_generator.trim() !== '' ? ` (${details.metadata_generator})` : ''}.`
            : '';
        isiBarisOpsional('metadata-detail-riwayat', metadataEvidence);

        const metadata = details.metadata_summary
            && typeof details.metadata_summary === 'object'
            && !Array.isArray(details.metadata_summary)
            ? details.metadata_summary
            : null;
        const metadataParts = [];
        if (metadata?.metadata_scanned === true) {
            if (
                typeof metadata.format === 'string'
                && Number.isSafeInteger(metadata.width)
                && Number.isSafeInteger(metadata.height)
            ) {
                metadataParts.push(`Format ${metadata.format}, ${metadata.width} x ${metadata.height} piksel`);
            }

            const camera = metadata.camera && typeof metadata.camera === 'object'
                ? [metadata.camera.make, metadata.camera.model, metadata.camera.lens]
                    .filter((value) => typeof value === 'string' && value.trim() !== '')
                : [];
            if (camera.length) metadataParts.push(`Kamera: ${camera.join(' ')}`);

            const dates = metadata.dates && typeof metadata.dates === 'object'
                ? metadata.dates
                : {};
            if (typeof dates.captured === 'string' && dates.captured !== '') {
                metadataParts.push(`Tanggal pada metadata: ${dates.captured}`);
            }
            if (typeof metadata.software === 'string' && metadata.software !== '') {
                metadataParts.push(`Perangkat lunak: ${metadata.software}`);
            }
            if (typeof metadata.generator === 'string' && metadata.generator !== '') {
                metadataParts.push(`Generator: ${metadata.generator}`);
            }

            const provenance = metadata.provenance && typeof metadata.provenance === 'object'
                ? metadata.provenance
                : {};
            if (provenance.c2pa_present === true) {
                metadataParts.push('Metadata C2PA terdeteksi');
            }
            if (typeof provenance.digital_source_type === 'string' && provenance.digital_source_type !== '') {
                metadataParts.push(`Jenis sumber digital: ${provenance.digital_source_type}`);
            }
            if (Array.isArray(provenance.c2pa_actions)) {
                const actions = provenance.c2pa_actions.filter((value) => typeof value === 'string');
                if (actions.length) metadataParts.push(`Aksi C2PA: ${actions.join(', ')}`);
            }
        }
        isiBarisOpsional(
            'metadata-teknis-detail-riwayat',
            metadataParts.join(' · '),
        );
        isiBarisOpsional('model-detail-riwayat', modelScores);

        const gambar = document.getElementById('gambar-detail-riwayat');
        const pesanGambar = document.getElementById('pesan-gambar-detail-riwayat');

        gambar.onerror = () => {
            gambar.removeAttribute('src');
            gambar.hidden = true;
            pesanGambar.hidden = false;
        };

        if (item.imageUrl) {
            gambar.src = item.imageUrl;
            gambar.hidden = false;
            pesanGambar.hidden = true;
        } else {
            gambar.removeAttribute('src');
            gambar.hidden = true;
            pesanGambar.hidden = false;
        }

        aturModalDetail(true);
    };

    const buatBarisRiwayat = (item) => {
        const row = document.createElement('div');
        row.className = 'baris-riwayat';

        const file = document.createElement('div');
        file.className = 'file-riwayat';

        const icon = document.createElement('span');
        icon.className = 'ikon-file-riwayat';

        if (item.imageUrl) {
            const thumbnail = document.createElement('img');
            thumbnail.src = item.imageUrl;
            thumbnail.alt = '';
            thumbnail.loading = 'lazy';
            thumbnail.style.width = '100%';
            thumbnail.style.height = '100%';
            thumbnail.style.objectFit = 'cover';
            icon.append(thumbnail);
        } else {
            icon.append(buatIkon());
        }

        const metadata = document.createElement('div');
        metadata.style.minWidth = '0';

        const name = document.createElement('p');
        name.className = 'nama-file-riwayat';
        name.textContent = item.name;

        const date = document.createElement('p');
        date.className = 'tanggal-file-riwayat';
        date.textContent = [
            waktuAnalisis(item.date),
            `ID #${String(item.id).slice(-6)}`,
        ].filter(Boolean).join(' · ');

        metadata.append(name, date);
        file.append(icon, metadata);

        const result = document.createElement('span');
        result.className = `status-pill ${kelasStatus(item)}`;
        result.textContent = labelHasil(item);

        const scoreContainer = document.createElement('div');

        const scoreHeading = document.createElement('div');
        scoreHeading.className = 'kepala-skor-riwayat';

        const scoreLabel = document.createElement('span');
        scoreLabel.style.color = '#94a3b8';
        scoreLabel.textContent = 'Probabilitas AI';

        const scoreValue = document.createElement('strong');
        const score = skorNumerik(item);
        scoreValue.textContent = score === null
            ? ''
            : `${(score * 100).toFixed(2)}%`;
        scoreContainer.hidden = score === null;

        scoreHeading.append(scoreLabel, scoreValue);

        const track = document.createElement('div');
        track.className = 'lajur-skor-riwayat';

        const fill = document.createElement('div');
        fill.className = 'isi-skor-riwayat';

        fill.style.width = `${(score ?? 0) * 100}%`;

        track.append(fill);
        scoreContainer.append(scoreHeading, track);

        const actions = document.createElement('div');
        actions.className = 'aksi-riwayat';

        const viewButton = buatTombolIkon(
            'tombol-lihat-detail',
            'Lihat detail',
            `Lihat detail ${item.name}`,
            'M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z M12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
        );

        viewButton.addEventListener('click', () => bukaDetailRiwayat(item));

        const deleteButton = buatTombolIkon(
            'tombol-hapus-item',
            'Hapus',
            `Hapus ${item.name}`,
            'M4 7h16M9 7V4h6v3m3 0l-1 14H7L6 7M10 11v6m4-6v6',
        );

        deleteButton.disabled = sedangMenghapus;
        deleteButton.addEventListener('click', () => hapusSatu(item));

        actions.append(viewButton, deleteButton);

        row.append(file, result, scoreContainer, actions);

        return row;
    };

    const renderRiwayat = () => {
        const keyword = (pencarianRiwayat?.value || '')
            .trim()
            .toLocaleLowerCase('id-ID');

        const filtered = riwayat
            .filter((item) => {
                const searchableText = [
                    item.name,
                    item.label,
                    item.id,
                ]
                    .filter((value) => value !== null && value !== undefined)
                    .join(' ')
                    .toLocaleLowerCase('id-ID');

                return searchableText.includes(keyword);
            })
            .filter((item) => {
                if (!filterRiwayat || filterRiwayat.value === 'all') {
                    return true;
                }

                if (item.status !== 'completed') {
                    return filterRiwayat.value === 'review';
                }

                if (filterRiwayat.value === 'ai') {
                    return (
                        item.label === 'AI-GENERATED'
                        || item.label === 'AI-EDITED'
                    );
                }

                if (filterRiwayat.value === 'ai-generated') {
                    return item.label === 'AI-GENERATED';
                }

                if (filterRiwayat.value === 'ai-edited') {
                    return item.label === 'AI-EDITED';
                }

                if (filterRiwayat.value === 'real') {
                    return item.label === 'REAL';
                }

                if (filterRiwayat.value === 'uncertain') {
                    return item.label === 'UNCERTAIN';
                }

                return false;
            });

        filtered.sort((a, b) => {
            const scoreA = skorNumerik(a);
            const scoreB = skorNumerik(b);

            if (urutanRiwayat?.value === 'highest') {
                return (scoreB ?? -1) - (scoreA ?? -1);
            }

            if (urutanRiwayat?.value === 'lowest') {
                return (scoreA ?? 2) - (scoreB ?? 2);
            }

            return Number(b.id) - Number(a.id);
        });

        const completed = riwayat
            .filter((item) => item.status === 'completed')
            .map(skorNumerik)
            .filter((score) => score !== null);

        const average = completed.length
            ? completed.reduce((sum, score) => sum + score, 0) / completed.length
            : 0;

        document.getElementById('total-analisis').textContent =
            String(riwayat.length);

        document.getElementById('analisis-ai').textContent = String(
            riwayat.filter((item) =>
                item.status === 'completed'
                && (
                    item.label === 'AI-GENERATED'
                    || item.label === 'AI-EDITED'
                ),
            ).length,
        );

        document.getElementById('rata-rata-skor').textContent =
            `${(average * 100).toFixed(2)}%`;

        if (tombolHapusSemua) {
            tombolHapusSemua.disabled = sedangMenghapus;
        }

        daftarRiwayat.replaceChildren();

        const totalHalaman = Math.max(1, Math.ceil(filtered.length / ukuranHalaman));
        halaman = Math.min(halaman, totalHalaman);
        paginasi.hidden = totalHalaman === 1;
        sebelumnya.disabled = halaman === 1;
        berikutnya.disabled = halaman === totalHalaman;
        nomorHalaman.textContent = `${halaman} / ${totalHalaman}`;

        if (!filtered.length) {
            const empty = riwayat.length
                ? buatKeadaanKosong(
                    'Riwayat tidak ditemukan',
                    'Coba ubah kata kunci atau filter.',
                )
                : buatKeadaanKosong(
                    'Belum ada riwayat',
                    'Hasil analisis Anda akan muncul di sini.',
                );

            daftarRiwayat.append(empty);
            return;
        }

        const awalHalaman = (halaman - 1) * ukuranHalaman;
        filtered.slice(awalHalaman, awalHalaman + ukuranHalaman).forEach((item) => {
            daftarRiwayat.append(buatBarisRiwayat(item));
        });
    };

    const konfirmasiPenghapusan = async ({ title, text, confirmButtonText }) => {
        if (sedangMenghapus) return false;

        sedangMenghapus = true;
        renderRiwayat();

        try {
            const result = await Swal.fire({
                title,
                text,
                icon: 'warning',
                showCancelButton: true,
                confirmButtonText,
                cancelButtonText: 'Batal',
                buttonsStyling: false,
                reverseButtons: true,
                focusCancel: true,
                customClass: {
                    popup: 'swal-riwayat-popup',
                    title: 'swal-riwayat-title',
                    htmlContainer: 'swal-riwayat-text',
                    actions: 'swal-riwayat-actions',
                    confirmButton: 'swal-riwayat-confirm',
                    cancelButton: 'swal-riwayat-cancel',
                },
            });

            if (result.isConfirmed) return true;
        } catch {
            tampilkanNotifikasi(
                'error',
                'Konfirmasi tidak dapat ditampilkan',
                'Silakan coba kembali.',
            );
        }

        sedangMenghapus = false;
        renderRiwayat();

        return false;
    };

    const hapusRequest = async (url) => {
        let response;

        try {
            response = await fetch(url, {
                method: 'DELETE',
                credentials: 'same-origin',
                headers: {
                    Accept: 'application/json',
                    'X-CSRF-TOKEN': tokenCsrf || '',
                },
            });
        } catch {
            throw new Error(
                'Terjadi kesalahan saat mengirim permintaan penghapusan. Periksa koneksi Anda lalu coba kembali.',
            );
        }

        let payload = {};

        try {
            payload = await response.json();
        } catch {
            payload = {};
        }

        if (!response.ok) {
            throw new Error(
                payload.message
                || 'Riwayat belum dapat dihapus. Silakan coba kembali.',
            );
        }

        return payload;
    };

    const hapusSatu = async (item) => {
        if (sedangMenghapus || !urlHapus) return;

        const dikonfirmasi = await konfirmasiPenghapusan({
            title: 'Hapus Riwayat Ini?',
            text: 'Apakah kamu yakin ingin menghapus riwayat analisis ini? Tindakan ini tidak dapat dibatalkan.',
            confirmButtonText: 'Ya, Hapus',
        });

        if (!dikonfirmasi) return;

        try {
            const payload = await hapusRequest(
                urlHapus.replace('__ID__', encodeURIComponent(item.id)),
            );

            riwayat = riwayat.filter((entry) => entry.id !== item.id);

            if (idRiwayatAktif === item.id) {
                aturModalDetail(false);
            }

            renderRiwayat();

            tampilkanNotifikasi(
                payload.cleanup_complete === false ? 'warning' : 'success',
                payload.cleanup_complete === false
                    ? 'Riwayat dihapus, file belum dibersihkan'
                    : 'Riwayat berhasil dihapus',
                payload.message || '',
            );
        } catch (error) {
            tampilkanNotifikasi(
                'error',
                'Penghapusan gagal',
                error.message,
            );
        } finally {
            sedangMenghapus = false;
            renderRiwayat();
        }
    };

    tombolHapusSemua?.addEventListener('click', async () => {
        if (sedangMenghapus || !urlHapusSemua) return;

        if (riwayat.length === 0) {
            await Swal.fire({
                title: 'Riwayat Kosong',
                text: 'Riwayat analisis Anda saat ini tidak ada atau sudah kosong.',
                icon: 'info',
                confirmButtonText: 'OK',
                buttonsStyling: false,
                customClass: {
                    popup: 'swal-riwayat-popup',
                    title: 'swal-riwayat-title',
                    htmlContainer: 'swal-riwayat-text',
                    actions: 'swal-riwayat-actions',
                    confirmButton: 'swal-riwayat-info-confirm',
                },
            });

            return;
        }

        const dikonfirmasi = await konfirmasiPenghapusan({
            title: 'Hapus Semua Riwayat?',
            text: 'Apakah kamu yakin ingin menghapus seluruh riwayat analisis? Tindakan ini tidak dapat dibatalkan.',
            confirmButtonText: 'Ya, Hapus Semua',
        });

        if (!dikonfirmasi) return;

        try {
            const payload = await hapusRequest(urlHapusSemua);

            riwayat = [];
            idRiwayatAktif = null;

            aturModalDetail(false);
            renderRiwayat();

            tampilkanNotifikasi(
                payload.cleanup_complete === false ? 'warning' : 'success',
                payload.cleanup_complete === false
                    ? 'Riwayat dihapus, beberapa file belum dibersihkan'
                    : 'Semua riwayat berhasil dihapus',
                payload.message || '',
            );
        } catch (error) {
            tampilkanNotifikasi(
                'error',
                'Penghapusan gagal',
                error.message,
            );
        } finally {
            sedangMenghapus = false;
            renderRiwayat();
        }
    });

    const resetHalaman = () => {
        halaman = 1;
        renderRiwayat();
    };

    pencarianRiwayat?.addEventListener('input', resetHalaman);
    filterRiwayat?.addEventListener('change', resetHalaman);
    urutanRiwayat?.addEventListener('change', resetHalaman);
    sebelumnya.addEventListener('click', () => {
        if (halaman <= 1) return;
        halaman--;
        renderRiwayat();
    });
    berikutnya.addEventListener('click', () => {
        if (berikutnya.disabled) return;
        halaman++;
        renderRiwayat();
    });

    document.getElementById('tombol-tutup-detail')?.addEventListener(
        'click',
        () => aturModalDetail(false),
    );

    modalDetailRiwayat?.addEventListener('mousedown', (event) => {
        if (event.target === event.currentTarget) {
            aturModalDetail(false);
        }
    });

    const tungguGambarLaporan = (gambar) => {
        if (!gambar || !gambar.getAttribute('src') || gambar.hidden) {
            return Promise.resolve(false);
        }
        if (gambar.complete) {
            return Promise.resolve(gambar.naturalWidth > 0);
        }

        return new Promise((resolve) => {
            const selesai = (berhasil) => {
                window.clearTimeout(batasWaktu);
                gambar.removeEventListener('load', saatDimuat);
                gambar.removeEventListener('error', saatGagal);
                resolve(berhasil);
            };
            const saatDimuat = () => selesai(gambar.naturalWidth > 0);
            const saatGagal = () => selesai(false);
            const batasWaktu = window.setTimeout(() => selesai(false), 15000);

            gambar.addEventListener('load', saatDimuat, { once: true });
            gambar.addEventListener('error', saatGagal, { once: true });
        });
    };

    const tungguRenderLaporan = () => new Promise((resolve) => {
        window.requestAnimationFrame(() => window.requestAnimationFrame(resolve));
    });

    document.getElementById('tombol-simpan-laporan')?.addEventListener('click', async () => {
        if (sedangMenyiapkanLaporan) return;

        const verdictYangDidukung = ['AI-GENERATED', 'AI-EDITED', 'REAL', 'UNCERTAIN'];
        if (
            idRiwayatAktif === null
            || itemRiwayatAktif?.status !== 'completed'
            || !verdictYangDidukung.includes(itemRiwayatAktif.label)
        ) {
            tampilkanNotifikasi(
                'warning',
                'Laporan belum tersedia',
                'Laporan dapat dicetak setelah hasil analisis selesai.',
            );
            return;
        }

        sedangMenyiapkanLaporan = true;
        try {
            const gambar = document.getElementById('gambar-detail-riwayat');
            if (! await tungguGambarLaporan(gambar)) {
                tampilkanNotifikasi(
                    'error',
                    'Gambar belum siap',
                    'Gambar analisis tidak tersedia atau gagal dimuat. Muat ulang halaman lalu coba cetak kembali.',
                );
                return;
            }

            const cleanup = () => {
                document.body.classList.remove('cetak-laporan-riwayat');
                sedangMenyiapkanLaporan = false;
            };
            window.addEventListener('afterprint', cleanup, { once: true });
            document.body.classList.add('cetak-laporan-riwayat');
            await tungguRenderLaporan();

            try {
                window.print();
            } catch {
                window.removeEventListener('afterprint', cleanup);
                cleanup();
                tampilkanNotifikasi(
                    'error',
                    'Laporan tidak dapat dibuka',
                    'Browser tidak dapat membuka dialog cetak. Silakan coba kembali.',
                );
            }
        } finally {
            if (!document.body.classList.contains('cetak-laporan-riwayat')) {
                sedangMenyiapkanLaporan = false;
            }
        }
    });

    try {
        const parsed = JSON.parse(daftarRiwayat.dataset.analyses || '[]');

        riwayat = Array.isArray(parsed) ? parsed : [];

        renderRiwayat();
        const analysisId = new URLSearchParams(window.location.search).get('analysis');
        const analysis = riwayat.find((item) => String(item.id) === analysisId);
        if (analysis) bukaDetailRiwayat(analysis);
    } catch {
        daftarRiwayat.replaceChildren(
            buatKeadaanKosong(
                'Riwayat belum dapat dimuat',
                'Muat ulang halaman untuk mencoba kembali.',
            ),
        );
    }
}
