"""
Downloads and stages all unique Surayt pronunciation MP3 files from surayt_seed.json
into an Android APK assets directory and emits a JSON manifest for offline playback.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import shutil
import sys
from pathlib import Path

import httpx

SCRAPER_ROOT = Path(__file__).resolve().parent
if str(SCRAPER_ROOT) not in sys.path:
    sys.path.insert(0, str(SCRAPER_ROOT))

from core.audio_client import AsyncAudioClient  # noqa: E402
from core.url_security import (  # noqa: E402
    resolve_contained_path,
    safe_cache_filename,
    validate_surayt_url,
)


def extract_unique_audio_map(seed_path: Path) -> dict[str, str]:
    """Return a sorted mapping of {filename.mp3: audio_url} from surayt_seed.json."""
    data = json.loads(seed_path.read_text(encoding="utf-8"))
    url_map: dict[str, str] = {}

    def _add_url(raw_url: str | None) -> None:
        safe_url = validate_surayt_url(raw_url)
        if not safe_url:
            return
        try:
            filename = safe_cache_filename(safe_url)
        except ValueError:
            return
        url_map[filename] = safe_url

    for section in ("words", "sentences", "alphabet_letters", "alphabet_vowels"):
        for item in data.get(section, []):
            _add_url(item.get("audio_url"))
            for ex in item.get("examples", []):
                _add_url(ex.get("audio_url"))
            for ex in item.get("begadkefat_examples", []):
                _add_url(ex.get("audio_url"))

    for reading in data.get("reading_texts", []):
        for para in reading.get("paragraphs", []):
            _add_url(para.get("audio_url"))

    for note in data.get("culture_notes", []):
        _add_url(note.get("audio_url"))
        for candidate in note.get("audio_candidates", []):
            _add_url(candidate)

    return dict(sorted(url_map.items()))


async def bundle_audio(
    seed_path: Path,
    cache_dir: Path,
    out_dir: Path,
    manifest_path: Path,
    max_concurrency: int = 12,
) -> list[str]:
    """
    Ensure every MP3 referenced in seed_path exists in cache_dir, copy all files to out_dir,
    and write a manifest JSON consumed by the mobile offline audio resolver.
    """
    url_map = extract_unique_audio_map(seed_path)
    if not url_map:
        raise RuntimeError(f"No audio URLs found in {seed_path}")

    cache_dir.mkdir(parents=True, exist_ok=True)
    out_dir.mkdir(parents=True, exist_ok=True)

    missing_items = [
        (filename, url)
        for filename, url in url_map.items()
        if not (cache_dir / filename).exists() or (cache_dir / filename).stat().st_size == 0
    ]

    if missing_items:
        client_helper = AsyncAudioClient(max_concurrency=max_concurrency)
        async with httpx.AsyncClient(timeout=client_helper.timeout_sec) as http_client:
            tasks = [
                client_helper.download_to_file(http_client, url, cache_dir / filename)
                for filename, url in missing_items
            ]
            await asyncio.gather(*tasks)

    staged_files: list[str] = []
    failed_files: list[str] = []

    for filename in url_map:
        src = resolve_contained_path(cache_dir, filename)
        dst = resolve_contained_path(out_dir, filename)
        if not src.exists() or src.stat().st_size == 0:
            failed_files.append(filename)
            continue
        shutil.copy2(src, dst)
        staged_files.append(filename)

    if failed_files:
        preview = ", ".join(failed_files[:10])
        raise RuntimeError(f"Failed to download {len(failed_files)} audio file(s): {preview}")

    manifest_path.parent.mkdir(parents=True, exist_ok=True)
    manifest_payload = {
        "bundled": True,
        "files": staged_files,
    }
    manifest_path.write_text(json.dumps(manifest_payload, indent=2) + "\n", encoding="utf-8")
    return staged_files


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Stage offline Surayt MP3 audio files for standalone Android builds."
    )
    parser.add_argument(
        "--seed",
        type=Path,
        default=SCRAPER_ROOT / "surayt_seed.json",
        help="Path to surayt_seed.json",
    )
    parser.add_argument(
        "--cache-dir",
        type=Path,
        default=SCRAPER_ROOT / "audio_cache",
        help="Persistent cache directory for downloaded MP3 files",
    )
    parser.add_argument(
        "--out-dir",
        type=Path,
        required=True,
        help="Destination Android assets/audio directory",
    )
    parser.add_argument(
        "--manifest",
        type=Path,
        required=True,
        help="Destination path for bundledAudioManifest.json",
    )
    args = parser.parse_args()

    staged = asyncio.run(
        bundle_audio(
            seed_path=args.seed,
            cache_dir=args.cache_dir,
            out_dir=args.out_dir,
            manifest_path=args.manifest,
        )
    )
    total_mb = sum((args.out_dir / f).stat().st_size for f in staged) / (1024 * 1024)
    print(f"Staged {len(staged)} offline MP3 files ({total_mb:.2f} MB) -> {args.out_dir}")
    print(f"Wrote audio manifest -> {args.manifest}")


if __name__ == "__main__":
    main()
