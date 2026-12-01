"""
DOM extraction, inline-text joining, audio URL normalization, and Dutch grammar-tag parsing
helpers for textbook.surayt.com/nl/.
"""

from __future__ import annotations

import re
from typing import Any
from urllib.parse import urljoin

from bs4 import BeautifulSoup, NavigableString, Tag

from core.url_security import validate_surayt_url

BASE_URL = "https://textbook.surayt.com"
SYRIAC_CHAR_RE = re.compile(r"[\u0700-\u074F]")
FILES_MP3_RE = re.compile(r"(?:^|/)files/(\d+\.mp3)", re.IGNORECASE)
DEAD_HOST_RE = re.compile(r"aramaic\.geschkult\.fu-berlin\.de", re.IGNORECASE)
LESSON_REF_RE = re.compile(r"\(L\.?\s*\d+(?:\s*,\s*\d+)*\)", re.IGNORECASE)

INLINE_TAGS = {
    "a",
    "span",
    "b",
    "strong",
    "i",
    "em",
    "u",
    "font",
    "sup",
    "sub",
    "small",
    "mark",
    "abbr",
}


def extract_clean_inline_text(node: Tag | NavigableString | None) -> str:
    """
    Extracts text while joining inline formatting tags (such as highlighted red/bold
    target letters inside Surayt words) WITHOUT inserting artificial spaces.
    Block elements and <br> produce a single space separator.
    """
    if node is None:
        return ""
    if isinstance(node, NavigableString):
        return str(node)

    parts: list[str] = []
    for child in node.children:
        if isinstance(child, NavigableString):
            parts.append(str(child))
        elif isinstance(child, Tag):
            name = (child.name or "").lower()
            if name in ("script", "style", "audio"):
                continue
            if name == "br":
                parts.append(" ")
            elif name in INLINE_TAGS:
                parts.append(extract_clean_inline_text(child))
            else:
                text = extract_clean_inline_text(child)
                if text:
                    parts.append(" " + text + " ")

    joined = "".join(parts)
    # Collapse whitespace and remove spaces right before punctuation
    collapsed = re.sub(r"\s+", " ", joined).strip()
    collapsed = re.sub(r"\s+([,.;:?!\)])", r"\1", collapsed)
    collapsed = re.sub(r"\(\s+", "(", collapsed)
    return collapsed


def extract_highlighted_char(node: Tag | None) -> str | None:
    """Detects a visually highlighted target letter (red/bold inline span) inside a cell."""
    if node is None:
        return None
    for el in node.find_all(["span", "strong", "b", "font"]):
        style = (el.get("style") or "").lower()
        color = (el.get("color") or "").lower()
        txt = extract_clean_inline_text(el)
        if not txt or len(txt) > 4:
            continue
        if "red" in style or "#ff0000" in style or "#c00" in style or "red" in color:
            return txt
    return None


def normalize_audio_url(raw_src: str | None, base_url: str = BASE_URL) -> str | None:
    """
    Normalizes textbook.surayt.com relative MP3 paths to canonical HTTPS URLs.
    Returns None for known-dead legacy fu-berlin.de links or disallowed hosts.
    """
    if not raw_src:
        return None
    raw = str(raw_src).strip()
    if not raw or DEAD_HOST_RE.search(raw):
        return None
    m = FILES_MP3_RE.search(raw)
    if m:
        return validate_surayt_url(f"{base_url.rstrip('/')}/files/{m.group(1)}")
    if raw.startswith("http://") or raw.startswith("https://"):
        if ".mp3" not in raw.lower():
            return None
        return validate_surayt_url(raw)
    if ".mp3" in raw.lower():
        return validate_surayt_url(urljoin(base_url.rstrip("/") + "/", raw.lstrip("./")))
    return None


def extract_audio_urls(node: Tag | None, base_url: str = BASE_URL) -> list[str]:
    """Extracts all unique valid MP3 URLs referenced anywhere inside a DOM node."""
    if node is None:
        return []
    found: list[str] = []

    def _add(raw: str | None) -> None:
        u = normalize_audio_url(raw, base_url)
        if u and u not in found:
            found.append(u)

    for el in node.select(
        "audio source[src], audio[src], a[href*='.mp3'], [data-audio], [data-src], [onclick]"
    ):
        for attr in ("src", "href", "data-audio", "data-src", "onclick"):
            val = el.get(attr)
            if val and ".mp3" in str(val).lower():
                _add(str(val))

    # Regex fallback inside raw HTML for embedded players
    for m in re.findall(r"files/(\d+\.mp3)", str(node), re.IGNORECASE):
        _add(f"/files/{m}")

    return found


def extract_audio_bindings(node: Tag | None, base_url: str = BASE_URL) -> list[dict[str, str]]:
    """
    Extracts ordered (text, url) bindings for every audio-bearing element inside a DOM node.
    Merges split inline anchors sharing the same MP3 URL (e.g. 'fri'+'š'+'i' -> 16400.mp3)
    and drops stray punctuation-only links (e.g. '?' -> 16260.mp3) when real word bindings exist.
    """
    if node is None:
        return []

    raw_bindings: list[dict[str, str]] = []
    for el in node.select(
        "audio source[src], audio[src], a[href*='.mp3'], [data-audio], [data-src], [onclick]"
    ):
        raw_val: str | None = None
        for attr in ("src", "href", "data-audio", "data-src", "onclick"):
            val = el.get(attr)
            if val and ".mp3" in str(val).lower():
                raw_val = str(val)
                break
        url = normalize_audio_url(raw_val, base_url)
        if not url:
            continue
        text = extract_clean_inline_text(el)
        if raw_bindings and raw_bindings[-1]["url"] == url:
            # Merge split anchors pointing to the exact same MP3 recording
            if text:
                raw_bindings[-1]["text"] = (raw_bindings[-1]["text"] + text).strip()
            continue
        raw_bindings.append({"text": text, "url": url})

    if not raw_bindings:
        return []

    def _has_lexical_chars(txt: str) -> bool:
        return bool(
            SYRIAC_CHAR_RE.search(txt) or re.search(r"[A-Za-z0-9\u00C0-\u024F\u1E00-\u1EFF]", txt)
        )

    lexical = [b for b in raw_bindings if _has_lexical_chars(b["text"])]
    chosen = lexical if lexical else raw_bindings

    # Deduplicate by URL while preserving exact DOM order
    deduped: list[dict[str, str]] = []
    seen_urls: set[str] = set()
    for b in chosen:
        if b["url"] not in seen_urls:
            seen_urls.add(b["url"])
            deduped.append(b)
    return deduped


def strip_navigation_and_get_main(html: str) -> Tag:
    """Returns the main content container of a textbook.surayt.com page with nav stripped."""
    soup = BeautifulSoup(html, "lxml")
    main = (
        soup.select_one("#content-fragment")
        or soup.select_one(".content-fragment")
        or soup.select_one(".page-content")
        or soup.select_one("article")
        or soup.select_one("main")
        or soup.body
        or soup
    )
    for nav in main.select("nav, .sidebar, #sidebar, .toc, #toc, .tree, .menu, header, footer"):
        nav.decompose()
    return main


def parse_dutch_vocab_lemma(raw_lat: str, raw_serto: str) -> dict[str, Any]:
    """
    Parses Dutch vocabulary entries such as:
      'aḏno (v.), (mv.) aḏne, aḏnoṯe'
      'bayto (m.), (mv.) bote'
      'gorëš, grëšle'
    into clean lemma, gender ('m' | 'f' | 'pl' | None), plural_lat, serto, and plural_serto.
    """
    cleaned_lat = LESSON_REF_RE.sub("", raw_lat).strip()
    gender: str | None = None

    if re.search(r"\((?:v\.|vr\.|f\.)\)", cleaned_lat, re.IGNORECASE):
        gender = "f"
    elif re.search(r"\((?:m\.|mnl\.)\)", cleaned_lat, re.IGNORECASE):
        gender = "m"
    elif re.search(r"^\s*\(mv\.\)", cleaned_lat, re.IGNORECASE):
        gender = "pl"

    # Split plural section on Dutch (mv.) or English/German pl. / Pl.
    plural_lat: str | None = None
    pl_split = re.split(
        r",?\s*(?:\(mv\.?\)|mv\.|pl\.|Pl\.)\s*",
        cleaned_lat,
        maxsplit=1,
    )
    lemma_lat = pl_split[0].strip()
    if len(pl_split) > 1 and pl_split[1].strip():
        plural_lat = pl_split[1].strip().rstrip(",")

    # Remove inline gender markers like (m.), (v.), (ev.), (sg.) from lemma
    lemma_lat = re.sub(
        r"\s*\((?:m\.|v\.|vr\.|f\.|ev\.|sg\.|mv\.|pl\.)\)",
        "",
        lemma_lat,
        flags=re.IGNORECASE,
    )
    lemma_lat = re.sub(r"\s+", " ", lemma_lat).strip(" ,;")

    # Split Serto singular / plural on comma, Arabic comma, semicolon, Arabic semicolon, or slash
    serto_cleaned = LESSON_REF_RE.sub("", raw_serto).strip()
    serto_cleaned = re.sub(
        r"\s*\((?:m\.|v\.|vr\.|f\.|ev\.|sg\.|mv\.|pl\.)\)",
        "",
        serto_cleaned,
        flags=re.IGNORECASE,
    )
    # Strip short Syriac parenthetical grammar/gender annotations like (ܐܰܬ݂) or (ܐܬ)
    serto_cleaned = re.sub(
        r"\s*\([^)]{1,12}\)",
        lambda m: "" if SYRIAC_CHAR_RE.search(m.group(0)) else m.group(0),
        serto_cleaned,
    ).strip()
    serto_parts = [p.strip() for p in re.split(r"[,،;؛/]", serto_cleaned) if p.strip()]
    lemma_serto = serto_parts[0] if serto_parts else serto_cleaned
    plural_serto = ", ".join(serto_parts[1:]) if len(serto_parts) > 1 else None

    return {
        "lemma_lat": lemma_lat,
        "gender": gender,
        "plural_lat": plural_lat,
        "lemma_serto": lemma_serto,
        "plural_serto": plural_serto,
    }
