# CricIQ highlights backend

Local, single-user Python service that analyses an uploaded cricket recording and renders
highlight clips with FFmpeg. It is a heuristic engine: it finds **potential key moments** from
audio intensity, crowd noise, motion and scene changes. It does not claim to recognise wickets,
fours or sixes.

Nothing here is deployed. The API listens on `127.0.0.1:8000` only.

---

## Requirements (Windows)

| Tool | Checked version |
| --- | --- |
| Python | 3.12.10 (`py`) |
| FFmpeg / FFprobe | 9.1 on PATH |

Confirm the tools are visible:

```bat
py --version
ffmpeg -version
ffprobe -version
```

## First-time setup

From the repository root:

```bat
cd backend
py -m venv .venv
.venv\Scripts\python.exe -m pip install --upgrade pip
.venv\Scripts\python.exe -m pip install -r requirements.txt
```

The virtual environment lives in `backend\.venv` and is ignored by Git.

## Start the backend

Open a terminal in `backend`:

```bat
.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Leave that window open. Useful pages while it runs:

- Health: <http://127.0.0.1:8000/api/health>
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
| `GET` | `/api/health` | Service status, FFmpeg/FFprobe availability, limits |
| `POST` | `/api/highlights/jobs` | Multipart upload: `video`, `match` (JSON), `preferences` (JSON) |
| `GET` | `/api/highlights/jobs/{id}` | Job snapshot with progress, events, clips |
| `DELETE` | `/api/highlights/jobs/{id}` | Cancel processing and remove files |
| `GET` | `/api/highlights/jobs/{id}/files/{name}` | Stream a clip; `?download=1` forces a download |

`match` shape:

```json
{ "title": "India vs Australia — 3rd ODI", "teamA": "India", "teamB": "Australia",
  "format": "ODI", "date": "2026-11-28", "venue": "Wankhede Stadium" }
```

`preferences` shape: `{ "events": ["wickets", "fours", "sixes", "keyMoments"] }`.
Every upload becomes a job snapshot like:

```json
{
  "id": "0f1e...",
  "status": "processing",
  "progress": 42,
  "stage": "Analysing audio, motion and scene changes — 60%",
  "events": [],
  "clips": [],
  "combined": null,
  "notes": []
}
```

Statuses: `queued` → `processing` → `completed` | `failed` | `cancelled`.
A completed job with `events: []` means no moment passed the detection threshold.

## How detection works

1. **FFprobe validation** — the file must parse as MP4/MOV/WebM, contain a video stream, be at
   least 1 second and no longer than the duration limit.
2. **Signal extraction** — FFmpeg decodes 3 fps grayscale frames at 160 px and 8 kHz mono audio.
   OpenCV and NumPy measure frame-to-frame motion, histogram scene-change distance, RMS loudness
   and the share of high-frequency (crowd-like) energy. Only per-window features are kept in
   memory, so long recordings do not exhaust RAM.
3. **Scoring** — each signal is normalised to 0–1, smoothed and weighted
   (audio 0.35, crowd 0.15, motion 0.30, scene 0.20; motion/scene only when there is no audio).
4. **Segment building** — bins above the threshold (`max(0.15, 90th percentile of this
   recording)`) become peaks, peaks closer than 4 seconds are dropped, overlapping windows are
   merged and the strongest 10 survive. A recording whose signals are flat (score spread below
   0.02) returns no highlights instead of forcing clips. Each clip gets `pre-roll` seconds
   before and `post-roll` seconds after its peak.
5. **Rendering** — FFmpeg extracts each segment to `clip-NN.mp4` (H.264/AAC, faststart) and
   concatenates them into `highlights.mp4`.

Confidence is derived from the peak score, not from event classification, and every event is
labelled `Potential key moment`.

## Configuration

All limits are environment variables; see `.env.example`. Defaults: 2 GB upload, 180 minute
recording, 6 s pre-roll, 8 s post-roll, 10 clips, 60 minute retention, browser origins
`http://localhost:5173` and `http://127.0.0.1:5173`.

## Storage and security

- Uploads are written as `<job-id>.mp4|mov|webm`; the client filename is never used on disk.
- Requests are copied in 1 MB chunks and rejected as soon as the size cap is exceeded.
- FFprobe validates the real container and duration, not just the extension.
- Files are served only through the job route, after a hex job id and filename check; path
  traversal is rejected.
- The uploaded video is deleted as soon as processing finishes. Generated clips and the reel are
  removed after `CRICIQ_JOB_TTL_MINUTES` or when the job is deleted.
- CORS is restricted to the local Vite dev server. No cloud services and no paid APIs.

## Limitations

- The heuristic engine cannot identify cricket events; labels stay generic on purpose.
- Preferences are stored but do not filter or classify clips yet.
- Progress is real (analysis/rendering steps), but rendering a long recording takes time.
- Jobs are in memory: restarting uvicorn forgets them (files become orphans and expire).
- A single processing worker means one upload at a time.
