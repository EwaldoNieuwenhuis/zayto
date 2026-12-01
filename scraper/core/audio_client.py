import asyncio
from pathlib import Path

import httpx

from core.url_security import (
    MAX_AUDIO_BYTES,
    is_valid_mp3_bytes,
    safe_get_bytes,
    safe_head_status,
)


class AsyncAudioClient:
    """
    Centralized async HTTP client with concurrency limit, retries, host allowlisting,
    streaming size caps, and MP3 header verification for Surayt pronunciation files.
    """

    def __init__(
        self,
        max_concurrency: int = 8,
        timeout_sec: float = 20.0,
        max_retries: int = 2,
    ) -> None:
        self.semaphore = asyncio.Semaphore(max_concurrency)
        self.timeout_sec = timeout_sec
        self.max_retries = max_retries

    async def head_status(self, client: httpx.AsyncClient, url: str) -> int:
        async with self.semaphore:
            for attempt in range(self.max_retries + 1):
                try:
                    return await safe_head_status(client, url)
                except Exception:
                    if attempt == self.max_retries:
                        return 0
                    await asyncio.sleep(0.5 * (attempt + 1))
        return 0

    async def download_to_file(
        self, client: httpx.AsyncClient, url: str, dest: Path
    ) -> Path | None:
        if dest.exists() and dest.stat().st_size > 0:
            return dest
        dest.parent.mkdir(parents=True, exist_ok=True)
        async with self.semaphore:
            for attempt in range(self.max_retries + 1):
                try:
                    status, content = await safe_get_bytes(client, url, max_bytes=MAX_AUDIO_BYTES)
                    if status == 200 and is_valid_mp3_bytes(content):
                        dest.write_bytes(content)
                        return dest
                except Exception:
                    if attempt == self.max_retries:
                        return None
                    await asyncio.sleep(0.5 * (attempt + 1))
        return None
