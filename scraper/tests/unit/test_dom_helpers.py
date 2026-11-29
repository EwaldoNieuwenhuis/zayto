import pytest
from bs4 import BeautifulSoup

from scrapers.dom_helpers import (
    extract_audio_urls,
    extract_clean_inline_text,
    extract_highlighted_char,
    normalize_audio_url,
    parse_dutch_vocab_lemma,
)


@pytest.mark.unit
def test_extract_clean_inline_text_joins_highlighted_letter_without_spurious_spaces():
    td_lat = BeautifulSoup(
        '<td><span style="color:red">c</span><a href="../files/15872.mp3">ayno</a></td>', "lxml"
    ).find("td")
    td_serto = BeautifulSoup(
        '<td><a href="../files/15873.mp3"><span style="color:#ff0000">ܥ</span>ܰܝܢܐ</a></td>',
        "lxml",
    ).find("td")

    assert extract_clean_inline_text(td_lat) == "cayno"
    assert extract_clean_inline_text(td_serto) == "ܥܰܝܢܐ"
    assert extract_highlighted_char(td_lat) == "c"
    assert extract_highlighted_char(td_serto) == "ܥ"


@pytest.mark.unit
def test_normalize_audio_url_filters_dead_fu_berlin_links():
    assert (
        normalize_audio_url("../../files/14209.mp3")
        == "https://textbook.surayt.com/files/14209.mp3"
    )
    assert (
        normalize_audio_url("https://aramaic.geschkult.fu-berlin.de/audios/a1-l01/1479477335.mp3")
        is None
    )

    td = BeautifulSoup(
        '<td><a href="https://aramaic.geschkult.fu-berlin.de/audios/1.mp3">old</a>'
        '<a href="../files/14260.mp3">new</a></td>',
        "lxml",
    ).find("td")
    assert extract_audio_urls(td) == ["https://textbook.surayt.com/files/14260.mp3"]


@pytest.mark.unit
def test_parse_dutch_vocab_lemma_extracts_gender_and_plurals():
    res = parse_dutch_vocab_lemma("aḏno (v.), (mv.) aḏne, aḏnoṯe", "ܐܰܕ݂ܢܐ، ܐܰܕ݂ܢܶܐ")
    assert res["lemma_lat"] == "aḏno"
    assert res["gender"] == "f"
    assert res["plural_lat"] == "aḏne, aḏnoṯe"
    assert res["lemma_serto"] == "ܐܰܕ݂ܢܐ"
    assert res["plural_serto"] == "ܐܰܕ݂ܢܶܐ"

    res_m = parse_dutch_vocab_lemma("bayto (m.), (mv.) bote (L.1)", "ܒܰܝܬܐ / ܒܳܬܶܐ")
    assert res_m["lemma_lat"] == "bayto"
    assert res_m["gender"] == "m"
    assert res_m["plural_lat"] == "bote"
    assert res_m["lemma_serto"] == "ܒܰܝܬܐ"
    assert res_m["plural_serto"] == "ܒܳܬܶܐ"

    res_semicolon = parse_dutch_vocab_lemma("aḏno (v.), (mv.) aḏne, aḏnoṯe", "ܐܰܕ݂ܢܐ (ܐܰܬ݂)؛ ܐܰܕ݂ܢܶܐ")
    assert res_semicolon["lemma_serto"] == "ܐܰܕ݂ܢܐ"
    assert res_semicolon["plural_serto"] == "ܐܰܕ݂ܢܶܐ"
