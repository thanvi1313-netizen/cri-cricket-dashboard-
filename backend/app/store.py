"""In-memory job registry for the highlights service.

Jobs live in this process only. The important artefacts (the uploaded video and
the rendered MP4s) live on disk, and the registry is cleared whenever uvicorn
restarts. That is deliberate: no database is needed for a single-user local
service, and stale uploads are removed by the expiry sweep.
"""

from __future__ import annotations

import shutil
import threading
import time
import uuid
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any


@dataclass
class Job:
    id: str
    directory: Path
    video_path: Path
    original_name: str
    video: dict[str, Any]
    match: dict[str, Any]
    preferences: dict[str, Any]
    scoreboard_region: dict[str, Any] | None = None
    scoreboard_frame: float | None = None
    status: str = "queued"
    progress: int = 0
    stage: str = "Queued for analysis"
    message: str = ""
    error: str | None = None
    events: list[dict[str, Any]] = field(default_factory=list)
    clips: list[dict[str, Any]] = field(default_factory=list)
    combined: dict[str, Any] | None = None
    notes: list[str] = field(default_factory=list)
    detection: dict[str, Any] | None = None
    cancel_event: threading.Event = field(default_factory=threading.Event)
    created_at: float = field(default_factory=time.time)
    updated_at: float = field(default_factory=time.time)

    @property
    def cancelled(self) -> bool:
        return self.cancel_event.is_set()

    @property
    def terminal(self) -> bool:
        return self.status in {"completed", "failed", "cancelled"}


class JobStore:
    def __init__(self) -> None:
        self._jobs: dict[str, Job] = {}
        self._lock = threading.RLock()

    # -- creation / lookup -------------------------------------------------
    def create(
        self,
        *,
        directory: Path,
        video_path: Path,
        original_name: str,
        video: dict[str, Any],
        match: dict[str, Any],
        preferences: dict[str, Any],
        scoreboard_region: dict[str, Any] | None = None,
        scoreboard_frame: float | None = None,
    ) -> Job:
        job = Job(
            id=uuid.uuid4().hex,
            directory=directory,
            video_path=video_path,
            original_name=original_name,
            video=video,
            match=match,
            preferences=preferences,
            scoreboard_region=scoreboard_region,
            scoreboard_frame=scoreboard_frame,
        )
        with self._lock:
            self._jobs[job.id] = job
        return job

    def get(self, job_id: str) -> Job | None:
        with self._lock:
            return self._jobs.get(job_id)

    def all(self) -> list[Job]:
        with self._lock:
            return list(self._jobs.values())

    # -- mutation ----------------------------------------------------------
    def update(self, job_id: str, **fields: Any) -> Job | None:
        """Patch a job snapshot. A cancelled job is never resurrected."""
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                return None

            requested_status = fields.get("status")
            if job.cancel_event.is_set() and requested_status in {"queued", "processing", "completed"}:
                return job

            for key, value in fields.items():
                if hasattr(job, key):
                    setattr(job, key, value)
            job.updated_at = time.time()
            return job

    def cancel(self, job_id: str) -> Job | None:
        with self._lock:
            job = self._jobs.get(job_id)
            if job is None:
                return None

            job.cancel_event.set()
            if job.status in {"queued", "processing"}:
                job.status = "cancelled"
                job.stage = "Cancelled"
                job.message = "Processing was cancelled."
            job.updated_at = time.time()
            return job

    def remove(self, job_id: str) -> Job | None:
        with self._lock:
            job = self._jobs.pop(job_id, None)
        if job is not None:
            remove_job_files(job)
        return job

    # -- serialisation -----------------------------------------------------
    @staticmethod
    def snapshot(job: Job) -> dict[str, Any]:
        return {
            "id": job.id,
            "status": job.status,
            "progress": int(job.progress),
            "stage": job.stage,
            "message": job.message,
            "error": job.error,
            "events": [dict(event) for event in job.events],
            "clips": [dict(clip) for clip in job.clips],
            "combined": dict(job.combined) if job.combined else None,
            "notes": list(job.notes),
            "detection": dict(job.detection) if job.detection else None,
            "video": dict(job.video) if job.video else None,
            "match": dict(job.match),
            "preferences": dict(job.preferences),
            "scoreboard_region": dict(job.scoreboard_region) if job.scoreboard_region else None,
            "scoreboard_frame": job.scoreboard_frame,
            "created_at": job.created_at,
            "updated_at": job.updated_at,
        }

    # -- housekeeping ------------------------------------------------------
    def purge_expired(self, ttl_seconds: float, upload_dir: Path) -> int:
        now = time.time()
        expired: list[Job] = []

        with self._lock:
            for job_id, job in list(self._jobs.items()):
                if job.terminal and now - job.updated_at > ttl_seconds:
                    job.cancel_event.set()
                    expired.append(self._jobs.pop(job_id))
                elif not job.terminal and now - job.updated_at > ttl_seconds * 4:
                    # A wedged job should not pin its files forever either.
                    job.cancel_event.set()
                    expired.append(self._jobs.pop(job_id))

        for job in expired:
            remove_job_files(job)

        # Orphaned uploads (for example a crash mid-copy) are swept as well.
        if upload_dir.exists():
            for path in upload_dir.glob("*"):
                try:
                    if path.is_file() and now - path.stat().st_mtime > ttl_seconds:
                        path.unlink(missing_ok=True)
                except OSError:
                    continue

        return len(expired)


def remove_job_files(job: Job) -> None:
    shutil.rmtree(job.directory, ignore_errors=True)
    try:
        job.video_path.unlink(missing_ok=True)
    except OSError:
        pass
