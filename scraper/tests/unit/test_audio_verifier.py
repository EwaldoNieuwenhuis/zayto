import pytest

from processors.audio_verifier import pick_best_audible_pair


@pytest.mark.unit
def test_pick_best_audible_pair_prefers_audible_over_silent_and_broken():
    acoustic = {
        "https://textbook.surayt.com/files/1.mp3": {
            "status": "SILENT",
            "max_volume_db": -65.0,
            "speech_sec": 0.0,
        },
        "https://textbook.surayt.com/files/2.mp3": {
            "status": "QUIET",
            "max_volume_db": -30.0,
            "speech_sec": 0.8,
        },
        "https://textbook.surayt.com/files/3.mp3": {
            "status": "AUDIBLE",
            "max_volume_db": -2.5,
            "speech_sec": 1.1,
        },
        "https://textbook.surayt.com/files/4.mp3": {
            "status": "AUDIBLE",
            "max_volume_db": -8.0,
            "speech_sec": 0.9,
        },
    }

    primary, alt, status = pick_best_audible_pair(
        [
            "https://textbook.surayt.com/files/1.mp3",
            "https://textbook.surayt.com/files/2.mp3",
            "https://textbook.surayt.com/files/3.mp3",
            "https://textbook.surayt.com/files/4.mp3",
        ],
        acoustic,
    )
    assert status == "AUDIBLE"
    assert primary == "https://textbook.surayt.com/files/3.mp3"
    assert alt == "https://textbook.surayt.com/files/4.mp3"


@pytest.mark.unit
def test_pick_best_audible_pair_returns_none_when_all_silent():
    acoustic = {
        "https://textbook.surayt.com/files/1.mp3": {"status": "SILENT", "max_volume_db": -90.0},
        "https://textbook.surayt.com/files/2.mp3": {"status": "BROKEN", "max_volume_db": -99.0},
    }
    primary, alt, status = pick_best_audible_pair(list(acoustic.keys()), acoustic)
    assert primary is None
    assert alt is None
    assert status == "MISSING"
