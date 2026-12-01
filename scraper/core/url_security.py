"""
Centralized URL allowlisting, path containment, redirect validation,
and MP3 media verification helpers for the Surayt scraper pipeline.
"""

from __future__ import annotations

import ipaddress
import re
from pathlib import Path, PurePosixPath
from urllib.parse import urljoin, urlparse, urlunparse

import httpx

ALLOWED_SURAYT_HOSTS: frozenset[str] = frozenset({"textbook.surayt.com"})
MAX_AUDIO_BYTES: int = 10 * 1024 * 1024  # 10 MiB
MAX_HTML_BYTES: int = 10 * 1024 * 1024  # 10 MiB
MAX_REDIRECTS: int = 3
SAFE_MP3_FILENAME_RE = re.compile(r"^[A-Za-z0-9._-]+\.mp3$")


def _is_ip_literal(hostname: str) -> bool:
    try:
        ipaddress.ip_address(hostname.strip("[]"))
        return True
    except ValueError:
        return False


def validate_surayt_url(
    raw_url: str | None,
    *,
    allowed_hosts: frozenset[str] = ALLOWED_SURAYT_HOSTS,
) -> str | None:
    """
    Validates that a URL uses HTTPS, points to an allowlisted hostname (no IP literals
    or userinfo), contains no raw backslashes, and strips any URL fragment.
    Returns the normalized URL string or None if rejected.
    """
    if not raw_url:
        return None
    candidate = str(raw_url).strip()
    if not candidate or "\\" in candidate:
        return None

    parsed = urlparse(candidate)
    if parsed.scheme.lower() != "https":
        return None
    if parsed.username or parsed.password:
        return None

    hostname = (parsed.hostname or "").lower()
    if not hostname or _is_ip_literal(hostname) or hostname not in allowed_hosts:
        return None

    # Strip fragment so downstream filename derivation cannot see #... suffixes
    return urlunparse(
        (
            "https",
            parsed.netloc,
            parsed.path,
            parsed.params,
            parsed.query,
            "",
        )
    )


def safe_cache_filename(url: str) -> str:
    """
    Extracts a strictly validated .mp3 filename from a URL's path component.
    Rejects fragments, query strings, path separators, drive letters, and traversal.
    """
    parsed = urlparse(url.strip())
    raw_path = parsed.path
    if "\\" in raw_path or ":" in raw_path:
        raise ValueError(f"Unsafe audio URL path: {url!r}")

    name = PurePosixPath(raw_path).name
    if not name or name in {".", ".."} or not SAFE_MP3_FILENAME_RE.match(name):
        raise ValueError(f"Unsafe audio filename derived from URL: {url!r}")
    return name


def resolve_contained_path(base_dir: Path, rel_path: str | Path) -> Path:
    """
    Resolves rel_path relative to base_dir and verifies the resulting path stays
    strictly inside base_dir (blocking absolute paths, drive letters, and '..').
    """
    rel = Path(rel_path)
    if rel.is_absolute() or rel.drive or ".." in rel.parts:
        raise ValueError(f"Path traversal or absolute path rejected: {rel_path!r}")

    base_resolved = base_dir.resolve()
    target_resolved = (base_resolved / rel).resolve()
    if not target_resolved.is_relative_to(base_resolved):
        raise ValueError(f"Resolved path escapes base directory: {rel_path!r}")
    return target_resolved


def is_valid_mp3_bytes(data: bytes) -> bool:
    """
    Checks that downloaded audio bytes meet minimum size and begin with either
    an ID3v2 tag header or an MPEG audio frame sync header.
    """
    if len(data) <= 128:
        return False
    if data[:3] == b"ID3":
        return True
    # MPEG audio frame sync: 11 leading 1-bits (0xFF followed by 0xE0 mask)
    return data[0] == 0xFF and (data[1] & 0xE0) == 0xE0


async def safe_get_bytes(
    client: httpx.AsyncClient,
    url: str,
    *,
    max_bytes: int = MAX_AUDIO_BYTES,
    allowed_hosts: frozenset[str] = ALLOWED_SURAYT_HOSTS,
    max_redirects: int = MAX_REDIRECTS,
    headers: dict[str, str] | None = None,
) -> tuple[int, bytes]:
    """
    Issues a host-allowlisted HTTP GET with manual redirect validation and a
    streaming byte cap. Never follows redirects to non-allowlisted or non-HTTPS hosts.
    """
    current_url = validate_surayt_url(url, allowed_hosts=allowed_hosts)
    if not current_url:
        raise ValueError(f"Blocked disallowed URL: {url!r}")

    for _ in range(max_redirects + 1):
        async with client.stream(
            "GET", current_url, follow_redirects=False, headers=headers
        ) as resp:
            if resp.status_code in {301, 302, 303, 307, 308}:
                location = resp.headers.get("location")
                if not location:
                    return resp.status_code, b""
                next_url = validate_surayt_url(
                    urljoin(current_url, location), allowed_hosts=allowed_hosts
                )
                if not next_url:
                    raise ValueError(f"Blocked redirect to disallowed target: {location!r}")
                current_url = next_url
                continue

            chunks: list[bytes] = []
            total = 0
            async for chunk in resp.aiter_bytes():
                total += len(chunk)
                if total > max_bytes:
                    raise ValueError(
                        f"Response from {current_url!r} exceeded {max_bytes} byte limit"
                    )
                chunks.append(chunk)
            return resp.status_code, b"".join(chunks)

    raise ValueError(f"Exceeded max redirects ({max_redirects}) for {url!r}")


async def safe_head_status(
    client: httpx.AsyncClient,
    url: str,
    *,
    allowed_hosts: frozenset[str] = ALLOWED_SURAYT_HOSTS,
    max_redirects: int = MAX_REDIRECTS,
) -> int:
    """
    Issues a host-allowlisted HTTP HEAD (with 405 Range GET fallback) and validates
    every redirect target against the host allowlist.
    """
    current_url = validate_surayt_url(url, allowed_hosts=allowed_hosts)
    if not current_url:
        raise ValueError(f"Blocked disallowed URL: {url!r}")

    for _ in range(max_redirects + 1):
        resp = await client.head(current_url, follow_redirects=False)
        if resp.status_code == 405:
            status, _ = await safe_get_bytes(
                client,
                current_url,
                max_bytes=4096,
                allowed_hosts=allowed_hosts,
                max_redirects=0,
                headers={"Range": "bytes=0-1023"},
            )
            return status
        if resp.status_code in {301, 302, 303, 307, 308}:
            location = resp.headers.get("location")
            if not location:
                return resp.status_code
            next_url = validate_surayt_url(
                urljoin(current_url, location), allowed_hosts=allowed_hosts
            )
            if not next_url:
                raise ValueError(f"Blocked redirect to disallowed target: {location!r}")
            current_url = next_url
            continue
        return resp.status_code

    raise ValueError(f"Exceeded max redirects ({max_redirects}) for {url!r}")
