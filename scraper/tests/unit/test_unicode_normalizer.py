import re

import pytest

from processors.unicode_normalizer import SuraytUnicodeNormalizer

ZOWE_VOWEL_RE = re.compile(r"[\u0730-\u073F]")


@pytest.mark.unit
def test_normalize_latin_decomposed_to_nfc():
    raw = "s\u030clomo u k\u0074\u0331owo d-malfono"
    expected = "šlomo u kṯowo d-malfono"
    assert SuraytUnicodeNormalizer.normalize_latin(raw) == expected


@pytest.mark.unit
def test_normalize_serto_strips_zowe_and_preserves_seyome():
    raw = "\u200fܫܠܳܡܐ ܘܟܬ݂ܳܘ̈ܶܐ\u200e"
    voc, unvoc = SuraytUnicodeNormalizer.normalize_serto(raw)
    assert ZOWE_VOWEL_RE.search(voc) is not None
    assert ZOWE_VOWEL_RE.search(unvoc) is None
    assert "\u0308" in unvoc
    assert "\u200f" not in voc
    assert "\u200e" not in voc
