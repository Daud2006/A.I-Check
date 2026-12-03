"""Train a local photo candidate and compare it with the deployed detector."""

import csv
import hashlib
import io
import json
import random
import time
from collections import defaultdict
from pathlib import Path

import numpy as np
from PIL import Image
from sklearn.metrics import roc_auc_score

from aidetect.calibration import FusionModel, PlattCalibrator, threshold_at_fpr
from aidetect.detector import CLIP_KEY, Detector
from aidetect.imageio import open_image
from aidetect.metadata import read_metadata
from aidetect.probe import LinearProbe
from aidetect.runtime import cpu_supports_bf16


ROOT = Path(__file__).resolve().parent
MODEL = ROOT.parent / "aidetect-engine" / "models_permissive"
OUTPUT = ROOT / "Evaluasi"
SEED = 20261127
UNSEEN = ("ideogram/v4.5", "recraft/v4.1")
FPR_TARGET = 0.05
BATCH_SIZE = 4


def split_samples():
    rng = random.Random(SEED)
    with (ROOT / "manifest.csv").open(encoding="utf-8-sig", newline="") as stream:
        manifest = list(csv.DictReader(stream))
    assert len({row["sha256"] for row in manifest}) == len(manifest)
    ai, human = defaultdict(list), defaultdict(list)
    for row in manifest:
        if row["label"] == "ai":
            ai[row["generator"]].append(row)
        else:
            assert row["label"] == "real"
            human[row["author"].strip().casefold()].append(row)

    held_out = []
    for generator in UNSEEN:
        group = ai.pop(generator)
        rng.shuffle(group)
        held_out.extend(group[:10])

    # Cycle through generators to represent each one in each eligible split.
    generators = list(ai)
    rng.shuffle(generators)
    for group in ai.values():
        rng.shuffle(group)
    known = [
        ai[name][index]
        for index in range(max(map(len, ai.values())))
        for name in generators
        if index < len(ai[name])
    ]
    authors = list(human)
    rng.shuffle(authors)
    author_iter = iter(authors)

    def take_human(count):
        # Keep each author's photos in just one partition, even at a boundary.
        selected = []
        while len(selected) < count:
            group = human[next(author_iter)]
            rng.shuffle(group)
            selected.extend(group[:count - len(selected)])
        return selected

    splits = {
        "latih": known[:60] + take_human(60),
        "kalibrasi": known[60:100] + take_human(40),
        "uji": known[100:120] + held_out + take_human(40),
    }
    for name, rows in splits.items():
        rng.shuffle(rows)
        for row in rows:
            row["partition"] = name
            row["generator_holdout"] = row["generator"] in UNSEEN
    return splits


def write_csv(path, rows):
    with path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def sample_record(row):
    return {key: row[key] for key in ("path", "label", "generator", "sha256",
                                      "partition", "generator_holdout")}


def load_photo(row, common_jpeg):
    loaded = open_image(ROOT / row["path"])
    if loaded.truncated:
        raise ValueError(f"Gambar terpotong: {row['path']}")
    if not common_jpeg:
        return loaded.image
    # Both classes pass through the same encoder. Source compression artifacts
    # may still survive. Originals are left untouched.
    with io.BytesIO() as buffer:
        loaded.image.save(buffer, format="JPEG", quality=90, subsampling=2)
        buffer.seek(0)
        with Image.open(buffer) as encoded:
            return encoded.convert("RGB")


def score(detector, rows, name, *, common_jpeg=True, embeddings_only=False):
    features, raw = [], defaultdict(list)
    for offset in range(0, len(rows), BATCH_SIZE):
        batch = rows[offset:offset + BATCH_SIZE]
        images = [load_photo(row, common_jpeg) for row in batch]
        features.append(detector.clip.embed_batch(images))
        if not embeddings_only:
            for backend, model in detector.backends.items():
                raw[backend].append(model.score_batch(images))
        done = offset + len(batch)
        if done % 16 == 0 or done == len(rows):
            print(f"{name}: {done}/{len(rows)}", flush=True)
    return np.concatenate(features), {key: np.concatenate(values) for key, values in raw.items()}


def labels(rows):
    return np.array([row["label"] == "ai" for row in rows], dtype=int)


def compare(detector, fusion, probe, rows, variant):
    common_jpeg = variant == "jpeg90"
    features, raw = score(detector, rows, f"Uji ({variant})", common_jpeg=common_jpeg)
    baseline = detector.fuse({**raw, CLIP_KEY: detector.probe(features)})
    candidate = fusion.fuse({**raw, CLIP_KEY: probe(features)})
    overrides = np.zeros(len(rows), dtype=bool)
    if not common_jpeg:
        overrides = np.array([read_metadata(ROOT / row["path"]).says_ai for row in rows])
    output = []
    for index, row in enumerate(rows):
        output.append({
            **sample_record(row),
            "variant": variant,
            "metadata_ai": bool(overrides[index]),
            "baseline_score": round(float(baseline[index]), 8),
            "candidate_score": round(float(candidate[index]), 8),
            "baseline_detected": bool(overrides[index] or baseline[index] >= detector.threshold),
            "candidate_detected": bool(
                overrides[index] or candidate[index] >= fusion.thresholds["fpr5"]
            ),
        })
    return output


def metrics(rows, model):
    actual = labels(rows).astype(bool)
    predicted = np.array([row[f"{model}_detected"] for row in rows])
    scores = np.array([row[f"{model}_score"] for row in rows])
    unseen = np.array([row["generator_holdout"] for row in rows])
    return {
        "ai_detected": int(np.sum(actual & predicted)),
        "ai_missed": int(np.sum(actual & ~predicted)),
        "human_correct": int(np.sum(~actual & ~predicted)),
        "human_flagged": int(np.sum(~actual & predicted)),
        "unseen_generator_detected": int(np.sum(unseen & predicted)),
        "unseen_generator_total": int(np.sum(unseen)),
        "pixel_score_roc_auc": round(float(roc_auc_score(actual, scores)), 4),
    }


def main():
    start = time.monotonic()
    splits = split_samples()
    selected = [row for rows in splits.values() for row in rows]
    for row in selected:
        digest = hashlib.sha256((ROOT / row["path"]).read_bytes()).hexdigest()
        if digest != row["sha256"]:
            raise ValueError(f"SHA-256 berbeda dari manifest: {row['path']}")
    OUTPUT.mkdir(exist_ok=True)
    write_csv(OUTPUT / "pembagian-foto.csv", [sample_record(row) for row in selected])

    bf16 = cpu_supports_bf16()
    print("Memuat model lokal.", flush=True)
    detector = Detector.load(model_dir=MODEL, operating_point="fpr5",
                             local_files_only=True, num_threads=4, bf16=bf16)
    fit_rows = splits["latih"]
    features, _ = score(detector, fit_rows, "Latih klasifikasi foto", embeddings_only=True)
    probe = LinearProbe.fit(
        features, labels(fit_rows), C=1.0, backbone=detector.probe.backbone,
        crops=detector.probe.crops,
        trained_on=sorted({row["generator"] for row in fit_rows if row["generator"]}),
    )

    cal_rows = splits["kalibrasi"]
    features, raw = score(detector, cal_rows, "Kalibrasi")
    raw[CLIP_KEY] = probe(features)
    cal_labels = labels(cal_rows)
    fusion = FusionModel(
        backends=detector.fusion.backends,
        calibrators={key: PlattCalibrator.fit(value, cal_labels) for key, value in raw.items()},
        weights=detector.fusion.weights,
        dtype="bfloat16" if bf16 else "float32",
    )
    cal_scores = fusion.fuse(raw)
    fusion.thresholds["fpr5"] = threshold_at_fpr(cal_scores, cal_labels, FPR_TARGET)
    calibration_false_positives = int(np.sum(
        (cal_labels == 0) & (cal_scores >= fusion.thresholds["fpr5"])
    ))

    candidate = OUTPUT / "model-foto-kandidat"
    candidate.mkdir(exist_ok=True)
    probe.save(candidate / "probe.json")
    fusion.save(candidate / "fusion.json")
    probe = LinearProbe.load(candidate / "probe.json")
    fusion = FusionModel.load(candidate / "fusion.json")
    np.testing.assert_allclose(fusion.fuse({**raw, CLIP_KEY: probe(features)}), cal_scores)

    results = {}
    for variant in ("original", "jpeg90"):
        rows = compare(detector, fusion, probe, splits["uji"], variant)
        write_csv(OUTPUT / f"hasil-uji-{variant}.csv", rows)
        results[variant] = {model: metrics(rows, model) for model in ("baseline", "candidate")}
    summary = {
        "seed": SEED,
        "split_counts": {name: len(rows) for name, rows in splits.items()},
        "unseen_generators": UNSEEN,
        "base_model_hashes": {
            name: hashlib.sha256((MODEL / name).read_bytes()).hexdigest()
            for name in ("fusion.json", "probe.json")
        },
        "dtype": fusion.dtype,
        "baseline_fpr5_threshold": detector.threshold,
        "candidate_fpr5_threshold": fusion.thresholds["fpr5"],
        "calibration_fpr_target": FPR_TARGET,
        "calibration_human_flagged": calibration_false_positives,
        "results": results,
        "seconds": round(time.monotonic() - start, 2),
    }
    report = json.dumps(summary, indent=2) + "\n"
    (OUTPUT / "ringkasan-foto.json").write_text(report, encoding="utf-8")
    print(report, flush=True)


if __name__ == "__main__":
    main()
