const formatPercent = (value) => (
    typeof value === 'number' && Number.isFinite(value)
        ? `${(value * 100).toFixed(2)}%`
        : null
);

export const formatEngineDuration = (elapsedMs) => (
    typeof elapsedMs === 'number' && Number.isFinite(elapsedMs) && elapsedMs >= 0
        ? `${(elapsedMs / 1000).toFixed(2)} detik`
        : null
);

export const predictionExplanation = (label, details = {}) => {
    const threshold = formatPercent(details.threshold);
    const lowThreshold = formatPercent(details.low_threshold);

    if (label === 'AI-GENERATED') {
        return {
            simple: 'Gambar ini terdeteksi sebagai AI-GENERATED oleh A.I-Check.',
            technical: details.metadata_says_ai === true
                ? 'Engine mengenali metadata provenance yang menandai gambar dibuat dengan AI, sehingga menetapkan kategori AI-GENERATED.'
                : details.metadata_says_ai === false && threshold
                    ? `Skor gabungan ensemble mencapai atau melewati ambang AI (${threshold}); A.I-Check menetapkan kategori AI-GENERATED.`
                    : '',
        };
    }

    if (label === 'AI-EDITED') {
        return {
            simple: 'Gambar ini terdeteksi sebagai AI-EDITED karena A.I-Check mengenali indikasi penggunaan AI pada sebagian kontennya.',
            technical: 'Metadata provenance yang dikenali engine menandai penggunaan AI pada sebagian konten gambar; aturan klasifikasi A.I-Check menetapkan kategori AI-EDITED.',
        };
    }

    if (label === 'REAL') {
        const scoreCondition = details.metadata_says_ai !== false
            ? ''
            : lowThreshold
                ? `berada pada atau di bawah ambang REAL (${lowThreshold})`
                : threshold
                    ? `berada di bawah ambang AI (${threshold})`
                    : 'berada pada rentang keputusan REAL';

        return {
            simple: 'Gambar ini terdeteksi sebagai REAL berdasarkan pemeriksaan visual A.I-Check.',
            technical: scoreCondition
                ? `Skor gabungan ensemble ${scoreCondition}; berdasarkan aturan klasifikasi A.I-Check, kategori gambar ditetapkan sebagai REAL.`
                : '',
        };
    }

    if (label === 'UNCERTAIN') {
        if (details.truncated === true) {
            return {
                simple: 'A.I-Check belum dapat menentukan kategori gambar ini dengan keyakinan memadai. Hasilnya dikategorikan UNCERTAIN.',
                technical: 'Engine mendeteksi berkas gambar terpotong saat dibaca. Bagian yang hilang dapat memengaruhi skor, sehingga hasil dikategorikan UNCERTAIN.',
            };
        }

        const scoreCondition = details.metadata_says_ai === false && lowThreshold && threshold
            ? `berada di atas ambang REAL (${lowThreshold}) dan di bawah ambang AI (${threshold})`
            : '';

        return {
            simple: 'A.I-Check belum dapat menentukan kategori REAL atau AI-GENERATED dengan keyakinan memadai. Hasilnya dikategorikan UNCERTAIN.',
            technical: scoreCondition
                ? `Skor gabungan ensemble ${scoreCondition}; A.I-Check menahan penetapan kategori dan mengembalikan UNCERTAIN.`
                : '',
        };
    }

    return {
        simple: '',
        technical: '',
    };
};
