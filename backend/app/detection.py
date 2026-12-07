"""Heuristic highlight detection.

This engine listens for excitement and looks for movement, it does not know what
cricket actually looks like. Every detection is therefore a **potential key
moment**, never a claim that a wicket, four or six happened. The scoring is kept
in separate, named signal arrays so a trained event classifier can replace or
supplement it later without touching the upload, rendering or API layers.
"""

from __future__ import annotations

import subprocess
import tempfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Callable

import cv2
import numpy as np

from .config import Settings
from .media import JobCancelled, VideoValidationError

ProgressCallback = Callable[[float], None]


@dataclass
class FeatureTrack:
    duration: float
    bin_seconds: float
    motion: np.ndarray
    scene: np.ndarray
    audio: np.ndarray | None
    crowd: np.ndarray | None
    audio_available: bool
    notes: list[str] = field(default_factory=list)


def _kill_process(process: subprocess.Popen) -> None:
    """Kill FFmpeg and wait so Windows releases the source file handle."""
    try:
        process.kill()
        process.wait(timeout=5)
    except (OSError, subprocess.TimeoutExpired):
        pass


def _read_exact(stream, size: int) -> bytes | None:
    chunks: list[bytes] = []
    remaining = size
    while remaining > 0:
        data = stream.read(remaining)
        if not data:
            return None
        chunks.append(data)
        remaining -= len(data)
    return b"".join(chunks)


def _video_command(path: Path, settings: Settings, width: int, height: int) -> list[str]:
    return [
        settings.ffmpeg_bin,
        "-hide_banner",
        "-nostdin",
        "-v",
        "error",
        "-i",
        str(path),
        "-an",
        "-vf",
        f"fps={settings.analysis_fps},scale={width}:{height},format=gray",
        "-f",
        "rawvideo",
        "pipe:1",
    ]


def _extract_video_signals(
    path: Path,
    *,
    duration: float,
    width: int,
    height: int,
    settings: Settings,
    cancel_event,
    progress: ProgressCallback,
) -> tuple[np.ndarray, np.ndarray]:
    bin_count = max(1, int(np.ceil(duration / settings.bin_seconds)))
    motion_sum = np.zeros(bin_count, dtype=np.float64)
    motion_count = np.zeros(bin_count, dtype=np.float64)
    scene_peak = np.zeros(bin_count, dtype=np.float64)

    analysis_width = settings.analysis_width
    analysis_height = max(2, int(round(analysis_width * height / max(1, width))))
    analysis_height -= analysis_height % 2
    frame_bytes = analysis_width * analysis_height

    expected_total = max(1, int(duration * settings.analysis_fps))
    command = _video_command(path, settings, analysis_width, analysis_height)

    with tempfile.TemporaryFile(mode="w+", encoding="utf-8", errors="replace") as error_log:
        try:
            process = subprocess.Popen(
                command,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=error_log,
            )
        except FileNotFoundError as exc:
            raise VideoValidationError(
                "FFmpeg is not available, so the recording cannot be analysed."
            ) from exc

        assert process.stdout is not None
        previous: np.ndarray | None = None
        previous_hist: np.ndarray | None = None
        frame_index = 0

        try:
            while True:
                if cancel_event is not None and cancel_event.is_set():
                    _kill_process(process)
                    raise JobCancelled()

                buffer = _read_exact(process.stdout, frame_bytes)
                if buffer is None:
                    break

                frame = np.frombuffer(buffer, dtype=np.uint8).reshape(
                    analysis_height, analysis_width
                )

                if previous is not None:
                    motion = float(cv2.mean(cv2.absdiff(frame, previous))[0]) / 255.0
                    histogram = cv2.calcHist([frame], [0], None, [32], [0, 256])
                    cv2.normalize(histogram, histogram, alpha=1.0, beta=0.0, norm_type=cv2.NORM_L1)

                    if previous_hist is not None:
                        scene = float(cv2.compareHist(previous_hist, histogram, cv2.HISTCMP_BHATTACHARYYA))
                    else:
                        scene = 0.0

                    index = min(bin_count - 1, int(frame_index / settings.analysis_fps / settings.bin_seconds))
                    motion_sum[index] += motion
                    motion_count[index] += 1.0
                    if scene > scene_peak[index]:
                        scene_peak[index] = scene
                    previous_hist = histogram

                previous = frame
                frame_index += 1

                if frame_index % 12 == 0:
                    progress(min(0.85, frame_index / expected_total * 0.85))

                if frame_index > expected_total * 4 + 300:
                    # Guard against a bad fps report producing an endless loop.
                    break
        finally:
            process.stdout.close()
            if process.poll() is None:
                _kill_process(process)

        if frame_index < 2:
            error_log.seek(0)
            detail = " | ".join(
                line.strip() for line in error_log.read().splitlines() if line.strip()
            )[-220:]
            raise VideoValidationError(
                "No video frames could be decoded for analysis"
                + (f" ({detail})" if detail else "")
                + ". Try re-encoding the recording as H.264 MP4."
            )

    motion = np.divide(
        motion_sum,
        motion_count,
        out=np.zeros(bin_count, dtype=np.float64),
        where=motion_count > 0,
    )
    progress(0.9)
    return motion, scene_peak


def _extract_audio_signals(
    path: Path,
    *,
    duration: float,
    settings: Settings,
    cancel_event,
    progress: ProgressCallback,
) -> tuple[np.ndarray | None, np.ndarray | None]:
    bin_count = max(1, int(np.ceil(duration / settings.bin_seconds)))
    rate = settings.audio_sample_rate
    block_samples = max(256, int(rate * settings.bin_seconds))
    block_bytes = block_samples * 2

    rms = np.zeros(bin_count, dtype=np.float64)
    crowd = np.zeros(bin_count, dtype=np.float64)

    command = [
        settings.ffmpeg_bin,
        "-hide_banner",
        "-nostdin",
        "-v",
        "error",
        "-i",
        str(path),
        "-vn",
        "-ac",
        "1",
        "-ar",
        str(rate),
        "-f",
        "s16le",
        "pipe:1",
    ]

    try:
        process = subprocess.Popen(
            command,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        )
    except FileNotFoundError:
        return None, None

    assert process.stdout is not None
    frequencies = np.fft.rfftfreq(block_samples, d=1.0 / rate)
    high_band = frequencies >= 2000.0

    index = 0
    try:
        while index < bin_count:
            if cancel_event is not None and cancel_event.is_set():
                _kill_process(process)
                raise JobCancelled()

            buffer = _read_exact(process.stdout, block_bytes)
            if buffer is None:
                break

            samples = np.frombuffer(buffer, dtype=np.int16).astype(np.float32) / 32768.0
            if samples.size >= 256:
                rms[index] = float(np.sqrt(np.mean(samples * samples)))
                spectrum = np.fft.rfft(samples)
                energy = np.abs(spectrum) ** 2
                total = float(energy.sum())
                if total > 1e-9:
                    crowd[index] = float(energy[high_band].sum()) / total

            index += 1
            if index % 40 == 0:
                progress(0.9 + min(0.1, index / bin_count * 0.1))

        if index == 0:
            return None, None
    finally:
        process.stdout.close()
        if process.poll() is None:
            _kill_process(process)

    if not np.any(rms):
        # A silent track carries no usable excitement signal.
        return None, None

    # Trim to the real bin count (a short read stops before bin_count).
    if index < bin_count:
        rms = np.pad(rms, (0, bin_count - index), mode="constant")
        crowd = np.pad(crowd, (0, bin_count - index), mode="constant")

    return rms, crowd


def extract_features(
    path: Path,
    *,
    duration: float,
    width: int,
    height: int,
    has_audio: bool,
    settings: Settings,
    cancel_event=None,
    progress: ProgressCallback | None = None,
) -> FeatureTrack:
    report = progress or (lambda _value: None)
    notes: list[str] = []

    motion, scene = _extract_video_signals(
        path,
        duration=duration,
        width=width,
        height=height,
        settings=settings,
        cancel_event=cancel_event,
        progress=report,
    )

    audio: np.ndarray | None = None
    crowd: np.ndarray | None = None

    if has_audio:
        audio, crowd = _extract_audio_signals(
            path,
            duration=duration,
            settings=settings,
            cancel_event=cancel_event,
            progress=report,
        )
        if audio is None:
            notes.append(
                "The audio track could not be decoded, so scoring used motion and scene changes only."
            )
    else:
        notes.append("This recording has no audio track, so scoring used motion and scene changes only.")

    report(1.0)
    return FeatureTrack(
        duration=duration,
        bin_seconds=settings.bin_seconds,
        motion=motion,
        scene=scene,
        audio=audio,
        crowd=crowd,
        audio_available=audio is not None,
        notes=notes,
    )


# -- scoring -------------------------------------------------------------


def _normalise(values: np.ndarray) -> np.ndarray:
    if values.size == 0:
        return values
    cleaned = np.nan_to_num(values.astype(np.float64), nan=0.0, posinf=0.0, neginf=0.0)
    low = float(np.percentile(cleaned, 40))
    high = float(np.percentile(cleaned, 98))
    if high - low < 1e-6:
        return np.zeros_like(cleaned)
    return np.clip((cleaned - low) / (high - low), 0.0, 1.0)


def _smooth(values: np.ndarray, window: int = 3) -> np.ndarray:
    if values.size == 0 or window <= 1:
        return values
    kernel = np.ones(window, dtype=np.float64) / window
    return np.convolve(values, kernel, mode="same")


def _fit(values: np.ndarray | None, length: int) -> np.ndarray | None:
    """Trim or pad a signal so every track shares one timeline."""
    if values is None:
        return None
    flat = np.asarray(values, dtype=np.float64).reshape(-1)
    if flat.size >= length:
        return flat[:length]
    return np.pad(flat, (0, length - flat.size), mode="constant")


def normalised_signals(features: FeatureTrack) -> dict[str, np.ndarray | None]:
    """Put every signal on one 0-1 timeline and build the excitement score."""
    bin_count = max(
        len(features.motion),
        len(features.scene),
        len(features.audio) if features.audio is not None else 0,
    )
    if bin_count == 0:
        return {"audio": None, "crowd": None, "motion": None, "scene": None, "score": np.zeros(0)}

    motion = _fit(_smooth(_normalise(features.motion)), bin_count)
    scene = _fit(_smooth(_normalise(features.scene)), bin_count)
    audio = (
        _fit(_smooth(_normalise(features.audio)), bin_count)
        if features.audio is not None
        else None
    )
    crowd = (
        _fit(_smooth(_normalise(features.crowd)), bin_count)
        if features.crowd is not None
        else None
    )

    if audio is not None:
        score = (
            0.35 * audio
            + 0.15 * (crowd if crowd is not None else 0.0)
            + 0.3 * motion
            + 0.2 * scene
        )
    else:
        score = 0.6 * motion + 0.4 * scene

    return {
        "audio": audio,
        "crowd": crowd,
        "motion": motion,
        "scene": scene,
        "score": _smooth(np.asarray(score, dtype=np.float64), window=3),
    }


def _signal_breakdown(
    features: FeatureTrack,
    start_bin: int,
    end_bin: int,
    normalised: dict[str, np.ndarray | None],
) -> dict[str, float]:
    breakdown: dict[str, float] = {}
    for name, array in normalised.items():
        if array is None or array.size == 0:
            breakdown[name] = 0.0
            continue
        segment = array[start_bin : max(start_bin + 1, end_bin)]
        breakdown[name] = round(float(np.mean(segment)), 3) if segment.size else 0.0
    return breakdown


def heuristic_events(
    features: FeatureTrack,
    settings: Settings,
) -> tuple[list[dict], list[str]]:
    """Return excitement-only candidates, labelled as potential key moments."""
    bin_seconds = features.bin_seconds
    tracks = normalised_signals(features)
    score = tracks["score"]
    bin_count = int(score.size)
    motion, scene, audio, crowd = (
        tracks["motion"],
        tracks["scene"],
        tracks["audio"],
        tracks["crowd"],
    )

    if bin_count == 0:
        return [], ["No analysable frames were found in this recording."]

    spread = float(np.percentile(score, 95) - np.percentile(score, 50))
    if spread < settings.min_score_spread:
        return [], [
            "The audio, motion and scene-change signals were flat across this recording, so "
            "nothing was above the detection threshold."
        ]

    threshold = max(
        settings.score_threshold_floor,
        float(np.percentile(score, settings.peak_percentile)),
    )

    candidates: list[tuple[float, float]] = []
    for index in range(bin_count):
        value = float(score[index])
        if value < threshold or value <= 0:
            continue
        window = score[max(0, index - 2) : min(bin_count, index + 3)]
        if value < float(window.max()) - 1e-9:
            continue
        candidates.append((value, index * bin_seconds + bin_seconds / 2.0))

    candidates.sort(key=lambda item: item[0], reverse=True)

    min_gap = settings.min_peak_gap_seconds
    peaks: list[tuple[float, float]] = []
    for value, moment in candidates:
        if all(abs(moment - other) >= min_gap for _, other in peaks):
            peaks.append((value, moment))
        if len(peaks) >= settings.max_clips * 3:
            break

    if not peaks:
        return [], [
            "No audio, motion or scene-change spikes passed the detection threshold in this recording."
        ]

    peaks.sort(key=lambda item: item[1])

    segments: list[dict] = []
    for value, moment in peaks:
        start = max(0.0, moment - settings.pre_roll_seconds)
        end = min(features.duration, moment + settings.post_roll_seconds)
        if end - start < min(settings.min_clip_seconds, features.duration):
            end = min(features.duration, start + min(settings.min_clip_seconds, features.duration))
        segments.append({"start": start, "end": end, "peak": moment, "score": value})

    merged: list[dict] = []
    for segment in segments:
        if merged and segment["start"] <= merged[-1]["end"] + settings.merge_gap_seconds:
            previous = merged[-1]
            previous["end"] = max(previous["end"], segment["end"])
            if segment["score"] > previous["score"]:
                previous["score"] = segment["score"]
                previous["peak"] = segment["peak"]
        else:
            merged.append(dict(segment))

    merged = [segment for segment in merged if segment["end"] - segment["start"] >= 0.5]
    merged.sort(key=lambda segment: segment["score"], reverse=True)
    dropped = max(0, len(merged) - settings.max_clips)
    merged = merged[: settings.max_clips]
    merged.sort(key=lambda segment: segment["start"])

    normalised = {"audio": audio, "crowd": crowd, "motion": motion, "scene": scene}
    events: list[dict] = []

    for number, segment in enumerate(merged, start=1):
        start = round(float(segment["start"]), 2)
        end = round(float(segment["end"]), 2)
        confidence = round(min(0.95, 0.4 + 0.55 * float(segment["score"])), 2)
        start_bin = int(start / bin_seconds)
        end_bin = max(start_bin + 1, int(end / bin_seconds))

        events.append(
            {
                "id": f"event-{number:02d}",
                "type": "key_moment",
                "event": "Potential key moment",
                "start": start,
                "end": end,
                # The detected peak inside the clip, not the clip's pre-roll start.
                "timestamp": round(float(segment["peak"]), 2),
                "duration": round(end - start, 2),
                "over": None,
                "confidence": confidence,
                "signals": _signal_breakdown(features, start_bin, end_bin, normalised),
                "source": "audio + crowd + motion + scene-change heuristic",
            }
        )

    notes = list(features.notes)
    if dropped:
        notes.append(
            f"{dropped} lower-scoring segment(s) were skipped to stay within the "
            f"{settings.max_clips}-clip limit."
        )

    return events, notes
