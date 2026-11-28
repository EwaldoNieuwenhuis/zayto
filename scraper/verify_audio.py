import asyncio
import json
from pathlib import Path
from typing import Any

import httpx

SCRAPER_DIR = Path(__file__).resolve().parent
SEED_JSON_PATH = SCRAPER_DIR / "surayt_seed.json"
REPORT_PATH = SCRAPER_DIR / "audio_audit_report.json"


async def check_url(
    client: httpx.AsyncClient,
    sem: asyncio.Semaphore,
    url: str,
) -> dict[str, Any]:
    async with sem:
        for attempt in range(2):
            try:
                resp = await client.head(url)
                if resp.status_code == 405:
                    resp = await client.get(url, headers={"Range": "bytes=0-1023"})
                ct = (resp.headers.get("content-type") or "").lower()
                cl = int(resp.headers.get("content-length") or 0)
                ok = resp.status_code in (200, 206) and (
                    "audio" in ct or "octet-stream" in ct or cl > 512
                )
                return {
                    "url": url,
                    "ok": ok,
                    "status": resp.status_code,
                    "content_type": ct,
                    "content_length": cl,
                }
            except Exception as exc:
                if attempt == 1:
                    return {"url": url, "ok": False, "status": 0, "error": str(exc)}
                await asyncio.sleep(0.4)
        return {"url": url, "ok": False, "status": 0}


async def main() -> None:
    data = json.loads(SEED_JSON_PATH.read_text(encoding="utf-8"))
    words: list[dict[str, Any]] = data.get("words", [])
    sentences: list[dict[str, Any]] = data.get("sentences", [])

    unique_urls = sorted({item["audio_url"] for item in words + sentences if item.get("audio_url")})
    print(
        f"Checking {len(unique_urls)} unique audio URLs across {len(words)} words and {len(sentences)} sentences..."
    )

    sem = asyncio.Semaphore(16)
    async with httpx.AsyncClient(
        timeout=15.0,
        follow_redirects=True,
        headers={"User-Agent": "Mozilla/5.0"},
    ) as client:
        results = await asyncio.gather(*(check_url(client, sem, u) for u in unique_urls))

    url_map = {r["url"]: r for r in results}

    words_ok = 0
    words_missing = []
    words_broken = []
    for w in words:
        u = w.get("audio_url")
        if not u:
            words_missing.append(
                {"id": w["id"], "surayt_lat": w["surayt_lat"], "lesson_id": w["lesson_id"]}
            )
        elif url_map.get(u, {}).get("ok"):
            words_ok += 1
        else:
            words_broken.append(
                {"id": w["id"], "surayt_lat": w["surayt_lat"], "url": u, "info": url_map.get(u)}
            )

    sents_ok = 0
    sents_missing = 0
    sents_broken = []
    for s in sentences:
        u = s.get("audio_url")
        if not u:
            sents_missing += 1
        elif url_map.get(u, {}).get("ok"):
            sents_ok += 1
        else:
            sents_broken.append({"id": s["id"], "url": u, "info": url_map.get(u)})

    report = {
        "total_lessons": len(data.get("lessons", [])),
        "words_total": len(words),
        "words_audio_ok": words_ok,
        "words_audio_pct": round((words_ok / max(1, len(words))) * 100, 2),
        "words_missing_count": len(words_missing),
        "words_broken_count": len(words_broken),
        "sentences_total": len(sentences),
        "sentences_audio_ok": sents_ok,
        "sentences_missing_count": sents_missing,
        "sentences_broken_count": len(sents_broken),
        "words_missing_sample": words_missing[:20],
        "words_broken_sample": words_broken[:20],
        "sentences_broken_sample": sents_broken[:20],
    }

    REPORT_PATH.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(report, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    asyncio.run(main())
