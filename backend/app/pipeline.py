"""Background processing pipeline: validate -> analyse -> OCR -> classify -> render."""

from __future__ import annotations

import logging
import shutil
import time
from typing import Callable

from .classification import CATEGORY_LABELS, build_events
from .config import Settings
from .detection import extract_features, heuristic_events
from .media import (
    JobCancelled,
    MediaProcessingError,
    VideoValidationError,
    concat_clips,
    render_clip,
)
from .ocr import analyse_scoreboard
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


def _format_counts(counts: dict | None) -> str:
    if not counts:
        return ""
    parts = [
        f"{count} {CATEGORY_LABELS.get(category, category)}"
        for category, count in counts.items()
        if count
    ]
    return ", ".join(parts)


def _empty_message(summary: dict) -> str:
    excluded = _format_counts(summary.get("excluded_categories"))
    if excluded:
        return (
            "No moments matched the selected highlight preferences. The analysis did detect "
            f"{excluded}; widen the preferences to include them."
        )
    if not summary.get("scoreboard_detected"):
        return (
            "No highlight moments were detected. No readable scoreboard overlay was found and no "
            "audio, motion or scene-change spike passed the detection threshold."
        )
    if summary.get("score_changes"):
        return (
            "The scoreboard was read, but its changes were run-only updates or could not be "
            "validated as a wicket, four or six, and no excitement peak passed the threshold."
        )
    return (
        "No wicket, four, six or key moment was detected in this recording. The scoreboard was "
        "found, but no score change and no excitement spike passed the detection threshold."
    )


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
        message="Inspecting the recording, reading the scoreboard and extracting signals.",
    )

    last_percent = {"value": 3}

    def make_reporter(low: int, high: int, stage: str) -> Callable[[float], None]:
        def report(fraction: float) -> None:
            clamped = max(0.0, min(1.0, float(fraction)))
            percent = int(low + clamped * (high - low))
            if percent - last_percent["value"] >= 2 or percent >= high:
                last_percent["value"] = percent
                store.update(
                    job.id,
                    progress=percent,
                    stage=f"{stage} — {int(clamped * 100)}%",
                )

        return report

    features = extract_features(
        job.video_path,
        duration=job.video["duration"],
        width=job.video["width"],
        height=job.video["height"],
        has_audio=bool(job.video.get("has_audio")),
        settings=settings,
        cancel_event=job.cancel_event,
        progress=make_reporter(6, 48, "Analysing audio, motion and scene changes"),
    )

    if job.cancelled:
        raise JobCancelled()

    manual_region = None
    if job.scoreboard_region:
        manual_region = (
            float(job.scoreboard_region["x"]),
            float(job.scoreboard_region["y"]),
            float(job.scoreboard_region["width"]),
            float(job.scoreboard_region["height"]),
        )

    store.update(
        job.id,
        progress=48,
        stage=(
            "Reading the manually selected scoreboard region"
            if manual_region
            else "Locating the scoreboard overlay"
        ),
    )
    scoreboard = analyse_scoreboard(
        job.video_path,
        job.video,
        settings,
        cancel_event=job.cancel_event,
        progress=make_reporter(49, 74, "Reading the scoreboard overlay"),
        manual_region=manual_region,
        manual_frame_time=job.scoreboard_frame,
        debug_dir=job.directory,
    )

    if job.cancelled:
        raise JobCancelled()

    if scoreboard.detected:
        store.update(
            job.id,
            progress=75,
            stage=f"Scoreboard found in the {scoreboard.region_label or 'frame'}; tracking score changes",
        )

    heuristic, heuristic_notes = heuristic_events(features, settings)

    if job.cancelled:
        raise JobCancelled()

    store.update(job.id, progress=77, stage="Classifying wickets, fours, sixes and key moments")
    events, notes, summary = build_events(
        features,
        heuristic,
        heuristic_notes,
        scoreboard,
        settings,
        job.preferences,
    )

    # Annotated OCR crops live in the job directory and are served by the same
    # attachment route as clips, so the UI can show what was actually read.
    summary = dict(summary)
    summary["debug_images"] = [
        {
            **item,
            "url": f"/api/highlights/jobs/{job.id}/files/{item['filename']}",
        }
        for item in summary.get("debug_images") or []
    ]

    if job.cancelled:
        raise JobCancelled()

    store.update(job.id, events=events, notes=notes, detection=summary, progress=78)

    if not events:
        store.update(
            job.id,
            status="completed",
            progress=100,
            stage="No highlights detected",
            message=_empty_message(summary),
            clips=[],
            combined=None,
        )
        # Keep the OCR debug crops for review, but remove any rendered video.
        for leftover in job.directory.glob("*.mp4"):
            try:
                leftover.unlink(missing_ok=True)
            except OSError:
                pass
        if job.directory.exists() and not any(job.directory.iterdir()):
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
            progress=78 + int(18 * index / total_events),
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

    counts = _format_counts(summary.get("categories"))
    message = f"{len(clips)} highlight clip(s) generated"
    if counts:
        message += f" — {counts}"

    store.update(
        job.id,
        status="completed",
        progress=100,
        stage="Highlights ready",
        message=message + ".",
        clips=[dict(item) for item in clips],
        combined=combined,
        events=[dict(item) for item in events],
    )
