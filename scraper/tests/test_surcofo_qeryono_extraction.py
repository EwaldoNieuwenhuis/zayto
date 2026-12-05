"""
Isolated unit tests for Surcofo nested-table extraction, rowspan/colspan normalization,
and Qëryono reading text title/header cleanup. Never touches mobile/assets/database/surayt.db.
"""

from __future__ import annotations

from processors.unicode_normalizer import SuraytUnicodeNormalizer
from scrapers.extractors.course_extractors import (
    extract_grammar_page,
    extract_reading_text,
)

NESTED_SURCOFO_HTML = """
<div id="content-fragment">
  <table class="infobox grammar">
    <tr>
      <td>
        <table>
          <tr><td>A – Het bepaald lidwoord (G.3a)</td></tr>
        </table>
        <table class="width_80_percent">
          <tr>
            <td rowspan="2">ev.</td>
            <td>m.</td>
            <td>u</td>
            <td>ܐܘ</td>
            <td>u gawro</td>
            <td>de man</td>
            <td>ܐܘ ܓܰܘܪܐ</td>
          </tr>
          <tr>
            <td>vr.</td>
            <td>i</td>
            <td>ܐܝ</td>
            <td>i aṯto</td>
            <td>de vrouw</td>
            <td>ܐܝ ܐܰܬ݂ܬܐ</td>
          </tr>
          <tr>
            <td rowspan="2">mv.</td>
            <td>voor medeklinker</td>
            <td>aC</td>
            <td>ܐܰـ</td>
            <td>ab babe</td>
            <td>de vaders</td>
            <td>ܐܰܒ ܒܰܒܶܐ</td>
          </tr>
          <tr>
            <td>voor klinker</td>
            <td>an</td>
            <td>ܐܰܢ</td>
            <td>an emoṯe</td>
            <td>de moeders</td>
            <td>ܐܰܢ ܐܶܡܳܬ݂ܶܐ</td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</div>
"""

QERYONO_HTML = """
<div id="content-fragment">
  <table class="three_columns">
    <tr>
      <td>I tašciṯo di qašto w du taclo</td>
      <td>ܐ</td>
      <td>ܐܝ ܬܰܫܥܝܬ݂ܐ ܕܝ ܩܰܫܬܐ ܘܕܘ ܬܰܥܠܐ</td>
    </tr>
  </table>
  <table class="darkblue header_table h2 three_columns">
    <tr>
      <td>I tašciṯo di qašto w du taclo</td>
      <td></td>
      <td>ܐܝ ܬܰܫܥܝܬ݂ܐ ܕܝ ܩܰܫܬܐ ܘܕܘ ܬܰܥܠܐ</td>
    </tr>
  </table>
  <table class="no_header_row">
    <tr>
      <td>Këtwa ḥḏo qašto këtwayla tre ḥäyewën:</td>
      <td>ܟܷܬܘܰܐ ܚܕ݂ܐ ܩܰܫܬܐ ܟܷܬܘܰܝܠܰܗ ܬܪܶܐ ܚܱܝܶܘܷܢ:</td>
    </tr>
    <tr>
      <td>ḥa tarnaġlo w ḥa taclo.</td>
      <td>ܚܰܐ ܬܰܪܢܰܓ݂ܠܐ ܘܚܰܐ ܬܰܥܠܐ.</td>
    </tr>
  </table>
</div>
"""


def test_surcofo_nested_infobox_produces_zero_duplicates_and_aligned_grid() -> None:
    record = extract_grammar_page(
        html=NESTED_SURCOFO_HTML,
        source_section="4.1",
        title_nl="4.1 Het bepaald lidwoord",
        lesson_id=None,
        order_index=1,
    )

    assert record["title_nl"] == "Het bepaald lidwoord"
    tables = record["blocks"]["tables"]
    # Outer wrapper table and 1x1 title banner must not inflate data table count
    assert len(tables) == 1

    # Ensure zero bloated merged cells from outer layout table
    max_cell_len = max(len(c["text"]) for t in tables for r in t for c in r)
    assert max_cell_len < 80

    # Data table must be a clean 4x7 rectangle with rowspan placeholders preserving column indices
    data_table = tables[0]
    assert len(data_table) == 4
    assert all(len(row) == 7 for row in data_table)
    assert data_table[0][0]["text"] == "ev."
    assert data_table[1][0]["text"] == ""
    assert data_table[1][1]["text"] == "vr."
    assert data_table[1][4]["text"] == "i aṯto"

    # Structured sub_sections must extract heading and source_ref cleanly
    sub_sections = record["blocks"]["sub_sections"]
    assert len(sub_sections) == 1
    assert sub_sections[0]["title"] == "A: Het bepaald lidwoord"
    assert sub_sections[0]["source_ref"] == "G.3a"
    assert len(sub_sections[0]["tables"]) == 1
    assert sub_sections[0]["items"][0]["kind"] == "table"


def test_surcofo_wrapper_paragraphs_build_ordered_sub_sections_and_normalize_german() -> None:
    html = """
    <div id="content-fragment">
      <table class="infobox grammar">
        <tr>
          <td>
            <table><tr><td>B – Voornaamwoorden</td></tr></table>
            <p>1) Persoonlijk voornaamwoord (G.3b)</p>
            <table>
              <tr><th>Enkelvoud</th><th>Meervoud</th></tr>
              <tr><td>ono</td><td>aḥna</td></tr>
            </table>
            <p>3) Suffigiertes Possessivpronomen (G.5a): Allgemeine Reihe</p>
            <p>Voorbeeldzin bij deze reeks:</p>
            <table>
              <tr><th>Enkelvoud</th><th>verleden</th></tr>
              <tr><td>mein</td><td>unser</td></tr>
              <tr><td>dein (m.)</td><td>dat (f.)</td></tr>
            </table>
          </td>
        </tr>
      </table>
    </div>
    """
    record = extract_grammar_page(
        html=html,
        source_section="4.2",
        title_nl="4.2 Voornaamwoorden",
        lesson_id=None,
        order_index=2,
    )

    subs = record["blocks"]["sub_sections"]
    assert len(subs) == 2
    assert subs[0]["title"] == "1) Persoonlijk voornaamwoord"
    assert subs[0]["source_ref"] == "G.3b"
    assert subs[1]["title"] == "3) Bezittelijk voornaamwoord met achtervoegsel (G.5a): algemene reeks"
    assert subs[1]["items"][0] == {"kind": "paragraph", "text": "Voorbeeldzin bij deze reeks:"}
    assert subs[1]["items"][1]["kind"] == "table"

    rows = subs[1]["items"][1]["rows"]
    assert rows[0][1]["text"] == "Verleden"
    assert rows[1][0]["text"] == "mijn"
    assert rows[1][1]["text"] == "onze"
    assert rows[2][0]["text"] == "jouw (m.)"
    assert rows[2][1]["text"] == "dat (vr.)"
    # Data table count excludes 1x1 title banner
    assert len(record["blocks"]["tables"]) == 2


def test_qeryono_strips_syriac_ordinal_skips_banner_and_sets_dutch_title() -> None:
    normalizer = SuraytUnicodeNormalizer()
    record = extract_reading_text(
        text_html=QERYONO_HTML,
        commentary_html=None,
        exercise_html=None,
        order_index=1,
        source_section="3.1",
        raw_title="3.1 I tašciṯo di qašto w du taclo ܐ ܐܝ ܬܰܫܥܝܬ݂ܐ ܕܝ ܩܰܫܬܐ ܘܕܘ ܬܰܥܠܐ",
        normalizer=normalizer,
    )

    assert record["title_surayt_lat"] == "I tašciṯo di qašto w du taclo"
    assert record["title_nl"] == "Het verhaal van de grootmoeder en de vos"
    assert record["title_nl"] != record["title_surayt_lat"]
    # Leading Syriac ordinal 'ܐ ' must be stripped from Serto title
    assert not record["title_surayt_serto"].startswith("ܐ ")
    # Header banner tables must not be duplicated into paragraphs
    assert len(record["paragraphs"]) == 2
    assert record["paragraphs"][0]["latin"].startswith("Këtwa")
