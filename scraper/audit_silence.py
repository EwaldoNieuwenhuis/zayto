import asyncio
import json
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

SCRAPER_DIR = Path(__file__).resolve().parent
SEED_JSON_PATH = SCRAPER_DIR / "surayt_seed.json"
CACHE_DIR = SCRAPER_DIR / "audio_cache"
REPORT_PATH = SCRAPER_DIR / "silence_audit_report.json"

DUR_RE = re.compile(r"Duration:\s*(\d+):(\d+):([\d\.]+)")
MAX_VOL_RE = re.compile(r"max_volume:\s*([-\d\.]+)\s*dB")
MEAN_VOL_RE = re.compile(r"mean_volume:\s*([-\d\.]+)\s*dB")
SILENCE_DUR_RE = re.compile(r"silence_duration:\s*([\d\.]+)")


def url_to_cache_path(url: str) -> Path:
    return resolve_contained_path(CACHE_DIR, safe_cache_filename(url))


async def download_one(
    client: httpx.AsyncClient,
    sem: asyncio.Semaphore,
    url: str,
) -> tuple[str, bool]:
    try:
        target = url_to_cache_path(url)
    except ValueError:
        return url, False
    if target.exists() and target.stat().st_size > 128:
        return url, True
    async with sem:
        for attempt in range(2):
            try:
                status, content = await safe_get_bytes(client, url, max_bytes=MAX_AUDIO_BYTES)
                if status == 200 and is_valid_mp3_bytes(content):
                    target.write_bytes(content)
                    return url, True
            except Exception:
                if attempt == 0:
                    await asyncio.sleep(0.3)
        return url, False


def analyze_mp3(url: str) -> dict[str, Any]:
    path = url_to_cache_path(url)
    if not path.exists() or path.stat().st_size <= 128:
        return {
            "url": url,
            "status": "DOWNLOAD_FAILED",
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
    # If ffmpeg reports silence_start with no silence_end, file ended in silence
    if "silence_start:" in stderr and len(SILENCE_DUR_RE.findall(stderr)) == 0 and max_db < -38.0:
        silent_total = dur
    speech_sec = max(0.0, round(dur - silent_total, 3))

    if dur < 0.18 or max_db < -38.0 or speech_sec < 0.10:
        status = "SILENT"
    elif max_db < -28.0 or mean_db < -42.0 or speech_sec < 0.22:
        status = "SUSPECT"
    else:
        status = "OK"

    return {
        "url": url,
        "status": status,
        "duration_sec": round(dur, 3),
        "max_volume_db": round(max_db, 1),
        "mean_volume_db": round(mean_db, 1),
        "speech_sec": speech_sec,
        "size_bytes": path.stat().st_size,
    }


async def main() -> None:
    CACHE_DIR.mkdir(parents=True, exist_ok=True)
    data = json.loads(SEED_JSON_PATH.read_text(encoding="utf-8"))
    words: list[dict[str, Any]] = data.get("words", [])
    sentences: list[dict[str, Any]] = data.get("sentences", [])

    unique_urls = sorted({item["audio_url"] for item in words + sentences if item.get("audio_url")})
    print(f"Downloading/caching {len(unique_urls)} unique MP3 files...")

    sem = asyncio.Semaphore(20)
    async with httpx.AsyncClient(
        timeout=20.0,
        follow_redirects=False,
        headers={"User-Agent": "Mozilla/5.0"},
    ) as client:
        dl_results = await asyncio.gather(*(download_one(client, sem, u) for u in unique_urls))

    dl_ok = sum(1 for _, ok in dl_results if ok)
    print(f"Cached {dl_ok}/{len(unique_urls)} MP3 files. Running ffmpeg acoustic analysis...")

    with ThreadPoolExecutor(max_workers=12) as pool:
        analyses = list(pool.map(analyze_mp3, unique_urls))

    by_url = {a["url"]: a for a in analyses}

    def summarize_items(items: list[dict[str, Any]], kind: str) -> dict[str, Any]:
        silent_list = []
        suspect_list = []
        ok_count = 0
        no_url_count = 0
        for it in items:
            u = it.get("audio_url")
            if not u:
                no_url_count += 1
                continue
            info = by_url.get(u, {})
            st = info.get("status", "UNKNOWN")
            if st == "OK":
                ok_count += 1
            else:
                entry = {
                    "id": it["id"],
                    "lesson_id": it.get("lesson_id"),
                    "surayt_lat": it.get("surayt_lat"),
                    "surayt_serto": it.get("surayt_serto"),
                    "translation_nl": (it.get("translations") or {}).get("nl", ""),
                    **info,
                }
                if st in ("SILENT", "DOWNLOAD_FAILED"):
                    silent_list.append(entry)
                else:
                    suspect_list.append(entry)
        return {
            f"{kind}_total": len(items),
            f"{kind}_ok": ok_count,
            f"{kind}_silent_count": len(silent_list),
            f"{kind}_suspect_count": len(suspect_list),
            f"{kind}_no_url_count": no_url_count,
            f"{kind}_silent": silent_list,
            f"{kind}_suspect": suspect_list,
        }

    word_summary = summarize_items(words, "words")
    sent_summary = summarize_items(sentences, "sentences")

    report = {**word_summary, **sent_summary}
    REPORT_PATH.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")

    print("\n=== SILENCE AUDIT SUMMARY ===")
    print(
        f"Words:     OK={word_summary['words_ok']}/{word_summary['words_total']} | SILENT={word_summary['words_silent_count']} | SUSPECT={word_summary['words_suspect_count']} | NO_URL={word_summary['words_no_url_count']}"
    )
    print(
        f"Sentences: OK={sent_summary['sentences_ok']}/{sent_summary['sentences_total']} | SILENT={sent_summary['sentences_silent_count']} | SUSPECT={sent_summary['sentences_suspect_count']} | NO_URL={sent_summary['sentences_no_url_count']}"
    )
    if word_summary["words_silent"]:
        print("\nSILENT WORDS:")
        for w in word_summary["words_silent"][:30]:
            print(
                f"  [{w['lesson_id']}] {w['surayt_lat']} ({w['translation_nl']}) -> dur={w['duration_sec']}s max={w['max_volume_db']}dB mean={w['mean_volume_db']}dB speech={w['speech_sec']}s {w['url']}"
            )
    if word_summary["words_suspect"]:
        print("\nSUSPECT WORDS (first 20):")
        for w in word_summary["words_suspect"][:20]:
            print(
                f"  [{w['lesson_id']}] {w['surayt_lat']} ({w['translation_nl']}) -> dur={w['duration_sec']}s max={w['max_volume_db']}dB mean={w['mean_volume_db']}dB speech={w['speech_sec']}s {w['url']}"
            )


if __name__ == "__main__":
    asyncio.run(main())
