"""
Visual screenshot verification tool for textbook.surayt.com/nl/ scrapes.
Captures Playwright screenshots of representative pages across every content type
and generates a side-by-side HTML audit report comparing source screenshots against
the extracted JSON records in surayt_seed.json.
"""

from __future__ import annotations

import asyncio
import html
import json
from pathlib import Path
from typing import Any

from playwright.async_api import async_playwright

SCRAPER_DIR = Path(__file__).resolve().parent.parent

VISUAL_AUDIT_TARGETS = [
    (
        "1_1_2_alphabet_letters",
        "1.1.2",
        "https://textbook.surayt.com/nl/Online%20Course/1.1.2?content-fragment-id=4563",
        "alphabet_letters",
    ),
    (
        "1_1_4_writing_forms",
        "1.1.4",
        "https://textbook.surayt.com/nl/Online%20Course/1.1.4?content-fragment-id=4567",
        "alphabet_letters",
    ),
    (
        "1_2_1_consonants",
        "1.2.1",
        "https://textbook.surayt.com/nl/Online%20Course/1.2.1?content-fragment-id=4568",
        "alphabet_letters",
    ),
    (
        "1_2_2_vowels",
        "1.2.2",
        "https://textbook.surayt.com/nl/Online%20Course/1.2.2?content-fragment-id=4569",
        "alphabet_vowels",
    ),
    (
        "1_7_5_gusmo_vocab",
        "1.7.5",
        "https://textbook.surayt.com/nl/Online%20Course/1.7.5?content-fragment-id=4599",
        "words",
    ),
    (
        "1_8_4_numbers",
        "1.8.4",
        "https://textbook.surayt.com/nl/Online%20Course/1.8.4?content-fragment-id=4605",
        "culture_notes",
    ),
    (
        "2_1_6_part2_vocab",
        "2.1.6",
        "https://textbook.surayt.com/nl/Online%20Course/2.1.6?content-fragment-id=5154",
        "words",
    ),
    (
        "3_1_qeryono_reading",
        "3.1",
        "https://textbook.surayt.com/nl/Online%20Course/3.1?content-fragment-id=4969",
        "reading_texts",
    ),
    (
        "4_4_surcofo_verbs",
        "4.4",
        "https://textbook.surayt.com/nl/Online%20Course/4.4?content-fragment-id=5517",
        "grammar_sections",
    ),
]


def _sample_records_for_target(
    seed: dict[str, Any], section: str, bucket: str
) -> list[dict[str, Any]]:
    items = seed.get(bucket, [])
    if bucket == "alphabet_letters":
        if section == "1.2.1":
            return [x for x in items if x.get("examples")][:6]
        return items[:8]
    if bucket == "alphabet_vowels":
        return items[:10]
    if bucket == "words":
        return [x for x in items if x.get("source_section") == section][:8]
    if bucket in ("culture_notes", "grammar_sections", "reading_texts"):
        return [x for x in items if x.get("source_section") == section][:2]
    return items[:5]


async def run_visual_verification(seed_path: Path, out_dir: Path) -> Path:
    out_dir.mkdir(parents=True, exist_ok=True)
    shots_dir = out_dir / "screenshots"
    shots_dir.mkdir(parents=True, exist_ok=True)
    seed = json.loads(seed_path.read_text(encoding="utf-8"))

    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await browser.new_page(viewport={"width": 1280, "height": 900})
        for slug, _, url, _ in VISUAL_AUDIT_TARGETS:
            shot_path = shots_dir / f"{slug}.png"
            await page.goto(url, wait_until="networkidle", timeout=30000)
            await page.screenshot(path=str(shot_path), full_page=False)
        await browser.close()

    blocks: list[str] = []
    for slug, section, url, bucket in VISUAL_AUDIT_TARGETS:
        sample = _sample_records_for_target(seed, section, bucket)
        pretty_json = html.escape(json.dumps(sample, indent=2, ensure_ascii=False)[:4000])
        blocks.append(
            f"""
            <section class="card">
              <h2>Section {html.escape(section)} ({html.escape(bucket)})</h2>
              <p><a href="{html.escape(url)}">{html.escape(url)}</a></p>
              <div class="grid">
                <img src="screenshots/{slug}.png" alt="{slug}" />
                <pre>{pretty_json}</pre>
              </div>
            </section>
            """
        )

    report_html = f"""<!doctype html>
<html lang="nl">
<head>
  <meta charset="utf-8" />
  <title>Zayto Visual Scrape Verification</title>
  <style>
    body {{ font-family: system-ui, sans-serif; background: #f6f0e6; color: #231f1c; margin: 24px; }}
    .card {{ background: #fff; border: 1px solid #dfd3bd; border-radius: 14px; padding: 18px; margin-bottom: 24px; }}
    .grid {{ display: grid; grid-template-columns: 1fr 1fr; gap: 16px; align-items: start; }}
    img {{ width: 100%; border: 1px solid #ccc; border-radius: 8px; }}
    pre {{ background: #1e1b18; color: #f5efe6; padding: 12px; border-radius: 8px; overflow: auto; max-height: 540px; font-size: 12px; }}
  </style>
</head>
<body>
  <h1>Zayto Visual Scrape Verification Report</h1>
  {"".join(blocks)}
</body>
</html>
"""
    report_path = out_dir / "visual_audit_report.html"
    report_path.write_text(report_html, encoding="utf-8")
    return report_path


if __name__ == "__main__":
    import sys

    out = Path(sys.argv[1]) if len(sys.argv) > 1 else SCRAPER_DIR / "visual_audit"
    report = asyncio.run(run_visual_verification(SCRAPER_DIR / "surayt_seed.json", out))
    print(f"Visual verification report generated: {report}")
