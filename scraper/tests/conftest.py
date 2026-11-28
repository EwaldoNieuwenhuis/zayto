import sqlite3
from pathlib import Path

import pytest

from processors.db_builder import SuraytDatabaseBuilder


@pytest.fixture
def sample_seed_data():
    return {
        "lessons": [
            {
                "id": "lesson_01",
                "slug": "les-1-alfabet",
                "title_nl": "Les 1: Alfabet",
                "title_surayt_lat": "Olafbiṯ",
                "title_surayt_serto": "ܐܳܠܰܦܒܺܝܬ݂",
                "location_theme": "Midyat",
                "cefr_level": "A1",
                "order_index": 1,
                "description_nl": "Introductie in het schrift",
            }
        ],
        "words": [
            {
                "id": "w_slomo",
                "lesson_id": "lesson_01",
                "surayt_lat": "šlomo",
                "surayt_serto": "ܫܠܳܡܐ",
                "root_radicals": "š-l-m",
                "part_of_speech": "noun",
                "gender": "m",
                "plural_lat": None,
                "plural_serto": None,
                "translation_nl": "vrede, hallo",
                "translation_en": "peace, hello",
                "translation_de": "Frieden, hallo",
                "audio_url": "https://example.com/slomo.mp3",
                "cefr_level": "A1",
                "category": "begroetingen",
            }
        ],
        "sentences": [
            {
                "id": "s_01",
                "lesson_id": "lesson_01",
                "surayt_lat": "šlomo calux",
                "surayt_serto": "ܫܠܳܡܐ ܥܰܠܽܘܟ݂",
                "translation_nl": "hallo",
                "translation_en": "hello",
                "translation_de": "hallo",
                "cefr_level": "A1",
                "category": "begroetingen",
                "audio_url": "https://example.com/s01.mp3",
                "word_tokens": ["šlomo", "calux"],
            }
        ],
        "verb_conjugations": [],
    }


@pytest.fixture
def isolated_db_path(tmp_path: Path) -> Path:
    return tmp_path / "test_surayt.db"


@pytest.fixture
def populated_test_db(isolated_db_path: Path, sample_seed_data):
    builder = SuraytDatabaseBuilder(db_path=isolated_db_path)
    builder.upsert_sqlite_database(sample_seed_data, content_version=1)
    conn = sqlite3.connect(str(isolated_db_path))
    yield conn, isolated_db_path, sample_seed_data
    conn.close()
