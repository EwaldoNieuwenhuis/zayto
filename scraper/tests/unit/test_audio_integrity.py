import pytest
from bs4 import BeautifulSoup

from processors.audio_verifier import pick_best_audible_pair
from processors.unicode_normalizer import SuraytUnicodeNormalizer
from scrapers.dom_helpers import extract_audio_bindings
from scrapers.extractors.alphabet_extractor import extract_alphabet_bundle
from scrapers.extractors.course_extractors import extract_dialogue_page, extract_vocab_page
from scrapers.full_course_scraper import _apply_verified_audio


@pytest.mark.unit
def test_extract_audio_bindings_merges_split_anchors_and_drops_punctuation():
    # Split anchors pointing to the same MP3 ('fri' + 'š' + 'i' -> 16400.mp3)
    td_split = BeautifulSoup(
        '<td><a href="../files/16400.mp3">fri</a>'
        '<a href="../files/16400.mp3">š</a>'
        '<a href="../files/16400.mp3">i</a></td>',
        "lxml",
    ).find("td")
    assert extract_audio_bindings(td_split) == [
        {"text": "friši", "url": "https://textbook.surayt.com/files/16400.mp3"}
    ]

    # Stray punctuation link ('؟' -> 16260.mp3) next to real sentence link
    td_punct = BeautifulSoup(
        '<td><a href="../files/16260.mp3">؟</a> <a href="../files/16259.mp3">ܡܰܢ ܡܰܩܝܰܡ</a></td>',
        "lxml",
    ).find("td")
    assert extract_audio_bindings(td_punct) == [
        {"text": "ܡܰܢ ܡܰܩܝܰܡ", "url": "https://textbook.surayt.com/files/16259.mp3"}
    ]


@pytest.mark.unit
def test_vocab_extractor_picks_only_singular_lemma_audio_not_longer_plural():
    normalizer = SuraytUnicodeNormalizer()
    html = """
    <html><body><main>
      <table>
        <tr>
          <td>
            <a href="../files/17857.mp3">aḏno</a> (v.), (mv.)
            <a href="../files/17858.mp3">aḏne</a>,
            <a href="../files/17859.mp3">aḏnoṯe</a>
          </td>
          <td>oor</td>
          <td>
            <a href="../files/18120.mp3">ܐܰܕ݂ܢܐ</a> (ܐܰܬ݂)؛
            <a href="../files/18121.mp3">ܐܰܕ݂ܢܶܐ</a>،
            <a href="../files/17862.mp3">ܐܰܕ݂ܢܳܬ݂ܶܐ</a>
          </td>
        </tr>
      </table>
    </main></body></html>
    """
    words = extract_vocab_page(html, 7, "lesson_07_suqo", "1.7.5", "A1", "alledaags", normalizer)
    assert len(words) == 1
    w = words[0]
    assert w["surayt_lat"] == "aḏno"
    # Must contain ONLY the primary singular bindings (17857 & 18120), NEVER plurals!
    assert w["audio_candidates"] == [
        "https://textbook.surayt.com/files/17857.mp3",
        "https://textbook.surayt.com/files/18120.mp3",
    ]

    # Even if the second candidate is longer/louder, DOM order wins when both are AUDIBLE
    acoustic = {
        "https://textbook.surayt.com/files/17857.mp3": {
            "status": "AUDIBLE",
            "max_volume_db": -12.0,
            "speech_sec": 0.7,
        },
        "https://textbook.surayt.com/files/18120.mp3": {
            "status": "AUDIBLE",
            "max_volume_db": -2.0,
            "speech_sec": 1.8,
        },
    }
    primary, alt, status = pick_best_audible_pair(w["audio_candidates"], acoustic)
    assert status == "AUDIBLE"
    assert primary == "https://textbook.surayt.com/files/17857.mp3"
    assert alt == "https://textbook.surayt.com/files/18120.mp3"


@pytest.mark.unit
def test_extended_alphabet_letter_never_attaches_example_word_audio():
    normalizer = SuraytUnicodeNormalizer()
    pages_html = {
        "1.1.2": """
        <html><body><main>
          <table>
            <tr><th>Naam</th><th>Klank</th><th>Letter</th></tr>
            <tr><td><a href="../files/14187.mp3">Beṯ</a></td><td>b</td><td>ܒ</td></tr>
          </table>
        </main></body></html>
        """,
        "1.1.3": """
        <html><body><main>
          <table>
            <tr><th>Syrisch</th><th></th><th>Latijn</th></tr>
            <tr><td>B b</td><td>ܒ</td><td></td><td>B b</td><td>ܒ</td></tr>
            <tr><td>V v</td><td>ܒ݂</td><td></td><td>V v</td><td>ܒ݂</td></tr>
          </table>
        </main></body></html>
        """,
        "1.2.1": """
        <html><body><main>
          <table>
            <tr><td>v</td><td>Zoals in villa</td><td>ܒ݂</td></tr>
            <tr><td><a href="../files/15946.mp3">villa</a></td><td>villa</td><td><a href="../files/15947.mp3">ܒ݂ܝܠܠܰܐ</a></td></tr>
          </table>
        </main></body></html>
        """,
    }
    bundle = extract_alphabet_bundle(pages_html, normalizer)
    by_char = {item["latin_char"]: item for item in bundle["alphabet_letters"]}

    assert by_char["b"]["audio_url"] == "https://textbook.surayt.com/files/14187.mp3"
    assert by_char["b"]["audio_kind"] == "letter_name"

    # Extended letter 'v' must NOT attach 'villa' (15946.mp3) as its own letter audio
    assert by_char["v"]["audio_url"] is None
    assert by_char["v"]["audio_candidates"] == []
    assert by_char["v"]["audio_kind"] == "none"
    # Example word keeps its own audio strictly inside examples
    assert by_char["v"]["examples"][0]["surayt_lat"] == "villa"
    assert by_char["v"]["examples"][0]["audio_candidates"] == [
        "https://textbook.surayt.com/files/15946.mp3",
        "https://textbook.surayt.com/files/15947.mp3",
    ]


@pytest.mark.unit
def test_apply_verified_audio_drops_audioless_words_without_cross_matching():
    payload = {
        "words": [
            {
                "id": "w_gelo",
                "surayt_lat": "gelo",
                "surayt_serto_unvocalized": "ܓܠܐ",
                "audio_candidates": ["https://textbook.surayt.com/files/20947.mp3"],
            },
            {
                # Shares identical unvocalized Serto 'ܓܠܐ' with 'gelo' but has NO own audio
                "id": "w_gole",
                "surayt_lat": "gole",
                "surayt_serto_unvocalized": "ܓܠܐ",
                "audio_candidates": [],
            },
        ],
        "sentences": [],
        "alphabet_letters": [],
        "alphabet_vowels": [],
        "reading_texts": [],
    }
    acoustic = {
        "https://textbook.surayt.com/files/20947.mp3": {"status": "AUDIBLE"},
    }
    stats = _apply_verified_audio(payload, acoustic)
    assert stats["words_audible"] == 1
    assert stats["words_dropped_no_audio"] == 1
    assert [w["id"] for w in payload["words"]] == ["w_gelo"]


@pytest.mark.unit
def test_dialogue_extractor_ignores_stray_punctuation_audio():
    normalizer = SuraytUnicodeNormalizer()
    html = """
    <html><body><main>
      <table>
        <tr>
          <td><a href="../files/16260.mp3">؟</a> <a href="../files/16259.mp3">ܡܰܢ ܡܰܩܝܰܡ</a></td>
        </tr>
      </table>
      <table>
        <tr>
          <td><a href="../files/16258.mp3">Man maqyam?</a></td>
          <td>Wie staat op?</td>
        </tr>
      </table>
    </main></body></html>
    """
    sents = extract_dialogue_page(
        html, 3, "lesson_03_slomo", "1.3.1", "A1", "begroetingen", normalizer
    )
    assert len(sents) == 1
    assert sents[0]["audio_candidates"] == [
        "https://textbook.surayt.com/files/16258.mp3",
        "https://textbook.surayt.com/files/16259.mp3",
    ]
