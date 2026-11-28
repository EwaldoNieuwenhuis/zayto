import asyncio
from pathlib import Path
from typing import Optional
import httpx


class AsyncAudioClient:
    """
    Gecentraliseerde async HTTP-client met concurrency-limiet en retries
    voor het downloaden en auditen van Surayt MP3-uitspraakbestanden.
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
                    resp = await client.head(url, follow_redirects=True)
                    if resp.status_code == 405:
                        resp = await client.get(url, follow_redirects=True)
                    return resp.status_code
                except Exception:
                    if attempt == self.max_retries:
                        return 0
                    await asyncio.sleep(0.5 * (attempt + 1))
        return 0

    async def download_to_file(
        self, client: httpx.AsyncClient, url: str, dest: Path
    ) -> Optional[Path]:
        if dest.exists() and dest.stat().st_size > 0:
            return dest
        dest.parent.mkdir(parents=True, exist_ok=True)
        async with self.semaphore:
            for attempt in range(self.max_retries + 1):
                try:
                    resp = await client.get(url, follow_redirects=True)
                    if resp.status_code == 200 and resp.content:
                        dest.write_bytes(resp.content)
                        return dest
                except Exception:
                    if attempt == self.max_retries:
                        return None
                    await asyncio.sleep(0.5 * (attempt + 1))
        return None
