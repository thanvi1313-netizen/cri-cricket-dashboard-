import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, ScanLine, X } from 'lucide-react';

const clamp = (value) => Math.min(1, Math.max(0, value));

const percent = (value) => `${(value * 100).toFixed(1)}%`;

const clock = (value) => {
  const total = Math.max(0, Math.floor(Number(value) || 0));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
};

/**
 * Manual scoreboard region selection.
 *
 * The frame is drawn from the local video object URL, so nothing is uploaded to
 * choose a region. A broadcast opens with title cards, adverts and replays, so
 * the picker has a real timeline: scrub or play to a live-play frame, pause, and
 * drag around the score bug. The normalised region (x, y, width, height) and the
 * selected frame timestamp are sent with the job; the backend starts its search
 * there instead of trusting the opening frame.
 */
export default function ScoreboardPicker({
  video,
  region,
  frame,
  onChange,
  onFrameChange,
  disabled,
}) {
  const [mode, setMode] = useState('auto');
  const [drag, setDrag] = useState(null);
  const [frameReady, setFrameReady] = useState(false);
  const [duration, setDuration] = useState(0);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const stageRef = useRef(null);
  const currentTimeRef = useRef(0);
  const seededRef = useRef(false);

  const drawFrame = () => {
    const source = videoRef.current;
    const canvas = canvasRef.current;
    if (!source || !canvas || !source.videoWidth || !source.videoHeight) return;

    canvas.width = source.videoWidth;
    canvas.height = source.videoHeight;
    const context = canvas.getContext('2d');
    if (!context) return;
    context.drawImage(source, 0, 0, canvas.width, canvas.height);
    setFrameReady(true);
  };

  useEffect(() => {
    setMode('auto');
    setDrag(null);
    setFrameReady(false);
    setDuration(0);
    setCurrentTime(0);
    currentTimeRef.current = 0;
    setPlaying(false);
    seededRef.current = false;
  }, [video?.url]);

  useEffect(() => {
    if (!playing) return undefined;

    let handle = 0;
    const tick = () => {
      const source = videoRef.current;
      if (!source) return;
      currentTimeRef.current = source.currentTime;
      setCurrentTime(source.currentTime);
      drawFrame();
      if (source.paused || source.ended) {
        setPlaying(false);
        return;
      }
      handle = requestAnimationFrame(tick);
    };

    handle = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(handle);
  }, [playing]);

  const reportFrame = (value) => {
    const next = Number(Number(value).toFixed(2));
    if (Number.isFinite(next)) onFrameChange?.(next);
  };

  const seekTo = (value, { report = true } = {}) => {
    const source = videoRef.current;
    const limit = duration || Number(source?.duration) || 0;
    const target = Math.max(0, Math.min(Number(value) || 0, limit));

    setCurrentTime(target);
    currentTimeRef.current = target;

    if (source) {
      if (!source.paused) source.pause();
      setPlaying(false);
      try {
        source.currentTime = target;
      } catch {
        // Metadata may not be ready yet; onLoadedMetadata draws the frame.
      }
    }

    drawFrame();
    if (report) reportFrame(target);
  };

  const handleLoaded = () => {
    const source = videoRef.current;
    if (!source) return;

    const total = Number(source.duration);
    const known = Number.isFinite(total) && total > 0;
    setDuration(known ? total : 0);

    if (!seededRef.current && known) {
      seededRef.current = true;
      // Start on a gameplay frame rather than a title card when possible.
      const seed = Math.min(Math.max(total * 0.2, 0), Math.max(0, total - 0.1));
      if (source.currentTime < 0.5 && seed > 0.5) {
        currentTimeRef.current = seed;
        setCurrentTime(seed);
        try {
          source.currentTime = seed;
        } catch {
          // The seeked event will still redraw once the browser accepts it.
        }
      }
    }

    drawFrame();
  };

  const chooseAuto = () => {
    setMode('auto');
    setDrag(null);
    setPlaying(false);
    if (videoRef.current && !videoRef.current.paused) videoRef.current.pause();
    onChange(null);
    onFrameChange?.(null);
  };

  const chooseManual = () => {
    setMode('manual');
    const source = videoRef.current;
    if (source && source.readyState >= 2) {
      seekTo(currentTimeRef.current || 0);
    }
  };

  const togglePlay = () => {
    const source = videoRef.current;
    if (!source) return;

    if (source.paused) {
      source
        .play()
        .then(() => setPlaying(true))
        .catch(() => setPlaying(false));
      return;
    }

    source.pause();
    setPlaying(false);
    drawFrame();
    reportFrame(source.currentTime);
  };

  const stepBy = (delta) => {
    const source = videoRef.current;
    seekTo((source ? source.currentTime : currentTimeRef.current) + delta);
  };

  const point = (event) => {
    const box = stageRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return { x: 0, y: 0 };
    return {
      x: clamp((event.clientX - box.left) / box.width),
      y: clamp((event.clientY - box.top) / box.height),
    };
  };

  const handlePointerDown = (event) => {
    if (disabled) return;
    event.preventDefault();

    const source = videoRef.current;
    if (source && !source.paused) {
      source.pause();
      setPlaying(false);
    }
    // The rectangle belongs to the frame currently on screen.
    reportFrame(currentTimeRef.current);

    try {
      event.currentTarget.setPointerCapture?.(event.pointerId);
    } catch {
      // Synthetic pointers in tests cannot be captured; dragging still works.
    }
    const start = point(event);
    setDrag({ start, current: start });
  };

  const handlePointerMove = (event) => {
    if (!drag) return;
    setDrag((current) => (current ? { ...current, current: point(event) } : current));
  };

  const handlePointerUp = (event) => {
    if (!drag) return;
    const end = point(event);
    const start = drag.start;
    const x = Math.min(start.x, end.x);
    const y = Math.min(start.y, end.y);
    const width = Math.abs(end.x - start.x);
    const height = Math.abs(end.y - start.y);
    setDrag(null);

    if (width < 0.01 || height < 0.01) {
      onChange(null);
      return;
    }

    onChange({
      x: Number(x.toFixed(4)),
      y: Number(y.toFixed(4)),
      width: Number(width.toFixed(4)),
      height: Number(height.toFixed(4)),
    });
    reportFrame(currentTimeRef.current);
  };

  const draft = drag
    ? {
        x: Math.min(drag.start.x, drag.current.x),
        y: Math.min(drag.start.y, drag.current.y),
        width: Math.abs(drag.current.x - drag.start.x),
        height: Math.abs(drag.current.y - drag.start.y),
      }
    : null;
  const selection = draft && draft.width > 0.005 ? draft : region;
  const activeFrame = Number.isFinite(Number(frame)) ? Number(frame) : currentTime;

  return (
    <div className="scoreboard-picker">
      <div className="scoreboard-mode" role="radiogroup" aria-label="Scoreboard region mode">
        <button
          type="button"
          role="radio"
          aria-checked={mode === 'auto'}
          className={`scoreboard-mode-btn${mode === 'auto' ? ' active' : ''}`}
          onClick={chooseAuto}
          disabled={disabled}
        >
          Automatic
        </button>
        <button
          type="button"
          role="radio"
          aria-checked={mode === 'manual'}
          className={`scoreboard-mode-btn${mode === 'manual' ? ' active' : ''}`}
          onClick={chooseManual}
          disabled={disabled || !video?.url}
        >
          <ScanLine size={12} aria-hidden="true" /> Select manually
        </button>
      </div>

      {mode === 'manual' ? (
        <>
          <p className="upload-field-hint scoreboard-picker-hint">
            Scrub or play to a frame where the live scorebug is visible, pause, then drag a box
            around it (runs, wickets and overs). The frame time and region are sent to the backend;
            the OCR never invents a score.
          </p>

          <div className="scoreboard-stage" ref={stageRef}>
            <video
              key={video?.url}
              ref={videoRef}
              className="scoreboard-source"
              src={video?.url}
              muted
              playsInline
              preload="auto"
              onLoadedMetadata={handleLoaded}
              onLoadedData={handleLoaded}
              onSeeked={drawFrame}
            >
              Your browser cannot decode this recording.
            </video>

            <canvas className="scoreboard-canvas" ref={canvasRef} aria-hidden="true" />

            {!frameReady && <span className="scoreboard-loading">Preparing a frame…</span>}

            <div
              className="scoreboard-overlay"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={() => setDrag(null)}
            >
              {selection && (
                <span
                  className="scoreboard-rect"
                  style={{
                    left: percent(selection.x),
                    top: percent(selection.y),
                    width: percent(selection.width),
                    height: percent(selection.height),
                  }}
                />
              )}
              {!selection && frameReady && (
                <span className="scoreboard-overlay-hint">Drag over the scoreboard</span>
              )}
            </div>
          </div>

          <div className="scoreboard-timeline">
            <button
              type="button"
              className="scoreboard-transport"
              onClick={() => stepBy(-10)}
              disabled={disabled || !frameReady}
              aria-label="Back 10 seconds"
              title="Back 10 seconds"
            >
              <ChevronLeft size={14} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="scoreboard-transport scoreboard-transport--play"
              onClick={togglePlay}
              disabled={disabled || !frameReady}
              aria-label={playing ? 'Pause video' : 'Play video'}
              title={playing ? 'Pause' : 'Play'}
            >
              {playing ? <Pause size={13} aria-hidden="true" /> : <Play size={13} aria-hidden="true" />}
            </button>
            <button
              type="button"
              className="scoreboard-transport"
              onClick={() => stepBy(10)}
              disabled={disabled || !frameReady}
              aria-label="Forward 10 seconds"
              title="Forward 10 seconds"
            >
              <ChevronRight size={14} aria-hidden="true" />
            </button>

            <input
              className="scoreboard-range"
              type="range"
              min={0}
              max={duration || 0}
              step={0.05}
              value={Math.min(currentTime, duration || 0)}
              onChange={(event) => seekTo(event.target.value)}
              disabled={disabled || !frameReady}
              aria-label="Scoreboard frame time"
            />

            <span className="scoreboard-time">
              {clock(currentTime)} / {clock(duration)}
            </span>
          </div>

          <div className="scoreboard-selection-row">
            <span>
              {region
                ? `Selected ${percent(region.width)} × ${percent(region.height)} at ${percent(
                    region.x,
                  )}, ${percent(region.y)} · frame ${clock(activeFrame)}`
                : 'No manual region selected — drag on the frame.'}
            </span>
            {region && (
              <button
                type="button"
                className="upload-btn upload-btn--ghost"
                onClick={() => onChange(null)}
                disabled={disabled}
              >
                <X size={12} aria-hidden="true" /> Clear
              </button>
            )}
          </div>
        </>
      ) : (
        <p className="upload-field-hint scoreboard-picker-hint">
          The backend samples frames across the whole recording (not just the opening shot) and
          searches the top and bottom of the frame for the score bug. Switch to a manual selection
          if it misses the overlay; unreadable regions are reported as N/A rather than guessed.
        </p>
      )}
    </div>
  );
}
