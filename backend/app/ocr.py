"""Scoreboard detection and OCR-based score tracking.

Broadcast cricket scoreboards are small, static overlays in a corner of the
frame. This module finds that overlay by scoring persistent text-like edges in
the top and bottom bands of the picture, then reads the score with the RapidOCR
recogniser (PP-OCRv4, ONNX, CPU). OpenCV splits the crop into text lines, so the
expensive full text detector never runs and a read stays in the tenths of a
second on a CPU.

Discovery never depends on the opening frame. Frames are sampled at timestamps
spread over the whole recording, so an intro title, an advert or a replay at
the start does not stop the live overlay from being found later. Two ways to
locate the overlay are supported:

* automatic discovery (the default), which scores candidate boxes at several
  timestamps and verifies the best ones by actually reading a score from them;
* a manual region supplied by the caller (normalised crop coordinates) together
  with the timestamp of the frame it was drawn on. Discovery starts at that
  frame, then tries nearby and later frames too, so a mis-picked frame is not
  fatal.

The tracker is deliberately conservative:

* a score is only accepted after two consecutive identical reads;
* a read whose region looks structurally different (an advert, a full-screen
  graphic, a different replay layout) is discarded;
* a score that moves backwards is treated as a misread or an old replay instead
  of a wicket or a boundary, unless the over counter restarted (a new innings);
* a score change whose exact from/to pair was already reported is a replay or a
  duplicate and is dropped;
* every reported transition carries the text it was read from, the number of
  confirming reads and whether the over advanced, so the classifier never has to
  invent evidence.

For debugging, the caller can pass a directory in which annotated JPEG crops of
the detected region, the reads that produced transitions and a candidate montage
are written. Those files are plain artefacts; nothing here fabricates a score.
"""

from __future__ import annotations

import logging
import re
import subprocess
import threading
from dataclasses import dataclass, field
from pathlib import Path
from typing import Iterator

import cv2
import numpy as np

from .config import Settings
from .media import JobCancelled

log = logging.getLogger("criciq.ocr")

ENGINE_LABEL = "RapidOCR PP-OCRv4 (ONNX, CPU)"
INSTALL_HINT = (
    "Install the OCR dependencies into backend/.venv with "
    "`.venv\\Scripts\\python.exe -m pip install -r requirements.txt`."
)

# Scoreboards sit in these horizontal bands of a broadcast frame.
_BANDS = ((0.012, 0.31), (0.62, 0.995))
_SCORE_PATTERN = re.compile(
    r"(?<!\d)(\d{1,3})\s*(?:/|\||\\|⁄|\bFOR\b|-)\s*(\d{1,2})(?!\d)"
)
_OVER_DECIMAL = re.compile(r"(?<![\d.])(\d{1,2})\s*[.:,](\d)(?!\d)")
_OVER_WORD = re.compile(r"\bOV(?:ER|ERS)?\b")
_RATE_WORD = re.compile(r"(?:CRR|RR|ECON|RPO|REQ|RUN\s?RATE|TARGET)")
_DECIMAL_SCORE = re.compile(r"(?<![\d.])(\d{1,2})\s*[.:,](\d)(?!\d)")
# Broadcast bugs put a team code before the score: "PAK 126-3 14.3".
_TEAM_PREFIX = re.compile(r"([A-Z]{2,4})\s*$")

_engine = None
_engine_error: str | None = None
_engine_lock = threading.Lock()

_det_engine = None
_det_engine_error: str | None = None
_det_engine_lock = threading.Lock()


class OcrUnavailable(RuntimeError):
    """The OCR engine or FFmpeg is not usable in this installation."""


@dataclass
class ScoreboardResult:
    available: bool = True
    detected: bool = False
    engine: str | None = None
    region: tuple[int, int, int, int] | None = None
    region_label: str | None = None
    region_source: str | None = None
    manual_region: bool = False
    sample_width: int = 0
    sample_height: int = 0
    ocr_reads: int = 0
    score_reads: int = 0
    rejected_reads: int = 0
    replay_rejections: int = 0
    duplicate_transitions: int = 0
    transitions: list[dict] = field(default_factory=list)
    innings_resets: int = 0
    notes: list[str] = field(default_factory=list)
    error: str | None = None
    reads: list[dict] = field(default_factory=list)
    debug_images: list[dict] = field(default_factory=list)
    overs_reads: int = 0
    searched_frames: int = 0
    region_time: float | None = None

    @property
    def status(self) -> str:
        if not self.available:
            return "unavailable"
        if self.detected:
            return "read" if self.score_reads else "located"
        return "not_found"

    def summary(self) -> dict:
        return {
            "ocr_available": self.available,
            "ocr_engine": self.engine,
            "ocr_status": self.status,
            "scoreboard_detected": self.detected,
            "scoreboard_source": self.region_source,
            "manual_region": self.manual_region,
            "region_label": self.region_label,
            "region": (
                {
                    "x": self.region[0],
                    "y": self.region[1],
                    "width": self.region[2],
                    "height": self.region[3],
                }
                if self.region
                else None
            ),
            "sample_width": self.sample_width,
            "sample_height": self.sample_height,
            "ocr_reads": self.ocr_reads,
            "score_reads": self.score_reads,
            "overs_reads": self.overs_reads,
            "search_frames": self.searched_frames,
            "region_time": self.region_time,
            "score_changes": len(self.transitions),
            "rejected_reads": self.rejected_reads,
            "replay_rejections": self.replay_rejections,
            "duplicate_transitions": self.duplicate_transitions,
            "innings_resets": self.innings_resets,
            "error": self.error,
            "debug_images": list(self.debug_images),
            "debug_reads": list(self.reads),
        }


# -- engine --------------------------------------------------------------


def _import_ocr():
    from rapidocr_onnxruntime import RapidOCR  # imported lazily; heavy model load

    return RapidOCR


def ocr_status() -> dict:
    """Report OCR availability without loading the models."""
    try:
        _import_ocr()
    except Exception as exc:  # noqa: BLE001 - any import problem means unavailable
        return {"available": False, "engine": None, "error": f"{exc}"}
    return {"available": True, "engine": ENGINE_LABEL, "error": None}


def _get_engine():
    global _engine, _engine_error
    with _engine_lock:
        if _engine is not None:
            return _engine
        if _engine_error is not None:
            return None

        try:
            rapidocr = _import_ocr()
        except Exception as exc:  # noqa: BLE001
            _engine_error = INSTALL_HINT
            log.warning("Scoreboard OCR is unavailable: %s", exc)
            return None

        try:
            # Detection is disabled on purpose: OpenCV supplies text lines, which
            # keeps a read in the tens of milliseconds on a CPU.
            _engine = rapidocr(
                use_det=False,
                use_cls=False,
                use_rec=True,
                intra_op_num_threads=2,
                inter_op_num_threads=1,
                text_score=0.4,
            )
        except TypeError:
            try:
                _engine = rapidocr(use_det=False, use_cls=False, use_rec=True)
            except Exception as exc:  # noqa: BLE001
                _engine_error = f"The OCR engine could not be started: {exc}"
                log.exception("Scoreboard OCR engine failed to start")
                return None
        except Exception as exc:  # noqa: BLE001
            _engine_error = f"The OCR engine could not be started: {exc}"
            log.exception("Scoreboard OCR engine failed to start")
            return None
        return _engine


def _get_detection_engine():
    """A second RapidOCR instance with text detection enabled.

    Detection is only run on the small scoreboard crop (once per job) to learn
    where each line sits. That read is accurate but takes a couple of seconds, so
    it must never run per frame; tracking reuses the resulting boxes with the
    fast recogniser-only engine.
    """
    global _det_engine, _det_engine_error
    with _det_engine_lock:
        if _det_engine is not None:
            return _det_engine
        if _det_engine_error is not None:
            return None

        try:
            rapidocr = _import_ocr()
        except Exception:  # noqa: BLE001 - the main engine already reported this
            _det_engine_error = INSTALL_HINT
            return None

        try:
            _det_engine = rapidocr(
                use_det=True,
                use_cls=False,
                use_rec=True,
                intra_op_num_threads=2,
                inter_op_num_threads=1,
                text_score=0.4,
            )
        except Exception as exc:  # noqa: BLE001
            _det_engine_error = f"The OCR detector could not be started: {exc}"
            log.warning("Scoreboard OCR detector unavailable: %s", exc)
            return None
        return _det_engine


def _engine_failure_message() -> str:
    return _engine_error or INSTALL_HINT


# -- frame sampling ------------------------------------------------------


def _sample_dimensions(metadata: dict, width: int) -> tuple[int, int]:
    source_width = max(1, int(metadata.get("width") or width))
    source_height = max(1, int(metadata.get("height") or 9))
    height = max(2, int(round(source_height * width / source_width)))
    height -= height % 2
    return width, height


def _sampled_frames(
    path: Path,
    settings: Settings,
    *,
    width: int,
    height: int,
    fps: float,
    cancel_event,
    limit: int | None = None,
) -> Iterator[tuple[float, np.ndarray]]:
    command = [
        settings.ffmpeg_bin,
        "-hide_banner",
        "-nostdin",
        "-v",
        "error",
        "-i",
        str(path),
        "-an",
        "-vf",
        f"fps={max(0.1, fps)},scale={width}:{height}",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "bgr24",
        "pipe:1",
    ]

    try:
        process = subprocess.Popen(
            command,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        )
    except FileNotFoundError as exc:
        raise OcrUnavailable("FFmpeg is not available, so the scoreboard cannot be read.") from exc

    assert process.stdout is not None
    frame_bytes = width * height * 3
    index = 0

    try:
        while limit is None or index < limit:
            if cancel_event is not None and cancel_event.is_set():
                _kill(process)
                raise JobCancelled()

            buffer = process.stdout.read(frame_bytes)
            if not buffer or len(buffer) < frame_bytes:
                break

            frame = np.frombuffer(buffer, dtype=np.uint8).reshape(height, width, 3)
            yield index / max(0.1, fps), frame.copy()
            index += 1
    finally:
        process.stdout.close()
        if process.poll() is None:
            _kill(process)


def _kill(process: subprocess.Popen) -> None:
    try:
        process.kill()
        process.wait(timeout=5)
    except (OSError, subprocess.TimeoutExpired):
        pass


def _window_frames(
    path: Path,
    settings: Settings,
    *,
    moment: float,
    width: int,
    height: int,
    step: float = 0.8,
    count: int = 3,
    cancel_event=None,
) -> list[np.ndarray]:
    """Extract a few frames around one timestamp in a single FFmpeg pass.

    Seeking per timestamp is what lets discovery cover a full recording. Reading
    a few frames close together also gives the persistent-edge scoring something
    to compare, without the crowd moving so much that every edge looks new.
    """
    span = max(0.3, step * max(1, count))
    command = [
        settings.ffmpeg_bin,
        "-hide_banner",
        "-nostdin",
        "-v",
        "error",
        "-ss",
        f"{max(0.0, float(moment)):.3f}",
        "-i",
        str(path),
        "-t",
        f"{span:.3f}",
        "-an",
        "-vf",
        f"fps={1.0 / max(0.2, step)},scale={width}:{height}",
        "-f",
        "rawvideo",
        "-pix_fmt",
        "bgr24",
        "pipe:1",
    ]

    try:
        process = subprocess.Popen(
            command,
            stdin=subprocess.DEVNULL,
            stdout=subprocess.PIPE,
            stderr=subprocess.DEVNULL,
        )
    except FileNotFoundError as exc:
        raise OcrUnavailable("FFmpeg is not available, so the scoreboard cannot be read.") from exc

    assert process.stdout is not None
    frame_bytes = width * height * 3
    frames: list[np.ndarray] = []
    try:
        for _index in range(max(1, count)):
            if cancel_event is not None and cancel_event.is_set():
                _kill(process)
                raise JobCancelled()
            buffer = process.stdout.read(frame_bytes)
            if not buffer or len(buffer) < frame_bytes:
                break
            frames.append(np.frombuffer(buffer, dtype=np.uint8).reshape(height, width, 3).copy())
    finally:
        process.stdout.close()
        if process.poll() is None:
            _kill(process)
    return frames


def _frame_at(
    path: Path,
    settings: Settings,
    moment: float,
    width: int,
    height: int,
    *,
    cancel_event=None,
) -> np.ndarray | None:
    """Grab one frame at an exact timestamp."""
    frames = _window_frames(
        path,
        settings,
        moment=moment,
        width=width,
        height=height,
        step=1.0,
        count=1,
        cancel_event=cancel_event,
    )
    return frames[0] if frames else None


# -- text lines and recognition -----------------------------------------


def _lines_from_mask(mask: np.ndarray, gray: np.ndarray) -> list[np.ndarray]:
    """Group a binary mask into text-line crops, keeping the tallest bands."""
    coverage = float(mask.mean()) / 255.0
    if not 0.004 <= coverage <= 0.5:
        return []

    kernel_w = max(5, mask.shape[1] // 90)
    merged = cv2.dilate(mask, np.ones((3, kernel_w), np.uint8), iterations=1)
    row_hits = merged.sum(axis=1) / 255.0
    rows = np.where(row_hits >= max(2.0, merged.shape[1] * 0.005))[0]
    if rows.size == 0:
        return []

    bands: list[tuple[int, int]] = []
    start = previous = int(rows[0])
    for row in rows[1:]:
        if row - previous > 5:
            bands.append((start, previous))
            start = int(row)
        previous = int(row)
    bands.append((start, previous))

    tall = [band for band in bands if band[1] - band[0] >= 10]
    if not tall:
        return []
    tallest = max(bottom - top for top, bottom in tall)
    tall = [band for band in tall if (band[1] - band[0]) >= tallest * 0.4]

    lines: list[np.ndarray] = []
    for top, bottom in tall[:5]:
        columns = np.where(merged[top : bottom + 1].sum(axis=0) > 0)[0]
        if columns.size == 0:
            continue
        left = max(0, int(columns[0]) - 3)
        right = min(gray.shape[1], int(columns[-1]) + 4)
        line = gray[max(0, top - 3) : min(gray.shape[0], bottom + 4), left:right]
        if line.shape[0] < 10 or line.shape[1] < 10:
            continue
        # Single very wide lines are squashed by the recogniser; keep them only
        # up to an aspect ratio it can read.
        if line.shape[1] / max(1, line.shape[0]) <= 26:
            lines.append(line)
    return lines


def _colour_line_images(crop: np.ndarray) -> list[np.ndarray]:
    """Isolate yellow, cyan and white glyphs from a purple or dark panel.

    Broadcast bugs are frequently yellow/white on a translucent violet bar. Grey
    thresholding then loses the glyphs against the panel, so the mask is built in
    HSV: white is low saturation and bright, chromatic text is saturated and
    bright, and the purple panel itself (hue 118-175) is removed.
    """
    hsv = cv2.cvtColor(crop, cv2.COLOR_BGR2HSV)
    hue = hsv[:, :, 0]
    saturation = hsv[:, :, 1]
    value = hsv[:, :, 2]

    purple = ((hue >= 118) & (hue <= 175) & (saturation >= 45) & (value < 215)).astype(np.uint8)
    white = ((saturation <= 45) & (value >= 145)).astype(np.uint8)
    chromatic = ((saturation >= 55) & (value >= 115)).astype(np.uint8)
    mask = np.clip(white + chromatic - purple, 0, 1).astype(np.uint8) * 255

    # Enhance contrast before upscaling so thin glyphs survive the mask.
    value = cv2.createCLAHE(clipLimit=2.5, tileGridSize=(8, 8)).apply(value)
    text = cv2.bitwise_and(value, value, mask=mask)
    text = cv2.normalize(text, None, 0, 255, cv2.NORM_MINMAX)

    scale = 3.0 if crop.shape[0] < 300 else 1.6
    mask = cv2.resize(mask, None, fx=scale, fy=scale, interpolation=cv2.INTER_NEAREST)
    text = cv2.resize(text, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
    mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    text = cv2.bitwise_and(text, text, mask=mask)
    return _lines_from_mask(mask, cv2.cvtColor(text, cv2.COLOR_GRAY2BGR))


def _line_images(crop: np.ndarray, *, variant: str = "primary") -> list[np.ndarray]:
    """Split a scoreboard crop into text lines with classic OpenCV steps.

    ``primary`` is a CLAHE + Otsu pass which suits the bright, high-contrast text
    of a broadcast overlay. ``secondary`` upscales, sharpens and uses an adaptive
    threshold, which recovers thin or anti-aliased text on a translucent bug.
    ``colour`` masks yellow, cyan and white glyphs in HSV space, which is what a
    broadcast bug typically uses on a purple or dark translucent panel.
    """
    if crop.size == 0 or crop.shape[0] < 8 or crop.shape[1] < 16:
        return []

    if variant == "colour":
        return _colour_line_images(crop)

    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    if variant == "primary":
        if gray.shape[0] < 260:
            gray = cv2.resize(gray, None, fx=2.0, fy=2.0, interpolation=cv2.INTER_CUBIC)
        gray = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8)).apply(gray)
        _, bright = cv2.threshold(gray, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
        masks = (bright, cv2.bitwise_not(bright))
    else:
        if gray.shape[0] < 320:
            gray = cv2.resize(gray, None, fx=3.0, fy=3.0, interpolation=cv2.INTER_CUBIC)
        gray = cv2.createCLAHE(clipLimit=3.0, tileGridSize=(8, 8)).apply(gray)
        blurred = cv2.GaussianBlur(gray, (0, 0), 1.2)
        gray = cv2.addWeighted(gray, 1.6, blurred, -0.6, 0)
        adaptive = cv2.adaptiveThreshold(
            gray,
            255,
            cv2.ADAPTIVE_THRESH_GAUSSIAN_C,
            cv2.THRESH_BINARY,
            31,
            7,
        )
        masks = (adaptive, cv2.bitwise_not(adaptive))

    for mask in masks:
        lines = _lines_from_mask(mask, gray)
        if lines:
            return lines
    return []


def _clean_text(text: str) -> str:
    value = str(text or "").upper()
    value = value.replace("⁄", "/").replace("|", "/").replace("\\", "/")
    # Broadcast bugs use en/em dashes between runs and wickets: "126–3".
    value = value.replace("–", "-").replace("—", "-").replace("−", "-")
    value = re.sub(r"(?<=\d)[OQ](?=\d)", "0", value)
    value = re.sub(r"(?<=\d)[IL](?=[\d/])", "1", value)
    # The recogniser often turns the V in OV into a zero.
    value = re.sub(r"(?<=\d)\s*0V\b", " OV", value)
    value = re.sub(r"\b0VER\b", "OVER", value)
    value = re.sub(r"(?<=[\d/])[Z](?=[\d/])", "2", value)
    value = re.sub(r"(?<=\d)[,](?=\d{3}\b)", "", value)
    return value


def _recognise_line(engine, line: np.ndarray) -> tuple[str, float] | None:
    try:
        result, _ = engine(line)
    except Exception:  # noqa: BLE001 - a bad crop must not kill the job
        log.debug("OCR recognition failed for one scoreboard line", exc_info=True)
        return None

    if not result:
        return None

    texts: list[str] = []
    confidences: list[float] = []
    for item in result:
        if isinstance(item, (list, tuple)) and len(item) >= 2:
            texts.append(str(item[0]))
            try:
                confidences.append(float(item[1]))
            except (TypeError, ValueError):
                confidences.append(0.0)

    joined = " ".join(part.strip() for part in texts if part and part.strip()).strip()
    if not joined:
        return None
    return joined, max(confidences) if confidences else 0.0


def _overs_candidate(text: str, start: int, end: int) -> float | None:
    match = _DECIMAL_SCORE.search(text, start, end)
    if not match:
        return None
    whole = int(match.group(1))
    balls = int(match.group(2))
    if whole > 50 or balls > 6:
        return None
    prefix = text[max(0, match.start() - 10) : match.start()]
    if _RATE_WORD.search(prefix):
        return None
    return round(whole + balls / 10.0, 2)


def _overs_for_score(text: str, score_end: int) -> float | None:
    """Read the over count that belongs to a score found at ``score_end``."""
    # 1. Right after the score: "187/6 (16.4)", "187/6 16.4 ov".
    overs = _overs_candidate(text, score_end, min(len(text), score_end + 26))
    if overs is not None:
        return overs

    # 2. Anywhere else on the line when an "OV"/"OVERS" label is present, still
    #    skipping run-rate style decimals.
    if _OVER_WORD.search(text):
        overs = _overs_candidate(text, 0, len(text))
        if overs is not None:
            return overs

    # 3. A parenthesised decimal such as "(16.4)" is an over count even without
    #    the word overs.
    for match in _DECIMAL_SCORE.finditer(text):
        if match.start() < score_end:
            continue
        prefix = text[max(0, match.start() - 2) : match.start()]
        suffix = text[match.end() : match.end() + 3]
        if "(" in prefix or (")" in prefix and ("/" in suffix or not suffix.strip())):
            whole = int(match.group(1))
            balls = int(match.group(2))
            if whole <= 50 and balls <= 6:
                return round(whole + balls / 10.0, 2)
    return None


def _overs_from_text(text: str) -> float | None:
    """Read an over count from a line with no score on it.

    A broadcast bug often stacks the over count under the score, as "14.3" with
    no OV label, so a short line holding a single decimal is accepted too.
    """
    for match in _OVER_DECIMAL.finditer(text):
        whole = int(match.group(1))
        balls = int(match.group(2))
        if whole > 50 or balls > 6:
            continue
        prefix = text[max(0, match.start() - 10) : match.start()]
        if _RATE_WORD.search(prefix):
            continue
        suffix = text[match.end() : match.end() + 8]
        if _OVER_WORD.search(text) or "OV" in suffix:
            return round(whole + balls / 10.0, 2)

    stripped = text.strip(" .:-,()[]")
    if len(stripped) <= 8:
        match = _DECIMAL_SCORE.fullmatch(stripped)
        if match:
            whole = int(match.group(1))
            balls = int(match.group(2))
            if whole <= 50 and balls <= 6:
                return round(whole + balls / 10.0, 2)
    return None


def _parse_score(lines: list[tuple[str, float]]) -> dict | None:
    """Pick the most credible runs/wickets/overs reading from recognised lines."""
    candidates: list[dict] = []

    for text, confidence in lines:
        cleaned = _clean_text(text)
        for match in _SCORE_PATTERN.finditer(cleaned):
            runs = int(match.group(1))
            wickets = int(match.group(2))
            if runs > 999 or wickets > 10:
                continue
            # "2021-22" style text can look like a score; a wicket count of more
            # than 10 is already rejected, and a huge run count with a leading
            # year prefix is not a cricket score.
            if runs >= 1000:
                continue

            prefix = cleaned[max(0, match.start() - 10) : match.start()]
            team = _TEAM_PREFIX.search(prefix)
            overs = _overs_for_score(cleaned, match.end())
            candidates.append(
                {
                    "runs": runs,
                    "wickets": wickets,
                    "overs": overs,
                    "team": team.group(1) if team else None,
                    "text": text.strip(),
                    "confidence": round(float(confidence), 3),
                }
            )

    if not candidates:
        return None

    # Majority vote on (runs, wickets) so a single misread line cannot win.
    counts: dict[tuple[int, int], int] = {}
    for item in candidates:
        key = (item["runs"], item["wickets"])
        counts[key] = counts.get(key, 0) + 1

    def rank(item: dict) -> tuple:
        key = (item["runs"], item["wickets"])
        return (
            counts.get(key, 0) > 1,
            item["overs"] is not None,
            bool(item.get("team")),
            counts.get(key, 0),
            item["confidence"],
        )

    best = max(candidates, key=rank)

    # Some lines carry the score and others carry the overs. Fill a missing over
    # count from any recognised line that has one.
    if best["overs"] is None:
        for text, _confidence in lines:
            overs = _overs_from_text(_clean_text(text))
            if overs is not None:
                best["overs"] = overs
                break

    distinct = {f"{item['runs']}/{item['wickets']}" for item in candidates}
    best["ambiguous"] = len(distinct) > 1
    best["lines"] = [text for text, _confidence in lines]
    return best


def _detect_layout(det_engine, crop: np.ndarray) -> list[dict] | None:
    """Locate each text line inside the scoreboard crop, once per job.

    Boxes are normalised to the crop so tracking can re-read the same lines with
    the fast recogniser even when the background behind a translucent bug moves.
    """
    if det_engine is None or crop.size == 0:
        return None

    try:
        result, _ = det_engine(crop)
    except Exception:  # noqa: BLE001 - layout detection is an optimisation
        log.debug("Scoreboard layout detection failed", exc_info=True)
        return None

    if not result:
        return None

    height, width = crop.shape[:2]
    raw: list[dict] = []
    for item in result:
        if not isinstance(item, (list, tuple)) or len(item) < 2:
            continue
        box = item[0]
        text = str(item[1] or "").strip()
        if not text:
            continue
        try:
            xs = [float(point[0]) for point in box]
            ys = [float(point[1]) for point in box]
        except (TypeError, ValueError, IndexError):
            continue
        confidence = 0.0
        try:
            confidence = float(item[2])
        except (TypeError, ValueError, IndexError):
            pass
        raw.append(
            {
                "text": text,
                "left": max(0.0, min(xs)),
                "top": max(0.0, min(ys)),
                "right": min(float(width), max(xs)),
                "bottom": min(float(height), max(ys)),
                "confidence": confidence,
            }
        )

    if not raw:
        return None

    layout: list[dict] = []
    for item in raw:
        left = max(0.0, item["left"] - 3.0)
        top = max(0.0, item["top"] - 2.0)
        # Digital scores grow in width; leave room so a later "9/1" -> "100/1"
        # is not clipped by the box learned from the first readable frame.
        box_width = item["right"] - item["left"]
        right = min(float(width), item["right"] + 0.12 * box_width + 6.0)
        bottom = min(float(height), item["bottom"] + 3.0)
        if right - left < 8 or bottom - top < 6:
            continue
        layout.append(
            {
                "text": item["text"],
                "box": (
                    left / width,
                    top / height,
                    (right - left) / width,
                    (bottom - top) / height,
                ),
                "confidence": round(item["confidence"], 3),
            }
        )

    if not layout:
        return None
    layout.sort(key=lambda item: item["box"][1])
    return layout


def _read_layout(engine, crop: np.ndarray, layout: list[dict]) -> dict | None:
    """Recognise the known line boxes without running detection again."""
    if not layout or crop.size == 0:
        return None

    height, width = crop.shape[:2]
    recognised: list[tuple[str, float]] = []
    for item in layout:
        nx, ny, nw, nh = item["box"]
        left = max(0, int(nx * width) - 2)
        top = max(0, int(ny * height) - 2)
        right = min(width, int((nx + nw) * width) + 2)
        bottom = min(height, int((ny + nh) * height) + 2)
        line = crop[top:bottom, left:right]
        if line.size == 0 or line.shape[0] < 6 or line.shape[1] < 8:
            continue
        if line.shape[0] < 44:
            scale = min(3.0, max(1.5, 44.0 / max(1, line.shape[0])))
            line = cv2.resize(line, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)
        result = _recognise_line(engine, line)
        if result is not None:
            recognised.append(result)

    if not recognised:
        return None
    reading = _parse_score(recognised)
    if reading is not None:
        reading["preprocessing"] = "detected layout"
        reading["lines"] = [text for text, _confidence in recognised]
    return reading


def _read_crop(engine, crop: np.ndarray, layout: list[dict] | None = None) -> dict | None:
    """Read one scoreboard crop, trying the known layout first."""
    if layout:
        reading = _read_layout(engine, crop, layout)
        if reading is not None:
            return reading

    for variant in ("primary", "colour", "secondary"):
        lines = _line_images(crop, variant=variant)
        if not lines:
            continue

        recognised: list[tuple[str, float]] = []
        for line in lines[:5]:
            result = _recognise_line(engine, line)
            if result is not None:
                recognised.append(result)

        if not recognised:
            continue

        reading = _parse_score(recognised)
        if reading is not None:
            reading["preprocessing"] = variant
            return reading

    return None


# -- debugging -----------------------------------------------------------


def _save_jpeg(path: Path, image: np.ndarray) -> None:
    try:
        ok, buffer = cv2.imencode(".jpg", image, [int(cv2.IMWRITE_JPEG_QUALITY), 82])
        if ok:
            path.write_bytes(buffer.tobytes())
    except OSError:
        log.debug("Could not write OCR debug image %s", path, exc_info=True)


def _clock(value: float | None) -> str:
    total = max(0, int(round(float(value or 0.0))))
    return f"{total // 60}:{total % 60:02d}"


def _debug_crop(
    debug_dir: Path | None,
    result: ScoreboardResult,
    crop: np.ndarray,
    label: str,
    moment: float,
    *,
    reading: dict | None = None,
    status: str | None = None,
    reason: str | None = None,
) -> None:
    """Save a labelled crop plus what the OCR made of it.

    The caption already carries the parsed score, because a montage of crops from
    different timestamps is only useful when each one says what was read (or why
    nothing was read).
    """
    if debug_dir is None or crop.size == 0:
        return
    if len(result.debug_images) >= 18:
        return

    image = crop.copy()
    if image.shape[1] > 900:
        scale = 900.0 / image.shape[1]
        image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    if image.shape[0] < 120:
        scale = min(4.0, 160.0 / max(1, image.shape[0]))
        image = cv2.resize(image, None, fx=scale, fy=scale, interpolation=cv2.INTER_CUBIC)

    caption = f"{label} @ {_clock(moment)}"
    if reading is not None:
        caption += f" | {reading['runs']}/{reading['wickets']}"
        if reading.get("overs") is not None:
            caption += f" {reading['overs']:.1f} ov"
        raw = str(reading.get("text") or "").strip()
        if raw:
            caption += f" | {raw}"
    elif status:
        caption += f" | {status}"

    strip = np.zeros((34, image.shape[1], 3), dtype=np.uint8)
    limit = max(36, image.shape[1] // 9)
    cv2.putText(
        strip,
        caption[:limit],
        (6, 23),
        cv2.FONT_HERSHEY_SIMPLEX,
        0.5,
        (255, 255, 255),
        1,
        cv2.LINE_AA,
    )
    image = np.vstack([image, strip])

    filename = f"ocr-debug-{len(result.debug_images) + 1:02d}.jpg"
    _save_jpeg(debug_dir / filename, image)
    entry: dict = {"filename": filename, "label": label, "time": round(float(moment), 2)}
    if reading is not None:
        entry.update(
            {
                "status": "read",
                "text": reading.get("text"),
                "runs": reading.get("runs"),
                "wickets": reading.get("wickets"),
                "overs": reading.get("overs"),
            }
        )
    else:
        entry["status"] = status or "unreadable"
    if reason:
        entry["reason"] = reason
    result.debug_images.append(entry)


def _candidate_montage(
    frames: list[np.ndarray],
    boxes: list[tuple[tuple[int, int, int, int], float]],
    debug_dir: Path | None,
    result: ScoreboardResult,
) -> None:
    """Save a labelled montage so a failed search can be reviewed."""
    if debug_dir is None or not frames:
        return
    frame = frames[min(len(frames) - 1, len(frames) // 2)].copy()
    for box, score in boxes[:6]:
        x, y, w, h = box
        cv2.rectangle(frame, (x, y), (x + w, y + h), (0, 255, 0), 2)
        cv2.putText(
            frame,
            f"{score:.1f}",
            (x + 3, max(12, y + 14)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.45,
            (0, 255, 0),
            1,
            cv2.LINE_AA,
        )

    crops: list[np.ndarray] = []
    for index, (box, score) in enumerate(boxes[:4], start=1):
        x, y, w, h = box
        crop = frames[min(len(frames) - 1, len(frames) // 2)][y : y + h, x : x + w]
        if crop.size == 0:
            continue
        target_w = 320
        scale = target_w / max(1, crop.shape[1])
        crop = cv2.resize(
            crop,
            (target_w, max(24, int(crop.shape[0] * scale))),
            interpolation=cv2.INTER_AREA,
        )
        strip = np.zeros((26, crop.shape[1], 3), dtype=np.uint8)
        cv2.putText(
            strip,
            f"#{index} score {score:.1f}",
            (4, 18),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.45,
            (255, 255, 255),
            1,
            cv2.LINE_AA,
        )
        crops.append(np.vstack([crop, strip]))

    if crops:
        height = max(item.shape[0] for item in crops)
        padded = []
        for item in crops:
            if item.shape[0] < height:
                item = np.vstack(
                    [item, np.zeros((height - item.shape[0], item.shape[1], 3), dtype=np.uint8)]
                )
            padded.append(item)
        montage = np.hstack(padded)
        if montage.shape[1] > 1400:
            scale = 1400.0 / montage.shape[1]
            montage = cv2.resize(montage, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
        filename = f"ocr-debug-{len(result.debug_images) + 1:02d}.jpg"
        _save_jpeg(debug_dir / filename, montage)
        result.debug_images.append(
            {"filename": filename, "label": "Candidate regions", "time": 0.0, "status": "candidates"}
        )

    if frame.shape[1] > 1400:
        scale = 1400.0 / frame.shape[1]
        frame = cv2.resize(frame, None, fx=scale, fy=scale, interpolation=cv2.INTER_AREA)
    filename = f"ocr-debug-{len(result.debug_images) + 1:02d}.jpg"
    _save_jpeg(debug_dir / filename, frame)
    result.debug_images.append(
        {
            "filename": filename,
            "label": "Full frame candidates",
            "time": 0.0,
            "status": "candidates",
        }
    )


# -- scoreboard discovery ------------------------------------------------


def _candidate_boxes(width: int, height: int) -> list[tuple[int, int, int, int]]:
    boxes: list[tuple[int, int, int, int]] = []
    # A wide or tall overlay (team name beside the score, an over count on a
    # second line) has to fit inside one candidate: a box smaller than the bug
    # can only ever read the part of it that falls inside the box.
    widths = (0.22, 0.34, 0.50, 0.75, 0.92)
    heights = (0.07, 0.11, 0.18, 0.26)

    for top, bottom in _BANDS:
        band_top = int(round(top * height))
        band_bottom = int(round(bottom * height))
        band_height = max(2, band_bottom - band_top)
        for h_fraction in heights:
            h = max(20, int(round(h_fraction * height)))
            if h > band_height:
                continue
            # Slide the box through the band so a small bug at the very top or
            # bottom of the band is still covered.
            offsets = sorted({0, max(0, band_height - h), max(0, (band_height - h) // 2)})
            for offset in offsets:
                y = band_top + offset
                for w_fraction in widths:
                    w = max(64, int(round(w_fraction * width)))
                    if w > width:
                        continue
                    anchors = sorted({0, width - w, (width - w) // 2})
                    for x in anchors:
                        boxes.append((x, y, w, h))

    # Full-width thin strips catch a bottom ticker that spans the picture.
    for top, bottom in _BANDS:
        h = max(18, int(round(0.09 * height)))
        y = int(round(top * height))
        while y + h <= int(round(bottom * height)):
            boxes.append((0, y, width, h))
            y += max(12, h // 2)

    # Deduplicate, keeping the order stable.
    return list(dict.fromkeys(boxes))


def _activity_map(frames: list[np.ndarray]) -> np.ndarray:
    """Per-pixel score for "isolated, persistent glyphs on a flat panel".

    A score bug is a mostly flat overlay with sharp text; a tiled roof, crowd or
    foliage is textured everywhere. Requiring the neighbourhood of an edge to be
    mostly flat keeps the text and drops busy background texture, which otherwise
    outscores the real overlay. The map is built once per timestamp group and
    summed with an integral image, so scoring hundreds of candidate boxes stays
    cheap even across a full recording.
    """
    grays = [cv2.cvtColor(frame, cv2.COLOR_BGR2GRAY) for frame in frames]
    edges = [cv2.Canny(cv2.GaussianBlur(gray, (3, 3), 0), 60, 150) for gray in grays]
    persistence = np.mean(np.stack(edges), axis=0) / 255.0
    deviation = np.std(np.stack(grays).astype(np.float32), axis=0)
    static = 1.0 / (1.0 + deviation / 10.0)
    local = cv2.boxFilter((persistence > 0.18).astype(np.float32), -1, (9, 9))
    isolated = ((persistence > 0.42) & (local < 0.32)).astype(np.float32)
    return isolated * static * 100.0


def _integral_mean(integral: np.ndarray, box: tuple[int, int, int, int]) -> float:
    x, y, w, h = box
    total = (
        integral[y + h, x + w]
        - integral[y, x + w]
        - integral[y + h, x]
        + integral[y, x]
    )
    return float(total) / max(1, w * h)


def _candidate_scores(
    candidates: list[tuple[int, int, int, int]], maps: list[np.ndarray]
) -> list[dict]:
    integrals = [cv2.integral(item.astype(np.float64)) for item in maps]
    scored: list[dict] = []
    for box in candidates:
        best = 0.0
        best_group = 0
        for index, integral in enumerate(integrals):
            value = _integral_mean(integral, box)
            if value > best:
                best = value
                best_group = index
        scored.append({"box": box, "score": round(best, 3), "group": best_group})
    return scored


def _discovery_anchors(duration: float, frame_budget: int) -> list[float]:
    """Timestamps spread over the whole recording, not just its opening seconds."""
    if duration <= 0:
        return [0.0]

    groups = max(4, min(8, int(frame_budget) // 3))
    start = min(max(2.0, duration * 0.05), max(0.0, duration - 1.0))
    end = max(start, duration - min(1.5, duration * 0.02))
    if duration < 12.0:
        groups = max(2, min(groups, 4))
    return [round(start + (end - start) * index / max(1, groups - 1), 2) for index in range(groups)]


def _tighten_box(box: tuple[int, int, int, int], frames: list[np.ndarray]) -> tuple[int, int, int, int]:
    x, y, w, h = box
    grays = []
    edges = []
    for frame in frames:
        crop = frame[y : y + h, x : x + w]
        if crop.size == 0:
            return box
        gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
        grays.append(gray.astype(np.float32))
        edges.append(cv2.Canny(cv2.GaussianBlur(gray, (3, 3), 0), 60, 150))

    if len(grays) < 3:
        return box

    persistence = np.mean(np.stack(edges), axis=0) / 255.0
    mask = persistence > 0.32
    rows = np.where(mask.any(axis=1))[0]
    columns = np.where(mask.any(axis=0))[0]
    if rows.size == 0 or columns.size == 0:
        return box

    pad = max(3, int(round(min(w, h) * 0.08)))
    left = max(0, int(columns[0]) - pad)
    right = min(w, int(columns[-1]) + pad + 1)
    top = max(0, int(rows[0]) - pad)
    bottom = min(h, int(rows[-1]) + pad + 1)
    tightened = (x + left, y + top, right - left, bottom - top)

    if tightened[2] < w * 0.2 or tightened[3] < h * 0.25:
        return box
    return tightened


def _region_label(box: tuple[int, int, int, int], width: int, height: int) -> str:
    x, y, w, h = box
    centre_x = (x + w / 2.0) / max(1, width)
    centre_y = (y + h / 2.0) / max(1, height)
    horizontal = "left" if centre_x < 0.4 else "right" if centre_x > 0.6 else "centre"
    vertical = "top" if centre_y < 0.5 else "bottom"
    return f"{vertical}-{horizontal}"


def _manual_box(
    manual_region: tuple[float, float, float, float], width: int, height: int
) -> tuple[int, int, int, int]:
    x, y, w, h = manual_region
    box = (
        max(0, int(round(x * width))),
        max(0, int(round(y * height))),
        max(8, int(round(w * width))),
        max(8, int(round(h * height))),
    )
    # Clamp to the frame.
    left = min(box[0], width - 8)
    top = min(box[1], height - 8)
    return (left, top, min(box[2], width - left), min(box[3], height - top))


def _expand_box(
    box: tuple[int, int, int, int],
    width: int,
    height: int,
    *,
    vertical: float = 0.5,
    horizontal: float = 0.04,
) -> tuple[int, int, int, int]:
    """Grow a tightened box so adjacent lines (team name, overs) are included."""
    x, y, w, h = box
    grow_x = int(round(w * horizontal))
    grow_y = int(round(h * vertical))
    left = max(0, x - grow_x)
    top = max(0, y - grow_y)
    right = min(width, x + w + grow_x)
    bottom = min(height, y + h + grow_y)
    return (left, top, max(8, right - left), max(8, bottom - top))


def _overlay_box(
    candidate: tuple[int, int, int, int],
    frames: list[np.ndarray],
    width: int,
    height: int,
) -> tuple[int, int, int, int]:
    """Tighten a candidate to its text, then grow back to the whole overlay.

    Tightening alone returns the densest block of persistent edges, which on a
    wide bug is the score alone: the team name and the over count are quieter
    and get dropped. Re-merging the persistent text with a box-sized kernel, and
    keeping every component that touches the tightened block, recovers those
    neighbouring words without dragging in distant crowd detail.
    """
    tight = _tighten_box(candidate, frames)
    cx, cy, cw, ch = candidate
    if cw < 8 or ch < 8:
        return tight

    edges: list[np.ndarray] = []
    for frame in frames:
        crop = frame[cy : cy + ch, cx : cx + cw]
        if crop.size == 0:
            return tight
        edges.append(cv2.Canny(cv2.GaussianBlur(crop, (3, 3), 0), 60, 150))

    if len(edges) < 3:
        return tight

    persistence = np.mean(np.stack(edges), axis=0) / 255.0
    mask = (persistence > 0.30).astype(np.uint8) * 255
    # Merge the words of one overlay, and a second line such as the over count.
    kernel = np.ones((max(3, int(round(ch * 0.12))), max(9, int(round(cw * 0.10)))), np.uint8)
    merged = cv2.dilate(mask, kernel, iterations=1)

    tx, ty, tw, th = tight
    lx, ly, lw, lh = tx - cx, ty - cy, tw, th
    count, _labels, components, _centres = cv2.connectedComponentsWithStats(merged, connectivity=8)
    if count <= 1:
        return tight

    touching: list[tuple[int, int, int, int]] = []
    for index in range(1, count):
        left, top, comp_w, comp_h, area = components[index]
        if area < 12:
            continue
        if left + comp_w < lx - 2 or left > lx + lw + 2:
            continue
        if top + comp_h < ly - 2 or top > ly + lh + 2:
            continue
        touching.append((int(left), int(top), int(comp_w), int(comp_h)))

    if not touching:
        return tight

    left = min(item[0] for item in touching)
    top = min(item[1] for item in touching)
    right = max(item[0] + item[2] for item in touching)
    bottom = max(item[1] + item[3] for item in touching)

    # One distant graphic must not drag the box across the whole frame.
    if right - left > tw * 2.4 or bottom - top > th * 2.2:
        return tight

    pad_x = max(4, int(round((right - left) * 0.03)))
    pad_y = max(3, int(round((bottom - top) * 0.05)))
    left = max(0, left - pad_x)
    top = max(0, top - pad_y)
    right = min(cw, right + pad_x)
    bottom = min(ch, bottom + pad_y)

    # Never shrink below what tightening already covered.
    left_px = min(cx + left, tx)
    top_px = min(cy + top, ty)
    right_px = max(cx + right, tx + tw)
    bottom_px = max(cy + bottom, ty + th)
    return (
        max(0, left_px),
        max(0, top_px),
        min(width, right_px) - max(0, left_px),
        min(height, bottom_px) - max(0, top_px),
    )


def _discover(
    path: Path,
    metadata: dict,
    settings: Settings,
    engine,
    cancel_event,
    result: ScoreboardResult,
    *,
    manual_region: tuple[float, float, float, float] | None = None,
    manual_frame_time: float | None = None,
    debug_dir: Path | None = None,
) -> tuple[
    int,
    int,
    tuple[int, int, int, int] | None,
    list[np.ndarray],
    list[dict] | None,
]:
    width, height = _sample_dimensions(metadata, settings.ocr_width)
    result.sample_width, result.sample_height = width, height
    duration = max(0.0, float(metadata.get("duration") or 0.0))

    # Search frames spread over the recording instead of the first N seconds:
    # a broadcast opens with titles, an anthem, adverts or replays, and the live
    # score bug may not appear until well into the match.
    moments = _discovery_anchors(duration, settings.ocr_discovery_frames)
    groups: list[dict] = []
    for moment in moments:
        group_frames = _window_frames(
            path,
            settings,
            moment=moment,
            width=width,
            height=height,
            step=0.8,
            count=3,
            cancel_event=cancel_event,
        )
        result.searched_frames += len(group_frames)
        if len(group_frames) >= 2:
            groups.append({"moment": moment, "frames": group_frames})

    frames: list[np.ndarray] = [frame for group in groups for frame in group["frames"]]

    if len(frames) < 3:
        result.notes.append(
            "The recording was too short to locate a scoreboard overlay, so only audio, motion "
            "and scene changes were analysed."
        )
        return width, height, None, frames, None

    if manual_region is not None:
        box = _manual_box(manual_region, width, height)
        result.region_source = "manual"
        result.manual_region = True

        # A tight drag can clip the over row or a team code, so a slightly grown
        # variant is tried as well. The backend never guesses a score from it.
        variants = [box]
        grown = _expand_box(box, width, height, vertical=0.14, horizontal=0.06)
        if grown != box:
            variants.append(grown)

        anchor = manual_frame_time
        times: list[float] = []
        if anchor is not None:
            anchor = min(max(0.0, float(anchor)), max(0.0, duration - 0.05))
            for offset in (0.0, 0.75, -0.75, 2.5, -2.5):
                candidate = anchor + offset
                if 0.0 <= candidate <= max(0.0, duration - 0.05):
                    times.append(round(candidate, 2))
        else:
            middle = min(max(0.0, duration * 0.5), max(0.0, duration - 0.05))
            times.append(round(middle, 2))
        # Still search beyond the chosen frame: an intro graphic, an advert or a
        # replay can occupy it, and the scoreboard may only appear later.
        for group in groups[:: max(1, len(groups) // 3)][:3]:
            times.append(round(group["moment"] + 0.8, 2))
        times = list(dict.fromkeys(times))[:8]

        evaluated: list[tuple[tuple[int, int, int, int], list[tuple]]] = []
        for variant in variants:
            hits: list[tuple] = []
            for moment in times:
                frame = _frame_at(
                    path, settings, moment, width, height, cancel_event=cancel_event
                )
                if frame is None:
                    continue
                x, y, w, h = variant
                crop = frame[y : y + h, x : x + w]
                reading = _read_crop(engine, crop) if crop.size else None
                hits.append((moment, reading, frame, crop))
            evaluated.append((variant, hits))

        box, hits = max(
            evaluated,
            key=lambda item: sum(1 for hit in item[1] if hit[1] is not None),
        )
        readable = [hit for hit in hits if hit[1] is not None]
        result.detected = bool(readable)
        result.region_time = readable[0][0] if readable else anchor

        if readable:
            result.notes.append(
                "Using the manually selected scoreboard region"
                + (f" drawn at {_clock(anchor)}" if anchor is not None else "")
                + f"; it was read at {_clock(readable[0][0])} and the score is tracked from "
                "that area instead of the automatic discovery result."
            )
        else:
            result.notes.append(
                "The manually selected scoreboard region could not be read"
                + (f" at {_clock(anchor)}" if anchor is not None else "")
                + f" or at {max(0, len(times) - 1)} other sampled timestamp(s): no runs/wickets "
                "score was recognised inside it. The OCR debugging preview shows what was seen."
                " No score was invented."
            )

        for moment, reading, _frame, _crop in hits:
            result.ocr_reads += 1
            if reading is not None:
                result.score_reads += 1
                if reading.get("overs") is not None:
                    result.overs_reads += 1
                _record_read(
                    result,
                    moment,
                    reading,
                    "manual_region",
                    "Manually selected region read",
                    phase="manual",
                )
            else:
                _record_read(
                    result,
                    moment,
                    None,
                    "unreadable",
                    "No runs/wickets score in the manually selected region",
                    phase="manual",
                )

        for moment, reading, _frame, crop in hits[:5]:
            _debug_crop(
                debug_dir,
                result,
                crop,
                "Manual region",
                moment,
                reading=reading,
                status=None if reading is not None else "unreadable",
                reason=None
                if reading is not None
                else "No runs/wickets score in the selected crop",
            )

        layout = None
        if readable:
            x, y, w, h = box
            layout_frame = readable[0][2]
            layout = _detect_layout(
                _get_detection_engine(), layout_frame[y : y + h, x : x + w]
            )
        return width, height, box, frames, layout

    maps = [_activity_map(group["frames"]) for group in groups]
    scored = _candidate_scores(_candidate_boxes(width, height), maps)
    scored = [item for item in scored if item["score"] >= settings.ocr_min_region_score]
    scored.sort(key=lambda item: item["score"], reverse=True)
    _candidate_montage(
        frames, [(item["box"], item["score"]) for item in scored[:6]], debug_dir, result
    )
    if not scored:
        return width, height, None, frames, None

    best: tuple[tuple[int, int, int, int], dict, float] | None = None
    best_rank: tuple | None = None
    for item in scored[:10]:
        primary = groups[item["group"]]
        box = _overlay_box(item["box"], primary["frames"], width, height)

        # A cheap single-frame read rejects background candidates before the
        # more expensive verification pass.
        x, y, w, h = box
        probe_frame = primary["frames"][-1]
        probe_crop = probe_frame[y : y + h, x : x + w]
        if probe_crop.size == 0 or _read_crop(engine, probe_crop) is None:
            continue

        # Verify against the whole recording, not the timestamp that happened to
        # score best: a bug that is only present during play is still valid.
        verification = [primary] + [other for other in groups if other is not primary][:4]
        found = 0
        with_overs = 0
        for other in verification:
            frame = other["frames"][len(other["frames"]) // 2]
            x, y, w, h = box
            crop = frame[y : y + h, x : x + w]
            reading = _read_crop(engine, crop) if crop.size else None
            if reading is not None:
                found += 1
                if reading.get("overs") is not None:
                    with_overs += 1
        if found == 0:
            continue
        # A region that also yields the over count is preferred over one that
        # only returns the runs/wickets tail, so the highlight can say what the
        # delivery did. Two confirming reads still beat a lucky single one.
        rank = (found >= 2, with_overs > 0, found, with_overs, item["score"])
        if best_rank is None or rank > best_rank:
            best_rank = rank
            best = (box, item, primary["moment"])

    if best is None:
        return width, height, None, frames, None

    result.region_source = "automatic"
    # The overlay box already covers the whole bug, so only a small margin is
    # needed to survive the score growing a digit wider.
    box = _expand_box(best[0], width, height, vertical=0.18, horizontal=0.08)
    result.region_time = round(float(best[2]), 2)

    # Re-read the located region at several timestamps. These are real reads:
    # they prove the scoreboard persists beyond the frame that located it, and
    # they give the debugging preview crops from different parts of the match.
    layout_frame: np.ndarray | None = None
    layout_reading: dict | None = None
    saved = 0
    for group in groups[:6]:
        moment = round(group["moment"] + 0.8, 2)
        frame = group["frames"][len(group["frames"]) // 2]
        x, y, w, h = box
        crop = frame[y : y + h, x : x + w]
        reading = _read_crop(engine, crop) if crop.size else None
        result.ocr_reads += 1
        if reading is not None:
            result.score_reads += 1
            if reading.get("overs") is not None:
                result.overs_reads += 1
            if layout_frame is None:
                layout_frame = frame
                layout_reading = reading
            _record_read(
                result,
                moment,
                reading,
                "discovery",
                "Scoreboard read while searching for the overlay",
                phase="discovery",
            )
        else:
            _record_read(
                result,
                moment,
                None,
                "unreadable",
                "No score read at this timestamp",
                phase="discovery",
            )
        if saved < 4:
            _debug_crop(
                debug_dir,
                result,
                crop,
                "Searching for the scoreboard",
                moment,
                reading=reading,
                status=None if reading is not None else "unreadable",
            )
            saved += 1

    if layout_frame is None:
        layout_frame = groups[0]["frames"][len(groups[0]["frames"]) // 2]

    x, y, w, h = box
    _debug_crop(
        debug_dir,
        result,
        layout_frame[y : y + h, x : x + w],
        "Detected scoreboard region",
        result.region_time,
        reading=layout_reading,
    )

    # Learn where each line sits once. Tracking then reuses those boxes with the
    # fast recogniser, which also recovers a small overs line the CV line
    # splitter tends to merge into the background.
    layout = _detect_layout(
        _get_detection_engine(), layout_frame[y : y + h, x : x + w]
    )
    return width, height, box, frames, layout


# -- tracking ------------------------------------------------------------


def _change_signature(crop: np.ndarray) -> np.ndarray:
    """Full-resolution grey crop: a swapped digit moves enough pixels to stand out
    from codec noise, which a heavily downscaled thumbnail cannot show."""
    return cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY).astype(np.float32)


def _appearance_signature(crop: np.ndarray) -> np.ndarray:
    gray = cv2.cvtColor(crop, cv2.COLOR_BGR2GRAY)
    small = cv2.resize(gray, (16, 8), interpolation=cv2.INTER_AREA)
    return small.astype(np.float32).flatten()


def _state_snapshot(reading: dict) -> dict:
    return {
        "runs": reading["runs"],
        "wickets": reading["wickets"],
        "overs": reading["overs"],
    }


def _balls_between(previous: float, current: float) -> int | None:
    """Legal deliveries between two over counts (16.4 -> 17.0 is 2 balls)."""

    def to_balls(value: float) -> int:
        whole = int(value)
        balls = int(round((float(value) - whole) * 10))
        return whole * 6 + balls

    delta = to_balls(current) - to_balls(previous)
    return delta if delta >= 0 else None


def _looks_like_new_innings(previous: dict, current: dict) -> bool:
    if current["runs"] > 30 or current["wickets"] > 3:
        return False
    if previous["overs"] is None or current["overs"] is None:
        return current["runs"] <= 10
    return current["overs"] + 1.0 < previous["overs"]


def _record_read(
    result: ScoreboardResult,
    moment: float,
    reading: dict | None,
    status: str,
    reason: str = "",
    *,
    phase: str = "tracking",
) -> None:
    if len(result.reads) >= 240:
        return
    entry = {
        "time": round(float(moment), 2),
        "status": status,
        "phase": phase,
        "reason": reason,
    }
    if reading is not None:
        entry.update(
            {
                "text": reading.get("text") or "",
                "lines": list(reading.get("lines") or [])[:4],
                "runs": reading.get("runs"),
                "wickets": reading.get("wickets"),
                "overs": reading.get("overs"),
                "confidence": reading.get("confidence"),
                "ambiguous": bool(reading.get("ambiguous")),
            }
        )
    result.reads.append(entry)


def _track_scores(
    path: Path,
    metadata: dict,
    region: tuple[int, int, int, int],
    settings: Settings,
    engine,
    cancel_event,
    result: ScoreboardResult,
    progress=None,
    *,
    debug_dir: Path | None = None,
    layout: list[dict] | None = None,
) -> None:
    width = result.sample_width
    height = result.sample_height
    duration = max(0.1, float(metadata.get("duration") or 0.0))
    x, y, w, h = region
    report = progress or (lambda _value: None)

    accepted: dict | None = None
    appearance: np.ndarray | None = None
    pending: dict | None = None
    pending_count = 0
    pending_time = 0.0
    failures = 0
    last_signature: np.ndarray | None = None
    last_read_time = -999.0
    seen_pairs: dict[tuple[int, int, int, int], float] = {}
    debug_rejections = 0
    retry_after_rejection = False

    for moment, frame in _sampled_frames(
        path,
        settings,
        width=width,
        height=height,
        fps=1.0 / max(0.2, settings.ocr_interval_seconds),
        cancel_event=cancel_event,
    ):
        crop = frame[y : y + h, x : x + w]
        if crop.size == 0:
            continue

        if duration > 0:
            report(min(1.0, moment / duration))

        signature = _change_signature(crop)
        changed = (
            last_signature is None
            or float(np.abs(signature - last_signature).mean()) > settings.ocr_change_threshold
        )
        # A pending state needs one more read to confirm it, even though the
        # scoreboard has not changed since the previous read.
        confirming = pending is not None
        # Before a baseline exists, keep sampling on a timer even when the crop
        # looks unchanged: the recording may open with a title, an advert or a
        # replay, and the live scoreboard only appears later.
        interval = (
            settings.ocr_force_interval_seconds
            if accepted is not None
            else settings.ocr_baseline_interval_seconds
        )
        if (
            not confirming
            and not retry_after_rejection
            and not changed
            and (moment - last_read_time) < interval
        ):
            continue
        retry_after_rejection = False

        last_signature = signature
        last_read_time = moment
        result.ocr_reads += 1

        reading = _read_crop(engine, crop, layout)
        if reading is None:
            failures += 1
            _record_read(result, moment, None, "unreadable", "No runs/wickets score recognised")
            if failures >= 3:
                pending = None
                pending_count = 0
            continue

        failures = 0
        result.score_reads += 1
        if reading.get("overs") is not None:
            result.overs_reads += 1
        current_appearance = _appearance_signature(crop)

        # A read from the learned line layout means the scoreboard structure is
        # still there: only the digits moved. It must not be discarded just
        # because those digits changed the crop's average brightness.
        structured = reading.get("preprocessing") == "detected layout"
        if accepted is not None and appearance is not None and not structured:
            distance = float(np.abs(current_appearance - appearance).mean())
            if distance > settings.ocr_appearance_distance:
                # An advert, replay wipe or other full-frame graphic. Nothing read
                # here can be trusted as the live scoreboard.
                result.rejected_reads += 1
                _record_read(result, moment, reading, "rejected", "Region appearance changed (advert, graphic or replay)")
                pending = None
                pending_count = 0
                # Try again on the next frame instead of waiting out the force
                # interval, so a real score change is not missed.
                retry_after_rejection = True
                if debug_rejections < 2:
                    _debug_crop(
                        debug_dir,
                        result,
                        crop,
                        "Rejected read",
                        moment,
                        reading=reading,
                        reason="Region appearance changed (advert, graphic or replay)",
                    )
                    debug_rejections += 1
                continue

        if accepted is None:
            if pending is not None and (pending["runs"], pending["wickets"]) == (
                reading["runs"],
                reading["wickets"],
            ):
                pending_count += 1
            else:
                pending = reading
                pending_count = 1
                pending_time = moment
            if pending_count >= 2:
                accepted = reading
                appearance = current_appearance
                result.notes.append(
                    f"Scoreboard baseline read at {pending_time:.0f}s: "
                    f"{reading['runs']}/{reading['wickets']}"
                    + (f" after {reading['overs']:.1f} overs" if reading["overs"] is not None else "")
                    + "."
                )
                _record_read(result, pending_time, reading, "baseline", "First stable score")
                _debug_crop(debug_dir, result, crop, "Baseline", moment, reading=reading)
                pending = None
                pending_count = 0
            else:
                _record_read(result, moment, reading, "pending", "Waiting for a confirming read")
            continue

        if (reading["runs"], reading["wickets"]) == (accepted["runs"], accepted["wickets"]):
            accepted = reading
            appearance = current_appearance
            pending = None
            pending_count = 0
            _record_read(result, moment, reading, "steady", "Score unchanged")
            continue

        previous = accepted
        if reading["runs"] < previous["runs"] or reading["wickets"] < previous["wickets"]:
            if _looks_like_new_innings(previous, reading):
                accepted = reading
                appearance = current_appearance
                pending = None
                pending_count = 0
                result.innings_resets += 1
                result.notes.append(
                    f"A new innings appears to start at {moment:.0f}s "
                    f"({reading['runs']}/{reading['wickets']}); earlier readings were reset."
                )
                _record_read(result, moment, reading, "innings_reset", "Lower score with a restarted over count")
                continue
            # A lower score is a misread or an old replay, never a live event.
            result.rejected_reads += 1
            result.replay_rejections += 1
            _record_read(result, moment, reading, "replay_or_misread", "Score moved backwards")
            pending = None
            pending_count = 0
            continue

        if pending is not None and (pending["runs"], pending["wickets"]) == (
            reading["runs"],
            reading["wickets"],
        ):
            pending_count += 1
        else:
            pending = reading
            pending_count = 1
            pending_time = moment

        if pending_count < 2:
            _record_read(result, moment, reading, "pending", "Waiting for a confirming read")
            continue

        pair = (
            int(previous["runs"]),
            int(previous["wickets"]),
            int(reading["runs"]),
            int(reading["wickets"]),
        )
        if pair in seen_pairs:
            # Exactly the same from/to score was already reported: this is a
            # replay of the same delivery or a duplicate read of the same overlay.
            result.duplicate_transitions += 1
            result.replay_rejections += 1
            result.notes.append(
                f"A repeated {pair[0]}/{pair[1]} → {pair[2]}/{pair[3]} change at "
                f"{moment:.0f}s was treated as a replay or duplicate and not highlighted again."
            )
            _record_read(result, moment, reading, "replay_or_duplicate", "Identical score change already reported")
            accepted = reading
            appearance = current_appearance
            pending = None
            pending_count = 0
            continue

        seen_pairs[pair] = moment
        previous_snapshot = _state_snapshot(previous)
        current_snapshot = _state_snapshot(reading)
        overs_advanced: bool | None = None
        balls_delta: int | None = None
        if previous_snapshot["overs"] is not None and current_snapshot["overs"] is not None:
            overs_advanced = current_snapshot["overs"] > previous_snapshot["overs"]
            balls_delta = _balls_between(
                previous_snapshot["overs"], current_snapshot["overs"]
            )

        result.transitions.append(
            {
                "time": round(pending_time, 2),
                "previous": previous_snapshot,
                "current": current_snapshot,
                "confirming_reads": pending_count,
                "text_confidence": reading["confidence"],
                "text": reading["text"],
                "overs_advanced": overs_advanced,
                "balls_delta": balls_delta,
                "ambiguous": bool(reading.get("ambiguous")),
                "detected_at": round(moment, 2),
            }
        )
        _record_read(result, pending_time, reading, "transition", "Score changed and held")
        _debug_crop(
            debug_dir,
            result,
            crop,
            f"{pair[0]}/{pair[1]} to {pair[2]}/{pair[3]}",
            pending_time,
            reading=reading,
        )

        accepted = reading
        appearance = current_appearance
        pending = None
        pending_count = 0


def analyse_scoreboard(
    path: Path,
    metadata: dict,
    settings: Settings,
    *,
    cancel_event=None,
    progress=None,
    manual_region: tuple[float, float, float, float] | None = None,
    manual_frame_time: float | None = None,
    debug_dir: Path | None = None,
) -> ScoreboardResult:
    """Locate the scoreboard overlay and track the score it shows.

    ``manual_region`` is an optional normalised (x, y, width, height) crop that
    overrides automatic discovery, and ``manual_frame_time`` is the timestamp of
    the frame it was drawn on. Discovery starts there and still searches other
    parts of the recording. ``debug_dir`` receives annotated JPEG crops for the
    OCR debugging preview.
    """
    result = ScoreboardResult()

    if not settings.ocr_enabled:
        result.available = True
        result.notes.append(
            "Scoreboard OCR is disabled (CRICIQ_OCR_ENABLED=0), so this job used audio, motion "
            "and scene changes only. No wicket, four or six was claimed."
        )
        return result

    engine = _get_engine()
    if engine is None:
        result.available = False
        result.error = _engine_failure_message()
        result.notes.append(
            "Scoreboard OCR is unavailable, so this job fell back to audio, motion and "
            "scene changes only. No wicket, four or six was claimed. " + result.error
        )
        return result

    result.engine = ENGINE_LABEL
    report = progress or (lambda _value: None)

    if manual_region is not None:
        result.manual_region = True
        result.region_source = "manual"

    try:
        width, height, region, frames, layout = _discover(
            path,
            metadata,
            settings,
            engine,
            cancel_event,
            result,
            manual_region=manual_region,
            manual_frame_time=manual_frame_time,
            debug_dir=debug_dir,
        )
        report(0.15)

        if region is None:
            result.notes.append(
                "No readable scoreboard overlay was found in the top or bottom of the frame, so "
                "score changes could not be tracked. Events use audio, motion and scene changes "
                "only and are labelled Key Moment rather than a wicket, four or six."
            )
            report(1.0)
            return result

        if result.manual_region and not result.detected:
            # The user's selection contained no readable score in the discovery
            # frames. Keep the region for the debug preview, but do not spend the
            # whole recording reading it: score information stays N/A.
            result.region = region
            result.region_label = _region_label(region, width, height)
            report(1.0)
            return result

        result.detected = True
        result.region = region
        result.region_label = _region_label(region, width, height)
        source = "manually selected" if result.manual_region else "automatically detected"
        result.notes.append(
            f"Scoreboard {source} in the {result.region_label.replace('-', ' ')} of the frame; "
            f"score changes were read with {ENGINE_LABEL}."
        )

        def track_progress(fraction: float) -> None:
            report(0.15 + 0.85 * max(0.0, min(1.0, fraction)))

        _track_scores(
            path,
            metadata,
            region,
            settings,
            engine,
            cancel_event,
            result,
            track_progress,
            debug_dir=debug_dir,
            layout=layout,
        )
        report(1.0)
    except JobCancelled:
        raise
    except OcrUnavailable as exc:
        result.available = False
        result.error = str(exc)
        result.notes.append(f"Scoreboard OCR could not run: {exc}")
    except Exception as exc:  # noqa: BLE001 - OCR failure must not fail the job
        log.exception("Scoreboard analysis failed")
        result.error = f"Scoreboard analysis stopped after an unexpected error: {exc}"
        result.notes.append(
            "Scoreboard OCR failed, so this job used audio, motion and scene changes only. "
            "No wicket, four or six was claimed."
        )

    return result
