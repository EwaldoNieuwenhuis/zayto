import asyncio
import json
from pathlib import Path

import pytest

from bundle_offline_audio import bundle_audio, extract_unique_audio_map


@pytest.mark.unit
def test_bundle_audio_stages_cached_mp3s_and_writes_manifest(tmp_path: Path) -> None:
    seed_path = tmp_path / "surayt_seed.json"
    seed_data = {
        "words": [
            {"id": "w1", "audio_url": "https://textbook.surayt.com/files/1001.mp3"},
            {"id": "w2", "audio_url": "https://textbook.surayt.com/files/1002.mp3"},
            {"id": "w3", "audio_url": "https://textbook.surayt.com/files/1001.mp3"},
            {"id": "w4", "audio_url": ""},
        ],
        "sentences": [
            {"id": "s1", "audio_url": "https://textbook.surayt.com/files/2001.mp3"},
        ],
        "alphabet_letters": [
            {
                "id": "alpha_01_a",
                "audio_url": "https://textbook.surayt.com/files/3001.mp3",
                "examples": [{"audio_url": "https://textbook.surayt.com/files/3002.mp3"}],
                "begadkefat_examples": [
                    {"audio_url": "https://textbook.surayt.com/files/3003.mp3"}
                ],
            }
        ],
        "alphabet_vowels": [
            {
                "id": "vowel_01",
                "audio_url": "https://textbook.surayt.com/files/4001.mp3",
                "examples": [{"audio_url": "https://textbook.surayt.com/files/4002.mp3"}],
            }
        ],
        "reading_texts": [
            {
                "id": "read_3_1",
                "paragraphs": [{"audio_url": "https://textbook.surayt.com/files/5001.mp3"}],
            }
        ],
        "culture_notes": [
            {
                "id": "cult_1_8_4",
                "audio_candidates": ["https://textbook.surayt.com/files/6001.mp3"],
            }
        ],
    }
    seed_path.write_text(json.dumps(seed_data), encoding="utf-8")

    expected_files = [
        "1001.mp3",
        "1002.mp3",
        "2001.mp3",
        "3001.mp3",
        "3002.mp3",
        "3003.mp3",
        "4001.mp3",
        "4002.mp3",
        "5001.mp3",
        "6001.mp3",
    ]
    url_map = extract_unique_audio_map(seed_path)
    assert list(url_map.keys()) == expected_files

    cache_dir = tmp_path / "cache"
    cache_dir.mkdir()
    for name in url_map:
        (cache_dir / name).write_bytes(b"ID3" + b"\x00" * 128)

    out_dir = tmp_path / "android_assets_audio"
    manifest_path = tmp_path / "bundledAudioManifest.json"

    staged = asyncio.run(
        bundle_audio(
            seed_path=seed_path,
            cache_dir=cache_dir,
            out_dir=out_dir,
            manifest_path=manifest_path,
        )
    )

    assert staged == expected_files
    for name in staged:
        assert (out_dir / name).exists()
        assert (out_dir / name).stat().st_size > 0

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    assert manifest == {
        "bundled": True,
        "files": expected_files,
    }
