import asyncio
from pathlib import Path

import httpx
import pytest

from core.url_security import (
    is_valid_mp3_bytes,
    resolve_contained_path,
    safe_cache_filename,
    safe_get_bytes,
    validate_surayt_url,
)


def test_validate_surayt_url_enforces_https_allowlist_and_strips_fragments() -> None:
    assert (
        validate_surayt_url("https://textbook.surayt.com/files/123.mp3#frag")
        == "https://textbook.surayt.com/files/123.mp3"
    )
    assert validate_surayt_url("http://textbook.surayt.com/files/123.mp3") is None
    assert validate_surayt_url("https://evil.example/files/123.mp3") is None
    assert validate_surayt_url("https://127.0.0.1/files/123.mp3") is None
    assert validate_surayt_url("https://169.254.169.254/latest/meta-data/") is None
    assert validate_surayt_url("https://textbook.surayt.com/files/ok.mp3#/..\\evil.mp3") is None
    assert validate_surayt_url("https://user:pass@textbook.surayt.com/files/123.mp3") is None


def test_safe_cache_filename_blocks_traversal_and_windows_paths() -> None:
    assert safe_cache_filename("https://textbook.surayt.com/files/14260.mp3") == "14260.mp3"
    assert safe_cache_filename("https://textbook.surayt.com/files/14260.mp3#..\\evil.mp3") == (
        "14260.mp3"
    )

    with pytest.raises(ValueError):
        safe_cache_filename("https://textbook.surayt.com/files/..\\escaped.mp3")
    with pytest.raises(ValueError):
        safe_cache_filename("https://textbook.surayt.com/files/C:\\escaped.mp3")
    with pytest.raises(ValueError):
        safe_cache_filename("https://textbook.surayt.com/files/not-an-mp3.txt")


def test_resolve_contained_path_blocks_escape(tmp_path: Path) -> None:
    inside = resolve_contained_path(tmp_path, "audio/words/test.mp3")
    assert inside.is_relative_to(tmp_path.resolve())

    with pytest.raises(ValueError):
        resolve_contained_path(tmp_path, "../escaped.mp3")
    with pytest.raises(ValueError):
        resolve_contained_path(tmp_path, "/etc/passwd")


def test_is_valid_mp3_bytes_checks_size_and_magic_headers() -> None:
    assert is_valid_mp3_bytes(b"ID3" + b"\x00" * 200) is True
    assert is_valid_mp3_bytes(b"\xff\xfb" + b"\x00" * 200) is True
    assert is_valid_mp3_bytes(b"ID3" + b"\x00" * 50) is False
    assert is_valid_mp3_bytes(b"<html>not audio</html>" * 20) is False


def test_safe_get_bytes_blocks_offhost_redirect_and_oversized_response() -> None:
    def handler(request: httpx.Request) -> httpx.Response:
        if request.url.path == "/redirect-evil":
            return httpx.Response(302, headers={"Location": "http://127.0.0.1/secret"})
        if request.url.path == "/too-big":
            return httpx.Response(200, content=b"A" * 500)
        return httpx.Response(200, content=b"ID3" + b"\x00" * 200)

    async def _run() -> None:
        transport = httpx.MockTransport(handler)
        async with httpx.AsyncClient(transport=transport) as client:
            status, data = await safe_get_bytes(client, "https://textbook.surayt.com/files/1.mp3")
            assert status == 200
            assert is_valid_mp3_bytes(data)

            with pytest.raises(ValueError, match="Blocked redirect"):
                await safe_get_bytes(client, "https://textbook.surayt.com/redirect-evil")

            with pytest.raises(ValueError, match="byte limit"):
                await safe_get_bytes(client, "https://textbook.surayt.com/too-big", max_bytes=100)

    asyncio.run(_run())
