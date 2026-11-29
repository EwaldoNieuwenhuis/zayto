"""
Structured extractor for Šlomo Surayt Dutch Alphabet I & II (sections 1.1.1-1.1.5 and 1.2.1-1.2.5).
Extracts all 31 Surayt letters (22 classical Syriac + 9 extended), joining forms (21 dual + 12 right-only),
Begadkefat pairs, 18 phonetic consonant tables, classical & modern Surayt vowels (Zow'e),
and alphabet exercises with full audio candidate lists.
"""

from __future__ import annotations

import re
from typing import Any

from processors.unicode_normalizer import SuraytUnicodeNormalizer
from scrapers.dom_helpers import (
    SYRIAC_CHAR_RE,
    extract_audio_urls,
    extract_clean_inline_text,
    extract_highlighted_char,
    strip_navigation_and_get_main,
)


def _slug_letter_id(latin_char: str, idx: int) -> str:
    safe = re.sub(r"[^a-z0-9]", "", latin_char.lower())
    return f"alpha_{idx:02d}_{safe or 'sym'}"


def _extract_tables(html: str) -> tuple[list[str], list[list[list[dict[str, Any]]]]]:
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
                        "highlight": extract_highlighted_char(td),
                        "imgs": [img.get("src") for img in td.find_all("img") if img.get("src")],
                    }
                )
            if cells:
                rows.append(cells)
        if rows:
            tables.append(rows)
    return paragraphs, tables


def extract_alphabet_bundle(
    pages_html: dict[str, str],
    normalizer: SuraytUnicodeNormalizer,
) -> dict[str, Any]:
    """
    Combines all Dutch Alphabet I & II pages (1.1.1-1.1.5, 1.2.1-1.2.5) into normalized
    alphabet_letters, alphabet_vowels, alphabet_grammar_sections, and alphabet_exercises.
    """
    # 1. Parse 1.1.2: 22 classical Syriac letters (names + spoken letter-name MP3s) & Begadkefat
    classical_by_serto: dict[str, dict[str, Any]] = {}
    begadkefat_examples: dict[str, list[dict[str, Any]]] = {}

    if "1.1.2" in pages_html:
        _, tables_112 = _extract_tables(pages_html["1.1.2"])
        if tables_112:
            for row in tables_112[0][1:]:
                if len(row) < 3:
                    continue
                name_lat = normalizer.normalize_latin(row[0]["text"])
                sound = row[1]["text"].strip()
                serto_char = row[2]["text"].strip()
                if serto_char and SYRIAC_CHAR_RE.search(serto_char):
                    classical_entry = {
                        "name_lat": name_lat,
                        "phonetic_value": sound,
                        "audio_candidates": row[0]["audios"] + row[2]["audios"],
                    }
                    classical_by_serto[serto_char] = classical_entry
                    # Handle duplicated isolated/final pairs in 1.1.2 such as Nun ('ܢܢ')
                    base_char = serto_char[0]
                    if len(serto_char) > 1 and base_char not in classical_by_serto:
                        classical_by_serto[base_char] = classical_entry

        # Tables 1..6 contain Begadkefat and orthographic pronunciation examples
        for tbl in tables_112[1:]:
            current_base = ""
            for row in tbl:
                texts = [c["text"] for c in row]
                if not any(texts):
                    continue
                if SYRIAC_CHAR_RE.search(texts[0]) and len(texts[0]) <= 3:
                    current_base = texts[0]
                # Find Latin word, NL translation, and Serto word in row
                serto_cell = next(
                    (c for c in reversed(row) if SYRIAC_CHAR_RE.search(c["text"])), None
                )
                audio_cells = [c for c in row if c["audios"]]
                if serto_cell and len(row) >= 3:
                    lat_candidates = [
                        c
                        for c in row
                        if c is not serto_cell
                        and c["audios"]
                        and not SYRIAC_CHAR_RE.search(c["text"])
                    ]
                    if lat_candidates:
                        lat_c = lat_candidates[0]
                        lat_idx = row.index(lat_c)
                        nl_text = row[lat_idx + 1]["text"] if lat_idx + 1 < len(row) else ""
                        entry = {
                            "surayt_lat": normalizer.normalize_latin(lat_c["text"]),
                            "surayt_serto": normalizer.normalize_serto(serto_cell["text"])[0],
                            "translation_nl": nl_text,
                            "audio_candidates": lat_c["audios"] + serto_cell["audios"],
                        }
                        if current_base:
                            begadkefat_examples.setdefault(current_base, []).append(entry)
                elif audio_cells and current_base:
                    continue

    # 2. Parse 1.1.3: Complete 31-letter Surayt Alphabet overview (Syriac sort + Latin sort)
    syriac_order_letters: list[dict[str, Any]] = []
    latin_order_index: dict[str, int] = {}

    if "1.1.3" in pages_html:
        _, tables_113 = _extract_tables(pages_html["1.1.3"])
        if tables_113:
            for row in tables_113[0][1:]:
                # Left side (cols 0, 1): Syriac-Aramaic sorting
                if len(row) >= 2 and row[0]["text"] and SYRIAC_CHAR_RE.search(row[1]["text"]):
                    parts = row[0]["text"].split()
                    upper = parts[0] if parts else row[0]["text"]
                    lower = parts[1] if len(parts) > 1 else upper.lower()
                    syriac_order_letters.append(
                        {
                            "order_syriac": len(syriac_order_letters) + 1,
                            "latin_upper": upper,
                            "latin_char": lower,
                            "serto_isolated": row[1]["text"].strip(),
                        }
                    )
                # Right side (cols 3, 4): Latin sorting
                if len(row) >= 5 and row[3]["text"]:
                    r_parts = row[3]["text"].split()
                    r_lower = r_parts[1] if len(r_parts) > 1 else r_parts[0].lower()
                    latin_order_index[r_lower] = len(latin_order_index) + 1

    # 3. Parse 1.1.4: Joining forms (Table 0 = dual-joining, Table 1 = right-joining-only)
    joining_by_latin: dict[str, dict[str, Any]] = {}
    if "1.1.4" in pages_html:
        _, tables_114 = _extract_tables(pages_html["1.1.4"])
        for tbl_idx, joining_type in ((0, "dual"), (1, "right_only")):
            if tbl_idx >= len(tables_114):
                continue
            for row in tables_114[tbl_idx][1:]:
                if len(row) < 5 or not row[0]["text"]:
                    continue
                parts = row[0]["text"].split()
                lower = parts[1] if len(parts) > 1 else parts[0].lower()
                forms = row[1]["text"].split()
                # Dual: [initial, medial, final]; right_only: [isolated, final]
                if joining_type == "dual":
                    serto_initial = forms[0] if len(forms) >= 1 else ""
                    serto_medial = forms[1] if len(forms) >= 2 else ""
                    serto_final = forms[2] if len(forms) >= 3 else ""
                else:
                    serto_initial = forms[0] if len(forms) >= 1 else ""
                    serto_medial = ""
                    serto_final = forms[1] if len(forms) >= 2 else ""

                joining_by_latin[lower] = {
                    "joining_type": joining_type,
                    "serto_initial": serto_initial,
                    "serto_medial": serto_medial,
                    "serto_final": serto_final,
                    "example_initial_serto": row[2]["text"],
                    "example_medial_serto": row[3]["text"],
                    "example_final_serto": row[4]["text"],
                }

    # 4. Parse 1.2.1: 18 Phonetic Consonant tables (explanations + 3 example words each + audio!)
    phonetic_by_latin: dict[str, dict[str, Any]] = {}
    if "1.2.1" in pages_html:
        _, tables_121 = _extract_tables(pages_html["1.2.1"])
        for tbl in tables_121:
            if not tbl or len(tbl[0]) < 2:
                continue
            key_lat = normalizer.normalize_latin(tbl[0][0]["text"]).lower().strip()
            note_nl = tbl[0][1]["text"].strip()
            examples: list[dict[str, Any]] = []
            for row in tbl[1:]:
                if len(row) < 3:
                    continue
                lat_w = normalizer.normalize_latin(row[0]["text"])
                nl_w = row[1]["text"].strip()
                if nl_w.lower() == "grandfather":
                    nl_w = "grootvader"
                serto_w = normalizer.normalize_serto(row[2]["text"])[0]
                if lat_w and serto_w:
                    examples.append(
                        {
                            "surayt_lat": lat_w,
                            "surayt_serto": serto_w,
                            "translation_nl": nl_w,
                            "highlight_latin": row[0]["highlight"],
                            "highlight_serto": row[2]["highlight"],
                            "audio_candidates": row[0]["audios"] + row[2]["audios"],
                        }
                    )
            if key_lat:
                phonetic_by_latin[key_lat] = {
                    "pronunciation_note_nl": note_nl,
                    "examples": examples,
                }

    # Clear Dutch variant labels for the 9 extended / Begadkefat Surayt letters
    extended_variant_names: dict[str, str] = {
        "v": "Beṯ (zacht: v)",
        "ġ": "Gomal (zacht: ġ)",
        "j": "Gomal-j (j)",
        "ḏ": "Dolaḏ (zacht: ḏ)",
        "ž": "Zay-ž (ž)",
        "x": "Kof (zacht: x)",
        "p": "Fe (hard: p)",
        "č": "Šin-č (č)",
        "ṯ": "Taw (zacht: ṯ)",
    }

    # Assemble complete alphabet_letters list
    alphabet_letters: list[dict[str, Any]] = []
    for item in syriac_order_letters:
        serto_iso = item["serto_isolated"]
        lat_low = item["latin_char"].lower()
        base_serto = serto_iso[0] if serto_iso else ""
        is_classical_exact = serto_iso in classical_by_serto
        classical = classical_by_serto.get(serto_iso) or classical_by_serto.get(base_serto)
        join_info = joining_by_latin.get(lat_low, {})
        phon_info = phonetic_by_latin.get(lat_low, {})
        begad = begadkefat_examples.get(base_serto, [])

        # Combine audio candidates and record explicit audio_kind + example label
        audio_candidates: list[str] = []
        audio_kind = "letter_name"
        audio_example_label = ""

        if classical and is_classical_exact:
            audio_candidates.extend(classical.get("audio_candidates", []))
            audio_kind = "letter_name"
        elif phon_info.get("examples"):
            first_ex = phon_info["examples"][0]
            audio_candidates.extend(first_ex.get("audio_candidates", []))
            audio_kind = "example_word"
            ex_lat = first_ex.get("surayt_lat", "")
            ex_nl = first_ex.get("translation_nl", "")
            audio_example_label = f"{ex_lat} ({ex_nl})" if ex_nl else ex_lat
        elif begad:
            matching_begad = next(
                (
                    b
                    for b in begad
                    if lat_low in b.get("surayt_lat", "").lower() and b.get("audio_candidates")
                ),
                begad[0],
            )
            audio_candidates.extend(matching_begad.get("audio_candidates", []))
            audio_kind = "example_word"
            ex_lat = matching_begad.get("surayt_lat", "")
            ex_nl = matching_begad.get("translation_nl", "")
            audio_example_label = f"{ex_lat} ({ex_nl})" if ex_nl else ex_lat

        display_name = (
            classical["name_lat"]
            if (classical and is_classical_exact)
            else extended_variant_names.get(lat_low, item["latin_upper"])
        )
        display_phonetic = (
            classical["phonetic_value"] if (classical and is_classical_exact) else lat_low
        )

        alphabet_letters.append(
            {
                "id": _slug_letter_id(lat_low, item["order_syriac"]),
                "order_syriac": item["order_syriac"],
                "order_latin": latin_order_index.get(lat_low, item["order_syriac"]),
                "name_lat": display_name,
                "latin_char": lat_low,
                "latin_upper": item["latin_upper"],
                "phonetic_value": display_phonetic,
                "serto_isolated": serto_iso,
                "serto_initial": join_info.get("serto_initial", ""),
                "serto_medial": join_info.get("serto_medial", ""),
                "serto_final": join_info.get("serto_final", ""),
                "joining_type": join_info.get("joining_type", "dual"),
                "example_initial_serto": join_info.get("example_initial_serto", ""),
                "example_medial_serto": join_info.get("example_medial_serto", ""),
                "example_final_serto": join_info.get("example_final_serto", ""),
                "is_begadkefat": bool(begad),
                "begadkefat_examples": begad,
                "pronunciation_note_nl": phon_info.get("pronunciation_note_nl", ""),
                "examples": phon_info.get("examples", []),
                "audio_candidates": audio_candidates,
                "audio_url": audio_candidates[0] if audio_candidates else None,
                "audio_alt_url": audio_candidates[1] if len(audio_candidates) > 1 else None,
                "audio_kind": audio_kind,
                "audio_example_label": audio_example_label,
            }
        )

    # 5. Parse 1.2.2 & 1.2.3: Classical & Modern Surayt Vowels (Zow'e) + phonetic vowel examples
    alphabet_vowels: list[dict[str, Any]] = []
    vowel_order = 0

    if "1.2.2" in pages_html:
        _, tables_122 = _extract_tables(pages_html["1.2.2"])
        # Table 0: 5 classical Syriac vowels
        if len(tables_122) >= 1:
            for row in tables_122[0]:
                if len(row) >= 3 and row[0]["text"]:
                    vowel_order += 1
                    alphabet_vowels.append(
                        {
                            "id": f"vowel_classic_{vowel_order:02d}",
                            "order_index": vowel_order,
                            "system": "classical",
                            "name_lat": normalizer.normalize_latin(row[0]["text"]),
                            "latin_value": row[1]["text"].strip(),
                            "symbol_serto": row[2]["text"].strip(),
                            "position": "above",
                            "is_short": False,
                            "explanation_nl": "Klassiek Syrisch-Aramees klinkerteken (Zow'o).",
                            "examples": [],
                            "audio_candidates": [],
                            "audio_url": None,
                        }
                    )
        # Table 1: Surayt vowels above letters; Table 2: below letters (short)
        for tbl_idx, position, is_short in ((1, "above", False), (2, "below", True)):
            if tbl_idx < len(tables_122):
                for row in tables_122[tbl_idx]:
                    if len(row) >= 3 and row[0]["text"]:
                        vowel_order += 1
                        alphabet_vowels.append(
                            {
                                "id": f"vowel_surayt_{vowel_order:02d}",
                                "order_index": vowel_order,
                                "system": "surayt",
                                "name_lat": normalizer.normalize_latin(row[0]["text"]),
                                "latin_value": row[1]["text"].strip(),
                                "symbol_serto": row[2]["text"].strip(),
                                "position": position,
                                "is_short": is_short,
                                "explanation_nl": (
                                    "Korte Surayt-klinker onder de medeklinker."
                                    if is_short
                                    else "Surayt-klinker boven de medeklinker."
                                ),
                                "examples": [],
                                "audio_candidates": [],
                                "audio_url": None,
                            }
                        )
        # Table 3: Vowel letters i -> y (ܝ), u -> w (ܘ); Table 4/5: examples with audio
        if len(tables_122) >= 4:
            for row in tables_122[3]:
                if len(row) >= 4 and row[0]["text"]:
                    vowel_order += 1
                    alphabet_vowels.append(
                        {
                            "id": f"vowel_letter_{vowel_order:02d}",
                            "order_index": vowel_order,
                            "system": "surayt",
                            "name_lat": normalizer.normalize_latin(row[0]["text"]),
                            "latin_value": row[2]["text"].strip(),
                            "symbol_serto": row[-1]["text"].strip(),
                            "position": "letter",
                            "is_short": False,
                            "explanation_nl": "Klinker weergegeven als medeklinker-letter in het Surayt.",
                            "examples": [],
                            "audio_candidates": [],
                            "audio_url": None,
                        }
                    )

    if "1.2.3" in pages_html:
        _, tables_123 = _extract_tables(pages_html["1.2.3"])
        for tbl in tables_123:
            if not tbl:
                continue
            # Extract example words with audio from each phonetic vowel group
            header_label = tbl[0][0]["text"].strip() if tbl[0] else ""
            header_note = tbl[0][1]["text"].strip() if len(tbl[0]) > 1 else ""
            examples: list[dict[str, Any]] = []
            for row in tbl:
                serto_c = next((c for c in reversed(row) if SYRIAC_CHAR_RE.search(c["text"])), None)
                if serto_c and len(row) >= 3:
                    # 1.2.3 tables often place Dutch in col 0 and spoken Surayt Latin in col 1
                    if row[1]["audios"] and not row[0]["audios"]:
                        nl_c, lat_c = row[0], row[1]
                    else:
                        lat_c, nl_c = row[0], row[1]
                    if lat_c["text"] and not SYRIAC_CHAR_RE.search(lat_c["text"]):
                        examples.append(
                            {
                                "surayt_lat": normalizer.normalize_latin(lat_c["text"]),
                                "surayt_serto": normalizer.normalize_serto(serto_c["text"])[0],
                                "translation_nl": nl_c["text"].strip(),
                                "audio_candidates": lat_c["audios"] + serto_c["audios"],
                            }
                        )
            if examples:
                vowel_order += 1
                first_audios = examples[0].get("audio_candidates", [])
                alphabet_vowels.append(
                    {
                        "id": f"vowel_phon_{vowel_order:02d}",
                        "order_index": vowel_order,
                        "system": "phonetic",
                        "name_lat": header_label or f"Klinkergroep {vowel_order}",
                        "latin_value": header_label,
                        "symbol_serto": "",
                        "position": "phonetic",
                        "is_short": "kort" in header_note.lower(),
                        "explanation_nl": header_note
                        or "Fonetische klinkeruitspraak in het Surayt.",
                        "examples": examples,
                        "audio_candidates": first_audios,
                        "audio_url": first_audios[0] if first_audios else None,
                    }
                )

    # 6. Extract Alphabet exercises (1.1.5, 1.2.5) and writing characteristics (1.2.4)
    alphabet_exercises: list[dict[str, Any]] = []
    for sec, lesson_id in (("1.1.5", "lesson_01_olafbeth-1"), ("1.2.5", "lesson_02_olafbeth-2")):
        if sec not in pages_html:
            continue
        _, tbls = _extract_tables(pages_html[sec])
        ex_idx = 0
        current_instruction = ""
        for tbl in tbls:
            if len(tbl) == 1 and len(tbl[0]) == 1:
                current_instruction = tbl[0][0]["text"]
                continue
            items: list[dict[str, Any]] = []
            for row in tbl:
                audios = [a for c in row for a in c["audios"]]
                texts = [c["text"] for c in row if c["text"]]
                if texts or audios:
                    items.append({"cells": texts, "audio_candidates": audios})
            if items:
                ex_idx += 1
                alphabet_exercises.append(
                    {
                        "id": f"ex_{sec.replace('.', '_')}_{ex_idx:02d}",
                        "lesson_id": lesson_id,
                        "source_section": sec,
                        "exercise_number": ex_idx,
                        "instruction_nl": current_instruction or f"Oefening {ex_idx}",
                        "items": items,
                    }
                )

    alphabet_notes: list[dict[str, Any]] = []
    for sec, lesson_id, title_nl in (
        ("1.1.1", "lesson_01_olafbeth-1", "Een taal, twee alfabetten"),
        ("1.2.4", "lesson_02_olafbeth-2", "Karakteristieken van de schrijfwijze"),
    ):
        if sec not in pages_html:
            continue
        paras, tbls = _extract_tables(pages_html[sec])
        alphabet_notes.append(
            {
                "id": f"gram_{sec.replace('.', '_')}",
                "lesson_id": lesson_id,
                "source_section": sec,
                "order_index": 1 if sec == "1.1.1" else 2,
                "title_nl": title_nl,
                "title_surayt_lat": "Olafbeṯ",
                "title_surayt_serto": "ܐܳܠܰܦܒܶܝܬ݂",
                "summary_nl": paras[0] if paras else title_nl,
                "blocks": {
                    "paragraphs": paras,
                    "tables": tbls,
                },
            }
        )

    return {
        "alphabet_letters": alphabet_letters,
        "alphabet_vowels": alphabet_vowels,
        "alphabet_exercises": alphabet_exercises,
        "alphabet_notes": alphabet_notes,
    }
