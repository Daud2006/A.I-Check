import assert from 'node:assert/strict';
import test from 'node:test';

import {
    formatEngineDuration,
    predictionExplanation,
} from '../../resources/js/modules/prediction-explanation.js';

const assertFreeOfUnneededDisclaimers = (explanation) => {
    const text = `${explanation.simple} ${explanation.technical}`;

    assert.doesNotMatch(text, /bukti pasti|bukan autentikasi|bukan ukuran kepastian/i);
    assert.doesNotMatch(text, /tidak tersedia|tidak ditemukan/i);
};

test('explains visual AI-GENERATED using the fused ensemble threshold', () => {
    const explanation = predictionExplanation('AI-GENERATED', {
        metadata_says_ai: false,
        threshold: 0.7115,
        per_model: {
            'clip-probe': 0.89,
            commforensics224: 0.92,
            commforensics384: 0.91,
            haywoodsloan: 0.9,
        },
    });

    assert.equal(
        explanation.simple,
        'Gambar ini terdeteksi sebagai AI-GENERATED oleh A.I-Check.',
    );
    assert.match(explanation.technical, /skor gabungan ensemble/i);
    assert.match(explanation.technical, /71\.15%/);
    assertFreeOfUnneededDisclaimers(explanation);
});

test('explains AI-GENERATED from recognized provenance when present', () => {
    const explanation = predictionExplanation('AI-GENERATED', {
        metadata_says_ai: true,
        threshold: 0.7115,
    });

    assert.match(explanation.technical, /metadata provenance yang menandai gambar dibuat dengan AI/i);
    assertFreeOfUnneededDisclaimers(explanation);
});

test('explains AI-EDITED as recognized AI use in part of the image', () => {
    const explanation = predictionExplanation('AI-EDITED', {
        metadata_says_ai: true,
    });

    assert.match(explanation.simple, /AI-EDITED/);
    assert.match(explanation.simple, /sebagian kontennya/);
    assert.match(explanation.technical, /metadata provenance yang dikenali engine/i);
    assertFreeOfUnneededDisclaimers(explanation);
});

test('explains REAL using the configured low threshold without attributing it to every model', () => {
    const explanation = predictionExplanation('REAL', {
        metadata_says_ai: false,
        low_threshold: 0.5438,
        threshold: 0.7115,
    });

    assert.equal(
        explanation.simple,
        'Gambar ini terdeteksi sebagai REAL berdasarkan pemeriksaan visual A.I-Check.',
    );
    assert.match(explanation.technical, /pada atau di bawah ambang REAL \(54\.38%\)/);
    assert.doesNotMatch(explanation.technical, /semua model|setiap model/i);
    assertFreeOfUnneededDisclaimers(explanation);
});

test('explains UNCERTAIN for the abstention band and truncated files', () => {
    const abstained = predictionExplanation('UNCERTAIN', {
        metadata_says_ai: false,
        low_threshold: 0.5438,
        threshold: 0.7115,
    });
    const truncated = predictionExplanation('UNCERTAIN', { truncated: true });

    assert.match(abstained.simple, /belum dapat menentukan kategori/i);
    assert.match(abstained.technical, /di atas ambang REAL \(54\.38%\) dan di bawah ambang AI \(71\.15%\)/);
    assert.match(truncated.technical, /berkas gambar terpotong/i);
    assertFreeOfUnneededDisclaimers(abstained);
    assertFreeOfUnneededDisclaimers(truncated);
});

test('omits unsupported technical claims when historical details are unavailable', () => {
    for (const label of ['REAL', 'AI-GENERATED', 'UNCERTAIN']) {
        const explanation = predictionExplanation(label);

        assert.notEqual(explanation.simple, '');
        assert.equal(explanation.technical, '');
    }
});

test('returns no explanation text for an unsupported verdict', () => {
    assert.deepEqual(predictionExplanation('UNKNOWN'), {
        simple: '',
        technical: '',
    });
});

test('formats only valid engine elapsed times', () => {
    assert.equal(formatEngineDuration(1234), '1.23 detik');
    assert.equal(formatEngineDuration(-1), null);
    assert.equal(formatEngineDuration('1234'), null);
});
