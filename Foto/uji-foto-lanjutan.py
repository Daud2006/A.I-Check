"""Independent photo and recompression evaluation. Uses existing local weights."""

import argparse
import csv
import hashlib
import io
import json
import random
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path, PurePosixPath
from urllib.parse import quote
from urllib.request import Request, urlopen

from PIL import Image, ImageOps

from aidetect.calibration import FusionModel
from aidetect.detector import CLIP_KEY, Detector
from aidetect.imageio import open_image
from aidetect.metadata import read_metadata
from aidetect.probe import LinearProbe


ROOT = Path(__file__).resolve().parent
EVAL = ROOT / "Evaluasi"
DATA = EVAL / "Sumber-Baru"
CANDIDATE = EVAL / "model-foto-kandidat"
MODEL = ROOT.parent / "aidetect-engine" / "models_permissive"
SEED = 20261127
MIRAGE = "https://huggingface.co/datasets/Yunncheng/Mirage-Test"
MIRAGE_REV = "820a191bb0844ae74a1bd9eb57b28268257a4053"
MIRAGE_TREE = f"https://huggingface.co/api/datasets/Yunncheng/Mirage-Test/tree/{MIRAGE_REV}"
FRONTIER = "https://huggingface.co/datasets/wasitaigeneratedcom/frontier-image-video-bench-2026-10"
FRONTIER_REV = "e6a8b83d15fab1da958848368fcd07e943afafd0"
FRONTIER_DOWNLOAD = f"{FRONTIER}/resolve/{FRONTIER_REV}"
DOMAINS = ("Animal", "Object", "Scene")
GENERATORS = ("Digicam", "Flux_xhs_v2", "amateurphoto-v6-forcu",
              "realistic_photography_v1", "sd3.5", "ultrarealisticFinetune_v4")


def fetch(url, limit):
    request = Request(url, headers={"User-Agent": "AICheck-Academic-Validation/1.0"})
    for attempt in range(3):
        try:
            with urlopen(request, timeout=25) as response:
                data = response.read(limit + 1)
            if len(data) > limit:
                raise ValueError(f"File melampaui batas: {url}")
            return data
        except OSError:
            if attempt == 2:
                raise
            time.sleep(attempt + 1)


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def write_csv(path, rows):
    with path.open("w", encoding="utf-8-sig", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)


def mirage_row(entry, domain, label, generator=""):
    path = entry["path"]
    return {
        "set": "mirage", "path": f"Mirage/{path}", "label": label, "domain": domain,
        "generator": generator, "source_id": path, "source_url": MIRAGE,
        "download_url": f"{MIRAGE}/resolve/{MIRAGE_REV}/{quote(path)}",
        "license": "MIT (Mirage-Test), use for evaluation", "credit": "Yuncheng Guo et al.",
    }


def choose_mirage(rng):
    rows = []
    for domain in DOMAINS:
        groups = [(f"{domain}/0_real", "real", "", 6)] + [
            (f"{domain}/1_fake/{generator}", "ai", generator, 1) for generator in GENERATORS
        ]
        for folder, label, generator, count in groups:
            entries = json.loads(fetch(f"{MIRAGE_TREE}/{folder}?limit=100", 1024 * 1024))
            pool = [entry for entry in entries if entry["type"] == "file"
                    and 0 < entry["size"] <= 9 * 1024 * 1024
                    and PurePosixPath(entry["path"]).suffix.lower() in (".jpg", ".jpeg", ".png")]
            rows.extend(mirage_row(entry, domain, label, generator)
                        for entry in rng.sample(pool, count))
    return rows


def choose_whatsapp(rng):
    frontier = fetch(f"{FRONTIER_DOWNLOAD}/metadata.csv", 8 * 1024 * 1024)
    variants = {row["id"]: row for row in csv.DictReader(io.StringIO(frontier.decode("utf-8-sig")))
                if row["variant"] == "whatsapp" and row["media"] == "image"}
    held_out = [row for row in read_csv(EVAL / "pembagian-foto.csv") if row["partition"] == "uji"]
    rows = []
    for label in ("ai", "real"):
        pool = [variants[PurePosixPath(row["path"]).stem] for row in held_out
                if row["label"] == label and PurePosixPath(row["path"]).stem in variants]
        for row in rng.sample(pool, 9):
            remote = row["file"]
            rows.append({
                "set": "whatsapp", "path": f"WhatsApp/{label}/{PurePosixPath(remote).name}",
                "label": label, "domain": "", "generator": row["generator"],
                "source_id": row["id"], "source_url": row["source_url"] or FRONTIER,
                "download_url": f"{FRONTIER_DOWNLOAD}/{quote(remote)}",
                "license": row["license"], "credit": row["author"],
            })
    return rows


def download(row):
    destination = DATA / row["path"]
    destination.parent.mkdir(parents=True, exist_ok=True)
    if destination.exists():
        data = destination.read_bytes()
    else:
        data = fetch(row["download_url"], 10 * 1024 * 1024)
    with Image.open(io.BytesIO(data)) as image:
        image.verify()
    if not destination.exists():
        destination.write_bytes(data)
    return {**row, "bytes": len(data), "sha256": hashlib.sha256(data).hexdigest()}


def prepare():
    rng = random.Random(SEED)
    print("Memilih foto uji dari Mirage-Test dan salinan WhatsApp.", flush=True)
    selected = choose_mirage(rng) + choose_whatsapp(rng)
    with ThreadPoolExecutor(max_workers=5) as pool:
        rows = list(pool.map(download, selected))
    if len({row["sha256"] for row in rows}) != len(rows):
        raise ValueError("Sampel berisi file yang identik.")
    write_csv(DATA / "manifest.csv", rows)
    print(f"Siap: {len(rows)} file, {sum(row['bytes'] for row in rows) / 1024 ** 2:.1f} MiB.", flush=True)


def screenshot_image(image):
    # Simulate a browser viewport and an image scaled down by the viewer.
    # Output is the pixels of the viewport, with no original metadata.
    canvas = Image.new("RGB", (1280, 800), "#24272d")
    image = ImageOps.contain(image, (820, 620), Image.Resampling.LANCZOS)
    canvas.paste(image, ((canvas.width - image.width) // 2, (canvas.height - image.height) // 2))
    return canvas


def evaluate(rows, variant, detector, candidate_probe, candidate_fusion):
    outcomes = []
    for offset in range(0, len(rows), 4):
        batch = rows[offset:offset + 4]
        loaded = [open_image(DATA / row["path"]) for row in batch]
        if any(item.truncated for item in loaded):
            raise ValueError("Sampel berisi gambar yang terpotong.")
        images = [item.image for item in loaded]
        if variant == "simulasi-screenshot":
            images = [screenshot_image(image) for image in images]
        features = detector.clip.embed_batch(images)
        scores = {name: member.score_batch(images) for name, member in detector.backends.items()}
        active = detector.fuse({**scores, CLIP_KEY: detector.probe(features)})
        candidate = candidate_fusion.fuse({**scores, CLIP_KEY: candidate_probe(features)})
        for row, active_score, candidate_score in zip(batch, active, candidate, strict=True):
            override = variant != "simulasi-screenshot" and read_metadata(DATA / row["path"]).says_ai
            outcomes.append({
                **row, "variant": variant, "metadata_ai": bool(override),
                "active_score": round(float(active_score), 8),
                "candidate_score": round(float(candidate_score), 8),
                "active_detected": bool(override or active_score >= detector.threshold),
                "candidate_detected": bool(
                    override or candidate_score >= candidate_fusion.thresholds["fpr5"]
                ),
            })
        if len(outcomes) % 12 == 0 or len(outcomes) == len(rows):
            print(f"{variant}: {len(outcomes)}/{len(rows)}", flush=True)
    return outcomes


def summarize(rows):
    result = {"ai": sum(row["label"] == "ai" for row in rows),
              "real": sum(row["label"] == "real" for row in rows)}
    for name in ("active", "candidate"):
        result[name] = {
            "ai_detected": sum(row["label"] == "ai" and row[f"{name}_detected"] for row in rows),
            "human_flagged": sum(row["label"] == "real" and row[f"{name}_detected"] for row in rows),
        }
    return result


def run():
    start = time.monotonic()
    rows = read_csv(DATA / "manifest.csv")
    known_hashes = {row["sha256"] for row in read_csv(ROOT / "manifest.csv")}
    for row in rows:
        digest = hashlib.sha256((DATA / row["path"]).read_bytes()).hexdigest()
        if digest != row["sha256"] or (row["set"] == "mirage" and digest in known_hashes):
            raise ValueError(f"Verifikasi sampel gagal: {row['path']}")
    candidate = FusionModel.load(CANDIDATE / "fusion.json")
    probe = LinearProbe.load(CANDIDATE / "probe.json")
    print("Memuat AI Engine lokal.", flush=True)
    detector = Detector.load(model_dir=MODEL, operating_point="fpr5", num_threads=4,
                             local_files_only=True)
    if detector.probe.backbone != probe.backbone or detector.probe.crops != probe.crops:
        raise ValueError("Kandidat menggunakan fitur yang berbeda.")
    summary = {}
    mirage = [row for row in rows if row["set"] == "mirage"]
    whatsapp = [row for row in rows if row["set"] == "whatsapp"]
    for variant, chosen in (("mirage-original", mirage), ("simulasi-screenshot", mirage),
                            ("whatsapp", whatsapp)):
        results = evaluate(chosen, variant, detector, probe, candidate)
        write_csv(EVAL / f"hasil-uji-{variant}.csv", results)
        summary[variant] = summarize(results)
    summary["seconds"] = round(time.monotonic() - start, 2)
    report = json.dumps(summary, indent=2) + "\n"
    (EVAL / "ringkasan-foto-lanjutan.json").write_text(report, encoding="utf-8")
    print(report, flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--siapkan", action="store_true", help="Fetch selected evaluation samples.")
    args = parser.parse_args()
    if args.siapkan:
        prepare()
    run()
