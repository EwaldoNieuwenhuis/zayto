import pytest

from processors.unicode_normalizer import SuraytUnicodeNormalizer
from scrapers.extractors.alphabet_extractor import extract_alphabet_bundle


@pytest.mark.unit
def test_alphabet_extractor_parses_letters_joining_forms_phonetics_and_vowels():
    normalizer = SuraytUnicodeNormalizer()
    pages_html = {
        "1.1.2": """
        <html><body><main>
          <table>
            <tr><th>Naam</th><th>Klank</th><th>Letter</th></tr>
            <tr><td><a href="../files/14186.mp3">Olaf</a></td><td>-</td><td>ܐ</td></tr>
            <tr><td><a href="../files/14187.mp3">Beṯ</a></td><td>b</td><td>ܒ</td></tr>
          </table>
        </main></body></html>
        """,
        "1.1.3": """
        <html><body><main>
          <table>
            <tr><th>Syrisch</th><th></th><th>Latijn</th></tr>
            <tr><td>A a</td><td>ܐ</td><td></td><td>A a</td><td>ܐ</td></tr>
            <tr><td>B b</td><td>ܒ</td><td></td><td>B b</td><td>ܒ</td></tr>
          </table>
        </main></body></html>
        """,
        "1.1.4": """
        <html><body><main>
          <table>
            <tr><th></th><th>Letter</th><th>Links</th><th>Midden</th><th>Rechts</th></tr>
            <tr><td>B b</td><td>ܒـ ـܒـ ـܒ</td><td>ܒܡ...</td><td>ܡܒܡ...</td><td>...ܡܒ</td></tr>
          </table>
          <table>
            <tr><th></th><th>Letter</th><th>Links</th><th>Midden</th><th>Rechts</th></tr>
            <tr><td>A a</td><td>ܐ ـܐ</td><td>ܐܒ...</td><td>ܒܐܒ...</td><td>...ܒܐ</td></tr>
          </table>
        </main></body></html>
        """,
        "1.2.1": """
        <html><body><main>
          <table>
            <tr><td>b</td><td>Stemhebbende klank</td><td>ܒ</td></tr>
            <tr><td><span style="color:red">b</span><a href="../files/14260.mp3">ayto</a></td><td>huis</td><td><a href="../files/14209.mp3">ܒܰܝܬܐ</a></td></tr>
          </table>
        </main></body></html>
        """,
        "1.2.2": """
        <html><body><main>
          <table>
            <tr><td>Ftoḥo</td><td>A</td><td>ܰ</td></tr>
          </table>
          <table>
            <tr><td>Zqofo</td><td>O</td><td>ܳ</td></tr>
          </table>
          <table>
            <tr><td>Ftoḥo karyo</td><td>kort /a/</td><td>ܱ</td></tr>
          </table>
        </main></body></html>
        """,
    }

    bundle = extract_alphabet_bundle(pages_html, normalizer)
    letters = bundle["alphabet_letters"]
    vowels = bundle["alphabet_vowels"]

    assert len(letters) == 2
    assert letters[0]["name_lat"] == "Olaf"
    assert letters[0]["joining_type"] == "right_only"
    assert letters[0]["audio_url"] == "https://textbook.surayt.com/files/14186.mp3"

    assert letters[1]["name_lat"] == "Beṯ"
    assert letters[1]["joining_type"] == "dual"
    assert letters[1]["examples"][0]["surayt_lat"] == "bayto"
    assert len(letters[1]["examples"][0]["audio_candidates"]) == 2

    assert len(vowels) == 3
    assert vowels[0]["name_lat"] == "Ftoḥo"
    assert vowels[2]["is_short"] is True
