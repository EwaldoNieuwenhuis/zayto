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


def _extract_tables_and_paras(html: str) -> tuple[list[str], list[list[list[dict[str, Any]]]]]:
    main = strip_navigation_and_get_main(html)
    paragraphs = [
        extract_clean_inline_text(p) for p in main.find_all("p") if extract_clean_inline_text(p)
    ]
    tables: list[list[list[dict[str, Any]]]] = []
    for tbl in main.find_all("table"):
        rows: list[list[dict[str, Any]]] = []
        for tr in tbl.find_all("tr"):
            cells: list[dict[str, Any]] = []
            for td in tr.find_all(["th", "td"]):
                cells.append(
                    {
                        "text": extract_clean_inline_text(td),
                        "audios": extract_audio_urls(td),
                        "bindings": extract_audio_bindings(td),
                        "imgs": [img.get("src") for img in td.find_all("img") if img.get("src")],
                    }
                )
            if cells:
                rows.append(cells)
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


def extract_grammar_page(
    html: str,
    source_section: str,
    title_nl: str,
    lesson_id: str | None,
    order_index: int,
) -> dict[str, Any]:
    """Extracts a Dutch Grammar or Surcofo reference page into a structured grammar_section record."""
    paras, tables = _extract_tables_and_paras(html)
    summary = paras[0] if paras else title_nl
    return {
        "id": f"gram_{source_section.replace('.', '_')}",
        "lesson_id": lesson_id,
        "source_section": source_section,
        "order_index": order_index,
        "title_nl": title_nl,
        "title_surayt_lat": "",
        "title_surayt_serto": "",
        "summary_nl": summary,
        "blocks": {
            "paragraphs": paras,
            "tables": tables,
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

            # Detect ev. / mv. marker
            if texts[0].lower() in ("ev.", "mv.", "sg.", "pl."):
                current_number = texts[0].lower()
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
    _, tables = _extract_tables_and_paras(text_html)
    paragraphs: list[dict[str, Any]] = []

    for tbl in tables:
        for row in tbl:
            serto_cells = [c for c in row if SYRIAC_CHAR_RE.search(c["text"])]
            non_serto = [c for c in row if not SYRIAC_CHAR_RE.search(c["text"]) and c["text"]]
            audios = [a for c in row for a in c["audios"]]
            if serto_cells or non_serto:
                serto_raw = serto_cells[-1]["text"] if serto_cells else ""
                lat_raw = non_serto[0]["text"] if non_serto else ""
                nl_raw = non_serto[1]["text"] if len(non_serto) > 1 else ""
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

    # Split Serto title portion from Latin title portion
    serto_match = re.search(r"([\u0700-\u074F].*)$", raw_title)
    title_serto = normalizer.normalize_serto(serto_match.group(1).strip())[0] if serto_match else ""
    title_lat = re.sub(
        r"^\d+\.\d+\s*", "", raw_title[: serto_match.start()] if serto_match else raw_title
    ).strip()

    return {
        "id": f"read_{order_index:02d}",
        "order_index": order_index,
        "source_section": source_section,
        "title_surayt_lat": normalizer.normalize_latin(title_lat),
        "title_surayt_serto": title_serto,
        "title_nl": title_lat,
        "paragraphs": paragraphs,
        "commentary_nl": commentary_nl,
        "exercises": exercises,
    }
