import asyncio
import logging
import shutil
import subprocess
from pathlib import Path

import httpx

from core.url_security import (
    MAX_AUDIO_BYTES,
    is_valid_mp3_bytes,
    resolve_contained_path,
    safe_get_bytes,
)

logger = logging.getLogger(__name__)


class SuraytAudioDownloader:
    """
    Downloads and compresses Surayt pronunciation MP3 files for offline use in Expo.
    Normalizes loudness to -16 LUFS (EBU R128) when ffmpeg is available.
    """

    def __init__(self, output_base_dir: Path, max_concurrency: int = 6):
        self.output_base_dir = output_base_dir
        self.semaphore = asyncio.Semaphore(max_concurrency)
        self.has_ffmpeg = shutil.which("ffmpeg") is not None

    async def download_batch(self, items: list[dict[str, str]]) -> dict[str, bool]:
        """
        Expects a list of dicts with {'id': ..., 'audio_url': ..., 'audio_local': ...}.
        Returns a boolean download status map keyed by item ID.
        """
        status_map: dict[str, bool] = {}
        async with httpx.AsyncClient(timeout=30.0, follow_redirects=False) as client:
            tasks = [
                self._download_and_process(client, item, status_map)
                for item in items
                if item.get("audio_url") and item.get("audio_local")
            ]
            if tasks:
                await asyncio.gather(*tasks)
        return status_map

    async def _download_and_process(
        self,
        client: httpx.AsyncClient,
        item: dict[str, str],
        status_map: dict[str, bool],
    ) -> None:
        item_id = item["id"]
        url = item["audio_url"]
        rel_path = item["audio_local"]
        try:
            target_path = resolve_contained_path(self.output_base_dir, rel_path)
        except ValueError as exc:
            logger.warning(f"Rejected unsafe audio_local path for {item_id}: {exc}")
            status_map[item_id] = False
            return

        target_path.parent.mkdir(parents=True, exist_ok=True)

        if target_path.exists() and target_path.stat().st_size > 512:
            status_map[item_id] = True
            return

        async with self.semaphore:
            try:
                status, content = await safe_get_bytes(client, url, max_bytes=MAX_AUDIO_BYTES)
                if status != 200 or not is_valid_mp3_bytes(content):
                    raise ValueError(
                        f"Invalid audio response (status={status}, bytes={len(content)})"
                    )
                raw_tmp = target_path.with_suffix(".raw.mp3")
                raw_tmp.write_bytes(content)

                if self.has_ffmpeg:
                    self._compress_and_normalize_mp3(raw_tmp, target_path)
                    raw_tmp.unlink(missing_ok=True)
                else:
                    raw_tmp.rename(target_path)

                status_map[item_id] = True
                logger.info(f"Audio saved: {target_path.name}")
            except Exception as exc:
                logger.warning(f"Audio download skipped for {item_id} ({url}): {exc}")
                status_map[item_id] = False

    @staticmethod
    def _compress_and_normalize_mp3(input_path: Path, output_path: Path) -> None:
        cmd = [
            "ffmpeg",
            "-nostdin",
            "-y",
            "-protocol_whitelist",
            "file",
            "-f",
            "mp3",
            "-i",
            str(input_path),
            "-af",
            "loudnorm=I=-16:TP=-1.5:LRA=11",
            "-ac",
            "1",
            "-ar",
            "44100",
            "-b:a",
            "64k",
            str(output_path),
        ]
        subprocess.run(  # noqa: S603
            cmd,
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            timeout=30,
        )
