import pytest

from processors.db_builder import SuraytDatabaseBuilder


@pytest.mark.integration
def test_upsert_populates_tables_and_search_index(populated_test_db):
    conn, _, _ = populated_test_db
    cur = conn.cursor()

    assert cur.execute("SELECT COUNT(*) FROM lessons").fetchone()[0] == 1
    assert cur.execute("SELECT COUNT(*) FROM words").fetchone()[0] == 1
    assert cur.execute("SELECT COUNT(*) FROM sentences").fetchone()[0] == 1

    row = cur.execute(
        "SELECT surayt_lat FROM words WHERE surayt_lat_search LIKE ?",
        ("%slomo%",),
    ).fetchone()
    assert row is not None
    assert row[0] == "šlomo"


@pytest.mark.integration
def test_upsert_preserves_user_srs_progress_in_isolated_db(populated_test_db):
    conn, db_path, seed_data = populated_test_db
    cur = conn.cursor()

    cur.execute(
        """
        UPDATE srs_cards
        SET status = 'mastered', repetitions = 12, interval_days = 45, easiness_factor = 2.8
        WHERE item_id = 'w_slomo'
        """
    )
    conn.commit()

    # Run a second UPSERT against the isolated test DB (never touches production DB)
    builder = SuraytDatabaseBuilder(db_path=db_path)
    builder.upsert_sqlite_database(seed_data, content_version=2)

    after = cur.execute(
        "SELECT status, repetitions, interval_days FROM srs_cards WHERE item_id = 'w_slomo'"
    ).fetchone()
    assert after == ("mastered", 12, 45)


@pytest.mark.integration
def test_every_lesson_has_at_least_one_word(populated_test_db):
    conn, _, _ = populated_test_db
    cur = conn.cursor()

    empty_lessons = cur.execute(
        """
        SELECT l.id
        FROM lessons l
        LEFT JOIN words w ON w.lesson_id = l.id
        GROUP BY l.id
        HAVING COUNT(w.id) = 0
        """
    ).fetchall()
    assert empty_lessons == []


@pytest.mark.integration
def test_upsert_populates_schema_v2_tables_and_sets_user_version(
    isolated_db_path, sample_seed_data
):
    v2_seed = {
        **sample_seed_data,
        "alphabet_letters": [
            {
                "id": "alpha_01_a",
                "order_syriac": 1,
                "order_latin": 1,
                "name_lat": "Olaf",
                "latin_char": "a",
                "latin_upper": "A",
                "phonetic_value": "a",
                "serto_isolated": "ܐ",
                "serto_initial": "ܐ",
                "serto_medial": "",
                "serto_final": "ـܐ",
                "joining_type": "right_only",
                "example_initial_serto": "ܐܰܒܐ",
                "example_medial_serto": "",
                "example_final_serto": "ܒܰܒܐ",
                "is_begadkefat": False,
                "begadkefat_examples": [],
                "pronunciation_note_nl": "Eerste letter.",
                "examples": [],
                "audio_url": "https://textbook.surayt.com/files/14209.mp3",
                "audio_alt_url": None,
                "audio_verified": 1,
            }
        ],
        "alphabet_vowels": [
            {
                "id": "vowel_classic_01",
                "order_index": 1,
                "system": "classical",
                "name_lat": "Pṯoḥo",
                "latin_value": "a",
                "symbol_serto": "ܰ",
                "position": "above",
                "is_short": False,
                "explanation_nl": "Klassieke a-klinker.",
                "examples": [],
                "audio_url": None,
                "audio_verified": 0,
            }
        ],
        "grammar_sections": [
            {
                "id": "gram_1_1_1",
                "lesson_id": "lesson_01",
                "source_section": "1.1.1",
                "order_index": 1,
                "title_nl": "Een taal, twee alfabetten",
                "title_surayt_lat": "Olafbeṯ",
                "title_surayt_serto": "ܐܳܠܰܦܒܶܝܬ݂",
                "summary_nl": "Introductie.",
                "blocks": {"paragraphs": ["Introductie."], "tables": []},
            }
        ],
        "culture_notes": [
            {
                "id": "cult_1_8_4",
                "lesson_id": "lesson_01",
                "source_section": "1.8.4",
                "title_nl": "Getallen",
                "body_nl": "Tellen in het Surayt.",
                "items": [{"surayt_lat": "ḥa", "translation_nl": "een"}],
            }
        ],
        "reading_texts": [
            {
                "id": "read_3_1",
                "order_index": 1,
                "source_section": "3.1",
                "title_surayt_lat": "Šarbo",
                "title_surayt_serto": "ܫܰܪܒܐ",
                "title_nl": "Verhaal 1",
                "paragraphs": [{"text": "Šlomo."}],
                "commentary_nl": "Toelichting.",
                "exercises": [],
            }
        ],
        "lesson_exercises": [
            {
                "id": "ex_1_1_5_01",
                "lesson_id": "lesson_01",
                "source_section": "1.1.5",
                "exercise_number": 1,
                "instruction_nl": "Lees de letters hardop.",
                "items": [{"cells": ["Olaf", "ܐ"], "audio_candidates": []}],
            }
        ],
    }

    builder = SuraytDatabaseBuilder(db_path=isolated_db_path)
    builder.upsert_sqlite_database(v2_seed, content_version=3)

    import sqlite3

    conn = sqlite3.connect(str(isolated_db_path))
    try:
        cur = conn.cursor()
        assert cur.execute("PRAGMA user_version").fetchone()[0] == 2
        assert (
            cur.execute("SELECT value FROM app_meta WHERE key = 'content_version'").fetchone()[0]
            == "3"
        )
        assert cur.execute("SELECT COUNT(*) FROM alphabet_letters").fetchone()[0] == 1
        assert cur.execute("SELECT COUNT(*) FROM alphabet_vowels").fetchone()[0] == 1
        assert cur.execute("SELECT COUNT(*) FROM grammar_sections").fetchone()[0] == 1
        assert cur.execute("SELECT COUNT(*) FROM culture_notes").fetchone()[0] == 1
        assert cur.execute("SELECT COUNT(*) FROM reading_texts").fetchone()[0] == 1
        assert cur.execute("SELECT COUNT(*) FROM lesson_exercises").fetchone()[0] == 1
    finally:
        conn.close()


@pytest.mark.integration
def test_upsert_deduplicates_canonical_lemmas_into_lesson_words_and_filters_single_word_sentences(
    isolated_db_path, sample_seed_data
):
    import sqlite3

    dedup_seed = {
        **sample_seed_data,
        "lessons": [
            *sample_seed_data["lessons"],
            {
                "id": "lesson_02",
                "slug": "tweede-les",
                "title_nl": "Les 2: Tweede",
                "title_surayt_lat": "Tarte",
                "title_surayt_serto": "ܬܰܪܬܶܐ",
                "location_theme": "Midyat",
                "cefr_level": "A1",
                "order_index": 2,
                "course_part": 1,
                "source_section": "1.2",
                "description_nl": "Tweede les",
            },
        ],
        "words": [
            *sample_seed_data["words"],
            {
                **sample_seed_data["words"][0],
                "id": "w_slomo_dup_l2",
                "lesson_id": "lesson_02",
                "translations": {"nl": "hallo, vrede", "en": "hello", "de": "hallo"},
            },
        ],
        "sentences": [
            *sample_seed_data["sentences"],
            {
                "id": "s_single_word_stub",
                "lesson_id": "lesson_01",
                "surayt_lat": "Šlomo",
                "surayt_serto": "ܫܠܳܡܳܐ",
                "translations": {"nl": "Hallo", "en": "", "de": ""},
                "cefr_level": "A1",
                "category": "titel",
                "word_tokens": [],
            },
        ],
    }

    builder = SuraytDatabaseBuilder(db_path=isolated_db_path)
    builder.upsert_sqlite_database(dedup_seed, content_version=6, clean_rebuild=True)

    conn = sqlite3.connect(str(isolated_db_path))
    try:
        cur = conn.cursor()
        assert cur.execute("SELECT COUNT(*) FROM words").fetchone()[0] == 1
        assert cur.execute("SELECT COUNT(*) FROM lesson_words").fetchone()[0] == 2
        canonical_row = cur.execute(
            "SELECT id, translation_nl FROM words WHERE id = 'w_slomo'"
        ).fetchone()
        assert canonical_row is not None
        assert canonical_row[1] == "hallo, vrede"
        # Single-word stub sentence must be excluded
        assert (
            cur.execute(
                "SELECT COUNT(*) FROM sentences WHERE id = 's_single_word_stub'"
            ).fetchone()[0]
            == 0
        )
    finally:
        conn.close()
