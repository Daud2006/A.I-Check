"""Probe the deployed ensemble on posters without modifying its weights."""

import argparse
import csv
import hashlib
import json
import random
import time
from collections import Counter
from pathlib import Path

from PIL import Image, ImageFilter, ImageOps

from aidetect.detector import Detector
from aidetect.imageio import open_image


ROOT = Path(__file__).resolve().parent
MODEL_DIR = ROOT.parents[1] / "aidetect-engine" / "models_permissive"
REPORT = ROOT / "Evaluasi"
SAMPLE_SEED = 20261127
MIN_EDGE_DENSITY = 0.06
WIKIMANIA_MIXES = {
    "greece": ("AI/ChatGPT-GPT-Image/i68a2a55c883f.png", (.55, .45, .36, .40)),
    "wikidata": ("AI/Gemini-Nano-Banana/i505ecc34bde8.png", (.12, .56, .59, .34)),
    "volcanoes": ("AI/FLUX/i6b5113b76a21.jpg", (.58, .16, .28, .34)),
    "languages": ("AI/Ideogram/iae1134177d5f.png", (.14, .43, .20, .14)),
}


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def write_csv(path, rows):
    with path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def select_baseline():
    rng = random.Random(SAMPLE_SEED)
    synthetic = read_csv(ROOT / "manifest-ai.csv")
    manual = read_csv(ROOT / "manifest-manusia.csv")
    rng.shuffle(synthetic)
    rng.shuffle(manual)
    selected = []
    seen_briefs = set()
    by_model = Counter()
    for row in synthetic:
        generator = row["generator"]
        brief = row["group_id"]
        if by_model[generator] < 4 and brief not in seen_briefs:
            selected.append(row)
            seen_briefs.add(brief)
            by_model[generator] += 1
    return selected + manual[:len(selected)]


def score_baseline(detector):
    samples = select_baseline()
    counts = {"ai": Counter(), "real": Counter()}
    output = []
    for offset in range(0, len(samples), 4):
        batch = samples[offset:offset + 4]
        predictions = detector.predict_paths([ROOT / row["path"] for row in batch], batch_size=2)
        for row, prediction in zip(batch, predictions, strict=True):
            result = prediction.as_dict()
            counts[row["label"]][result["verdict"]] += 1
            output.append({
                "path": row["path"],
                "label": row["label"],
                "generator": row["generator"],
                "group_id": row["group_id"],
                "partition": "evaluasi",
                "verdict": result["verdict"],
                "p_ai": result["p_ai"],
                "metadata_says_ai": result["metadata_says_ai"],
                "error": result["error"],
            })
        print(f"Baseline: {len(output)}/{len(samples)}", flush=True)
    write_csv(REPORT / "baseline.csv", output)
    return counts


def record_evaluation_split():
    samples = select_baseline()
    selected_images = {sample["path"] for sample in samples}
    selected_briefs = {sample["group_id"] for sample in samples if sample["label"] == "ai"}
    posters = read_csv(ROOT / "manifest-ai.csv") + read_csv(ROOT / "manifest-manusia.csv")
    rows = []
    for poster in posters:
        if poster["path"] in selected_images:
            partition = "baseline"
        elif poster["label"] == "ai" and poster["group_id"] in selected_briefs:
            partition = "varian-brief-baseline"
        else:
            partition = "cadangan-evaluasi"
        rows.append({
            "path": poster["path"],
            "label": poster["label"],
            "generator": poster["generator"],
            "group_id": poster["group_id"],
            "partition": partition,
        })
    write_csv(REPORT / "pembagian-evaluasi.csv", rows)


def intersection_over_union(left, right):
    intersect_width = max(0, min(left[2], right[2]) - max(left[0], right[0]))
    intersect_height = max(0, min(left[3], right[3]) - max(left[1], right[1]))
    intersection = intersect_width * intersect_height
    union = (
        (left[2] - left[0]) * (left[3] - left[1])
        + (right[2] - right[0]) * (right[3] - right[1])
        - intersection
    )
    return intersection / union


def score_boxes(detector, poster, boxes, batch_size=4):
    scores = []
    for offset in range(0, len(boxes), batch_size):
        crops = [poster.crop(box) for box in boxes[offset:offset + batch_size]]
        scores.extend(float(value) for value in detector.fuse(detector.raw_scores(crops)))
    return scores


def coarse_boxes(poster):
    width, height = poster.size
    return [
        (round(x * width), round(y * height), round((x + .4) * width), round((y + .4) * height))
        for y in (0, .3, .6) for x in (0, .3, .6)
    ]


def reference_box(annotation):
    if annotation["label"] != "campuran":
        return None
    x, y, width, height = (int(annotation[key]) for key in ("x", "y", "width", "height"))
    return x, y, x + width, y + height


def score_regions(detector):
    # Proof of concept: use pixel-only scores on overlapping crops. The global
    # threshold is exploratory here because it was calibrated on whole images.
    annotations = read_csv(ROOT / "Campuran" / "anotasi.csv")
    rows = []
    for annotation in annotations:
        poster = open_image(ROOT / "Campuran" / annotation["file"]).image
        boxes = coarse_boxes(poster)
        scores = score_boxes(detector, poster, boxes, batch_size=2)
        best_index = max(range(len(scores)), key=scores.__getitem__)
        score = scores[best_index]
        selected = boxes[best_index] if score >= detector.threshold else None
        reference = reference_box(annotation)
        iou = intersection_over_union(selected, reference) if selected and reference else 0.0
        rows.append({
            "file": annotation["file"],
            "label": annotation["label"],
            "element": annotation["element"],
            "score_peak": round(score, 4),
            "predicted_box_xyxy": json.dumps(selected) if selected else "",
            "reference_box_xyxy": json.dumps(reference) if reference else "",
            "iou": round(iou, 4),
        })
        print(f"Area: {annotation['file']} score={score:.4f}, IoU={iou:.4f}", flush=True)
    write_csv(REPORT / "prototipe-area.csv", rows)
    return rows


def refine_box(detector, image, parent, parent_score):
    x, y, right, bottom = parent
    width, height = right - x, bottom - y
    # Check the corners and center of the original proposal at a smaller scale.
    offsets = [(0, 0), (0.4, 0), (0.2, 0.2), (0, 0.4), (0.4, 0.4)]
    tiles = [
        (x + round(dx * width), y + round(dy * height),
         x + round((dx + .6) * width), y + round((dy + .6) * height))
        for dx, dy in offsets
    ]
    scores = score_boxes(detector, image, tiles)
    best = max(range(len(scores)), key=scores.__getitem__)
    if scores[best] < detector.threshold:
        return None, scores[best]
    return (tiles[best] if scores[best] >= parent_score else parent), scores[best]


def measure_region(detector, path, label, reference, name):
    loaded = open_image(path)
    if loaded.truncated:
        raise ValueError(f"Gambar terpotong: {path.name}")
    image = loaded.image
    boxes = coarse_boxes(image)
    scores = score_boxes(detector, image, boxes)
    best = max(range(len(scores)), key=scores.__getitem__)
    original = boxes[best] if scores[best] >= detector.threshold else None
    refined, fine_score = (None, None)
    if original:
        refined, fine_score = refine_box(detector, image, original, scores[best])
    return {
        "set": name,
        "path": path.relative_to(ROOT).as_posix(),
        "label": label,
        "reference_box_xyxy": json.dumps(reference) if reference else "",
        "original_peak": round(scores[best], 6),
        "refined_peak": round(fine_score, 6) if fine_score is not None else "",
        "original_box_xyxy": json.dumps(original) if original else "",
        "refined_box_xyxy": json.dumps(refined) if refined else "",
        "original_iou": intersection_over_union(original, reference)
        if original and reference else 0.0,
        "refined_iou": intersection_over_union(refined, reference)
        if refined and reference else 0.0,
    }


def score_area_v2(detector):
    case_sets = {}
    for name, folder in (("awal", ROOT / "Campuran"),
                         ("tambahan", ROOT / "Campuran" / "Tambahan")):
        case_sets[name] = [
            (folder / row["file"], row["label"], reference_box(row))
            for row in read_csv(folder / "anotasi.csv")
        ]
    modern = read_csv(ROOT / "manifest-manusia-modern.csv")
    case_sets["manual-modern"] = []
    for row in modern:
        path = ROOT / row["path"]
        if hashlib.sha256(path.read_bytes()).hexdigest() != row["sha256"]:
            raise ValueError(f"SHA-256 berbeda dari manifest: {path.name}")
        case_sets["manual-modern"].append((path, "kontrol", None))

    rows = []
    for name, cases in case_sets.items():
        for path, label, reference in cases:
            rows.append(measure_region(detector, path, label, reference, name))
            print(f"Area v2: {len(rows)}/{sum(map(len, case_sets.values()))} {path.name}", flush=True)
    write_csv(REPORT / "prototipe-area-v2.csv", rows)

    predictions = detector.predict_paths([ROOT / row["path"] for row in modern], batch_size=2)
    whole = []
    for row, prediction in zip(modern, predictions, strict=True):
        if prediction.error:
            raise ValueError(prediction.error)
        whole.append({
            "path": row["path"], "verdict": prediction.verdict,
            "p_ai": round(prediction.p_ai, 6), "credit": row["credit"],
        })
    write_csv(REPORT / "manual-modern.csv", whole)
    summary = {}
    for name in case_sets:
        cases = [row for row in rows if row["set"] == name]
        summary[name] = {
            "mixed": sum(row["label"] == "campuran" for row in cases),
            "controls": sum(row["label"] == "kontrol" for row in cases),
            "original_iou_ge_025": sum(row["original_iou"] >= .25 for row in cases),
            "refined_iou_ge_025": sum(row["refined_iou"] >= .25 for row in cases),
            "controls_marked_original": sum(
                row["label"] == "kontrol" and bool(row["original_box_xyxy"]) for row in cases
            ),
            "controls_marked_refined": sum(
                row["label"] == "kontrol" and bool(row["refined_box_xyxy"]) for row in cases
            ),
        }
    summary["modern_whole_verdicts"] = Counter(row["verdict"] for row in whole)
    report = json.dumps(summary, indent=2) + "\n"
    (REPORT / "ringkasan-area-v2.json").write_text(report, encoding="utf-8")
    print(report, flush=True)


def build_wikimania_cases():
    folder = ROOT / "Campuran" / "Wikimania"
    folder.mkdir(parents=True, exist_ok=True)
    assets = {row["path"]: row for row in read_csv(ROOT.parent / "manifest.csv")}
    annotations = []
    cases = []
    for row in read_csv(ROOT / "manifest-wikimania.csv"):
        base = ROOT / row["path"]
        if hashlib.sha256(base.read_bytes()).hexdigest() != row["sha256"]:
            raise ValueError(f"SHA-256 berbeda dari manifest: {base.name}")
        image = open_image(base).image
        width, height = image.size
        asset_path, fractions = WIKIMANIA_MIXES[row["id"]]
        fx, fy, fw, fh = fractions
        x, y, w, h = round(fx * width), round(fy * height), round(fw * width), round(fh * height)
        asset = assets[asset_path]
        source = ROOT.parent / asset_path
        if hashlib.sha256(source.read_bytes()).hexdigest() != asset["sha256"]:
            raise ValueError(f"SHA-256 berbeda dari manifest: {asset_path}")
        cut = ImageOps.fit(open_image(source).image, (w, h), Image.Resampling.LANCZOS)
        image.paste(cut, (x, y))
        mixed = folder / f"campuran-{row['id']}.png"
        image.save(mixed)
        cases.extend([(base, "kontrol", None), (mixed, "campuran", (x, y, x + w, y + h))])
        annotations.append({
            "path": mixed.relative_to(ROOT).as_posix(), "x": x, "y": y, "width": w, "height": h,
            "base_source": row["source_url"], "base_author": row["author"],
            "license": row["license"], "asset_source": asset["download_url"],
            "asset_author": asset["author"], "asset_license": asset["license"],
            "generator": asset["generator"], "edit": "Aset AI dipotong lalu ditempel pada JPEG sumber",
        })
    write_csv(folder / "anotasi.csv", annotations)
    return cases


def filter_low_detail(row):
    box = json.loads(row["refined_box_xyxy"]) if row["refined_box_xyxy"] else None
    edge_density = None
    if box:
        image = open_image(ROOT / row["path"]).image
        crop = ImageOps.grayscale(image.crop(box)).resize((96, 96), Image.Resampling.LANCZOS)
        edges = crop.filter(ImageFilter.FIND_EDGES).crop((1, 1, 95, 95)).histogram()
        edge_density = sum(edges[24:]) / (94 ** 2)
    keep = edge_density is not None and edge_density >= MIN_EDGE_DENSITY
    return {
        **row,
        "edge_density": round(edge_density, 6) if edge_density is not None else "",
        "filtered_box_xyxy": row["refined_box_xyxy"] if keep else "",
        "filtered_iou": float(row["refined_iou"]) if keep else 0.0,
    }


def compare_filters(rows):
    summary = {
        "mixed": sum(row["label"] == "campuran" for row in rows),
        "controls": sum(row["label"] == "kontrol" for row in rows),
    }
    for method in ("refined", "filtered"):
        summary[method] = {
            "mixed_iou_ge_025": sum(
                row["label"] == "campuran" and float(row[f"{method}_iou"]) >= .25 for row in rows
            ),
            "controls_marked": sum(
                row["label"] == "kontrol" and bool(row[f"{method}_box_xyxy"]) for row in rows
            ),
        }
    return summary


def score_area_v3(detector):
    # Fix the threshold using the prior pilot, then measure it unchanged on
    # the Wikimania designs. The density only rejects nearly flat regions.
    pilot = [filter_low_detail(row) for row in read_csv(REPORT / "prototipe-area-v2.csv")]
    cases = build_wikimania_cases()
    evaluation = []
    for path, label, reference in cases:
        row = measure_region(detector, path, label, reference, "wikimania")
        evaluation.append(filter_low_detail(row))
        print(f"Area v3: {len(evaluation)}/{len(cases)} {path.name}", flush=True)
    write_csv(REPORT / "prototipe-area-v3.csv", pilot + evaluation)
    summary = {"min_edge_density": MIN_EDGE_DENSITY, "pilot": compare_filters(pilot),
               "wikimania": compare_filters(evaluation)}
    report = json.dumps(summary, indent=2) + "\n"
    (REPORT / "ringkasan-area-v3.json").write_text(report, encoding="utf-8")
    print(report, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    modes = parser.add_mutually_exclusive_group()
    modes.add_argument("--area-v2", action="store_true", help="Only run the region comparison.")
    modes.add_argument("--area-v3", action="store_true", help="Evaluate the low-detail filter.")
    args = parser.parse_args()
    REPORT.mkdir(exist_ok=True)
    start = time.monotonic()
    detector = Detector.load(
        model_dir=MODEL_DIR,
        operating_point="fpr5",
        local_files_only=True,
        num_threads=4,
    )
    startup = time.monotonic() - start
    print(f"Model dimuat dalam {startup:.1f} detik", flush=True)
    if args.area_v2:
        score_area_v2(detector)
        raise SystemExit(0)
    if args.area_v3:
        score_area_v3(detector)
        raise SystemExit(0)

    record_evaluation_split()
    baseline = score_baseline(detector)
    areas = score_regions(detector)
    summary = {
        "model_dir": MODEL_DIR.name,
        "operating_point": "fpr5",
        "threshold": detector.threshold,
        "low_threshold": detector.low_threshold,
        "startup_seconds": round(startup, 2),
        "baseline": baseline,
        "mixed_with_box_iou_at_least_0_25": sum(
            row["label"] == "campuran" and row["iou"] >= .25 for row in areas
        ),
        "manual_controls_marked": sum(
            row["label"] == "kontrol" and bool(row["predicted_box_xyxy"]) for row in areas
        ),
    }
    (REPORT / "ringkasan.json").write_text(json.dumps(summary, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(summary, indent=2), flush=True)
