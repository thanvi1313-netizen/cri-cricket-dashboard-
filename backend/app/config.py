"""Runtime configuration for the CricIQ highlights service.

Every value can be overridden with an environment variable so local testing can
use tighter limits (for example a 30 second duration cap) without editing code.
Nothing here reads a .env file: set variables in the shell before starting
uvicorn.
"""

from __future__ import annotations

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent


def _env_int(name: str, default: int) -> int:
    raw = os.environ.get(name)
    if not raw:
        return default
    try:
        return int(float(raw))
    except ValueError:
        return default


def _env_float(name: str, default: float) -> float:
    raw = os.environ.get(name)
    if not raw:
        return default
    try:
        return float(raw)
    except ValueError:
        return default


def _env_bool(name: str, default: bool) -> bool:
    raw = os.environ.get(name)
    if raw is None or raw.strip() == "":
        return default
    return raw.strip().lower() not in {"0", "false", "no", "off"}


def _env_list(name: str, default: list[str]) -> list[str]:
    raw = os.environ.get(name)
    if not raw:
        return default
    return [item.strip().rstrip("/") for item in raw.split(",") if item.strip()]


class Settings:
    """One immutable-ish snapshot of the service configuration."""

    def __init__(self) -> None:
        self.data_dir = Path(os.environ.get("CRICIQ_DATA_DIR") or BASE_DIR / "data").expanduser()
        self.upload_dir = self.data_dir / "uploads"
        self.jobs_dir = self.data_dir / "jobs"

        self.max_upload_bytes = _env_int("CRICIQ_MAX_UPLOAD_MB", 2048) * 1024 * 1024
        self.max_duration_seconds = _env_float("CRICIQ_MAX_DURATION_MINUTES", 180.0) * 60.0
        self.job_ttl_seconds = _env_float("CRICIQ_JOB_TTL_MINUTES", 60.0) * 60.0
        self.cleanup_interval_seconds = _env_float("CRICIQ_CLEANUP_INTERVAL_MINUTES", 5.0) * 60.0

        self.allowed_origins = _env_list(
            "CRICIQ_ALLOWED_ORIGINS",
            ["http://localhost:5173", "http://127.0.0.1:5173"],
        )

        self.ffmpeg_bin = os.environ.get("CRICIQ_FFMPEG_BIN") or "ffmpeg"
        self.ffprobe_bin = os.environ.get("CRICIQ_FFPROBE_BIN") or "ffprobe"

        # Analysis sampling. Three frames a second at 160 px is enough for motion
        # and scene-change heuristics while staying quick on long recordings.
        self.analysis_fps = max(1, _env_int("CRICIQ_ANALYSIS_FPS", 3))
        self.analysis_width = max(64, _env_int("CRICIQ_ANALYSIS_WIDTH", 160))
        self.bin_seconds = max(0.2, _env_float("CRICIQ_BIN_SECONDS", 0.5))
        self.audio_sample_rate = max(4000, _env_int("CRICIQ_AUDIO_RATE", 8000))

        # Detection tuning.
        self.pre_roll_seconds = max(0.0, _env_float("CRICIQ_PRE_ROLL_SECONDS", 6.0))
        self.post_roll_seconds = max(0.0, _env_float("CRICIQ_POST_ROLL_SECONDS", 8.0))
        self.min_clip_seconds = max(1.0, _env_float("CRICIQ_MIN_CLIP_SECONDS", 2.5))
        self.merge_gap_seconds = max(0.0, _env_float("CRICIQ_MERGE_GAP_SECONDS", 1.5))
        self.min_peak_gap_seconds = max(1.0, _env_float("CRICIQ_MIN_PEAK_GAP_SECONDS", 4.0))
        # The combined score is a weighted average of independently normalised signals, so
        # its range is roughly 0-0.4 rather than 0-1. The floor rejects flat recordings;
        # the percentile keeps the bar relative to each recording's own excitement level.
        self.score_threshold_floor = min(
            0.95, max(0.02, _env_float("CRICIQ_SCORE_THRESHOLD", 0.15))
        )
        self.peak_percentile = min(99.0, max(50.0, _env_float("CRICIQ_PEAK_PERCENTILE", 90.0)))
        self.min_score_spread = max(0.0, _env_float("CRICIQ_MIN_SCORE_SPREAD", 0.02))
        self.max_clips = max(1, _env_int("CRICIQ_MAX_CLIPS", 10))

        # Scoreboard OCR. The overlay is located once, then only re-read when its
        # pixels change, which keeps a CPU-only machine responsive.
        self.ocr_enabled = _env_bool("CRICIQ_OCR_ENABLED", True)
        self.ocr_width = max(480, _env_int("CRICIQ_OCR_WIDTH", 960))
        self.ocr_discovery_frames = max(4, _env_int("CRICIQ_OCR_DISCOVERY_FRAMES", 24))
        self.ocr_interval_seconds = max(0.5, _env_float("CRICIQ_OCR_INTERVAL_SECONDS", 1.0))
        self.ocr_force_interval_seconds = max(
            self.ocr_interval_seconds,
            _env_float("CRICIQ_OCR_FORCE_INTERVAL_SECONDS", 4.0),
        )
        self.ocr_change_threshold = max(0.05, _env_float("CRICIQ_OCR_CHANGE_THRESHOLD", 1.2))
        self.ocr_appearance_distance = max(2.0, _env_float("CRICIQ_OCR_APPEARANCE_DISTANCE", 16.0))
        self.ocr_min_region_score = max(0.0, _env_float("CRICIQ_OCR_MIN_REGION_SCORE", 1.0))
        # Before a baseline score exists, keep sampling on a timer even when the
        # crop looks unchanged: a recording can open with a title graphic, an
        # advert or a replay, and the live scoreboard only appears later.
        self.ocr_baseline_interval_seconds = max(
            0.5, _env_float("CRICIQ_OCR_BASELINE_INTERVAL_SECONDS", 2.0)
        )

        # Scoreboard moments need less tail than an excitement-only peak.
        self.score_pre_roll_seconds = max(0.0, _env_float("CRICIQ_SCORE_PRE_ROLL_SECONDS", 8.0))
        self.score_post_roll_seconds = max(0.0, _env_float("CRICIQ_SCORE_POST_ROLL_SECONDS", 5.0))
        self.ocr_merge_window_seconds = max(
            1.0, _env_float("CRICIQ_OCR_MERGE_WINDOW_SECONDS", 4.0)
        )

        # FFmpeg encoding of clips / the combined reel.
        self.video_crf = max(0, _env_int("CRICIQ_VIDEO_CRF", 23))
        self.video_preset = os.environ.get("CRICIQ_VIDEO_PRESET") or "veryfast"
        self.render_timeout_seconds = max(
            60.0, _env_float("CRICIQ_RENDER_TIMEOUT_SECONDS", 1800.0)
        )

    @property
    def allowed_extensions(self) -> set[str]:
        return {".mp4", ".mov", ".webm"}

    @property
    def allowed_container_names(self) -> set[str]:
        # ffprobe reports mov files as "mov,mp4,m4a,3gp,3g2,mj2".
        return {"mp4", "mov", "webm", "matroska"}

    @property
    def allowed_preferences(self) -> set[str]:
        return {"wickets", "fours", "sixes", "keyMoments"}

    def ensure_dirs(self) -> None:
        self.upload_dir.mkdir(parents=True, exist_ok=True)
        self.jobs_dir.mkdir(parents=True, exist_ok=True)


settings = Settings()
