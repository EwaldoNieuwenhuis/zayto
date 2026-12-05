"""
Structured extractors for Vocabulary, Dialogues, Grammar, Culture, Numbers/Clock,
Exercises, Surcofo Verb Conjugations, and Qëryono Reading Texts from textbook.surayt.com/nl/.
"""

from __future__ import annotations

import hashlib
import re
from typing import Any

from processors.unicode_normalizer import SuraytUnicodeNormalizer
from scrapers.dom_helpers import (
    SYRIAC_CHAR_RE,
    extract_audio_bindings,
    extract_audio_urls,
    extract_clean_inline_text,
    parse_dutch_vocab_lemma,
    strip_navigation_and_get_main,
)


def make_word_id(unit_num: int, surayt_lat: str) -> str:
    clean_slug = re.sub(r"[^a-z0-9]", "", surayt_lat.lower())[:12]
    short_hash = hashlib.md5(
        surayt_lat.strip().lower().encode("utf-8"), usedforsecurity=False
    ).hexdigest()[:6]
    return f"w_u{unit_num:02d}_{clean_slug}_{short_hash}"


def make_sentence_id(unit_num: int, surayt_lat: str) -> str:
    short_hash = hashlib.md5(
        surayt_lat.strip().lower().encode("utf-8"), usedforsecurity=False
    ).hexdigest()[:10]
    return f"s_u{unit_num:02d}_{short_hash}"


QERYONO_TITLE_NL_MAP: dict[str, str] = {
    "3.1": "Het verhaal van de grootmoeder en de vos",
    "3.2": "Het einde van de leugen",
    "3.3": "De verdeling",
    "3.4": "Suryoyo wijn",
    "3.5": "Weefgetouw en sociale media",
    "3.6": "Terugkeer uit Amerika na de Sayfo",
    "3.7": "Twee jongens uit Arkaḥ",
    "3.8": "Kloosters in Tur Abdin",
    "3.9": "Wie is Naum Faik?",
    "3.10": "Werk bij de rechtbank",
}

LEADING_SECTION_NUM_RE = re.compile(r"^\d+\.\d+\s+")
LEADING_SYRIAC_ORDINAL_RE = re.compile(r"^[\u0710-\u072C]\s+")
GRAMMAR_SOURCE_REF_RE = re.compile(r"\((G\.\d+[a-z]?)\)\s*$", re.IGNORECASE)


def _safe_span(raw_val: Any) -> int:
    try:
        parsed = int(str(raw_val).strip())
        return max(1, min(parsed, 16))
    except (TypeError, ValueError):
        return 1


def _empty_cell() -> dict[str, Any]:
    return {
        "text": "",
        "audios": [],
        "bindings": [],
        "imgs": [],
        "colspan": 1,
        "rowspan": 1,
        "is_header": False,
    }


def _extract_leaf_table_grid(tbl: Any) -> list[list[dict[str, Any]]]:
    """
    Extracts direct rows and cells of a leaf HTML table while expanding rowspan/colspan
    into a clean rectangular grid so column indices stay aligned across rows.
    """
    direct_trs = [tr for tr in tbl.find_all("tr") if tr.find_parent("table") == tbl]
    if not direct_trs:
        return []

    grid: list[list[dict[str, Any]]] = []
    # Maps (row_idx, col_idx) -> placeholder cell reserved by an earlier rowspan/colspan
    occupied: dict[tuple[int, int], dict[str, Any]] = {}

    for row_idx, tr in enumerate(direct_trs):
        raw_cells = tr.find_all(["th", "td"], recursive=False)
        if not raw_cells:
            continue

        row_cells: list[dict[str, Any]] = []
        col_idx = 0

        def _fill_occupied() -> None:
            nonlocal col_idx
            while (row_idx, col_idx) in occupied:
                row_cells.append(occupied.pop((row_idx, col_idx)))
                col_idx += 1

        for td in raw_cells:
            _fill_occupied()
            colspan = _safe_span(td.get("colspan"))
            rowspan = _safe_span(td.get("rowspan"))
            cell_obj: dict[str, Any] = {
                "text": extract_clean_inline_text(td),
                "audios": extract_audio_urls(td),
                "bindings": extract_audio_bindings(td),
                "imgs": [img.get("src") for img in td.find_all("img") if img.get("src")],
                "colspan": colspan,
                "rowspan": rowspan,
                "is_header": (td.name or "").lower() == "th",
            }
            row_cells.append(cell_obj)

            # Reserve spanned slots in current and subsequent rows
            for r_off in range(rowspan):
                for c_off in range(colspan):
                    if r_off == 0 and c_off == 0:
                        continue
                    occupied[(row_idx + r_off, col_idx + c_off)] = _empty_cell()

            col_idx += 1

        _fill_occupied()
        if any(c["text"] or c["audios"] or c["imgs"] for c in row_cells):
            grid.append(row_cells)

    if not grid:
        return []

    # Normalize row widths to a clean rectangle
    max_cols = max(len(r) for r in grid)
    for r in grid:
        while len(r) < max_cols:
            r.append(_empty_cell())

    # Drop columns that are completely empty across every row
    non_empty_cols = [
        c_idx
        for c_idx in range(max_cols)
        if any(r[c_idx]["text"] or r[c_idx]["audios"] or r[c_idx]["imgs"] for r in grid)
    ]
    if not non_empty_cols:
        return []

    return [[r[c_idx] for c_idx in non_empty_cols] for r in grid]


def _extract_tables_and_paras(html: str) -> tuple[list[str], list[list[list[dict[str, Any]]]]]:
    main = strip_navigation_and_get_main(html)
    paragraphs = [
        extract_clean_inline_text(p)
        for p in main.find_all("p")
        if p.find_parent("table") is None and extract_clean_inline_text(p)
    ]
    tables: list[list[list[dict[str, Any]]]] = []
    for tbl in main.find_all("table"):
        # Skip outer layout wrapper tables (e.g. .infobox.grammar) that contain nested tables
        if tbl.find("table") is not None:
            continue
        rows = _extract_leaf_table_grid(tbl)
        if rows:
            tables.append(rows)
    return paragraphs, tables


def extract_vocab_page(
    html: str,
    unit_num: int,
    lesson_id: str | None,
    source_section: str,
    cefr_level: str,
    category: str,
    normalizer: SuraytUnicodeNormalizer,
) -> list[dict[str, Any]]:
    """Extracts a Dutch 'Luḥo d mele' or 'Kunoš mele' vocabulary page with dual audio candidates."""
    _, tables = _extract_tables_and_paras(html)
    words: list[dict[str, Any]] = []

    for tbl in tables:
        for row in tbl:
            if len(row) < 3:
                continue
            raw_left = row[0]["text"]
            raw_mid = row[1]["text"]
            raw_right = row[-1]["text"]

            if not raw_left or not SYRIAC_CHAR_RE.search(raw_right):
                continue
            if raw_left.lower().startswith("luḥo d mele"):
                continue

            parsed = parse_dutch_vocab_lemma(raw_left, raw_right)
            surayt_lat = normalizer.normalize_latin(parsed["lemma_lat"])
            serto_voc, serto_unvoc = normalizer.normalize_serto(parsed["lemma_serto"])
            if not surayt_lat or not serto_voc:
                continue

            plural_lat = (
                normalizer.normalize_latin(parsed["plural_lat"]) if parsed["plural_lat"] else None
            )
            plural_serto = (
                normalizer.normalize_serto(parsed["plural_serto"])[0]
                if parsed["plural_serto"]
                else None
            )

            # Collect ONLY the primary lemma binding (bindings[0]) from Latin and Serto cells,
            # never mixing plural or example-phrase bindings[1:] into the singular lemma audio.
            candidates: list[str] = []
            lat_bindings = row[0].get("bindings", [])
            serto_bindings = row[-1].get("bindings", [])
            if lat_bindings:
                candidates.append(lat_bindings[0]["url"])
            if serto_bindings and serto_bindings[0]["url"] not in candidates:
                candidates.append(serto_bindings[0]["url"])
            if not candidates:
                for cell in row[1:-1]:
                    mid_bindings = cell.get("bindings", [])
                    if mid_bindings and mid_bindings[0]["url"] not in candidates:
                        candidates.append(mid_bindings[0]["url"])

            word_id = make_word_id(unit_num, surayt_lat)
            part_of_speech = "verb" if "," in surayt_lat and parsed["gender"] is None else "noun"

            words.append(
                {
                    "id": word_id,
                    "lesson_id": lesson_id,
                    "source_section": source_section,
                    "surayt_lat": surayt_lat,
                    "surayt_serto": serto_voc,
                    "surayt_serto_unvocalized": serto_unvoc,
                    "root_radicals": None,
                    "part_of_speech": part_of_speech,
                    "gender": parsed["gender"],
                    "plural_lat": plural_lat,
                    "plural_serto": plural_serto,
                    "translations": {"nl": raw_mid.strip(), "en": "", "de": ""},
                    "conjugations": [],
                    "audio_candidates": candidates,
                    "audio_url": candidates[0] if candidates else None,
                    "audio_alt_url": candidates[1] if len(candidates) > 1 else None,
                    "audio_local": f"audio/words/{word_id}.mp3" if candidates else None,
                    "cefr_level": cefr_level,
                    "category": category,
                }
            )

    return words


def extract_dialogue_page(
    html: str,
    unit_num: int,
    lesson_id: str,
    source_section: str,
    cefr_level: str,
    category: str,
    normalizer: SuraytUnicodeNormalizer,
) -> list[dict[str, Any]]:
    """Extracts paired Serto + Latin + Dutch dialogue sentences with audio candidates."""
    _, tables = _extract_tables_and_paras(html)
    sentences: list[dict[str, Any]] = []

    def _build_sent(
        lat_raw: str, serto_raw: str, nl_raw: str, candidates: list[str]
    ) -> dict[str, Any]:
        surayt_lat = normalizer.normalize_latin(lat_raw)
        serto_voc, serto_unvoc = normalizer.normalize_serto(serto_raw)
        sent_id = make_sentence_id(unit_num, surayt_lat)
        tokens = [
            normalizer.normalize_latin(t) for t in re.split(r"[\s,.?!:;]+", surayt_lat) if t.strip()
        ]
        return {
            "id": sent_id,
            "lesson_id": lesson_id,
            "source_section": source_section,
            "surayt_lat": surayt_lat,
            "surayt_serto": serto_voc,
            "surayt_serto_unvocalized": serto_unvoc,
            "translations": {"nl": nl_raw.strip(), "en": "", "de": ""},
            "cefr_level": cefr_level,
            "category": category,
            "audio_candidates": candidates,
            "audio_url": candidates[0] if candidates else None,
            "audio_alt_url": candidates[1] if len(candidates) > 1 else None,
            "audio_local": f"audio/sentences/{sent_id}.mp3" if candidates else None,
            "word_tokens": tokens,
        }

    idx = 0
    while idx < len(tables):
        tbl = tables[idx]
        # Pattern 1: Single-column Serto table paired with following Latin+NL table
        is_serto_tbl = (
            len(tbl) >= 1
            and all(len(r) == 1 for r in tbl)
            and any(SYRIAC_CHAR_RE.search(r[0]["text"]) for r in tbl)
        )
        if is_serto_tbl and idx + 1 < len(tables):
            next_tbl = tables[idx + 1]
            if len(next_tbl) == len(tbl) and any(
                len(r) >= 1 and not SYRIAC_CHAR_RE.search(r[0]["text"]) for r in next_tbl
            ):
                for s_row, l_row in zip(tbl, next_tbl, strict=True):
                    serto_raw = s_row[0]["text"]
                    lat_raw = l_row[0]["text"]
                    nl_raw = l_row[1]["text"] if len(l_row) >= 2 else ""
                    cands: list[str] = []
                    for b in l_row[0].get("bindings", []) + s_row[0].get("bindings", []):
                        if b["url"] not in cands:
                            cands.append(b["url"])
                    if lat_raw and SYRIAC_CHAR_RE.search(serto_raw):
                        sentences.append(_build_sent(lat_raw, serto_raw, nl_raw, cands))
                idx += 2
                continue

        # Pattern 2: Direct 2- or 3-column table (Latin left, optional NL middle, Serto right)
        for row in tbl:
            if len(row) >= 2:
                left_text = row[0]["text"]
                right_text = row[-1]["text"]
                mid_text = row[1]["text"] if len(row) >= 3 else ""
                if (
                    left_text
                    and not SYRIAC_CHAR_RE.search(left_text)
                    and SYRIAC_CHAR_RE.search(right_text)
                ):
                    cands = []
                    for cell in row:
                        for b in cell.get("bindings", []):
                            if b["url"] not in cands:
                                cands.append(b["url"])
                    sentences.append(_build_sent(left_text, right_text, mid_text, cands))
        idx += 1

    return sentences


NUMBERED_SUBHEADING_RE = re.compile(r"^\d+\)\s+")

GERMAN_CELL_GLOSS_MAP: dict[str, str] = {
    "mein": "mijn",
    "unser": "onze",
    "dein (m.)": "jouw (m.)",
    "dein (vr.)": "jouw (vr.)",
    "dein (f.)": "jouw (vr.)",
    "euer": "jullie",
    "sein": "zijn",
    "ihr": "haar",
    "dat (f.)": "dat (vr.)",
    "verleden": "Verleden",
}

GERMAN_PARAGRAPH_FIXES: list[tuple[str, str]] = [
    (
        "Suffigiertes Possessivpronomen (G.5a): Allgemeine Reihe",
        "Bezittelijk voornaamwoord met achtervoegsel (G.5a): algemene reeks",
    ),
    (
        "Wird nur verwendet, wenn das Nomen keine Possessivsuffixe annimmt; sonst entspricht es der Form",
        "Wordt alleen gebruikt wanneer het zelfstandig naamwoord geen bezittelijke achtervoegsels aanneemt; anders betekent het",
    ),
    ("„mein eigenes”", "'mijn eigen'"),
    ('"mein eigenes"', "'mijn eigen'"),
]


def _normalize_surcofo_cell_text(raw: str) -> str:
    txt = raw.strip()
    if not txt:
        return ""
    mapped = GERMAN_CELL_GLOSS_MAP.get(txt.lower())
    if mapped and (txt.lower() != "verleden" or txt == "verleden"):
        return mapped
    return txt.replace("\u2014", ": ").replace("\u00b7", " ")


def _normalize_surcofo_paragraph(raw: str) -> str:
    txt = raw.strip()
    for src, dst in GERMAN_PARAGRAPH_FIXES:
        if src in txt:
            txt = txt.replace(src, dst)
    txt = txt.replace("\u2014", ": ").replace("\u2013", " - ").replace("\u00b7", " ")
    return re.sub(r"\s+", " ", txt).strip()


def _extract_ordered_grammar_blocks(
    html: str,
) -> list[tuple[str, Any]]:
    """
    Walks the main content container in exact DOM order and emits interleaved
    ('p', text) and ('table', grid) items. Preserves wrapper-table <p> captions/subheadings
    while skipping <p> inside leaf data tables and skipping outer layout wrapper tables.
    """
    main = strip_navigation_and_get_main(html)
    ordered: list[tuple[str, Any]] = []
    seen_nodes: set[int] = set()

    for el in main.descendants:
        name = getattr(el, "name", None)
        if not name or id(el) in seen_nodes:
            continue

        if name == "table":
            if el.find("table") is not None:
                # Outer layout wrapper (e.g. .infobox.grammar): recurse into its children
                continue
            seen_nodes.add(id(el))
            grid = _extract_leaf_table_grid(el)
            if grid:
                for row in grid:
                    for cell in row:
                        cell["text"] = _normalize_surcofo_cell_text(cell["text"])
                ordered.append(("table", grid))
        elif name == "p":
            parent_tbl = el.find_parent("table")
            # Skip paragraphs inside leaf data tables (already captured as table cells)
            if parent_tbl is not None and parent_tbl.find("table") is None:
                continue
            seen_nodes.add(id(el))
            txt = _normalize_surcofo_paragraph(extract_clean_inline_text(el))
            if txt:
                ordered.append(("p", txt))

    return ordered


def _build_grammar_sub_sections_ordered(
    ordered_items: list[tuple[str, Any]],
    fallback_title: str,
) -> tuple[list[str], list[list[list[dict[str, Any]]]], list[dict[str, Any]]]:
    """
    Groups interleaved wrapper paragraphs and leaf tables into ordered sub_sections
    for jump-chip navigation and per-table captions, while excluding 1x1 title banner
    tables from the flat data-table count.
    """
    sub_sections: list[dict[str, Any]] = []
    all_paras: list[str] = []
    data_tables: list[list[list[dict[str, Any]]]] = []
    current: dict[str, Any] | None = None

    def _clean_heading(raw: str) -> tuple[str, str | None]:
        ref_match = GRAMMAR_SOURCE_REF_RE.search(raw)
        source_ref = ref_match.group(1) if ref_match else None
        cleaned = GRAMMAR_SOURCE_REF_RE.sub("", raw).strip()
        cleaned = re.sub(r"^([A-Z0-9]+)\s*[\u2013\u2014\-]\s*", r"\1: ", cleaned)
        cleaned = cleaned.replace("\u2014", ": ").replace("\u2013", ": ")
        return cleaned.strip(), source_ref

    def _start_section(title: str, source_ref: str | None) -> dict[str, Any]:
        sec: dict[str, Any] = {
            "id": f"sub_{len(sub_sections) + 1}",
            "title": title or fallback_title,
            "source_ref": source_ref,
            "paragraphs": [],
            "tables": [],
            "items": [],
        }
        sub_sections.append(sec)
        return sec

    for kind, payload in ordered_items:
        if kind == "table":
            tbl = payload
            is_heading_table = (
                len(tbl) == 1
                and len(tbl[0]) == 1
                and not tbl[0][0].get("audios")
                and len(tbl[0][0].get("text", "").strip()) <= 140
            )
            if is_heading_table:
                title, source_ref = _clean_heading(tbl[0][0]["text"].strip())
                current = _start_section(title, source_ref)
                continue

            if current is None:
                current = _start_section(fallback_title, None)
            data_tables.append(tbl)
            current["tables"].append(tbl)
            current["items"].append({"kind": "table", "rows": tbl})
        elif kind == "p":
            txt: str = payload
            if NUMBERED_SUBHEADING_RE.match(txt) and len(txt) <= 140:
                title, source_ref = _clean_heading(txt)
                # Replace an empty top-level banner section (e.g. 'B: Voornaamwoorden')
                if current is not None and not current["items"]:
                    current["title"] = title
                    if source_ref:
                        current["source_ref"] = source_ref
                else:
                    current = _start_section(title, source_ref)
                continue

            if current is None:
                current = _start_section(fallback_title, None)
            all_paras.append(txt)
            current["paragraphs"].append(txt)
            current["items"].append({"kind": "paragraph", "text": txt})

    # Drop any empty banner-only sub-section when real sub-sections exist
    non_empty_subs = [s for s in sub_sections if s["items"]]
    if non_empty_subs:
        sub_sections = non_empty_subs

    return all_paras, data_tables, sub_sections


def extract_grammar_page(
    html: str,
    source_section: str,
    title_nl: str,
    lesson_id: str | None,
    order_index: int,
) -> dict[str, Any]:
    """Extracts a Dutch Grammar or Surcofo reference page into a structured grammar_section record."""
    ordered = _extract_ordered_grammar_blocks(html)
    clean_title = LEADING_SECTION_NUM_RE.sub("", title_nl).strip() or title_nl
    paras, data_tables, sub_sections = _build_grammar_sub_sections_ordered(ordered, clean_title)
    summary = paras[0] if paras else clean_title
    return {
        "id": f"gram_{source_section.replace('.', '_')}",
        "lesson_id": lesson_id,
        "source_section": source_section,
        "order_index": order_index,
        "title_nl": clean_title,
        "title_surayt_lat": "",
        "title_surayt_serto": "",
        "summary_nl": summary,
        "blocks": {
            "paragraphs": paras,
            "tables": data_tables,
            "sub_sections": sub_sections,
        },
    }


def extract_surcofo_verbs(
    html: str,
    normalizer: SuraytUnicodeNormalizer,
) -> tuple[list[dict[str, Any]], dict[str, list[dict[str, str]]]]:
    """
    Parses Surcofo verb conjugation pages (1.18 and 4.4-4.9) to extract:
    1) Conjugation rows keyed by normalized infinitive/present lemma (for verb_conjugations table)
    2) Structured verb paradigm list for reference.
    """
    _, tables = _extract_tables_and_paras(html)
    conjugations_by_lemma: dict[str, list[dict[str, str]]] = {}
    paradigms: list[dict[str, Any]] = []

    person_re = re.compile(r"^[123]\.\s*(?:m\.|vr\.|f\.)?$", re.IGNORECASE)

    for tbl in tables:
        if len(tbl) < 4:
            continue
        # Look for conjugation paradigm tables containing Tegenwoordige / verleden headers
        header_flat = " ".join(c["text"] for row in tbl[:3] for c in row).lower()
        if "tegenwoordig" not in header_flat and "verleden" not in header_flat:
            continue

        current_number = "ev."
        base_lemma_lat: str | None = None
        forms: list[dict[str, str]] = []

        for row in tbl:
            texts = [c["text"] for c in row]
            if not any(texts):
                continue
            joined_low = " ".join(texts).lower()
            if "tegenwoordig" in joined_low or "verleden" in joined_low:
                continue

            # Detect ev. / mv. marker (accounting for empty rowspan placeholder in col 0)
            if texts[0].lower() in ("ev.", "mv.", "sg.", "pl."):
                current_number = texts[0].lower()
                person_idx = 1
            elif len(texts) > 1 and not texts[0] and person_re.match(texts[1]):
                person_idx = 1
            elif person_re.match(texts[0]):
                person_idx = 0
            else:
                continue

            if person_idx + 2 >= len(texts):
                continue
            person_label = f"{current_number} {texts[person_idx]}".strip()

            pres_lat = (
                normalizer.normalize_latin(texts[person_idx + 1])
                if person_idx + 1 < len(texts)
                else ""
            )
            pres_serto = (
                normalizer.normalize_serto(texts[person_idx + 2])[0]
                if person_idx + 2 < len(texts) and SYRIAC_CHAR_RE.search(texts[person_idx + 2])
                else ""
            )
            past_lat = (
                normalizer.normalize_latin(texts[person_idx + 3])
                if person_idx + 3 < len(texts)
                else ""
            )
            past_serto = (
                normalizer.normalize_serto(texts[person_idx + 4])[0]
                if person_idx + 4 < len(texts) and SYRIAC_CHAR_RE.search(texts[person_idx + 4])
                else ""
            )

            if base_lemma_lat is None and pres_lat:
                base_lemma_lat = pres_lat.lower()

            if pres_lat and pres_serto:
                forms.append(
                    {
                        "tense": "present",
                        "person": person_label,
                        "surayt_lat": pres_lat,
                        "surayt_serto": pres_serto,
                    }
                )
            if past_lat and past_serto:
                forms.append(
                    {
                        "tense": "past",
                        "person": person_label,
                        "surayt_lat": past_lat,
                        "surayt_serto": past_serto,
                    }
                )

        if base_lemma_lat and forms:
            conjugations_by_lemma[base_lemma_lat] = forms
            paradigms.append({"lemma_lat": base_lemma_lat, "forms": forms})

    return paradigms, conjugations_by_lemma


def extract_culture_or_special_page(
    html: str,
    source_section: str,
    title_nl: str,
    lesson_id: str | None,
    category: str,
) -> dict[str, Any]:
    """Extracts Culture (3-24), Numbers (1.8.4), or Clock (1.8.5) pages."""
    paras, tables = _extract_tables_and_paras(html)
    main = strip_navigation_and_get_main(html)
    audios = extract_audio_urls(main)
    imgs = [img.get("src") for img in main.find_all("img") if img.get("src")]

    return {
        "id": f"cult_{source_section.replace('.', '_')}",
        "lesson_id": lesson_id,
        "source_section": source_section,
        "category": category,
        "title_nl": title_nl,
        "body_nl": "\n\n".join(paras),
        "tables": tables,
        "audio_candidates": audios,
        "images": imgs,
    }


def extract_exercise_page(
    html: str,
    source_section: str,
    lesson_id: str | None,
) -> list[dict[str, Any]]:
    """Extracts Oefeningen I / II tables and audio prompts."""
    _, tables = _extract_tables_and_paras(html)
    exercises: list[dict[str, Any]] = []
    ex_idx = 0
    current_instruction = ""

    for tbl in tables:
        if len(tbl) == 1 and len(tbl[0]) == 1 and not tbl[0][0]["audios"]:
            current_instruction = tbl[0][0]["text"]
            continue
        items: list[dict[str, Any]] = []
        for row in tbl:
            texts = [c["text"] for c in row if c["text"]]
            audios = [a for c in row for a in c["audios"]]
            if texts or audios:
                items.append({"cells": texts, "audio_candidates": audios})
        if items:
            ex_idx += 1
            exercises.append(
                {
                    "id": f"ex_{source_section.replace('.', '_')}_{ex_idx:02d}",
                    "lesson_id": lesson_id,
                    "source_section": source_section,
                    "exercise_number": ex_idx,
                    "instruction_nl": current_instruction or f"Oefening {ex_idx}",
                    "items": items,
                }
            )

    return exercises


def extract_reading_text(
    text_html: str,
    commentary_html: str | None,
    exercise_html: str | None,
    order_index: int,
    source_section: str,
    raw_title: str,
    normalizer: SuraytUnicodeNormalizer,
) -> dict[str, Any]:
    """Extracts a Part 3 Qëryono reading text with commentary and exercises."""
    # Split Serto title portion from Latin title portion first so banner tables can be filtered
    serto_match = re.search(r"([\u0700-\u074F].*)$", raw_title)
    raw_serto_title = serto_match.group(1).strip() if serto_match else ""
    raw_serto_title = LEADING_SYRIAC_ORDINAL_RE.sub("", raw_serto_title).strip()
    title_serto = normalizer.normalize_serto(raw_serto_title)[0] if raw_serto_title else ""
    title_lat = LEADING_SECTION_NUM_RE.sub(
        "", raw_title[: serto_match.start()] if serto_match else raw_title
    ).strip()
    norm_title_lat = normalizer.normalize_latin(title_lat)
    title_nl = QERYONO_TITLE_NL_MAP.get(source_section, "")

    main = strip_navigation_and_get_main(text_html)
    paragraphs: list[dict[str, Any]] = []

    for tbl in main.find_all("table"):
        if tbl.find("table") is not None:
            continue
        classes = set(tbl.get("class") or [])
        if "header_table" in classes or "three_columns" in classes:
            continue
        rows = _extract_leaf_table_grid(tbl)
        for row in rows:
            serto_cells = [c for c in row if SYRIAC_CHAR_RE.search(c["text"])]
            non_serto = [c for c in row if not SYRIAC_CHAR_RE.search(c["text"]) and c["text"]]
            audios = [a for c in row for a in c["audios"]]
            if serto_cells or non_serto:
                serto_raw = serto_cells[-1]["text"] if serto_cells else ""
                lat_raw = non_serto[0]["text"] if non_serto else ""
                nl_raw = non_serto[1]["text"] if len(non_serto) > 1 else ""
                # Skip stray 1-row banner duplicating the story title
                if (
                    len(rows) == 1
                    and norm_title_lat
                    and normalizer.normalize_latin(lat_raw).lower() == norm_title_lat.lower()
                ):
                    continue
                paragraphs.append(
                    {
                        "serto": normalizer.normalize_serto(serto_raw)[0] if serto_raw else "",
                        "latin": normalizer.normalize_latin(lat_raw) if lat_raw else "",
                        "nl": nl_raw,
                        "audio_candidates": audios,
                        "audio_url": audios[0] if audios else None,
                    }
                )

    commentary_nl = ""
    if commentary_html:
        c_paras, _ = _extract_tables_and_paras(commentary_html)
        commentary_nl = "\n\n".join(c_paras)

    exercises = (
        extract_exercise_page(exercise_html, f"{source_section}.2", None) if exercise_html else []
    )

    return {
        "id": f"read_{order_index:02d}",
        "order_index": order_index,
        "source_section": source_section,
        "title_surayt_lat": norm_title_lat,
        "title_surayt_serto": title_serto,
        "title_nl": title_nl,
        "paragraphs": paragraphs,
        "commentary_nl": commentary_nl,
        "exercises": exercises,
    }
