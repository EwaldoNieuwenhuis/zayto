import asyncio
from pathlib import Path

import pytest

from core.audio_client import AsyncAudioClient


@pytest.mark.unit
def test_audio_client_reuses_existing_non_empty_file(tmp_path: Path):
    client = AsyncAudioClient(max_concurrency=2)
    existing = tmp_path / "cached.mp3"
    existing.write_bytes(b"fake-mp3-bytes")

    result = asyncio.run(client.download_to_file(None, "https://example.com/a.mp3", existing))
    assert result == existing
