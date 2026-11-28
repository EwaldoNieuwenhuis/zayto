import hashlib
import logging
import re
import sys
from pathlib import Path
from typing import Any
from urllib.parse import urljoin

from bs4 import BeautifulSoup
from playwright.async_api import Page, async_playwright

SCRAPER_DIR = Path(__file__).resolve().parent.parent
if str(SCRAPER_DIR) not in sys.path:
    sys.path.insert(0, str(SCRAPER_DIR))

from processors.unicode_normalizer import SuraytUnicodeNormalizer  # noqa: E402

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger(__name__)

# Official 16 chapters of Šlomo Surayt Level A and their cultural Tur Abdin themes
SLOMO_SURAYT_UNITS = [
    {
        "unit": 1,
        "slug": "olafbeth-1",
        "lat": "Olafbeṯ I",
        "serto": "ܐܳܠܰܦܒܶܝܬ̣ ܐ",
        "nl": "Alfabet I",
        "vocab_sec": "1.6",
        "dial_sec": "1.1",
        "location": "Mor Gabriel",
        "category": "cultuur",
        "cefr": "A1",
    },
    {
        "unit": 2,
        "slug": "olafbeth-2",
        "lat": "Olafbeṯ II",
        "serto": "ܐܳܠܰܦܒܶܝܬ̣ ܒ",
        "nl": "Fonetisch Systeem & Klinkers",
        "vocab_sec": "2.6",
        "dial_sec": "2.1",
        "location": "Mor Gabriel",
        "category": "cultuur",
        "cefr": "A1",
    },
    {
        "unit": 3,
        "slug": "slomo",
        "lat": "Šlomo",
        "serto": "ܫܠܳܡܐ",
        "nl": "Hallo & Begroetingen",
        "vocab_sec": "3.6",
        "dial_sec": "3.1",
        "location": "Midyat (Mëḏyaḏ)",
        "category": "begroetingen",
        "cefr": "A1",
    },
    {
        "unit": 4,
        "slug": "iqartho",
        "lat": "Iqarṯo",
        "serto": "ܐܝܩܰܪܬ݂ܐ",
        "nl": "Familie",
        "vocab_sec": "4.5",
        "dial_sec": "4.1",
        "location": "Midyat (Mëḏyaḏ)",
        "category": "familie",
        "cefr": "A1",
    },
    {
        "unit": 5,
        "slug": "madrasto",
        "lat": "Madrašto",
        "serto": "ܡܰܕܪܰܫܬܐ",
        "nl": "School",
        "vocab_sec": "5.6",
        "dial_sec": "5.1",
        "location": "Mor Gabriel",
        "category": "cultuur",
        "cefr": "A1",
    },
    {
        "unit": 6,
        "slug": "bayto",
        "lat": "Bayto",
        "serto": "ܒܰܝܬܐ",
        "nl": "Het Huis",
        "vocab_sec": "6.5",
        "dial_sec": "6.1",
        "location": "Mardin (Marde)",
        "category": "familie",
        "cefr": "A1",
    },
    {
        "unit": 7,
        "slug": "suqo",
        "lat": "Šuqo",
        "serto": "ܫܘܩܐ",
        "nl": "Boodschappen & Markt",
        "vocab_sec": "7.5",
        "dial_sec": "7.1",
        "location": "Midyat (Mëḏyaḏ)",
        "category": "alledaags",
        "cefr": "A1",
    },
    {
        "unit": 8,
        "slug": "zabno",
        "lat": "Zabno",
        "serto": "ܙܰܒܢܐ",
        "nl": "Tijd & De Klok",
        "vocab_sec": "8.7",
        "dial_sec": "8.1",
        "location": "Ḥaḥ (Anıtlı)",
        "category": "alledaags",
        "cefr": "A1",
    },
    {
        "unit": 9,
        "slug": "surgodo",
        "lat": "Surgodo",
        "serto": "ܣܘܪܓܳܕ݂ܐ",
        "nl": "Kalender & Seizoenen",
        "vocab_sec": "9.5",
        "dial_sec": "9.1",
        "location": "Tur Abdin",
        "category": "alledaags",
        "cefr": "A2",
    },
    {
        "unit": 10,
        "slug": "muklo",
        "lat": "Muklo",
        "serto": "ܡܘܟܠܐ",
        "nl": "Voedsel & Gastvrijheid",
        "vocab_sec": "10.5",
        "dial_sec": "10.1",
        "location": "Azax (İdil)",
        "category": "alledaags",
        "cefr": "A2",
    },
    {
        "unit": 11,
        "slug": "jule-w-gawne",
        "lat": "Jule w Gawne",
        "serto": "ܔܘܠܶܐ ܘ ܓܰܘܢܶܐ",
        "nl": "Kleding en Kleuren",
        "vocab_sec": "11.5",
        "dial_sec": "11.1",
        "location": "Mardin (Marde)",
        "category": "alledaags",
        "cefr": "A2",
    },
    {
        "unit": 12,
        "slug": "mazracto",
        "lat": "Mazracto",
        "serto": "ܡܰܙܪܰܥܬܐ",
        "nl": "Boerderij & Dorpsleven",
        "vocab_sec": "12.5",
        "dial_sec": "12.1",
        "location": "Kfarze",
        "category": "cultuur",
        "cefr": "A2",
    },
    {
        "unit": 13,
        "slug": "cedo-zcuro",
        "lat": "ʻEḏo zʻuro",
        "serto": "ܥܶܕ݂ܐ ܙܥܘܪܐ",
        "nl": "Kerstmis & Feestdagen",
        "vocab_sec": "13.6",
        "dial_sec": "13.1",
        "location": "Qamišlo / Diaspora",
        "category": "kerkelijk",
        "cefr": "A2",
    },
    {
        "unit": 14,
        "slug": "su-taxtor",
        "lat": "Su taxtor",
        "serto": "ܣܘ ܬܰܟ݂ܬܳܪ",
        "nl": "Bij de Dokter & Lichaam",
        "vocab_sec": "14.6",
        "dial_sec": "14.1",
        "location": "Midyat (Mëḏyaḏ)",
        "category": "alledaags",
        "cefr": "A2",
    },
    {
        "unit": 15,
        "slug": "spor",
        "lat": "Spor",
        "serto": "ܣܦ݁ܳܪ",
        "nl": "Sport & Vrije Tijd",
        "vocab_sec": "15.6",
        "dial_sec": "15.1",
        "location": "Diaspora",
        "category": "alledaags",
        "cefr": "A2",
    },
    {
        "unit": 16,
        "slug": "tlobo-w-gworo",
        "lat": "Ṭlobo w Gworo",
        "serto": "ܛܠܳܒܐ ܘܓܘܳܪܐ",
        "nl": "Liefde en Huwelijk",
        "vocab_sec": "16.6",
        "dial_sec": "16.1",
        "location": "Mor Gabriel",
        "category": "cultuur",
        "cefr": "B1",
    },
]

SYRIAC_CHAR_REGEX = re.compile(r"[\u0700-\u074F]")
FILES_MP3_REGEX = re.compile(r"(?:^|/)files/(\d+\.mp3)", re.IGNORECASE)


class SlomoSuraytScraper:
    """
    Playwright-powered scraper for https://textbook.surayt.com.
    Extracts all 16 chapters, 'Luḥo d mele' word lists (NL/EN/DE),
    paired Serto+Latin+NL dialogues, and verified MP3 audio URLs.
    """

    def __init__(self, base_url: str = "https://textbook.surayt.com"):
        self.base_url = base_url.rstrip("/")
        self.normalizer = SuraytUnicodeNormalizer()

    @staticmethod
    def make_word_id(unit_num: int, surayt_lat: str) -> str:
        clean_slug = re.sub(r"[^a-z0-9]", "", surayt_lat.lower())[:12]
        short_hash = hashlib.md5(
            surayt_lat.strip().lower().encode("utf-8"), usedforsecurity=False
        ).hexdigest()[:6]
        return f"w_u{unit_num:02d}_{clean_slug}_{short_hash}"

    @staticmethod
    def make_sentence_id(unit_num: int, surayt_lat: str) -> str:
        short_hash = hashlib.md5(
            surayt_lat.strip().lower().encode("utf-8"), usedforsecurity=False
        ).hexdigest()[:10]
        return f"s_u{unit_num:02d}_{short_hash}"

    def normalize_audio_url(self, raw_src: str | None) -> str | None:
        """Normalizes relative paths (../files/123.mp3, ../../files/123.mp3) to a canonical MP3 URL."""
        if not raw_src:
            return None
        raw = str(raw_src).strip()
        m = FILES_MP3_REGEX.search(raw)
        if m:
            return f"{self.base_url}/files/{m.group(1)}"
        if raw.startswith("http://") or raw.startswith("https://"):
            return raw
        if ".mp3" in raw.lower():
            return urljoin(self.base_url + "/", raw.lstrip("./"))
        return None

    async def scrape_full_course(
        self, max_units: int | None = None
    ) -> dict[str, list[dict[str, Any]]]:
        """
        Crawls the full textbook.surayt.com table of contents with Playwright,
        extracts word lists (NL/EN/DE) and dialogues (Serto + Latin + NL + audio),
        and fills missing audio via cross-lesson matching.
        """
        lessons: list[dict[str, Any]] = []
        words_by_id: dict[str, dict[str, Any]] = {}
        sentences_by_id: dict[str, dict[str, Any]] = {}

        units_to_scrape = SLOMO_SURAYT_UNITS[:max_units] if max_units else SLOMO_SURAYT_UNITS

        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            context = await browser.new_context(
                viewport={"width": 1280, "height": 900},
                user_agent="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
            )
            page = await context.new_page()

            # Step 1: Discover exact section URLs from the Table of Contents for NL, EN, and DE
            toc_nl = await self._discover_section_urls(page, "nl")
            toc_en = await self._discover_section_urls(page, "en")
            toc_de = await self._discover_section_urls(page, "de")

            for unit_meta in units_to_scrape:
                unit_num = unit_meta["unit"]
                lesson_id = f"lesson_{unit_num:02d}_{unit_meta['slug']}"

                lessons.append(
                    {
                        "id": lesson_id,
                        "slug": unit_meta["slug"],
                        "title_nl": f"Les {unit_num}: {unit_meta['nl']}",
                        "title_surayt_lat": self.normalizer.normalize_latin(unit_meta["lat"]),
                        "title_surayt_serto": self.normalizer.normalize_serto(unit_meta["serto"])[
                            0
                        ],
                        "location_theme": unit_meta["location"],
                        "cefr_level": unit_meta["cefr"],
                        "order_index": unit_num,
                        "description_nl": f"Šlomo Surayt Hoofdstuk {unit_num} ({unit_meta['lat']}) — Woordenschat, Serto & Dialogen.",
                    }
                )

                # Step 2: Scrape the vocabulary page ('Luḥo d mele') for this chapter
                vocab_sec = unit_meta["vocab_sec"]
                nl_vocab_url = toc_nl.get(vocab_sec) or f"{self.base_url}/nl/Level%20A/{vocab_sec}"
                en_vocab_url = toc_en.get(vocab_sec) or f"{self.base_url}/en/Level%20A/{vocab_sec}"
                de_vocab_url = toc_de.get(vocab_sec) or f"{self.base_url}/de/Level%20A/{vocab_sec}"

                logger.info(f"Scraping Lesson {unit_num} vocabulary ({vocab_sec}): {nl_vocab_url}")
                nl_rows = await self._scrape_luho_d_mele_page(page, nl_vocab_url)
                en_rows = await self._scrape_luho_d_mele_page(page, en_vocab_url)
                de_rows = await self._scrape_luho_d_mele_page(page, de_vocab_url)

                en_map = {r["surayt_lat"].lower(): r["translation"] for r in en_rows}
                de_map = {r["surayt_lat"].lower(): r["translation"] for r in de_rows}
                en_audio_map = {
                    r["surayt_lat"].lower(): r["audio_url"] for r in en_rows if r.get("audio_url")
                }
                de_audio_map = {
                    r["surayt_lat"].lower(): r["audio_url"] for r in de_rows if r.get("audio_url")
                }

                for row in nl_rows:
                    lat_key = row["surayt_lat"].lower()
                    word_id = self.make_word_id(unit_num, row["surayt_lat"])
                    audio_url = (
                        row.get("audio_url")
                        or en_audio_map.get(lat_key)
                        or de_audio_map.get(lat_key)
                    )
                    words_by_id[word_id] = {
                        "id": word_id,
                        "lesson_id": lesson_id,
                        "surayt_lat": row["surayt_lat"],
                        "surayt_serto": row["surayt_serto"],
                        "surayt_serto_unvocalized": row["surayt_serto_unvocalized"],
                        "root_radicals": row.get("root_radicals"),
                        "part_of_speech": row.get("part_of_speech", "noun"),
                        "gender": row.get("gender"),
                        "plural_lat": row.get("plural_lat"),
                        "plural_serto": row.get("plural_serto"),
                        "translations": {
                            "nl": row["translation"],
                            "en": en_map.get(lat_key, ""),
                            "de": de_map.get(lat_key, ""),
                        },
                        "conjugations": [],
                        "audio_url": audio_url,
                        "audio_local": f"audio/words/{word_id}.mp3" if audio_url else None,
                        "cefr_level": unit_meta["cefr"],
                        "category": unit_meta["category"],
                    }

                # Step 3: Scrape the dialogue page (e.g., 3.1, 4.1) for this chapter
                dial_sec = unit_meta["dial_sec"]
                nl_dial_url = toc_nl.get(dial_sec) or f"{self.base_url}/nl/Level%20A/{dial_sec}"
                logger.info(f"Scraping Lesson {unit_num} dialogue ({dial_sec}): {nl_dial_url}")
                dialogue_sents = await self._scrape_dialogue_page(
                    page, nl_dial_url, unit_num, lesson_id, unit_meta["cefr"], unit_meta["category"]
                )
                for sent in dialogue_sents:
                    sentences_by_id[sent["id"]] = sent

            await browser.close()

        # Step 4: Cross-lesson audio matcher — fill any missing word audio from other lessons
        words_list = list(words_by_id.values())
        self._cross_match_missing_audio(words_list)

        return {
            "lessons": lessons,
            "words": words_list,
            "sentences": list(sentences_by_id.values()),
        }

    def _cross_match_missing_audio(self, words: list[dict[str, Any]]) -> None:
        lat_index: dict[str, str] = {}
        serto_index: dict[str, str] = {}
        for w in words:
            if w.get("audio_url"):
                lat_index.setdefault(w["surayt_lat"].lower().strip(), w["audio_url"])
                if w.get("surayt_serto_unvocalized"):
                    serto_index.setdefault(w["surayt_serto_unvocalized"].strip(), w["audio_url"])

        filled = 0
        for w in words:
            if not w.get("audio_url"):
                matched = lat_index.get(w["surayt_lat"].lower().strip()) or serto_index.get(
                    (w.get("surayt_serto_unvocalized") or "").strip()
                )
                if matched:
                    w["audio_url"] = matched
                    w["audio_local"] = f"audio/words/{w['id']}.mp3"
                    filled += 1
        if filled:
            logger.info(f"Cross-lesson audio matcher filled {filled} missing word audio URLs.")

    async def _discover_section_urls(self, page: Page, lang: str) -> dict[str, str]:
        """Reads the full sidebar TOC at /<lang>/Level%20A/0 using Playwright."""
        section_map: dict[str, str] = {}
        toc_url = f"{self.base_url}/{lang}/Level%20A/0"
        try:
            await page.goto(toc_url, wait_until="networkidle", timeout=30000)
            html = await page.content()
            soup = BeautifulSoup(html, "lxml")

            for a_tag in soup.find_all("a", href=True):
                href = a_tag["href"]
                text = a_tag.get_text(" ", strip=True)
                match = re.search(r"/Level%20A/(\d+(?:\.\d+)?)", href) or re.search(
                    r"^(\d+\.\d+)\b", text
                )
                if match:
                    sec_num = match.group(1)
                    section_map[sec_num] = urljoin(self.base_url, href)
        except Exception as exc:
            logger.warning(
                f"Failed to fetch TOC for language '{lang}' ({exc}), using fallback URLs."
            )
        return section_map

    async def _scrape_luho_d_mele_page(self, page: Page, url: str) -> list[dict[str, Any]]:
        """
        Scrapes a 'Luḥo d mele' vocabulary table on textbook.surayt.com via Playwright DOM evaluation.
        """
        extracted: list[dict[str, Any]] = []
        try:
            await page.goto(url, wait_until="networkidle", timeout=30000)
            raw_rows = await page.evaluate("""() => {
                const out = [];
                for (const tr of document.querySelectorAll('table tr')) {
                    const cells = Array.from(tr.querySelectorAll('td, th'));
                    if (cells.length < 3) continue;
                    const audios = Array.from(
                        tr.querySelectorAll('audio source[src], audio[src], a[href*=".mp3"], [data-audio]')
                    ).map(el => el.getAttribute('src') || el.getAttribute('href') || el.getAttribute('data-audio')).filter(Boolean);
                    out.push({
                        left: cells[0].innerText.trim(),
                        mid: cells[1].innerText.trim(),
                        right: cells[2].innerText.trim(),
                        audios,
                    });
                }
                return out;
            }""")

            for row in raw_rows:
                raw_left = row["left"]
                raw_mid = row["mid"]
                raw_right = row["right"]

                if not SYRIAC_CHAR_REGEX.search(raw_right):
                    continue

                lemma_lat, plural_lat = self._split_lemma_and_plural(raw_left)
                serto_main, plural_serto = self._split_serto_and_plural(raw_right)

                surayt_lat = self.normalizer.normalize_latin(lemma_lat)
                serto_voc, serto_unvoc = self.normalizer.normalize_serto(serto_main)
                audio_url = next(
                    (
                        self.normalize_audio_url(a)
                        for a in row["audios"]
                        if self.normalize_audio_url(a)
                    ),
                    None,
                )

                if surayt_lat and serto_voc:
                    extracted.append(
                        {
                            "surayt_lat": surayt_lat,
                            "plural_lat": self.normalizer.normalize_latin(plural_lat)
                            if plural_lat
                            else None,
                            "surayt_serto": serto_voc,
                            "surayt_serto_unvocalized": serto_unvoc,
                            "plural_serto": self.normalizer.normalize_serto(plural_serto)[0]
                            if plural_serto
                            else None,
                            "translation": raw_mid,
                            "audio_url": audio_url,
                        }
                    )
        except Exception as exc:
            logger.warning(f"Failed to parse vocab page {url}: {exc}")

        return extracted

    async def _scrape_dialogue_page(
        self,
        page: Page,
        url: str,
        unit_num: int,
        lesson_id: str,
        cefr: str,
        category: str,
    ) -> list[dict[str, Any]]:
        """
        Scrapes dialogue tables on textbook.surayt.com (both paired Serto + Latin/NL tables
        and direct 2/3-column tables) including verified MP3 audio URLs.
        """
        sentences: list[dict[str, Any]] = []
        try:
            await page.goto(url, wait_until="networkidle", timeout=30000)
            tables = await page.evaluate("""() => {
                return Array.from(document.querySelectorAll('table')).map(tbl => {
                    return Array.from(tbl.querySelectorAll('tr')).map(tr => {
                        const cells = Array.from(tr.querySelectorAll('td')).map(td => ({
                            txt: td.innerText.trim(),
                            audios: Array.from(
                                td.querySelectorAll('audio source[src], audio[src], a[href*=".mp3"], [data-audio]')
                            ).map(el => el.getAttribute('src') || el.getAttribute('href') || el.getAttribute('data-audio')).filter(Boolean),
                        }));
                        return cells;
                    }).filter(r => r.length > 0);
                }).filter(t => t.length > 0);
            }""")

            idx = 0
            while idx < len(tables):
                tbl = tables[idx]
                # Pattern 1: Serto table (1 column of Syriac script) followed by matching Latin+NL table
                is_serto_tbl = (
                    len(tbl) >= 1
                    and all(len(r) == 1 for r in tbl)
                    and any(SYRIAC_CHAR_REGEX.search(r[0]["txt"]) for r in tbl)
                )
                if is_serto_tbl and idx + 1 < len(tables):
                    next_tbl = tables[idx + 1]
                    if len(next_tbl) == len(tbl) and any(
                        len(r) >= 1 and not SYRIAC_CHAR_REGEX.search(r[0]["txt"]) for r in next_tbl
                    ):
                        for s_row, l_row in zip(tbl, next_tbl, strict=True):
                            serto_raw = s_row[0]["txt"]
                            lat_raw = l_row[0]["txt"]
                            nl_raw = l_row[1]["txt"] if len(l_row) >= 2 else ""
                            raw_audios = l_row[0]["audios"] + s_row[0]["audios"]
                            audio_url = next(
                                (
                                    self.normalize_audio_url(a)
                                    for a in raw_audios
                                    if self.normalize_audio_url(a)
                                ),
                                None,
                            )
                            if lat_raw and SYRIAC_CHAR_REGEX.search(serto_raw):
                                sentences.append(
                                    self._build_sentence_dict(
                                        unit_num,
                                        lesson_id,
                                        lat_raw,
                                        serto_raw,
                                        nl_raw,
                                        cefr,
                                        category,
                                        audio_url,
                                    )
                                )
                        idx += 2
                        continue

                # Pattern 2: Direct 2- or 3-column table (Latin on left, Serto on right)
                for row in tbl:
                    if len(row) >= 2:
                        left_text = row[0]["txt"]
                        right_text = row[-1]["txt"]
                        mid_text = row[1]["txt"] if len(row) >= 3 else ""
                        if (
                            left_text
                            and not SYRIAC_CHAR_REGEX.search(left_text)
                            and SYRIAC_CHAR_REGEX.search(right_text)
                        ):
                            raw_audios = [a for cell in row for a in cell["audios"]]
                            audio_url = next(
                                (
                                    self.normalize_audio_url(a)
                                    for a in raw_audios
                                    if self.normalize_audio_url(a)
                                ),
                                None,
                            )
                            sentences.append(
                                self._build_sentence_dict(
                                    unit_num,
                                    lesson_id,
                                    left_text,
                                    right_text,
                                    mid_text,
                                    cefr,
                                    category,
                                    audio_url,
                                )
                            )
                idx += 1

        except Exception as exc:
            logger.warning(f"Failed to parse dialogue page {url}: {exc}")

        return sentences

    def _build_sentence_dict(
        self,
        unit_num: int,
        lesson_id: str,
        lat_raw: str,
        serto_raw: str,
        nl_raw: str,
        cefr: str,
        category: str,
        audio_url: str | None,
    ) -> dict[str, Any]:
        surayt_lat = self.normalizer.normalize_latin(lat_raw)
        serto_voc, serto_unvoc = self.normalizer.normalize_serto(serto_raw)
        sent_id = self.make_sentence_id(unit_num, surayt_lat)
        tokens = [
            self.normalizer.normalize_latin(t)
            for t in re.split(r"[\s,.?!:;]+", surayt_lat)
            if t.strip()
        ]
        return {
            "id": sent_id,
            "lesson_id": lesson_id,
            "surayt_lat": surayt_lat,
            "surayt_serto": serto_voc,
            "surayt_serto_unvocalized": serto_unvoc,
            "translations": {"nl": nl_raw.strip(), "en": "", "de": ""},
            "cefr_level": cefr,
            "category": category,
            "audio_url": audio_url,
            "audio_local": f"audio/sentences/{sent_id}.mp3" if audio_url else None,
            "word_tokens": tokens,
        }

    @staticmethod
    def _split_lemma_and_plural(raw_lat: str) -> tuple[str, str | None]:
        parts = re.split(r",\s*(?:pl\.|Pl\.)\s*", raw_lat, maxsplit=1)
        lemma = re.sub(r"\(L\.\d+\)", "", parts[0]).strip()
        plural = re.sub(r"\(L\.\d+\)", "", parts[1]).strip() if len(parts) > 1 else None
        return lemma, plural

    @staticmethod
    def _split_serto_and_plural(raw_serto: str) -> tuple[str, str | None]:
        parts = [p.strip() for p in re.split(r"[,،/]", raw_serto) if p.strip()]
        if not parts:
            return raw_serto, None
        return parts[0], (parts[1] if len(parts) > 1 else None)
