# CricIQ highlights backend

Local, single-user Python service that analyses an uploaded cricket recording and renders
highlight clips with FFmpeg. It combines two kinds of evidence:

- **Scoreboard OCR** — finds a static scoreboard overlay, reads the score with RapidOCR
  (PP-OCRv4, CPU, ONNX) and tracks changes between consecutive frames. Only a validated score
  change can produce a **Wicket**, **Four** or **Six**.
- **Excitement signals** — audio loudness, crowd-like high frequencies, motion and scene changes.
  Strong peaks away from a scoreboard change become **Key Moments**.

A score change that cannot be validated is kept as **Unclassified**. Nothing is guessed: an
unreadable scoreboard, a missing over count or an advert never becomes a wicket, four or six.

Nothing here is deployed. The API listens on `127.0.0.1:8000` only.

---

## Requirements (Windows)

| Tool | Checked version |
| --- | --- |
| Python | 3.12.10 (via the `py` launcher) |
| FFmpeg / FFprobe | 9.1 on PATH |
| OCR | `rapidocr-onnxruntime` 1.4.4 + `onnxruntime` 1.32.0 (installed with the requirements) |

No Tesseract, GPU, Docker or paid API is needed. The PP-OCRv4 models (~15 MB) ship inside the
`rapidocr-onnxruntime` wheel, so the first run does not download anything. The first OCR call
loads the ONNX session (roughly 2–5 seconds); later calls reuse it.

Confirm the tools are visible:

```bat
py --version
ffmpeg -version
ffprobe -version
```

If `py` is not available on this machine, use `python` in every command below.

## First-time setup

From the repository root:

```bat
cd backend
py -m venv .venv
.venv\Scripts\python.exe -m pip install --upgrade pip
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

The virtual environment lives in `backend\.venv` and is ignored by Git. `requirements.txt`
installs `opencv-python` rather than `opencv-python-headless` because the RapidOCR wheel declares
`opencv-python`; both provide the same `cv2` module and the backend never opens a window.

Verify the OCR stack after installing:

```bat
.venv\Scripts\python.exe -c "import cv2, onnxruntime, rapidocr_onnxruntime; print(cv2.__version__, onnxruntime.__version__)"
```

## Start the backend

Open a terminal in `backend`:

```bat
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Leave that window open. Useful pages while it runs:

- Health (reports OCR availability): <http://127.0.0.1:8000/api/health>
- Interactive API docs: <http://127.0.0.1:8000/docs>

Do **not** pass `--host 0.0.0.0` and do not use `--reload` while a job is processing: the reload
restarts the process, which discards in-memory jobs.

## Stop the backend

1. Focus the backend terminal.
2. Press `Ctrl + C`.
3. If the port stays busy, find and stop the process:

```bat
netstat -ano | findstr :8000
taskkill /PID <pid> /F
```

Stopping the server leaves generated files in `backend\data`. They are deleted on the next start
once they pass the retention window, or you can delete `backend\data` while the server is stopped.

## Frontend connection

Create `.env.local` in the repository root (already present for local development):

```
VITE_HIGHLIGHTS_API_URL=http://127.0.0.1:8000
```

Restart `bun run dev` after changing it — Vite reads environment files at startup.

---

## API

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Service status, FFmpeg/FFprobe/OCR availability, limits |
| `POST` | `/api/highlights/jobs` | Multipart upload: `video`, `match` (JSON), `preferences` (JSON), optional `scoreboard` (JSON) |
| `GET` | `/api/highlights/jobs/{id}` | Job snapshot with progress, events, detection details, clips |
| `DELETE` | `/api/highlights/jobs/{id}` | Cancel processing and remove files |
| `GET` | `/api/highlights/jobs/{id}/files/{name}` | Stream a clip; `?download=1` forces a download |

`match` shape:

```json
{ "title": "India vs Australia — 3rd ODI", "teamA": "India", "teamB": "Australia",
  "format": "ODI", "date": "2026-11-28", "venue": "Wankhede Stadium" }
```

`preferences` shape: `{ "events": ["wickets", "fours", "sixes", "keyMoments"] }`.

`keyMoments` also admits **Unclassified** score changes, because they are kept for review. An
empty list means "no filter".

`scoreboard` shape (optional, values are normalised 0-1 against the video frame):

```json
{
  "region": { "x": 0.02, "y": 0.01, "width": 0.38, "height": 0.18 },
  "frame": 312.5
}
```

The region must stay inside the frame and cover at least 1% of each dimension. When it is
supplied it overrides automatic discovery, and the score is read from that crop. `frame` is the
timestamp (seconds) of the frame the user paused on while drawing the box; the backend reads that
frame first, then nearby and later frames, and only reports the region as unreadable when none of
them yields a runs/wickets score (the UI shows `N/A`). A wrong or intro-only frame is therefore
not fatal, but the region itself must cover the bug. Omit the field, or send `{}`, to use
automatic discovery.

A job snapshot looks like:

```json
{
  "id": "0f1e...",
  "status": "completed",
  "progress": 100,
  "stage": "Highlights ready",
  "message": "4 highlight clip(s) generated — 1 Four, 2 Six, 1 Wicket.",
  "events": [
    {
      "id": "event-01",
      "type": "four",
      "event": "Four",
      "category": "Four",
      "timestamp": 12.0,
      "start": 4.0,
      "end": 17.0,
      "duration": 13.0,
      "over": 16.5,
      "confidence": 0.82,
      "confidence_factors": {
        "ocr_stability": 0.667,
        "excitement": 0.78,
        "ball_progression": "verified"
      },
      "signals": { "audio": 0.39, "crowd": 0.19, "motion": 0.78, "scene": 0.66, "ocr": 0.667 },
      "evidence": [
        "Scoreboard changed from 142/3 to 146/3 at 16.5 overs.",
        "The over counter advanced, which is consistent with a legal delivery.",
        "Exactly four runs were added with no wicket change.",
        "Scoreboard read as \"IND 146/3\" (95% OCR confidence) and held for 2 consecutive reads."
      ],
      "score_change": { "from": { "runs": 142, "wickets": 3, "overs": 16.4 },
                        "to":   { "runs": 146, "wickets": 3, "overs": 16.5 } },
      "source": "scoreboard OCR + audio/motion/scene support",
      "detection": "scoreboard",
      "clip": { "filename": "clip-01.mp4", "url": "/api/...", "download_url": "/api/...?download=1" }
    }
  ],
  "clips": [],
  "combined": null,
  "notes": [],
  "detection": {
    "ocr_available": true,
    "ocr_engine": "RapidOCR PP-OCRv4 (ONNX, CPU)",
    "ocr_status": "read",
    "scoreboard_detected": true,
    "scoreboard_source": "automatic",
    "manual_region": false,
    "region_label": "bottom-left",
    "region": { "x": 21, "y": 441, "width": 219, "height": 85 },
    "sample_width": 960,
    "sample_height": 540,
    "ocr_reads": 24,
    "overs_reads": 22,
    "score_reads": 24,
    "score_changes": 4,
    "rejected_reads": 2,
    "replay_rejections": 1,
    "duplicate_transitions": 0,
    "innings_resets": 0,
    "categories": { "four": 1, "six": 2, "wicket": 1 },
    "debug_images": [
      { "filename": "ocr-debug-01.jpg", "label": "Candidate regions", "time": 0.0, "url": "/api/highlights/jobs/0f1e.../files/ocr-debug-01.jpg" }
    ],
    "debug_reads": [
      { "time": 8.0, "status": "accepted", "text": "AYTHORPE 146/3", "runs": 146, "wickets": 3, "overs": 17.1, "confidence": 0.71 }
    ]
  }
}
```

`ocr_status` is `read` (a score was read), `located` (a region was found but no score yet),
`not_found` (nothing readable) or `unavailable` (OCR packages missing). `scoreboard_source` is
`automatic`, `manual` or `none`. `debug_images` are annotated JPEGs written for that job, and
`debug_reads` is a capped list of individual read attempts with the reason a read was rejected.

Statuses: `queued` → `processing` → `completed` | `failed` | `cancelled`.
A completed job with `events: []` means nothing passed detection **or** the preferences excluded
every moment; `notes` says which.

## How detection works

1. **FFprobe validation** — the file must parse as MP4/MOV/WebM, contain a video stream, be at
   least 1 second and no longer than the duration limit.
2. **Signal extraction** — FFmpeg decodes 3 fps grayscale frames at 160 px and 8 kHz mono audio.
   OpenCV and NumPy measure frame-to-frame motion, histogram scene-change distance, RMS loudness
   and the share of high-frequency (crowd-like) energy. Only per-window features are kept in
   memory, so long recordings do not exhaust RAM.
3. **Scoreboard discovery** — FFmpeg seeks to timestamps spread across the **whole recording** (not the first N seconds), takes three frames at each timestamp and searches the top (2–26%) and bottom (67–98%) bands with tiles from 22% to 92% of the frame width and 7% to 26% of its height, plus full-width strips. An opening title card, anthem, advert or replay therefore does not prevent the live bug from being found later. Each timestamp's tiles are scored by *isolated, persistent glyphs on a flat panel*: scoreboard text is sharp and static while its surrounding panel is nearly uniform, whereas a tiled roof, crowd or foliage is textured everywhere — a scoring approach that otherwise lets busy background texture outrank the real overlay. Scores are summed with an integral image, so hundreds of tiles across many timestamps stay cheap. The strongest ten tiles are cropped to their persistent text and grown back over the neighbouring persistent text (merged with a box-sized kernel), so a team name, a wide score and an over count on the same or a following line stay inside one box; growth is capped so a distant graphic cannot drag the box across the frame. A tile is accepted only after OCR actually reads a runs/wickets score from its frame, then verified at timestamps spread over the recording; a tile whose read also yields the over count is preferred. The located region is re-read at several timestamps for the debug preview, and if no tile produces a score, OCR is skipped and a note says so.

   If you already know where the score bug sits, tick **Select manually** in the upload form and drag a box over it. That crop is used as-is and discovery is skipped; the `scoreboard` form field carries it.
4. **Layout and score tracking** — once the region is fixed, RapidOCR's *detector* runs a single time on a readable scoreboard crop to learn where its text lines sit (about 2–5 seconds, one call per job). Those normalised line boxes are then reused: OpenCV preprocesses each crop with three variants (CLAHE + Otsu; an HSV mask that isolates yellow, cyan and white glyphs from a purple or dark panel; and 3× upscale + adaptive threshold + sharpen) and the *recogniser* reads the known lines. Text detection is skipped during tracking because it costs seconds per frame. Before a baseline score exists, frames are sampled every two seconds even when the crop looks unchanged, because the bug may only appear after the introduction; afterwards a read is performed when the region's pixels changed (mean absolute difference > 1.2) or four seconds have passed, and always once more to confirm a pending score. Reads are parsed for `runs/wickets` (separators `/`, `\`, `⁄`, `FOR`, `-`, en/em dashes) and an overs value even without an `OV` suffix, including a stacked line such as `14.3`; `CRR`, `RR` and `ECON` are ignored. A score line is accepted by majority vote across the lines in the crop, and a team code such as `PAK`/`IND` is captured when present.
5. **Classification** — accepted score changes and excitement peaks become events (below).
6. **Rendering** — FFmpeg extracts each segment to `clip-NN.mp4` (H.264/AAC, faststart) and concatenates them into `highlights.mp4`.

### Classification rules

| Scoreboard change | Result |
| --- | --- |
| Wickets +1, runs +0…2, over advanced (or unreadable) | **Wicket** |
| Runs +4, wickets unchanged, over advanced (or unreadable) | **Four** |
| Runs +6, wickets unchanged, over advanced (or unreadable) | **Six** |
| Runs +1/2/3, wickets unchanged | Ignored (single, two or three) |
| Two wickets between reads, +5 or more runs between reads | **Unclassified** |
| Four/six/wicket but the over counter did not advance | **Unclassified** |
| Strong excitement peak with no scoreboard change nearby | **Key Moment** |
| Lower score than the accepted state | Rejected as a misread or replay |
| The same score pair repeated back-to-back | Rejected as a duplicate read |

The engine never identifies the *kind* of dismissal, and it does not know whether a boundary came
off the bat. Labels describe what the scoreboard proved, nothing more.

### Confidence

Confidence is computed from measured evidence, not chosen:

- **Wicket / Four / Six**: `0.45 + 0.25 × OCR stability + 0.20 × excitement`, minus `0.05` when
  the over count could not be read, capped at `0.92`. OCR stability is
  `min(1, confirming_reads / 3)` — two identical consecutive reads give `0.667`, three give `1.0`.
- **Unclassified**: `0.30 + 0.15 × OCR stability`, capped at `0.55`.
- **Key Moment**: the existing heuristic `0.40 + 0.55 × peak excitement score` (capped at `0.95`).

`excitement` is the peak combined signal score within ±3 seconds, normalised against `0.45`
(a strong realistic peak) and clipped to 0–1.

### OCR debugging preview

Every job writes the crops it actually used as annotated JPEGs in its own job directory
(`ocr-debug-01.jpg`, `ocr-debug-02.jpg`, …) and exposes them through the normal file route. They
cover the candidate tiles, the full frame the discovery looked at, the accepted region, the
baseline read and each accepted transition; a rejected read is captured too, so a wrong region is
easier to spot. The upload page shows these images in an **OCR debugging preview** card together
with the raw read table.

`detection.debug_reads` lists up to 240 attempts with the time, status (`accepted`, `rejected`,
`unreadable`), OCR text, parsed runs/wickets/overs, confidence and a short reason. A job with no
readable scoreboard therefore still has evidence showing what was tried, and every score the UI
displays as `N/A` matches a missing read rather than a guessed value. Debug images are capped at
14 per job and removed with the normal job retention window.

### False-detection guards

- Only a region that is **static across many frames** and actually yields a score is used.
- A read is discarded when the region's appearance differs from the accepted scoreboard
  (adverts, full-screen graphics, trophy or team-introduction cards); compare it against the saved
  debug crops if a detection looks wrong.
- A score must be read **twice in a row** before it is accepted, so a single OCR misread cannot
  create a wicket.
- A score that moves **backwards** is treated as a misread or an older replay, never an event;
  a genuine new innings resets the baseline (detected from a low score with a restarted over).
- A repeated `(from, to)` score pair is dropped as a duplicate, so a replay graphic and its
  original cannot both become highlights.
- A manually selected region that produces no runs/wickets is reported as unreadable (`N/A`).
  Nothing is inferred from the rest of the frame in that case.
- Runs must increase by exactly 4 or 6, and the over counter must advance when it is readable.
- Ball progression is checked: if the over count moved by more than two balls between reads, the
  runs were accumulated across deliveries and the change is kept **Unclassified** even when the
  delta happens to be four or six.
- Two wickets between reads, or five-plus runs, are kept **Unclassified** instead of being split
  into invented events.
- Excitement peaks within 4 seconds of a scoreboard moment are **merged into it**, and a key
  moment whose clip overlaps a classified clip is dropped, so the same action is never clipped
  twice.
- Adverts and team introductions with no scoreboard normally produce no reads at all; when they
  contain score-like text (for example "TARGET 187/6"), the appearance check and the "score must
  not move backwards" rule reject them.

## Configuration

All limits are environment variables; see `.env.example`. Defaults: 2 GB upload, 180 minute
recording, 6 s pre-roll, 8 s post-roll, 10 clips, 60 minute retention, browser origins
`http://localhost:5173` and `http://127.0.0.1:5173`.

Scoreboard settings:

| Variable | Default | Meaning |
| --- | --- | --- |
| `CRICIQ_OCR_ENABLED` | `1` | Set to `0` to skip OCR and return heuristic key moments only |
| `CRICIQ_OCR_WIDTH` | `960` | Sampling width for discovery and reading |
| `CRICIQ_OCR_DISCOVERY_FRAMES` | `24` | Frame budget; timestamps are spread over the whole recording |
| `CRICIQ_OCR_INTERVAL_SECONDS` | `1.0` | Scoreboard sampling interval |
| `CRICIQ_OCR_FORCE_INTERVAL_SECONDS` | `4.0` | Re-read even without visible change (after a baseline) |
| `CRICIQ_OCR_BASELINE_INTERVAL_SECONDS` | `2.0` | Sampling interval while no baseline score exists |
| `CRICIQ_OCR_CHANGE_THRESHOLD` | `1.2` | Mean pixel difference that triggers a read |
| `CRICIQ_OCR_APPEARANCE_DISTANCE` | `16.0` | Change that marks the region unreliable |
| `CRICIQ_OCR_MIN_REGION_SCORE` | `1.0` | Minimum persistence score for a candidate tile |
| `CRICIQ_SCORE_PRE_ROLL_SECONDS` | `8` | Seconds before a score change |
| `CRICIQ_SCORE_POST_ROLL_SECONDS` | `5` | Seconds after a score change |
| `CRICIQ_OCR_MERGE_WINDOW_SECONDS` | `4` | Excitement peaks merged into a score event |

## Storage and security

- Uploads are written as `<job-id>.mp4|mov|webm`; the client filename is never used on disk.
- Requests are copied in 1 MB chunks and rejected as soon as the size cap is exceeded.
- FFprobe validates the real container and duration, not just the extension.
- Files are served only through the job route, after a hex job id and filename check; path
  traversal is rejected.
- The uploaded video is deleted as soon as processing finishes. Generated clips and the reel are
  removed after `CRICIQ_JOB_TTL_MINUTES` or when the job is deleted.
- CORS is restricted to the local Vite dev server. No cloud services, no paid APIs and no model
  downloads at runtime.
- Jobs are in memory; the API is bound to loopback only.

## Troubleshooting

**`/api/health` reports `"ocr": false`** — the OCR packages are missing. Re-run
`.venv\Scripts\python.exe -m pip install -r requirements.txt` and check the `ocr_error` field.
Jobs still complete, labelled Key Moment only.

**Notes say "No readable scoreboard overlay was found"** — the overlay may be absent, too small
(low-resolution video), or outside the top/bottom bands. Try a recording where the score bug is
clearly visible, or raise `CRICIQ_OCR_WIDTH`.

**Scoreboard found but no wickets/fours/sixes** — the video may show only replays, adverts or a
part of the scoreboard without overs; the notes list rejected reads and ignored run-only updates.
The OCR reads digits, not team names, and expects a `runs/wickets` pattern such as `142/3`.

**The automatic region misses the score bug** — switch the upload page to **Select manually**,
scrub to a frame where the live score bug is visible, pause, and drag a box around it. Include the
team code and the overs row when they are part of the bug. If the selected frame is an intro,
advert or replay, the backend still checks nearby and later frames. An unreadable manual crop is
reported as `N/A`; widen the box or pick a clearer frame to improve it.

**Processing feels slow** — discovery and recognition are CPU work. A 70-second clip takes about
10–15 seconds including model load and clip rendering. Long recordings spend most time rendering
clips, not reading the scoreboard.

## Limitations

- OCR accuracy depends on resolution, contrast and the scoreboard style. Some boards show only
  runs and wickets, so ball progression is unverified (confidence is reduced, evidence says so).
- Only one scoreboard region per recording is tracked; picture-in-picture boards are not handled.
- Automatic discovery searches the top and bottom bands of the frame. A bug in the middle of the
  picture has to be selected manually, and a manual crop that clips the overs row loses ball
  progression (confidence drops and the evidence says the overs were unreadable).
- Discovery samples the recording at a limited number of timestamps. A score bug that appears for
  only a very short part of a long recording can fall between samples; the manual selector avoids
  that.
- Layout detection runs once per job on the first readable crop; a scoreboard that moves or changes
  shape mid-recording keeps the original line boxes, which can reduce accuracy.
- Broadcast text on a highly textured or animated panel can still confuse the colour mask. The
  debug crops and raw reads show exactly what was recognised, and nothing is guessed.
- The engine cannot classify dismissal types, batting/bowling teams, or whether a replay was
  shown. It cannot distinguish a boundary off the bat from overthrows; four and six come from the
  score delta alone.
- Adverts or graphics that reuse the exact scoreboard layout and contain an advancing score could
  still be misread; the two-read confirmation and monotonic-score rule make this unlikely.
- Preferences filter classified categories; they cannot make an unreadable scoreboard readable.
- A single processing worker means one upload at a time, and jobs are lost when uvicorn restarts.
