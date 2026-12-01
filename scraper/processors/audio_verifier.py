"""
Acoustic audio verification and smart candidate selector for Surayt MP3 recordings.
Downloads all unique candidate MP3s into scraper/audio_cache/, runs ffmpeg volumedetect
and silencedetect (with persistent caching), and selects the cleanest audible recording
for every word, sentence, alphabet letter, vowel, and example.
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
import subprocess
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any

import httpx

from core.url_security import (
    MAX_AUDIO_BYTES,
    is_valid_mp3_bytes,
    resolve_contained_path,
    safe_cache_filename,
    safe_get_bytes,
)

logger = logging.getLogger(__name__)

DUR_RE = re.compile(r"Duration:\s*(\d+):(\d+):([\d\.]+)")
MAX_VOL_RE = re.compile(r"max_volume:\s*([-\d\.]+)\s*dB")
MEAN_VOL_RE = re.compile(r"mean_volume:\s*([-\d\.]+)\s*dB")
SILENCE_DUR_RE = re.compile(r"silence_duration:\s*([\d\.]+)")


def url_to_filename(url: str) -> str:
    return safe_cache_filename(url)


def analyze_mp3_file(path: Path) -> dict[str, Any]:
    """Runs ffmpeg acoustic analysis to distinguish AUDIBLE, QUIET, SILENT, and BROKEN MP3s."""
    if not path.exists() or path.stat().st_size <= 128:
        return {
            "status": "BROKEN",
            "duration_sec": 0.0,
            "max_volume_db": -99.0,
            "mean_volume_db": -99.0,
            "speech_sec": 0.0,
            "size_bytes": path.stat().st_size if path.exists() else 0,
        }

    cmd = [
        "ffmpeg",
        "-nostdin",
        "-hide_banner",
        "-protocol_whitelist",
        "file",
        "-f",
        "mp3",
        "-i",
        str(path),
        "-af",
        "volumedetect,silencedetect=noise=-38dB:d=0.2",
        "-f",
        "null",
        "-",
    ]
    proc = subprocess.run(cmd, capture_output=True, text=True, timeout=30)  # noqa: S603
    stderr = proc.stderr

    dur = 0.0
    m_dur = DUR_RE.search(stderr)
    if m_dur:
        dur = int(m_dur.group(1)) * 3600 + int(m_dur.group(2)) * 60 + float(m_dur.group(3))

    m_max = MAX_VOL_RE.search(stderr)
    m_mean = MEAN_VOL_RE.search(stderr)
    max_db = float(m_max.group(1)) if m_max else -99.0
    mean_db = float(m_mean.group(1)) if m_mean else -99.0

    silent_total = sum(float(x) for x in SILENCE_DUR_RE.findall(stderr))
    if "silence_start:" in stderr and len(SILENCE_DUR_RE.findall(stderr)) == 0 and max_db < -38.0:
        silent_total = dur
    speech_sec = max(0.0, round(dur - silent_total, 3))

    if dur < 0.15 or max_db < -38.0 or speech_sec < 0.08:
        status = "SILENT"
    elif max_db < -26.0 or mean_db < -42.0 or speech_sec < 0.18:
        status = "QUIET"
    else:
        status = "AUDIBLE"

    return {
        "status": status,
        "duration_sec": round(dur, 3),
        "max_volume_db": round(max_db, 1),
        "mean_volume_db": round(mean_db, 1),
        "speech_sec": speech_sec,
        "size_bytes": path.stat().st_size,
    }


def pick_best_audible_pair(
    candidates: list[str],
    acoustic_by_url: dict[str, dict[str, Any]],
) -> tuple[str | None, str | None, str]:
    """
    Selects (primary_url, alt_url, status) strictly preserving DOM candidate order.
    Prefers AUDIBLE over QUIET and rejects SILENT/BROKEN without biasing toward longer recordings.
    """
    audible: list[str] = []
    quiet: list[str] = []
    seen: set[str] = set()

    for url in candidates:
        if not url or url in seen:
            continue
        seen.add(url)
        info = acoustic_by_url.get(url)
        if not info:
            continue
        st = info.get("status", "BROKEN")
        if st == "AUDIBLE":
            audible.append(url)
        elif st == "QUIET":
            quiet.append(url)

    ordered: list[tuple[str, str]] = [(u, "AUDIBLE") for u in audible] + [
        (u, "QUIET") for u in quiet
    ]
    if not ordered:
        return None, None, "MISSING"

    primary, status = ordered[0]
    alt = ordered[1][0] if len(ordered) > 1 else None
    return primary, alt, status


class AudioVerifier:
    def __init__(self, cache_dir: Path, max_concurrency: int = 20):
        self.cache_dir = cache_dir
        self.max_concurrency = max_concurrency
        self.index_path = cache_dir / "_acoustic_index.json"

    def _load_index(self) -> dict[str, dict[str, Any]]:
        if self.index_path.exists():
            try:
                return json.loads(self.index_path.read_text(encoding="utf-8"))
            except Exception:
                return {}
        return {}

    def _save_index(self, index: dict[str, dict[str, Any]]) -> None:
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        self.index_path.write_text(json.dumps(index, indent=2), encoding="utf-8")

    async def verify_urls(self, urls: set[str]) -> dict[str, dict[str, Any]]:
        """Downloads missing MP3s and runs ffmpeg acoustic checks on uncached files."""
        self.cache_dir.mkdir(parents=True, exist_ok=True)
        index = self._load_index()
        sorted_urls = sorted(u for u in urls if u)

        # Download any missing MP3 files
        to_download = [
            u
            for u in sorted_urls
            if not (self.cache_dir / url_to_filename(u)).exists()
            or (self.cache_dir / url_to_filename(u)).stat().st_size <= 128
        ]
        if to_download:
            logger.info(f"Downloading {len(to_download)} new MP3 files to {self.cache_dir}...")
            sem = asyncio.Semaphore(self.max_concurrency)

            async def _dl(client: httpx.AsyncClient, u: str) -> None:
                target = resolve_contained_path(self.cache_dir, url_to_filename(u))
                async with sem:
                    for attempt in range(2):
                        try:
                            status, content = await safe_get_bytes(
                                client, u, max_bytes=MAX_AUDIO_BYTES
                            )
                            if status == 200 and is_valid_mp3_bytes(content):
                                target.write_bytes(content)
                                return
                        except Exception:
                            if attempt == 0:
                                await asyncio.sleep(0.3)

            async with httpx.AsyncClient(
                timeout=20.0,
                follow_redirects=False,
                headers={"User-Agent": "Mozilla/5.0"},
            ) as client:
                await asyncio.gather(*(_dl(client, u) for u in to_download))

        # Analyze any file not yet in acoustic index (or whose size changed)
        to_analyze: list[tuple[str, Path]] = []
        for u in sorted_urls:
            fname = url_to_filename(u)
            fpath = self.cache_dir / fname
            cached = index.get(fname)
            actual_size = fpath.stat().st_size if fpath.exists() else 0
            if not cached or cached.get("size_bytes") != actual_size:
                to_analyze.append((fname, fpath))

        if to_analyze:
            logger.info(f"Running ffmpeg acoustic audit on {len(to_analyze)} MP3 files...")
            with ThreadPoolExecutor(max_workers=10) as pool:
                results = list(pool.map(lambda p: (p[0], analyze_mp3_file(p[1])), to_analyze))
            for fname, info in results:
                index[fname] = info
            self._save_index(index)

        return {u: index.get(url_to_filename(u), {"status": "BROKEN"}) for u in sorted_urls}
