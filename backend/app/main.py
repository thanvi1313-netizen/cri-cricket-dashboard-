"""CricIQ local highlights API.

Run locally only:
    .venv\\Scripts\\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
"""

from __future__ import annotations

import asyncio
import json
import logging
import re
import shutil
import uuid
from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from datetime import date
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator
from starlette.concurrency import run_in_threadpool

from .config import Settings, settings
from .media import (
    MediaToolError,
    VideoValidationError,
    extension_of,
    media_response,
    probe_video,
    safe_upload_path,
)
from .ocr import ocr_status
from .pipeline import run_pipeline
from .store import JobStore

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
log = logging.getLogger("criciq.api")

JOB_ID_PATTERN = re.compile(r"^[0-9a-f]{32}$")
FILE_PATTERN = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,80}$")
CHUNK_SIZE = 1024 * 1024
FORMAT_CHOICES = ("ODI", "T20", "Test")

store = JobStore()


class MatchInfo(BaseModel):
    model_config = ConfigDict(extra="ignore")

    title: str = Field(min_length=1, max_length=120)
    teamA: str = Field(min_length=1, max_length=60)
    teamB: str = Field(min_length=1, max_length=60)
    format: Literal["ODI", "T20", "Test"] = "ODI"
    date: str | None = None
    venue: str | None = Field(default=None, max_length=120)

    @field_validator("title", "teamA", "teamB", mode="before")
    @classmethod
    def _strip_required(cls, value):
        if value is None:
            return value
        text = str(value).strip()
        if not text:
            raise ValueError("must not be empty")
        return text

    @field_validator("venue", mode="before")
    @classmethod
    def _strip_optional(cls, value):
        if value is None:
            return None
        text = str(value).strip()
        return text or None

    @field_validator("date", mode="before")
    @classmethod
    def _check_date(cls, value):
        if value is None or str(value).strip() == "":
            return None
        text = str(value).strip()
        try:
            date.fromisoformat(text)
        except ValueError as exc:
            raise ValueError("must be a valid YYYY-MM-DD date") from exc
        if date.fromisoformat(text) > date.today():
            raise ValueError("cannot be in the future")
        return text


class PreferencePayload(BaseModel):
    model_config = ConfigDict(extra="ignore")

    events: list[str] = Field(default_factory=list)


class RegionBox(BaseModel):
    """A manual scoreboard crop in normalised frame coordinates (0-1)."""

    model_config = ConfigDict(extra="ignore")

    x: float = Field(ge=0.0, le=0.99)
    y: float = Field(ge=0.0, le=0.99)
    width: float = Field(gt=0.0, le=1.0)
    height: float = Field(gt=0.0, le=1.0)

    @field_validator("width", "height")
    @classmethod
    def _minimum_size(cls, value: float) -> float:
        if value < 0.01:
            raise ValueError("must cover at least 1% of the frame")
        return value


class ScoreboardSelection(BaseModel):
    model_config = ConfigDict(extra="ignore")

    region: RegionBox | None = None
    # Timestamp (seconds) of the frame the region was drawn on. Discovery
    # starts there but still searches the rest of the recording.
    frame: float | None = Field(default=None, ge=0.0)


def _format_validation(exc: ValidationError, label: str) -> str:
    first = exc.errors()[0]
    field = ".".join(str(part) for part in first.get("loc", ()) if part != "body") or "payload"
    message = str(first.get("msg") or "is invalid").replace("Value error, ", "")
    return f"{label} are invalid: {field} {message}."


def _parse_json_form(raw: str, label: str) -> dict:
    try:
        parsed = json.loads(raw or "{}")
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail=f"{label} must be a JSON object.") from exc
    if not isinstance(parsed, dict):
        raise HTTPException(status_code=400, detail=f"{label} must be a JSON object.")
    return parsed


def _parse_match(raw: str) -> dict:
    payload = _parse_json_form(raw, "Match details")
    try:
        match = MatchInfo.model_validate(payload)
    except ValidationError as exc:
        raise HTTPException(status_code=400, detail=_format_validation(exc, "Match details")) from exc

    if match.teamA.lower() == match.teamB.lower():
        raise HTTPException(status_code=400, detail="Team 1 and Team 2 must be different teams.")

    return match.model_dump()


def _parse_preferences(raw: str) -> dict:
    payload = _parse_json_form(raw, "Highlight preferences")
    try:
        preferences = PreferencePayload.model_validate(payload)
    except ValidationError as exc:
        raise HTTPException(
            status_code=400, detail=_format_validation(exc, "Highlight preferences")
        ) from exc

    allowed = settings.allowed_preferences
    unknown = sorted({item for item in preferences.events if item not in allowed})
    if unknown:
        raise HTTPException(
            status_code=400,
            detail=(
                "Highlight preferences contain unsupported categories: "
                + ", ".join(unknown)
                + f". Allowed values: {', '.join(sorted(allowed))}."
            ),
        )

    ordered = [item for item in dict.fromkeys(preferences.events)]
    return {"events": ordered}


def _parse_scoreboard(raw: str) -> dict | None:
    """Parse the optional manually selected scoreboard region."""
    if not raw or raw.strip() in {"", "{}", "null"}:
        return None

    payload = _parse_json_form(raw, "Scoreboard region")
    if payload.get("region") is None:
        return None

    try:
        selection = ScoreboardSelection.model_validate(payload)
    except ValidationError as exc:
        raise HTTPException(
            status_code=400, detail=_format_validation(exc, "Scoreboard region")
        ) from exc

    region = selection.region
    if region is None:
        return None
    if region.x + region.width > 1.0001 or region.y + region.height > 1.0001:
        raise HTTPException(
            status_code=400,
            detail="Scoreboard region must stay inside the video frame.",
        )
    return {"region": region.model_dump(), "frame": selection.frame}


def _tool_available(binary: str) -> bool:
    if Path(binary).is_file():
        return True
    return shutil.which(binary) is not None


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.ensure_dirs()
    removed = store.purge_expired(settings.job_ttl_seconds, settings.upload_dir)
    if removed:
        log.info("Removed %s expired job(s) on startup", removed)

    executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="criciq-job")
    app.state.executor = executor

    async def cleanup_loop() -> None:
        while True:
            await asyncio.sleep(settings.cleanup_interval_seconds)
            try:
                await run_in_threadpool(
                    store.purge_expired, settings.job_ttl_seconds, settings.upload_dir
                )
            except Exception:  # noqa: BLE001 - housekeeping must not kill the server
                log.exception("Cleanup sweep failed")

    cleanup_task = asyncio.create_task(cleanup_loop())

    try:
        yield
    finally:
        cleanup_task.cancel()
        for job in store.all():
            job.cancel_event.set()
        executor.shutdown(wait=False, cancel_futures=True)


app = FastAPI(
    title="CricIQ Highlights API",
    version="2.3.0",
    description=(
        "Local cricket highlight detection: FFmpeg/OpenCV signals, scoreboard OCR and "
        "rule-based wicket, four and six classification."
    ),
    lifespan=lifespan,
)


@app.middleware("http")
async def reject_oversized_bodies(request: Request, call_next):
    if request.method == "POST" and request.url.path == "/api/highlights/jobs":
        declared = request.headers.get("content-length")
        if declared and declared.isdigit():
            if int(declared) > settings.max_upload_bytes + 8 * 1024 * 1024:
                limit_gb = settings.max_upload_bytes / (1024**3)
                return JSONResponse(
                    status_code=413,
                    content={
                        "detail": (
                            f"That upload is larger than the {limit_gb:.0f} GB limit. Trim the "
                            "recording before uploading it."
                        )
                    },
                )
    return await call_next(request)


app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "DELETE", "OPTIONS"],
    allow_headers=["*"],
    expose_headers=["Content-Range", "Content-Length", "Content-Disposition", "Accept-Ranges"],
    max_age=600,
)


@app.get("/")
async def index() -> dict:
    return {
        "service": "CricIQ highlights API",
        "docs": "/docs",
        "health": "/api/health",
        "jobs": "/api/highlights/jobs",
    }


@app.get("/api/health")
async def health() -> dict:
    jobs = store.all()
    ocr = ocr_status()
    return {
        "status": "ok",
        "service": "criciq-highlights",
        "version": app.version,
        "ffmpeg": _tool_available(settings.ffmpeg_bin),
        "ffprobe": _tool_available(settings.ffprobe_bin),
        "opencv": _opencv_version(),
        "ocr": ocr["available"],
        "ocr_engine": ocr["engine"],
        "ocr_error": ocr["error"],
        "ocr_enabled": settings.ocr_enabled,
        "max_upload_mb": settings.max_upload_bytes // (1024 * 1024),
        "max_duration_minutes": round(settings.max_duration_seconds / 60),
        "allowed_origins": settings.allowed_origins,
        "max_clips": settings.max_clips,
        "active_jobs": sum(1 for job in jobs if not job.terminal),
        "jobs": len(jobs),
    }


def _opencv_version() -> str | None:
    try:
        import cv2
    except ImportError:
        return None
    return getattr(cv2, "__version__", "unknown")


@app.post("/api/highlights/jobs", status_code=202)
async def create_job(
    video: UploadFile = File(...),
    match: str = Form("{}"),
    preferences: str = Form("{}"),
    scoreboard: str = Form("{}"),
) -> dict:
    original_name = (video.filename or "recording").replace("\\", "/").split("/")[-1][:200]
    extension = extension_of(original_name)
    if extension not in settings.allowed_extensions:
        raise HTTPException(
            status_code=415,
            detail="That file type is not supported. Upload an MP4, MOV or WebM recording.",
        )

    parsed_match = _parse_match(match)
    parsed_preferences = _parse_preferences(preferences)
    parsed_scoreboard = _parse_scoreboard(scoreboard)

    settings.ensure_dirs()
    job_id = uuid.uuid4().hex
    destination = safe_upload_path(settings.upload_dir, job_id, extension)

    written = 0
    try:
        with destination.open("wb") as sink:
            while True:
                chunk = await video.read(CHUNK_SIZE)
                if not chunk:
                    break
                written += len(chunk)
                if written > settings.max_upload_bytes:
                    raise HTTPException(
                        status_code=413,
                        detail=(
                            "That upload is larger than the "
                            f"{settings.max_upload_bytes / (1024**3):.0f} GB limit. Trim the "
                            "recording before uploading it."
                        ),
                    )
                sink.write(chunk)
    except BaseException:
        destination.unlink(missing_ok=True)
        raise
    finally:
        await video.close()

    if written == 0:
        destination.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail="That upload was empty (0 bytes).")

    try:
        metadata = await run_in_threadpool(probe_video, destination, settings)
    except MediaToolError as exc:
        destination.unlink(missing_ok=True)
        log.error("FFprobe unavailable: %s", exc)
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    except VideoValidationError as exc:
        destination.unlink(missing_ok=True)
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    job_directory = settings.jobs_dir / job_id
    job_directory.mkdir(parents=True, exist_ok=True)

    job = store.create(
        directory=job_directory,
        video_path=destination,
        original_name=original_name,
        video=metadata,
        match=parsed_match,
        preferences=parsed_preferences,
        scoreboard_region=parsed_scoreboard["region"] if parsed_scoreboard else None,
        scoreboard_frame=parsed_scoreboard["frame"] if parsed_scoreboard else None,
    )

    app.state.executor.submit(run_pipeline, job.id, store, settings)
    log.info("Accepted job %s (%s, %.1fs)", job.id, original_name, metadata["duration"])

    return store.snapshot(job)


@app.get("/api/highlights/jobs/{job_id}")
async def read_job(job_id: str) -> dict:
    if not JOB_ID_PATTERN.match(job_id):
        raise HTTPException(status_code=404, detail="That analysis job could not be found.")
    job = store.get(job_id)
    if job is None:
        raise HTTPException(
            status_code=404,
            detail="That analysis job is no longer available. Jobs expire after the retention window.",
        )
    return store.snapshot(job)


@app.delete("/api/highlights/jobs/{job_id}")
async def cancel_job(job_id: str) -> dict:
    if not JOB_ID_PATTERN.match(job_id):
        raise HTTPException(status_code=404, detail="That analysis job could not be found.")
    job = store.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="That analysis job could not be found.")

    if job.terminal:
        store.remove(job.id)
    else:
        store.cancel(job.id)

    return {"id": job_id, "status": "cancelled"}


@app.get("/api/highlights/jobs/{job_id}/files/{filename}")
async def read_job_file(job_id: str, filename: str, request: Request, download: bool = False):
    if not JOB_ID_PATTERN.match(job_id) or not FILE_PATTERN.match(filename):
        raise HTTPException(status_code=404, detail="That highlight file could not be found.")

    job = store.get(job_id)
    if job is None:
        raise HTTPException(status_code=404, detail="That highlight file could not be found.")

    path = (job.directory / filename).resolve()
    if path.parent != job.directory.resolve() or not path.is_file():
        raise HTTPException(status_code=404, detail="That highlight file could not be found.")

    return media_response(path, request, filename=filename, attachment=download)
