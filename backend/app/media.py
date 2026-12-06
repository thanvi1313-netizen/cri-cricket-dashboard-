"""FFprobe validation, FFmpeg clipping and range-aware file delivery."""

from __future__ import annotations

import json
import mimetypes
import os
import re
import subprocess
import tempfile
import time
from pathlib import Path
from typing import Iterator

from fastapi import Request
from fastapi.responses import StreamingResponse

from .config import Settings

CHUNK_SIZE = 1024 * 1024
STREAM_CHUNK = 256 * 1024


class MediaToolError(RuntimeError):
    """FFmpeg or FFprobe could not be executed."""


class VideoValidationError(ValueError):
    """The uploaded file is not an acceptable video."""


class MediaProcessingError(RuntimeError):
    """FFmpeg failed while producing clips."""


class JobCancelled(RuntimeError):
    """The caller asked the pipeline to stop."""


def _tool_error(tool: str, exc: OSError) -> MediaToolError:
    return MediaToolError(
        f"{tool} could not be started ({exc.strerror or exc}). Install FFmpeg, make sure it is "
        "on PATH, or set CRICIQ_FFMPEG_BIN / CRICIQ_FFPROBE_BIN to its full path."
    )


def run_ffprobe_json(path: Path, settings: Settings) -> dict:
    command = [
        settings.ffprobe_bin,
        "-v",
        "error",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(path),
    ]

    try:
        completed = subprocess.run(
            command,
            capture_output=True,
            text=True,
            timeout=120,
            check=False,
        )
    except FileNotFoundError as exc:
        raise _tool_error("FFprobe", exc) from exc
    except subprocess.TimeoutExpired as exc:
        raise VideoValidationError("FFprobe timed out while inspecting that file.") from exc

    if completed.returncode != 0:
        detail = (completed.stderr or "").strip().splitlines()
        tail = detail[-1] if detail else "unknown FFprobe error"
        # Never echo the server-side upload path back to the client.
        tail = tail.replace(str(path), path.name).replace(path.as_posix(), path.name)
        raise VideoValidationError(
            f"That file could not be opened as a video ({_sanitize(tail)}). Upload an MP4, MOV or "
            "WebM recording."
        )

    try:
        return json.loads(completed.stdout or "{}")
    except json.JSONDecodeError as exc:
        raise VideoValidationError("FFprobe returned unreadable metadata for that file.") from exc


def _sanitize(value: str) -> str:
    cleaned = re.sub(r"\s+", " ", value).strip()
    cleaned = cleaned.replace(str(Path.home()), "~")
    return cleaned[:220]


def _duration_label(seconds: float) -> str:
    if seconds < 120:
        return f"{seconds:.0f} seconds"
    return f"{seconds / 60:.0f} minutes"


def _parse_fps(stream: dict) -> float:
    raw = stream.get("avg_frame_rate") or stream.get("r_frame_rate") or "0/1"
    try:
        numerator, _, denominator = str(raw).partition("/")
        den = float(denominator or 1)
        if den == 0:
            return 0.0
        return round(float(numerator) / den, 3)
    except (TypeError, ValueError, ZeroDivisionError):
        return 0.0


def probe_video(path: Path, settings: Settings) -> dict:
    """Validate a video with FFprobe and return the metadata the UI shows."""
    payload = run_ffprobe_json(path, settings)

    streams = payload.get("streams") or []
    container = payload.get("format") or {}
    format_names = {
        name.strip().lower() for name in str(container.get("format_name", "")).split(",") if name.strip()
    }

    if not format_names & settings.allowed_container_names:
        readable = ", ".join(sorted(format_names)) or "unknown container"
        raise VideoValidationError(
            f"That file is a {readable} container. CricIQ accepts MP4, MOV or WebM recordings."
        )

    video_stream = next((stream for stream in streams if stream.get("codec_type") == "video"), None)
    if video_stream is None:
        raise VideoValidationError(
            "That file does not contain a video stream. Choose a recorded cricket match."
        )

    audio_stream = next((stream for stream in streams if stream.get("codec_type") == "audio"), None)

    duration: float | None = None
    for candidate in (container.get("duration"), video_stream.get("duration")):
        try:
            parsed = float(candidate)
        except (TypeError, ValueError):
            continue
        if parsed > 0:
            duration = parsed
            break

    if duration is None:
        raise VideoValidationError(
            "FFprobe could not read a duration for that recording, so it cannot be clipped safely."
        )

    if duration < 1.0:
        raise VideoValidationError(
            f"That recording is only {duration:.1f} seconds long. Upload a clip of at least 1 second."
        )

    if duration > settings.max_duration_seconds:
        raise VideoValidationError(
            f"That recording is {_duration_label(duration)} long. The current limit is "
            f"{_duration_label(settings.max_duration_seconds)} — trim the match or raise "
            "CRICIQ_MAX_DURATION_MINUTES."
        )

    width = int(video_stream.get("width") or 0)
    height = int(video_stream.get("height") or 0)
    if width <= 0 or height <= 0:
        raise VideoValidationError("FFprobe did not report usable video dimensions for that file.")

    size_bytes = path.stat().st_size
    if size_bytes == 0:
        raise VideoValidationError("That upload is empty (0 bytes).")

    return {
        "duration": round(duration, 3),
        "width": width,
        "height": height,
        "fps": _parse_fps(video_stream),
        "codec": video_stream.get("codec_name") or "unknown",
        "container": ", ".join(sorted(format_names)),
        "size_bytes": size_bytes,
        "has_audio": audio_stream is not None,
        "audio_codec": (audio_stream or {}).get("codec_name"),
    }


def run_ffmpeg(
    command: list[str],
    *,
    settings: Settings,
    cancel_event=None,
    timeout_seconds: float | None = None,
) -> None:
    """Run FFmpeg, polling so a cancel request can stop it quickly."""
    timeout = timeout_seconds or settings.render_timeout_seconds

    with tempfile.TemporaryFile(mode="w+", encoding="utf-8", errors="replace") as error_log:
        try:
            process = subprocess.Popen(
                command,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.DEVNULL,
                stderr=error_log,
            )
        except FileNotFoundError as exc:
            raise _tool_error("FFmpeg", exc) from exc

        deadline = time.monotonic() + timeout
        try:
            while process.poll() is None:
                if cancel_event is not None and cancel_event.is_set():
                    _terminate(process)
                    raise JobCancelled()
                if time.monotonic() > deadline:
                    _terminate(process)
                    raise MediaProcessingError("FFmpeg took too long and was stopped.")
                time.sleep(0.15)
        finally:
            if process.poll() is None:
                _terminate(process)

        if process.returncode != 0:
            error_log.seek(0)
            lines = [line for line in error_log.read().splitlines() if line.strip()]
            tail = _sanitize(" | ".join(lines[-4:])) or "no FFmpeg output"
            raise MediaProcessingError(f"FFmpeg could not render the highlight video: {tail}")


def _terminate(process: subprocess.Popen) -> None:
    try:
        process.terminate()
        process.wait(timeout=5)
    except (OSError, subprocess.TimeoutExpired):
        try:
            process.kill()
            process.wait(timeout=5)
        except (OSError, subprocess.TimeoutExpired):
            pass


def render_clip(
    *,
    source: Path,
    start: float,
    duration: float,
    destination: Path,
    settings: Settings,
    cancel_event=None,
) -> None:
    if duration <= 0.25:
        raise MediaProcessingError("A detected segment was too short to render.")

    destination.parent.mkdir(parents=True, exist_ok=True)
    command = [
        settings.ffmpeg_bin,
        "-hide_banner",
        "-nostdin",
        "-y",
        "-ss",
        f"{max(0.0, start):.3f}",
        "-i",
        str(source),
        "-t",
        f"{duration:.3f}",
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-c:v",
        "libx264",
        "-preset",
        settings.video_preset,
        "-crf",
        str(settings.video_crf),
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        "-threads",
        "2",
        str(destination),
    ]
    run_ffmpeg(command, settings=settings, cancel_event=cancel_event)

    if not destination.is_file() or destination.stat().st_size == 0:
        raise MediaProcessingError("FFmpeg finished but produced an empty clip file.")


def concat_clips(
    *,
    clips: list[Path],
    destination: Path,
    settings: Settings,
    cancel_event=None,
) -> None:
    if not clips:
        raise MediaProcessingError("There are no clips to combine.")

    list_path = destination.parent / "concat-list.txt"
    # Generated names only contain [a-z0-9.-], so a plain quote is safe here.
    entries = "\n".join(f"file '{clip.as_posix()}'" for clip in clips)
    list_path.write_text(entries + "\n", encoding="utf-8")

    command = [
        settings.ffmpeg_bin,
        "-hide_banner",
        "-nostdin",
        "-y",
        "-f",
        "concat",
        "-safe",
        "0",
        "-i",
        str(list_path),
        "-c:v",
        "libx264",
        "-preset",
        settings.video_preset,
        "-crf",
        str(settings.video_crf),
        "-pix_fmt",
        "yuv420p",
        "-c:a",
        "aac",
        "-b:a",
        "128k",
        "-movflags",
        "+faststart",
        "-threads",
        "2",
        str(destination),
    ]
    run_ffmpeg(command, settings=settings, cancel_event=cancel_event)

    if not destination.is_file() or destination.stat().st_size == 0:
        raise MediaProcessingError("FFmpeg finished but produced an empty combined highlight reel.")


def _iter_file(path: Path, start: int, length: int, chunk: int = STREAM_CHUNK) -> Iterator[bytes]:
    remaining = length
    with path.open("rb") as handle:
        handle.seek(start)
        while remaining > 0:
            data = handle.read(min(chunk, remaining))
            if not data:
                break
            remaining -= len(data)
            yield data


def _parse_range(header: str | None, size: int) -> tuple[int, int] | None:
    if not header or not header.lower().startswith("bytes="):
        return None

    spec = header[6:].split(",")[0].strip()
    if "-" not in spec:
        return None

    start_text, _, end_text = spec.partition("-")
    try:
        if not start_text:
            suffix = int(end_text)
            if suffix <= 0:
                return None
            start = max(0, size - suffix)
            end = size - 1
        else:
            start = int(start_text)
            end = int(end_text) if end_text else size - 1
    except ValueError:
        return None

    if size <= 0 or start < 0 or start >= size:
        return None

    end = min(end, size - 1)
    if end < start:
        return None
    return start, end


def media_response(
    path: Path,
    request: Request,
    *,
    filename: str,
    attachment: bool = False,
) -> StreamingResponse:
    """Serve a generated MP4 with byte-range support so the browser can seek."""
    size = path.stat().st_size
    media_type = mimetypes.guess_type(filename)[0] or "video/mp4"
    disposition = "attachment" if attachment else "inline"

    headers = {
        "Accept-Ranges": "bytes",
        "Content-Disposition": f'{disposition}; filename="{filename}"',
        "Cache-Control": "private, no-store",
    }

    requested = _parse_range(request.headers.get("range"), size)
    if requested is None:
        headers["Content-Length"] = str(size)
        return StreamingResponse(
            _iter_file(path, 0, size),
            media_type=media_type,
            headers=headers,
        )

    start, end = requested
    length = end - start + 1
    headers["Content-Length"] = str(length)
    headers["Content-Range"] = f"bytes {start}-{end}/{size}"
    return StreamingResponse(
        _iter_file(path, start, length),
        status_code=206,
        media_type=media_type,
        headers=headers,
    )


def safe_upload_path(upload_dir: Path, job_id: str, extension: str) -> Path:
    """Never reuse the client's filename on disk."""
    cleaned = extension.lower() if extension.lower() in {".mp4", ".mov", ".webm"} else ".mp4"
    path = upload_dir / f"{job_id}{cleaned}"
    resolved = path.resolve()
    if resolved.parent != upload_dir.resolve():
        raise VideoValidationError("The upload could not be stored safely.")
    return resolved


def extension_of(filename: str | None) -> str:
    if not filename:
        return ""
    return os.path.splitext(filename)[1].lower()
