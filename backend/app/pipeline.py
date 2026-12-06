"""Background processing pipeline: validate -> analyse -> detect -> render."""

from __future__ import annotations

import logging
import shutil
import time
from pathlib import Path

from .config import Settings
from .detection import detect_highlights, extract_features
from .media import (
    JobCancelled,
    MediaProcessingError,
    VideoValidationError,
    concat_clips,
    render_clip,
)
from .store import Job, JobStore, remove_job_files

log = logging.getLogger("criciq.pipeline")


def _clip_entry(job_id: str, filename: str, label: str, start: float, end: float, size: int) -> dict:
    url = f"/api/highlights/jobs/{job_id}/files/{filename}"
    return {
        "id": filename.removesuffix(".mp4"),
        "label": label,
        "filename": filename,
        "start": round(start, 2),
        "end": round(end, 2),
        "duration": round(end - start, 2),
        "size_bytes": size,
        "url": url,
        "download_url": f"{url}?download=1",
    }


def _attachment(job_id: str, filename: str) -> dict:
    url = f"/api/highlights/jobs/{job_id}/files/{filename}"
    return {
        "filename": filename,
        "url": url,
        "download_url": f"{url}?download=1",
    }


def _cleanup_upload(job: Job) -> None:
    # On Windows a killed FFmpeg process can keep the file handle for a moment.
    for attempt in range(5):
        try:
            job.video_path.unlink(missing_ok=True)
            return
        except OSError:
            if attempt == 4:
                log.warning("Could not remove uploaded file %s", job.video_path)
                return
            time.sleep(0.3)


def _fail(job: Job, store: JobStore, message: str) -> None:
    store.update(
        job.id,
        status="failed",
        stage="Processing failed",
        error=message,
        message=message,
    )
    remove_job_files(job)


def run_pipeline(job_id: str, store: JobStore, settings: Settings) -> None:
    job = store.get(job_id)
    if job is None:
        return

    try:
        _process(job, store, settings)
    except JobCancelled:
        store.update(
            job.id,
            status="cancelled",
            stage="Cancelled",
            message="Processing was cancelled.",
            progress=job.progress,
        )
        remove_job_files(job)
    except VideoValidationError as exc:
        _fail(job, store, str(exc))
    except MediaProcessingError as exc:
        _fail(job, store, str(exc))
    except Exception as exc:  # noqa: BLE001 - a job must never die silently
        log.exception("Unexpected failure while processing job %s", job.id)
        _fail(job, store, f"The analysis service hit an unexpected error: {exc}")
    finally:
        _cleanup_upload(job)


def _process(job: Job, store: JobStore, settings: Settings) -> None:
    store.update(
        job.id,
        status="processing",
        progress=3,
        stage="Preparing the analysis pipeline",
        message="Inspecting the recording and extracting audio/video signals.",
    )

    last_percent = {"value": 3}

    def report(fraction: float) -> None:
        percent = int(8 + max(0.0, min(1.0, fraction)) * 57)
        if percent - last_percent["value"] >= 2:
            last_percent["value"] = percent
            store.update(
                job.id,
                progress=percent,
                stage=f"Analysing audio, motion and scene changes — {int(fraction * 100)}%",
            )

    features = extract_features(
        job.video_path,
        duration=job.video["duration"],
        width=job.video["width"],
        height=job.video["height"],
        has_audio=bool(job.video.get("has_audio")),
        settings=settings,
        cancel_event=job.cancel_event,
        progress=report,
    )

    if job.cancelled:
        raise JobCancelled()

    store.update(job.id, progress=66, stage="Scoring highlight candidates")
    events, notes = detect_highlights(features, settings, job.preferences)

    if job.cancelled:
        raise JobCancelled()

    store.update(job.id, events=events, notes=notes, progress=70)

    if not events:
        store.update(
            job.id,
            status="completed",
            progress=100,
            stage="No highlights detected",
            message=(
                "No highlight moments were detected in this recording. The heuristic engine found no "
                "audio, motion or scene-change spikes above its threshold."
            ),
            clips=[],
            combined=None,
        )
        shutil.rmtree(job.directory, ignore_errors=True)
        return

    clips: list[dict] = []
    total_events = len(events)
    store.update(job.id, stage=f"Rendering {total_events} highlight clip(s)")

    for index, event in enumerate(events, start=1):
        if job.cancelled:
            raise JobCancelled()

        filename = f"clip-{index:02d}.mp4"
        destination = job.directory / filename
        duration = max(0.5, float(event["end"]) - float(event["start"]))

        render_clip(
            source=job.video_path,
            start=float(event["start"]),
            duration=duration,
            destination=destination,
            settings=settings,
            cancel_event=job.cancel_event,
        )

        size = destination.stat().st_size
        clip = _clip_entry(
            job.id,
            filename,
            f"{event['event']} · {event['timestamp']:.0f}s",
            float(event["start"]),
            float(event["end"]),
            size,
        )
        clips.append(clip)
        event["clip"] = _attachment(job.id, filename)

        store.update(
            job.id,
            clips=[dict(item) for item in clips],
            events=[dict(item) for item in events],
            progress=72 + int(24 * index / total_events),
            stage=f"Rendered clip {index} of {total_events}",
        )

    if job.cancelled:
        raise JobCancelled()

    combined: dict | None = None
    store.update(job.id, progress=97, stage="Building the combined highlight reel")

    if len(clips) == 1:
        combined = {
            **_attachment(job.id, clips[0]["filename"]),
            "duration": clips[0]["duration"],
            "size_bytes": clips[0]["size_bytes"],
            "clip_count": 1,
        }
    else:
        reel_name = "highlights.mp4"
        reel_path = job.directory / reel_name
        concat_clips(
            clips=[job.directory / clip["filename"] for clip in clips],
            destination=reel_path,
            settings=settings,
            cancel_event=job.cancel_event,
        )
        combined = {
            **_attachment(job.id, reel_name),
            "duration": round(sum(clip["duration"] for clip in clips), 2),
            "size_bytes": reel_path.stat().st_size,
            "clip_count": len(clips),
        }

    store.update(
        job.id,
        status="completed",
        progress=100,
        stage="Highlights ready",
        message=f"{len(clips)} potential highlight clip(s) generated from the uploaded recording.",
        clips=[dict(item) for item in clips],
        combined=combined,
        events=[dict(item) for item in events],
    )
