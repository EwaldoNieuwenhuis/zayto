"""
Dynamic Table-of-Contents crawler for https://textbook.surayt.com/nl/Online%20Course/.
Discovers and classifies all 224 pages across all 6 parts of the Dutch Šlomo Surayt textbook.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from urllib.parse import urljoin

import httpx
from bs4 import BeautifulSoup

from core.url_security import MAX_HTML_BYTES, safe_get_bytes, validate_surayt_url
from scrapers.dom_helpers import BASE_URL

SECTION_RE = re.compile(r"/Online%20Course/(\d+(?:\.\d+)*)")


@dataclass(frozen=True)
class TocEntry:
    section: str
    url: str
    title: str
    part: int
    chapter_num: int | None
    kind: str


def classify_toc_entry(section: str, title: str) -> tuple[int, int | None, str]:
    """Classifies a textbook section number and Dutch title into (part, chapter_num, kind)."""
    parts = section.split(".")
    part = int(parts[0])
    chapter_num = int(parts[1]) if len(parts) >= 2 and parts[1].isdigit() else None
    t_low = title.lower()

    if part == 1:
        if section in ("1", "1.0") or section.startswith("1.0."):
            return part, chapter_num, "preface"
        if section == "1.17":
            return part, None, "glossary_part1"
        if section == "1.18":
            return part, None, "surcofo_verbs"
        if section == "1.19":
            return part, None, "bibliography"
        if chapter_num in (1, 2):
            if len(parts) == 2:
                return part, chapter_num, "chapter_overview"
            if "woordenschat" in t_low:
                return part, chapter_num, "vocab"
            if "oefeningen" in t_low:
                return part, chapter_num, "alphabet_exercise"
            return part, chapter_num, "alphabet"
        if chapter_num is not None and 3 <= chapter_num <= 16:
            if len(parts) == 2:
                return part, chapter_num, "chapter_overview"
            if section.endswith(".1"):
                return part, chapter_num, "dialogue"
            if "woordenschat" in t_low:
                return part, chapter_num, "vocab"
            if "grammatica" in t_low:
                return part, chapter_num, "grammar"
            if "cultuur" in t_low:
                return part, chapter_num, "culture"
            if "tellen" in t_low:
                return part, chapter_num, "numbers"
            if "klok" in t_low:
                return part, chapter_num, "clock"
            if "oefeningen" in t_low:
                return part, chapter_num, "exercise"
            return part, chapter_num, "other"

    if part == 2:
        if section in ("2", "2.0"):
            return part, chapter_num, "preface"
        if chapter_num is not None and 1 <= chapter_num <= 8:
            global_ch = 16 + chapter_num
            if len(parts) == 2:
                return part, global_ch, "chapter_overview"
            if section.endswith(".1"):
                return part, global_ch, "dialogue"
            if "woordenschat" in t_low:
                return part, global_ch, "vocab"
            if "grammatica" in t_low:
                return part, global_ch, "grammar"
            if "cultuur" in t_low:
                return part, global_ch, "culture"
            if "oefeningen" in t_low:
                return part, global_ch, "exercise"
            return part, global_ch, "other"

    if part == 3:
        if section in ("3", "3.0"):
            return part, None, "preface"
        if len(parts) == 2:
            return part, chapter_num, "reading_text"
        if "commentaar" in t_low:
            return part, chapter_num, "reading_commentary"
        if "oefeningen" in t_low or "werkopdrachten" in t_low:
            return part, chapter_num, "reading_exercise"
        return part, chapter_num, "reading_other"

    if part == 4:
        if section == "4":
            return part, None, "preface"
        return part, chapter_num, "surcofo_grammar"

    if part == 5:
        return part, None, "glossary_full"

    return part, chapter_num, "bibliography"


async def fetch_nl_toc(client: httpx.AsyncClient, base_url: str = BASE_URL) -> list[TocEntry]:
    """Fetches and parses the full Dutch Online Course Table of Contents."""
    toc_url = f"{base_url.rstrip('/')}/nl/Online%20Course/1.1?content-fragment-id=4543"
    status, body = await safe_get_bytes(client, toc_url, max_bytes=MAX_HTML_BYTES)
    if status != 200:
        raise httpx.HTTPStatusError(
            f"Unexpected status {status} fetching TOC",
            request=httpx.Request("GET", toc_url),
            response=httpx.Response(status),
        )
    soup = BeautifulSoup(body.decode("utf-8", errors="replace"), "lxml")

    entries: list[TocEntry] = []
    seen_sections: set[str] = set()

    for a in soup.find_all("a", href=True):
        href = a["href"]
        if "/nl/Online%20Course/" not in href:
            continue
        m = SECTION_RE.search(href)
        if not m:
            continue
        sec = m.group(1)
        if sec == "0" or sec in seen_sections:
            continue
        resolved_url = validate_surayt_url(urljoin(base_url, href))
        if not resolved_url:
            continue
        seen_sections.add(sec)
        title = " ".join(a.get_text(" ", strip=True).split())
        part, ch_num, kind = classify_toc_entry(sec, title)
        entries.append(
            TocEntry(
                section=sec,
                url=resolved_url,
                title=title,
                part=part,
                chapter_num=ch_num,
                kind=kind,
            )
        )

    return entries
