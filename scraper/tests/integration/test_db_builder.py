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
