"""
Full 5-part Dutch scraper for https://textbook.surayt.com/nl/Online%20Course/.
Crawls the live TOC dynamically (all 224 pages), extracts Alphabet I & II, Part 1 (1.1-1.18),
Part 2 (2.1-2.8), Part 3 Qëryono (3.1-3.10), Part 4 Surcofo (4.1-4.12), and Part 5 Kunoš mele,
verifies every MP3 acoustically with ffmpeg, and emits surayt_seed.json v2.
"""

from __future__ import annotations

import argparse
import asyncio
import json
import logging
import sys
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

import httpx

SCRAPER_DIR = Path(__file__).resolve().parent.parent
if str(SCRAPER_DIR) not in sys.path:
    sys.path.insert(0, str(SCRAPER_DIR))

from processors.audio_verifier import AudioVerifier, pick_best_audible_pair  # noqa: E402
from processors.unicode_normalizer import SuraytUnicodeNormalizer  # noqa: E402
from scrapers.extractors.alphabet_extractor import extract_alphabet_bundle  # noqa: E402
from scrapers.extractors.course_extractors import (  # noqa: E402
    extract_culture_or_special_page,
    extract_dialogue_page,
    extract_exercise_page,
    extract_grammar_page,
    extract_reading_text,
    extract_surcofo_verbs,
    extract_vocab_page,
)
from scrapers.toc_crawler import TocEntry, fetch_nl_toc  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

# Complete 24-chapter metadata (Part 1: Chapters 1-16, Part 2: Chapters 17-24)
# Note: Chapter 7 retains id 'lesson_07_suqo' for backwards-compatible user SRS/exam progress,
# while fixing its display title and slug metadata to the true textbook chapter 'Gušmo / Lichaam'.
CHAPTER_METADATA: dict[int, dict[str, Any]] = {
    1: {
        "id": "lesson_01_olafbeth-1",
        "slug": "olafbeth-1",
        "lat": "Olafbeṯ I",
        "serto": "ܐܳܠܰܦܒܶܝܬ̣ ܐ",
        "nl": "Alfabet I",
        "location": "Mor Gabriel",
        "category": "cultuur",
        "cefr": "A1",
        "part": 1,
    },
    2: {
        "id": "lesson_02_olafbeth-2",
        "slug": "olafbeth-2",
        "lat": "Olafbeṯ II",
        "serto": "ܐܳܠܰܦܒܶܝܬ̣ ܒ",
        "nl": "Fonetisch Systeem & Klinkers",
        "location": "Mor Gabriel",
        "category": "cultuur",
        "cefr": "A1",
        "part": 1,
    },
    3: {
        "id": "lesson_03_slomo",
        "slug": "slomo",
        "lat": "Šlomo",
        "serto": "ܫܠܳܡܐ",
        "nl": "Hallo & Begroetingen",
        "location": "Midyat (Mëḏyaḏ)",
        "category": "begroetingen",
        "cefr": "A1",
        "part": 1,
    },
    4: {
        "id": "lesson_04_iqartho",
        "slug": "iqartho",
        "lat": "Iqarṯo",
        "serto": "ܐܝܩܰܪܬ݂ܐ",
        "nl": "Familie",
        "location": "Midyat (Mëḏyaḏ)",
        "category": "familie",
        "cefr": "A1",
        "part": 1,
    },
    5: {
        "id": "lesson_05_madrasto",
        "slug": "madrasto",
        "lat": "Madrašto",
        "serto": "ܡܰܕܪܰܫܬܐ",
        "nl": "School",
        "location": "Mor Gabriel",
        "category": "cultuur",
        "cefr": "A1",
        "part": 1,
    },
    6: {
        "id": "lesson_06_bayto",
        "slug": "bayto",
        "lat": "Bayto",
        "serto": "ܒܰܝܬܐ",
        "nl": "Het Huis",
        "location": "Mardin (Marde)",
        "category": "familie",
        "cefr": "A1",
        "part": 1,
    },
    7: {
        "id": "lesson_07_suqo",
        "slug": "gusmo",
        "lat": "Gušmo",
        "serto": "ܓܘܫܡܐ",
        "nl": "Het Lichaam",
        "location": "Midyat (Mëḏyaḏ)",
        "category": "alledaags",
        "cefr": "A1",
        "part": 1,
    },
    8: {
        "id": "lesson_08_zabno",
        "slug": "zabno",
        "lat": "Zabno",
        "serto": "ܙܰܒܢܐ",
        "nl": "Tijd & De Klok",
        "location": "Ḥaḥ (Anıtlı)",
        "category": "alledaags",
        "cefr": "A1",
        "part": 1,
    },
    9: {
        "id": "lesson_09_surgodo",
        "slug": "surgodo",
        "lat": "Surgoḏo",
        "serto": "ܣܘܪܓܳܕ݂ܐ",
        "nl": "Kalender & Seizoenen",
        "location": "Tur Abdin",
        "category": "alledaags",
        "cefr": "A2",
        "part": 1,
    },
    10: {
        "id": "lesson_10_muklo",
        "slug": "muklo",
        "lat": "Muklo",
        "serto": "ܡܘܟܠܐ",
        "nl": "Voedsel & Gastvrijheid",
        "location": "Azax (İdil)",
        "category": "alledaags",
        "cefr": "A2",
        "part": 1,
    },
    11: {
        "id": "lesson_11_jule-w-gawne",
        "slug": "jule-w-gawne",
        "lat": "Jule w Gawne",
        "serto": "ܔܘܠܶܐ ܘ ܓܰܘܢܶܐ",
        "nl": "Kleding en Kleuren",
        "location": "Mardin (Marde)",
        "category": "alledaags",
        "cefr": "A2",
        "part": 1,
    },
    12: {
        "id": "lesson_12_mazracto",
        "slug": "mazracto",
        "lat": "Mazracto",
        "serto": "ܡܰܙܪܰܥܬܐ",
        "nl": "Boerderij & Dorpsleven",
        "location": "Kfarze",
        "category": "cultuur",
        "cefr": "A2",
        "part": 1,
    },
    13: {
        "id": "lesson_13_cedo-zcuro",
        "slug": "cedo-zcuro",
        "lat": "ʻEḏo zʻuro",
        "serto": "ܥܶܕ݂ܐ ܙܥܘܪܐ",
        "nl": "Kerstmis & Feestdagen",
        "location": "Qamišlo / Diaspora",
        "category": "kerkelijk",
        "cefr": "A2",
        "part": 1,
    },
    14: {
        "id": "lesson_14_su-taxtor",
        "slug": "su-taxtor",
        "lat": "Su taxtor",
        "serto": "ܣܘ ܬܰܟ݂ܬܳܪ",
        "nl": "Bij de Dokter",
        "location": "Midyat (Mëḏyaḏ)",
        "category": "alledaags",
        "cefr": "A2",
        "part": 1,
    },
    15: {
        "id": "lesson_15_spor",
        "slug": "spor",
        "lat": "Spor",
        "serto": "ܣܦ݁ܳܪ",
        "nl": "Sport & Vrije Tijd",
        "location": "Diaspora",
        "category": "alledaags",
        "cefr": "A2",
        "part": 1,
    },
    16: {
        "id": "lesson_16_tlobo-w-gworo",
        "slug": "tlobo-w-gworo",
        "lat": "Ṭlobo w Gworo",
        "serto": "ܛܠܳܒܐ ܘܓܘܳܪܐ",
        "nl": "Liefde en Huwelijk",
        "location": "Mor Gabriel",
        "category": "cultuur",
        "cefr": "B1",
        "part": 1,
    },
    17: {
        "id": "lesson_17_mazlo-l-turabdin",
        "slug": "mazlo-l-turabdin",
        "lat": "Mazlo l Ṭurʻabdin",
        "serto": "ܡܰܙܠܐ ܠܛܘܪܥܰܒܕܝܢ",
        "nl": "Reis naar Tur Abdin",
        "location": "Tur Abdin",
        "category": "cultuur",
        "cefr": "B1",
        "part": 2,
    },
    18: {
        "id": "lesson_18_muzogo-w-maye",
        "slug": "muzogo-w-maye",
        "lat": "Muzoġo w maye",
        "serto": "ܡܘܙܳܓ݂ܐ ܘܡܰܝܶܐ",
        "nl": "Klimaat en Water",
        "location": "Tur Abdin",
        "category": "alledaags",
        "cefr": "B1",
        "part": 2,
    },
    19: {
        "id": "lesson_19_me-turabdin-l-berlin",
        "slug": "me-turabdin-l-berlin",
        "lat": "Me Ṭurʻabdin l Berlin",
        "serto": "ܡܶܐ ܛܘܪܥܰܒܕܝܢ ܠܒܶܪܠܝܢ",
        "nl": "Van Tur Abdin naar Berlijn",
        "location": "Diaspora / Berlijn",
        "category": "cultuur",
        "cefr": "B1",
        "part": 2,
    },
    20: {
        "id": "lesson_20_yulfono",
        "slug": "yulfono",
        "lat": "Yulfono",
        "serto": "ܝܘܠܦܳܢܐ",
        "nl": "Studie & Opleiding",
        "location": "Diaspora",
        "category": "cultuur",
        "cefr": "B1",
        "part": 2,
    },
    21: {
        "id": "lesson_21_sohdutho-du-qloco",
        "slug": "sohdutho-du-qloco",
        "lat": "Sohduṯo du qloʻo",
        "serto": "ܣܳܗܕܘܬ݂ܐ ܕܘ ܩܠܳܥܐ",
        "nl": "Rijbewijs & Verkeer",
        "location": "Diaspora",
        "category": "alledaags",
        "cefr": "B2",
        "part": 2,
    },
    22: {
        "id": "lesson_22_zabno-xalyo",
        "slug": "zabno-xalyo",
        "lat": "Zabno xalyo",
        "serto": "ܙܰܒܢܐ ܟ݂ܰܠܝܐ",
        "nl": "Vrije Tijd",
        "location": "Diaspora",
        "category": "alledaags",
        "cefr": "B2",
        "part": 2,
    },
    23: {
        "id": "lesson_23_muklo-w-mastyo",
        "slug": "muklo-w-mastyo",
        "lat": "Muklo w maštyo",
        "serto": "ܡܘܟܠܐ ܘܡܰܫܬܝܐ",
        "nl": "Eten en Drinken",
        "location": "Midyat (Mëḏyaḏ)",
        "category": "alledaags",
        "cefr": "B2",
        "part": 2,
    },
    24: {
        "id": "lesson_24_mutoyo",
        "slug": "mutoyo",
        "lat": "Muṭoyo",
        "serto": "ܡܘܛܳܝܐ",
        "nl": "Communicatie & Media",
        "location": "Diaspora",
        "category": "alledaags",
        "cefr": "B2",
        "part": 2,
    },
}


async def fetch_pages_concurrent(
    entries: list[TocEntry], max_concurrency: int = 12
) -> dict[str, str]:
    """Fetches HTML for all requested TOC entries concurrently with polite retry."""
    sem = asyncio.Semaphore(max_concurrency)
    html_by_sec: dict[str, str] = {}

    async def _get(client: httpx.AsyncClient, entry: TocEntry) -> None:
        async with sem:
            for attempt in range(2):
                try:
                    resp = await client.get(entry.url)
                    if resp.status_code == 200:
                        html_by_sec[entry.section] = resp.text
                        return
                except Exception as exc:
                    if attempt == 1:
                        logger.warning(f"Failed to fetch {entry.section} ({entry.url}): {exc}")
                    else:
                        await asyncio.sleep(0.5)

    async with httpx.AsyncClient(
        timeout=30.0,
        follow_redirects=True,
        headers={"User-Agent": "Mozilla/5.0"},
    ) as client:
        await asyncio.gather(*(_get(client, e) for e in entries))

    return html_by_sec


def _collect_all_audio_urls(payload: dict[str, Any]) -> set[str]:
    """Walks the entire scraped payload and collects every candidate MP3 URL."""
    urls: set[str] = set()

    def _walk(obj: Any) -> None:
        if isinstance(obj, dict):
            for k, v in obj.items():
                if k in ("audio_url", "audio_alt_url") and isinstance(v, str) and ".mp3" in v:
                    urls.add(v)
                elif k in ("audio_candidates", "audios") and isinstance(v, list):
                    for u in v:
                        if isinstance(u, str) and ".mp3" in u:
                            urls.add(u)
                else:
                    _walk(v)
        elif isinstance(obj, list):
            for item in obj:
                _walk(item)

    _walk(payload)
    return urls


def _apply_verified_audio(
    payload: dict[str, Any],
    acoustic_by_url: dict[str, dict[str, Any]],
) -> dict[str, int]:
    """
    Applies acoustic verification results across words, sentences, alphabet letters/vowels,
    and cross-matches missing/silent audio by normalized Latin & unvocalized Serto.
    """
    # Build global verified-audible cross-match index from all words and alphabet examples
    lat_audio_index: dict[str, list[str]] = {}
    serto_audio_index: dict[str, list[str]] = {}

    def _register_candidates(lat: str, serto: str, cands: list[str]) -> None:
        p, alt, _ = pick_best_audible_pair(cands, acoustic_by_url)
        if not p:
            return
        good = [u for u in (p, alt) if u]
        lat_key = lat.strip().lower()
        if lat_key:
            lat_audio_index.setdefault(lat_key, []).extend(good)
        serto_key = serto.strip()
        if serto_key:
            serto_audio_index.setdefault(serto_key, []).extend(good)

    for w in payload.get("words", []):
        _register_candidates(
            w.get("surayt_lat", ""),
            w.get("surayt_serto_unvocalized", ""),
            w.get("audio_candidates", []),
        )
    for letter in payload.get("alphabet_letters", []):
        for ex in letter.get("examples", []) + letter.get("begadkefat_examples", []):
            _register_candidates(
                ex.get("surayt_lat", ""),
                ex.get("surayt_serto", ""),
                ex.get("audio_candidates", []),
            )

    def _resolve_item(
        item: dict[str, Any],
        lat_field: str = "surayt_lat",
        serto_field: str = "surayt_serto_unvocalized",
    ) -> str:
        cands = list(item.get("audio_candidates", []))
        primary, alt, status = pick_best_audible_pair(cands, acoustic_by_url)
        if not primary:
            lat_key = (item.get(lat_field) or "").strip().lower()
            serto_key = (item.get(serto_field) or "").strip()
            fallback = lat_audio_index.get(lat_key, []) + serto_audio_index.get(serto_key, [])
            primary, alt, status = pick_best_audible_pair(fallback, acoustic_by_url)
        item["audio_url"] = primary
        item["audio_alt_url"] = alt
        item["audio_verified"] = 1 if status == "AUDIBLE" else 0
        if "audio_candidates" in item:
            del item["audio_candidates"]
        return status

    stats = {
        "words_audible": 0,
        "words_total": 0,
        "sents_audible": 0,
        "sents_total": 0,
        "alpha_audible": 0,
    }

    for w in payload.get("words", []):
        stats["words_total"] += 1
        st = _resolve_item(w)
        if w["audio_url"]:
            w["audio_local"] = f"audio/words/{w['id']}.mp3"
        else:
            w["audio_local"] = None
        if st in ("AUDIBLE", "QUIET"):
            stats["words_audible"] += 1

    for s in payload.get("sentences", []):
        stats["sents_total"] += 1
        st = _resolve_item(s)
        if s["audio_url"]:
            s["audio_local"] = f"audio/sentences/{s['id']}.mp3"
        else:
            s["audio_local"] = None
        if st in ("AUDIBLE", "QUIET"):
            stats["sents_audible"] += 1

    for letter in payload.get("alphabet_letters", []):
        st = _resolve_item(letter, lat_field="name_lat", serto_field="serto_isolated")
        if st in ("AUDIBLE", "QUIET"):
            stats["alpha_audible"] += 1
        for ex in letter.get("examples", []):
            _resolve_item(ex, lat_field="surayt_lat", serto_field="surayt_serto")
        for ex in letter.get("begadkefat_examples", []):
            _resolve_item(ex, lat_field="surayt_lat", serto_field="surayt_serto")

    for vowel in payload.get("alphabet_vowels", []):
        _resolve_item(vowel, lat_field="name_lat", serto_field="symbol_serto")
        for ex in vowel.get("examples", []):
            _resolve_item(ex, lat_field="surayt_lat", serto_field="surayt_serto")

    for r in payload.get("reading_texts", []):
        for p in r.get("paragraphs", []):
            _resolve_item(p, lat_field="latin", serto_field="serto")

    return stats


async def run_full_scrape(
    parts: set[int],
    verify_audio: bool = True,
    seed_out: Path = SCRAPER_DIR / "surayt_seed.json",
) -> dict[str, Any]:
    normalizer = SuraytUnicodeNormalizer()

    async with httpx.AsyncClient(
        timeout=30.0, follow_redirects=True, headers={"User-Agent": "Mozilla/5.0"}
    ) as client:
        toc = await fetch_nl_toc(client)

    target_entries = [
        e for e in toc if e.part in parts and e.kind not in ("preface", "bibliography")
    ]
    logger.info(
        f"Discovered {len(toc)} TOC entries; fetching {len(target_entries)} pages for parts {sorted(parts)}..."
    )
    pages_html = await fetch_pages_concurrent(target_entries)
    logger.info(f"Fetched {len(pages_html)} HTML pages cleanly.")

    # 1. Build Lessons (Parts 1 & 2)
    lessons: list[dict[str, Any]] = []
    for unit_num, meta in sorted(CHAPTER_METADATA.items()):
        if meta["part"] not in parts:
            continue
        source_sec = f"1.{unit_num}" if meta["part"] == 1 else f"2.{unit_num - 16}"
        lessons.append(
            {
                "id": meta["id"],
                "slug": meta["slug"],
                "title_nl": f"Les {unit_num}: {meta['nl']}",
                "title_surayt_lat": normalizer.normalize_latin(meta["lat"]),
                "title_surayt_serto": normalizer.normalize_serto(meta["serto"])[0],
                "location_theme": meta["location"],
                "cefr_level": meta["cefr"],
                "order_index": unit_num,
                "course_part": meta["part"],
                "source_section": source_sec,
                "description_nl": f"Šlomo Surayt Hoofdstuk {unit_num} ({meta['lat']}) — Woordenschat, Serto, Grammatica & Dialogen.",
            }
        )

    # 2. Extract Alphabet I & II
    alphabet_bundle = (
        extract_alphabet_bundle(pages_html, normalizer)
        if 1 in parts
        else {
            "alphabet_letters": [],
            "alphabet_vowels": [],
            "alphabet_exercises": [],
            "alphabet_notes": [],
        }
    )

    words_by_id: dict[str, dict[str, Any]] = {}
    sentences_by_id: dict[str, dict[str, Any]] = {}
    grammar_sections: list[dict[str, Any]] = list(alphabet_bundle["alphabet_notes"])
    culture_notes: list[dict[str, Any]] = []
    lesson_exercises: list[dict[str, Any]] = list(alphabet_bundle["alphabet_exercises"])
    reading_texts: list[dict[str, Any]] = []
    conjugations_by_lemma: dict[str, list[dict[str, str]]] = {}

    grammar_order = len(grammar_sections)

    # 3. Process every fetched TOC entry by kind
    for entry in target_entries:
        html = pages_html.get(entry.section)
        if not html:
            continue

        ch_num = entry.chapter_num
        ch_meta = CHAPTER_METADATA.get(ch_num) if ch_num else None
        lesson_id = ch_meta["id"] if ch_meta else None
        cefr = ch_meta["cefr"] if ch_meta else "A1"
        category = ch_meta["category"] if ch_meta else "alledaags"

        if entry.kind == "vocab" and ch_num and lesson_id:
            extracted_words = extract_vocab_page(
                html, ch_num, lesson_id, entry.section, cefr, category, normalizer
            )
            for w in extracted_words:
                words_by_id[w["id"]] = w

        elif entry.kind == "dialogue" and ch_num and lesson_id:
            extracted_sents = extract_dialogue_page(
                html, ch_num, lesson_id, entry.section, cefr, category, normalizer
            )
            for s in extracted_sents:
                sentences_by_id[s["id"]] = s

        elif entry.kind in ("grammar", "surcofo_grammar", "surcofo_verbs"):
            grammar_order += 1
            grammar_sections.append(
                extract_grammar_page(html, entry.section, entry.title, lesson_id, grammar_order)
            )
            if entry.kind == "surcofo_verbs" or entry.section in (
                "4.4",
                "4.5",
                "4.6",
                "4.7",
                "4.8",
                "4.9",
            ):
                _, verb_map = extract_surcofo_verbs(html, normalizer)
                conjugations_by_lemma.update(verb_map)

        elif entry.kind in ("culture", "numbers", "clock"):
            culture_notes.append(
                extract_culture_or_special_page(
                    html, entry.section, entry.title, lesson_id, entry.kind
                )
            )

        elif entry.kind == "exercise":
            lesson_exercises.extend(extract_exercise_page(html, entry.section, lesson_id))

        elif entry.kind == "reading_text" and ch_num:
            comm_html = pages_html.get(f"{entry.section}.1")
            ex_html = pages_html.get(f"{entry.section}.2")
            reading_texts.append(
                extract_reading_text(
                    html, comm_html, ex_html, ch_num, entry.section, entry.title, normalizer
                )
            )

        elif entry.kind in ("glossary_part1", "glossary_full"):
            # Extract glossary words not already in any chapter (lesson_id = None, searchable in dictionary)
            gloss_words = extract_vocab_page(
                html,
                99 if entry.kind == "glossary_full" else 98,
                None,
                entry.section,
                "B1",
                "woordenlijst",
                normalizer,
            )
            existing_lat_keys = {w["surayt_lat"].lower().strip() for w in words_by_id.values()}
            for gw in gloss_words:
                if gw["surayt_lat"].lower().strip() not in existing_lat_keys:
                    existing_lat_keys.add(gw["surayt_lat"].lower().strip())
                    words_by_id[gw["id"]] = gw

    # 4. Attach Surcofo verb conjugations to matching words in words_by_id
    attached_conj_words = 0
    for w in words_by_id.values():
        lat_low = w["surayt_lat"].lower().strip()
        first_token = lat_low.split(",")[0].strip().split()[0] if lat_low else ""
        matched_forms = conjugations_by_lemma.get(lat_low) or conjugations_by_lemma.get(first_token)
        if matched_forms:
            w["part_of_speech"] = "verb"
            w["conjugations"] = matched_forms
            attached_conj_words += 1

    # Also ensure standalone Surcofo paradigm verbs exist if not matched to a chapter word
    logger.info(
        f"Attached Surcofo conjugations to {attached_conj_words} words "
        f"(total extracted paradigms: {len(conjugations_by_lemma)})."
    )

    payload: dict[str, Any] = {
        "metadata": {
            "source": "https://textbook.surayt.com/nl/Online%20Course/",
            "schema_version": 2,
            "scraped_at_utc": datetime.now(UTC).isoformat(),
            "parts_scraped": sorted(parts),
        },
        "lessons": lessons,
        "words": list(words_by_id.values()),
        "sentences": list(sentences_by_id.values()),
        "alphabet_letters": alphabet_bundle["alphabet_letters"],
        "alphabet_vowels": alphabet_bundle["alphabet_vowels"],
        "grammar_sections": grammar_sections,
        "culture_notes": culture_notes,
        "reading_texts": reading_texts,
        "lesson_exercises": lesson_exercises,
    }

    # 5. Acoustic audio verification & smart primary/alt selection
    if verify_audio:
        all_urls = _collect_all_audio_urls(payload)
        logger.info(f"Verifying {len(all_urls)} unique candidate MP3 URLs with ffmpeg...")
        verifier = AudioVerifier(cache_dir=SCRAPER_DIR / "audio_cache")
        acoustic_map = await verifier.verify_urls(all_urls)
        audio_stats = _apply_verified_audio(payload, acoustic_map)
        payload["metadata"]["audio_audit"] = audio_stats
        logger.info(f"Audio audit summary: {audio_stats}")

    seed_out.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    logger.info(
        f"Wrote {seed_out} | lessons={len(payload['lessons'])} words={len(payload['words'])} "
        f"sentences={len(payload['sentences'])} letters={len(payload['alphabet_letters'])} "
        f"vowels={len(payload['alphabet_vowels'])} grammar={len(payload['grammar_sections'])} "
        f"culture={len(payload['culture_notes'])} readings={len(payload['reading_texts'])} "
        f"exercises={len(payload['lesson_exercises'])}"
    )
    return payload


def main() -> None:
    parser = argparse.ArgumentParser(description="Scrape all 5 Dutch parts of textbook.surayt.com")
    parser.add_argument(
        "--parts",
        default="1,2,3,4,5",
        help="Comma-separated list of course parts to scrape (default: 1,2,3,4,5)",
    )
    parser.add_argument("--no-audio-verify", action="store_true", help="Skip ffmpeg acoustic check")
    args = parser.parse_args()
    parts = {int(p.strip()) for p in args.parts.split(",") if p.strip().isdigit()}
    asyncio.run(run_full_scrape(parts=parts, verify_audio=not args.no_audio_verify))


if __name__ == "__main__":
    main()
