const hasilAi = {
    kategori: 'ai',
    label: 'AI terdeteksi',
    kelas: 'status-ai',
};

const hasilTanpaAi = {
    kategori: 'tanpa-ai',
    label: 'AI tidak terdeteksi',
    kelas: 'status-real',
};

export const hasilFoto = (labelModel, details) => {
    if (details?.truncated === true) return null;

    switch (labelModel) {
        case 'AI-GENERATED':
        case 'AI-EDITED':
            return hasilAi;
        case 'REAL':
        case 'UNCERTAIN':
            return hasilTanpaAi;
        default:
            return null;
    }
};
