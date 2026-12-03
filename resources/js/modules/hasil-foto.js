const hasilAi = {
    kategori: 'ai',
    label: 'Buatan A.I',
    kelas: 'status-ai',
};

const hasilTanpaAi = {
    kategori: 'tanpa-ai',
    label: 'Tidak Buatan A.I',
    kelas: 'status-real',
};

const hasilPosterAi = { ...hasilAi, label: 'Indikasi Buatan A.I' };

const hasilPosterRagu = {
    kategori: 'belum-pasti',
    label: 'Belum bisa dipastikan',
    kelas: 'status-uncertain',
};

const formatPersen = new Intl.NumberFormat('id-ID', {
    style: 'percent',
    maximumFractionDigits: 2,
});

export const formatProbabilitasAi = (nilai) =>
    typeof nilai === 'number' && Number.isFinite(nilai) && nilai >= 0 && nilai <= 1
        ? formatPersen.format(nilai)
        : null;

export const catatanHasilDeteksi = (labelModel, details) => {
    if (details?.analysis_mode === 'poster') {
        return 'Skor AI berlaku untuk poster secara keseluruhan.';
    }

    return ({
        UNCERTAIN: 'Skor berada di rentang ragu.',
        'AI-EDITED': 'AI terlibat dalam pengeditan gambar.',
    })[labelModel] || '';
};

export const hasilDeteksi = (labelModel, details) => {
    if (details?.truncated === true) return null;
    const poster = details?.analysis_mode === 'poster';

    switch (labelModel) {
        case 'AI-GENERATED':
        case 'AI-EDITED':
            return poster ? hasilPosterAi : hasilAi;
        case 'REAL':
        case 'UNCERTAIN':
            return poster ? hasilPosterRagu : hasilTanpaAi;
        default:
            return null;
    }
};
