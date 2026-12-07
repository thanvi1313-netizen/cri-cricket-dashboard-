# CricIQ — Phase 2 OCR handoff

Checkpoint written 2026-12-07 before the daily usage limit expired.
Branch: `main`, last commit `ec63603 Implement FastAPI backend for automatic cricket highlights`.
All Phase 2 work is **uncommitted and unpushed on purpose**. Nothing was committed, pushed or discarded.

## Completed changes

### Backend

| File | Status | What it does |
| --- | --- | --- |
| `backend/app/ocr.py` | new (untracked) | Scoreboard discovery, manual region support, multi-variant preprocessing, one-time layout detection, runs/wickets/overs parsing, change tracking, replay/duplicate guards, debug image + read capture. |
| `backend/app/classification.py` | new (untracked) | Evidence-based Four/Six/Wicket/Unclassified/Key Moment rules, confidence maths, replay/duplicate/N/A notes. |
| `backend/app/pipeline.py` | modified | Passes the manual region and job debug directory into OCR, rewrites debug image URLs, keeps debug files even when no events are found. |
| `backend/app/main.py` | modified | `scoreboard` multipart form field validated with `RegionBox` / `ScoreboardSelection` (normalised 0–1, ≥1% per axis, inside frame); version bumped to `2.2.0`. |
| `backend/app/store.py` | modified | `Job.scoreboard_region` carried through snapshots. |
| `backend/app/config.py` | modified | OCR tuning values (width, discovery frames, interval, force interval, change threshold, appearance distance, min region score, score pre/post roll, merge window). |
| `backend/app/detection.py` | modified | `normalised_signals()` extracted; signal timeline/excitement scoring refactor used by classification. |
| `backend/requirements.txt` | modified | Adds `rapidocr-onnxruntime`, `onnxruntime`, `tqdm`; swaps headless OpenCV for `opencv-python` (RapidOCR wheel requirement). |
| `backend/.env.example` | modified | Documents every OCR variable. |
| `backend/README.md` | modified | Manual region, discovery tiles, layout detection, N/A behaviour, debug preview, replay/duplicate guards, config table, troubleshooting, limitations. |

### Frontend

| File | Status | What it does |
| --- | --- | --- |
| `src/components/ScoreboardPicker.jsx` | new (untracked) | Automatic / Select manually toggle, video frame canvas, drag-to-select region, clear selection. |
| `src/pages/UploadMatch.jsx` | modified | Scoreboard region card, `N/A` score/overs display with read source, "How these moments were detected", full-width OCR debugging preview (image grid + raw read table). |
| `src/lib/highlightsApi.js` | modified | Sends the optional `scoreboard` multipart field. |
| `src/index.css` | modified | Appended picker/debug styles only — existing colour theme untouched. |

Diff size: 11 tracked files changed, 1185 insertions, 129 deletions, plus 3 new files.

### Behaviour added

- Automatic scoreboard discovery over top/bottom bands (tile widths 22–75%, heights 7–18%, full-width strips), accepted only if OCR reads a runs/wickets score.
- Manual region overrides discovery; an unreadable manual crop yields `N/A`, never a guessed score.
- Per-frame recogniser reads reusing line boxes learned once via RapidOCR detection.
- Score change tracking with majority-vote parsing and overs extraction (`16.4OV`, ignoring `CRR`/`RR`/`ECON`).
- Replay rejection (backwards score), duplicate `(from, to)` rejection, appearance-distance rejection.
- Debug preview: annotated JPEGs (`ocr-debug-NN.jpg`, max 14) + `debug_reads` (max 240).
- UI shows `Score: N/A` / `Overs N/A` when nothing was read.

## Pending changes

No functional work is half-finished; every change above is on disk in the working tree.

Still uncommitted by instruction:

```
 M backend/.env.example
 M backend/README.md
 M backend/app/config.py
 M backend/app/detection.py
 M backend/app/main.py
 M backend/app/pipeline.py
 M backend/app/store.py
 M backend/requirements.txt
 M src/index.css
 M src/lib/highlightsApi.js
 M src/pages/UploadMatch.jsx
?? backend/app/classification.py
?? backend/app/ocr.py
?? src/components/ScoreboardPicker.jsx
?? PHASE2_HANDOFF.md   (this file)
```

Optional follow-ups, not blockers:

- Provide an automated test suite (none was added; testing was manual/API based).
- Verify against a genuine broadcast scoreboard (see limitations).
- Commit the work once reviewed in GitHub Desktop.

## Current OCR test results

| Scenario | Result |
| --- | --- |
| Real amateur footage, no scoreboard overlay (`cover-drives.webm`, CC BY-SA) | `ocr_status: not_found`, 0 score reads, 2 Key Moments, debug images written, no fabricated events. |
| Composited synthetic score bug on the same footage (33.2 s, 854×480), automatic region | 33 score reads, 33 overs reads, 3 changes: **Four** @8 s `142/3 16.4 → 146/3 17.1`, **Six** @16 s `→152/3 17.4`, **Wicket** @24 s `→152/4 17.5`; confidences ≈0.66–0.73. Backwards replay at 31 s rejected (`replay_rejections: 2`, `rejected_reads: 2`). |
| Manual region, correct box (`x .0 y .0 w .4 h .2`) | `scoreboard_source: manual`, same 3 events with overs. |
| Manual region, wrong box (bottom-right) | `scoreboard_detected: false`, 0 score reads, 2 Key Moments, note says the manual region could not be read and no score was invented; UI shows `N/A`. |
| Browser end-to-end (upload form → Generate, 33 s recording) | Job completed with Four/Six/Wicket, overs and evidence; detection line showed 33 score reads, 3 changes, 2 replay/duplicate; **7** debug JPEGs and a 33-row raw read table rendered; no console errors. |
| `bun run build` | exit 0 (only the existing >500 kB chunk warning). |
| `python -m compileall backend/app` | exit 0. |
| `from app.main import app` | version `2.2.0`. |
| `/api/health` | 200, `ocr: true`, engine `RapidOCR PP-OCRv4 (ONNX, CPU)`, 0 active jobs. |

The synthetic score bug video and its generator script were deleted during cleanup. To reproduce that test, composite a score box over any clip again (top-left, `AYTHORPE 142/3 16.4OV`, changing at 8/16/24 s with a replay at 31 s); the real no-overlay footage is still in `public/videos`.

## Known errors and limitations

- **No genuine broadcast scoreboard has been tested.** Licensed footage available here has no score overlay; the successful extraction test used a temporary synthetic bug composited over real footage. Real broadcast fonts, gradients and animations remain unverified.
- No multi-hour or near-2 GB recording has been processed end-to-end.
- Layout detection runs once per job; a scoreboard that moves or changes shape mid-recording keeps the original line boxes.
- Only one scoreboard region is tracked; mid-frame bugs require manual selection.
- Debug images are capped at 14 per job and reads at 240.
- OCR reads digits only, not team names; boards without overs reduce confidence (flagged in evidence).
- Jobs live in memory: restarting uvicorn loses in-progress/finished job records (files still expire via TTL).
- Git prints harmless CRLF normalisation warnings on this Windows checkout.
- No code errors are currently open; the earlier Windows file-lock on a test clip was cleared by restarting the backend, not by a code change.

## Restart commands (Git Bash, from repo root)

Backend:

```bash
cd backend && .venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

If port 8000 is busy:

```bash
netstat -ano | grep ":8000 .*LISTENING"
MSYS2_ARG_CONV_EXCL='*' taskkill /PID <pid> /F
```

Frontend:

```bash
bun run dev --host 127.0.0.1 --port 5173
```

Open <http://127.0.0.1:5173/cri-cricket-dashboard-/> (Vite base path is `/cri-cricket-dashboard-/`).
`.env.local` must contain `VITE_HIGHLIGHTS_API_URL=http://127.0.0.1:8000`.

Verify:

```bash
curl -s http://127.0.0.1:8000/api/health
curl -s -o /dev/null -w "%{http_code}\n" http://127.0.0.1:5173/cri-cricket-dashboard-/
```

If the virtual environment is missing:

```bash
cd backend && py -m venv .venv
.venv/Scripts/python.exe -m pip install -r requirements.txt
```

## Exact next steps to resume

1. Start the backend and frontend with the commands above; confirm health returns `2.2.0` with `ocr: true`.
2. Open Upload Match and run one upload with a visible score bug; confirm events, `N/A` states and the OCR debugging preview still render.
3. Review the full diff in GitHub Desktop (`backend/app/ocr.py`, `backend/app/classification.py`, `src/components/ScoreboardPicker.jsx` are new files that must be added).
4. When satisfied, commit and push from GitHub Desktop. Do not commit `backend/data/`, `.venv/` or any test video.
5. Remaining validation before calling Phase 2 complete: a genuine broadcast recording, one long recording, and (optionally) an automated test for score parsing and classification.

---

## Update 2026-12-07 — full UI/OCR verification pass

Both servers were restarted and every OCR path re-tested with a temporary score bug composited over
the bundled CC BY-SA footage (`public/videos/cover-drives.webm`).

| Test | Result |
| --- | --- |
| Automatic discovery, compact bug (320×64, two lines) | 3 events: Four 142/3 16.4→146/3 17.1, Six →152/3 17.4, Wicket →152/4 17.5; 33 score + 33 overs reads; 2 replay rejections; 3 clips. |
| Automatic discovery, wide bug (380×96) | Region cropped to 306×60, so only the score tail (`2/3`) was read and overs were lost; no Six was reported. **Fixed later on 2026-12-07 — see the update at the end of this file.** |
| Manual region, correct box | Same 3 events with overs; `scoreboard_source: manual`; 33/33 reads; 2 replay rejections. |
| Manual region, wrong box | `ocr_status: not_found`, 0 reads, 2 Key Moments, note "No score was invented". |
| Score bug without overs | Four 102/2→106/2 and Wicket 106/2→106/3 with evidence "over counter could not be read"; confidence reduced (59%/68%). |
| Browser UI, automatic upload | Four/Six/Wicket at 00:08/00:16/00:24 with overs, 7 debug JPEGs, 33 raw reads, no console errors. |
| Browser UI, picker drag + manual upload | Selection registered (34.4% × 19.4% at 0.6%, 0.6%); job reported `top-left (manual)`, 3 events, 5 debug crops. |
| Browser UI, wrong manual region | `Score: N/A` on both Key Moments, "No readable scoreboard found", no wicket/four/six claimed, 1 debug crop. |
| Browser UI, no-overs board | Initially showed `0.0 ov`; fixed `formatOvers` so missing overs now render `Overs N/A` (verified after hot reload). |

Fix applied: `formatOvers` in `src/pages/UploadMatch.jsx` no longer coerces `null` to `0.0`.

Checks: `bun run build` exit 0, `python -m compileall backend/app` exit 0, backend health 2.2.0 with
`ocr: true`, Vite 200, no browser console errors.

---

## Update 2026-12-07 — automatic discovery keeps wide and tall overlays

`_candidate_boxes` now searches tiles up to 92% of the frame width and 26% of its height, so a
380×96 bug fits inside at least one tile. `_overlay_box` replaces the plain `_tighten_box` call in
discovery: after tightening to the persistent text it grows back by dilating the persistent edges
with a box-sized kernel and keeping every connected component that touches the tightened block,
capped at 2.4× its width and 2.2× its height so one distant graphic cannot drag the box across the
frame. Verification therefore reads the whole bug, and a tile whose read includes the over count is
preferred over one that only returns the score tail. The final margin is now 8% horizontal / 18%
vertical, because the overlay box is already complete.

| Test | Result |
| --- | --- |
| Automatic, wide bug 380×96 at bottom-left | Region 352×117 covering team, score and overs; 33/33 reads with overs; Four 142/3 16.4→146/3 17.1, Six →152/3 17.4, Wicket →152/4 17.5; 3 clips; 2 replay rejections. |
| Automatic, compact bug 320×64 at bottom-right (regression) | Region 310×69; 33/33 reads with overs; same Four/Six/Wicket results; 3 clips. |

Checks: `python -m compileall backend/app` exit 0, backend health 2.2.0 with `ocr: true`. Both runs
used a temporary translucent bug composited over `public/videos/cover-drives.webm`; the clips and
job data were deleted after testing. A genuine broadcast scoreboard is still untested.

---

## Update 2026-12-07 (later) — manual timeline, recording-wide discovery, broadcast score formats

The reported failure (25:28 India vs Pakistan broadcast) was a design problem, not a tuning one:
the picker only ever drew the opening frame and discovery only sampled the first 24 seconds, so an
intro title graphic was treated as the scoreboard frame.

### What changed

- **Manual selector timeline** (`src/components/ScoreboardPicker.jsx`): scrub range over the whole
  recording, play/pause, ±10 s and live canvas redraw. The timestamp is shown on the selection
  ("… · frame 5:12") and sent with the job.
- **Frame plumbing**: `scoreboard` JSON is now `{ "region": {...}, "frame": 312.5 }`
  (`main.py` → `Job.scoreboard_frame` → `pipeline.py` → `analyse_scoreboard(manual_frame_time=)`).
- **Recording-wide discovery** (`ocr.py`): `_discovery_anchors` spreads up to 8 timestamps from
  ~5% to the end of the recording and `_window_frames` extracts three frames per timestamp with a
  single `-ss` seek. Manual selections start at the chosen frame, then try ±0.75/2.5 s and later
  timestamps, so a title/ad/replay frame no longer marks a valid region unreadable.
- **Overlay score**: tiles are scored by *isolated glyphs on a flat panel* (Canny persistence ×
  per-pixel staticness, filtered by local edge density). This stops a textured roof or crowd from
  outranking the real bug. Scores are summed with an integral image; the top ten tiles get a cheap
  single-frame read, then multi-timestamp verification.
- **Colour preprocessing**: third OCR variant masks yellow/cyan/white glyphs in HSV against a
  purple/dark panel, plus CLAHE and 3× upscale.
- **Parsing**: `PAK 126-3 14.3`, `IND 150-5 19.4`, slash forms, parenthesised overs, en/em dashes,
  OV suffix or not, and a stacked overs line (`14.3`) are accepted; team codes are captured.
- **Ball progression**: transitions record `balls_delta`; more than two balls between reads keeps
  the change Unclassified, so +4/+6 across deliveries is never called a boundary. Reads from the
  learned line layout skip the appearance guard (a digit change alters brightness), and a rejected
  read retries on the next frame instead of waiting four seconds.
- **Debug preview**: crops from different timestamps include parsed runs/wickets/overs and raw text;
  `debug_reads` carry `phase` (discovery/manual/tracking), status and rejection reason.
- Backend version `2.3.0`. Audio/motion/scene-change detection, classification fallback, clip
  rendering, reports, navigation, theme and GitHub Pages config are unchanged.

### Tests — synthetic layouts only

No licensed footage of the reported 25:28 broadcast is in the workspace, so that file is **not**
verified by me. The overlays below were composited over `public/videos/cover-drives.webm` with
OpenCV (H264, 1280×720) and deleted afterwards.

| Test | Result |
| --- | --- |
| 90 s, 25 s title card, bottom-right purple bug, yellow/cyan/white text — automatic | Region bottom-right 228×73 at t=40.5; baseline 126/3 14.3; Four 45 s (130/3 14.4), Six 55 s (136/3 14.5), Wicket 75 s (137/4 15.2); 69/69 reads with overs; replay 130/3 rejected; 4 clips. |
| Same clip — manual region, frame 0:40 | `scoreboard_source: manual`, region 300×85, read at 0:40, same Four/Six/Wicket; 42/42 reads with overs; 5 debug crops. |
| Same clip — manual region drawn on the 0:00 title frame | Unreadable at 0:00/0:00.75/0:02.5/0:05.3 (title graphic), then read at 0:29 and tracked normally; same three events. The opening frame is not required. |
| 40 s, top-left dark panel, white text, `IND 150/5 19.4 OV` | Region 352×81 at top-left; Four 150/5→154/5, Six →160/5 20.1, Wicket →160/6 20.2; 46/46 reads with overs. |
| Plain `cover-drives.webm`, no overlay (regression) | `ocr_status: not_found`, 0 score reads, only Key Moments; no score invented. |
| Parser/preprocessing unit checks | `PAK 126-3 14.3`, `IND 150-5 19.4`, slash, `(19.4)`, `16.4 OV`, en dash and stacked `PAK 126-3` + `14.3` parsed; yellow/cyan on purple and white on dark read at ≥99% confidence. |
| Browser: Upload Match → Select manually on a 33 s WebM | Timeline `0:20 / 0:33`; drag registered 30.9% × 17.9% at 66.0%, 77.9%; row showed `frame 0:20`; no console errors. |

Checks: `python -m compileall backend/app` exit 0; `bun run build` exit 0 (chunk-size warning
only); `/api/health` version 2.3.0 with `ocr: true`; Vite 200. Backend restarted on
`127.0.0.1:8000` and Vite on `127.0.0.1:5173`; both left running. Test clips, scripts and job data
were deleted; only the user's earlier job folders remain. Still uncommitted and unpushed on
purpose.
