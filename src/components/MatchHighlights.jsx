import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Loader2,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  TriangleAlert,
  Volume1,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  highlightClips,
  highlightCredit,
  highlightFilters,
  highlightPlaylists,
} from '../data/matchData';
import Card, { CardHeader } from './Card';

const formatTime = (seconds) => {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const total = Math.floor(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
};

export default function MatchHighlights() {
  const [filter, setFilter] = useState('All');
  const [clipIndex, setClipIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  const shellRef = useRef(null);
  const videoRef = useRef(null);
  const autoplayNextRef = useRef(false);

  const queue = highlightPlaylists[filter] ?? highlightPlaylists.All;
  const clip = highlightClips[queue[Math.min(clipIndex, queue.length - 1)]];

  // Keep the element's volume/mute in sync, and resume playback after a clip switch.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = volume;
    video.muted = muted;
    if (autoplayNextRef.current) {
      autoplayNextRef.current = false;
      // An interrupted load rejects with AbortError; that is not a broken clip.
      video.play().catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clip.id, attempt, volume, muted]);

  useEffect(() => {
    const onFullscreenChange = () => setFullscreen(document.fullscreenElement === shellRef.current);
    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video || failed) return;
    if (video.paused || video.ended) {
      video.play().catch((error) => {
        if (error?.name === 'NotSupportedError') setFailed(true);
      });
    } else {
      video.pause();
    }
  }, [failed]);

  const selectFilter = (next) => {
    if (next === filter) return;
    autoplayNextRef.current = playing;
    setFilter(next);
    setClipIndex(0);
    setCurrentTime(0);
    setDuration(0);
    setFailed(false);
    setLoading(true);
  };

  const seek = (value) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(duration)) return;
    const next = Math.min(Math.max(value, 0), duration || 0);
    video.currentTime = next;
    setCurrentTime(next);
  };

  const changeVolume = (value) => {
    setVolume(value);
    setMuted(value === 0);
  };

  const toggleMute = () => {
    if (muted || volume === 0) {
      setMuted(false);
      if (volume === 0) setVolume(0.6);
      return;
    }
    setMuted(true);
  };

  const toggleFullscreen = async () => {
    const shell = shellRef.current;
    const video = videoRef.current;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
        return;
      }
      if (shell?.requestFullscreen) {
        await shell.requestFullscreen();
        return;
      }
      // iPhone Safari only supports fullscreen on the media element itself.
      if (video?.webkitEnterFullscreen) video.webkitEnterFullscreen();
    } catch {
      /* Fullscreen can be blocked by the browser; playback itself is unaffected. */
    }
  };

  const handleEnded = () => {
    setPlaying(false);
    const nextIndex = clipIndex + 1;
    if (nextIndex < queue.length) {
      autoplayNextRef.current = true;
      setClipIndex(nextIndex);
      setCurrentTime(0);
      setDuration(0);
      setLoading(true);
    }
  };

  const retry = () => {
    setFailed(false);
    setLoading(true);
    setCurrentTime(0);
    setDuration(0);
    setAttempt((value) => value + 1);
  };

  const progress = duration ? Math.min((currentTime / duration) * 100, 100) : 0;
  const activelyLoading = loading && !failed && (playing || !duration);

  return (
    <Card className="card--highlights">
      <CardHeader icon={Play} badge title="Match Highlights" />

      <div className="tabs" role="tablist" aria-label="Highlight filters">
        {highlightFilters.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={filter === item}
            className={`tab${filter === item ? ' active' : ''}`}
            onClick={() => selectFilter(item)}
          >
            {item}
          </button>
        ))}
      </div>

      <div
        ref={shellRef}
        className={`video${playing ? ' video--playing' : ''}${fullscreen ? ' video--fullscreen' : ''}`}
      >
        <video
          key={`${clip.id}-${attempt}`}
          ref={videoRef}
          className="video-el"
          poster={`${import.meta.env.BASE_URL}images/highlights-hero.jpg`}
          preload="metadata"
          playsInline
          onClick={togglePlay}
          onLoadedMetadata={(event) => {
            setDuration(event.currentTarget.duration);
            setLoading(false);
          }}
          onDurationChange={(event) => setDuration(event.currentTarget.duration)}
          onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
          onPlay={() => {
            setPlaying(true);
            setLoading(false);
          }}
          onPlaying={() => setLoading(false)}
          onPause={() => setPlaying(false)}
          onWaiting={() => setLoading(true)}
          onCanPlay={() => setLoading(false)}
          onEnded={handleEnded}
          onError={() => {
            setFailed(true);
            setLoading(false);
            setPlaying(false);
          }}
        >
          <source src={clip.webm} type="video/webm" />
          <source src={clip.mov} type="video/quicktime" />
          Your browser does not support embedded video.
        </video>

        <div className="video-shade" aria-hidden="true" />

        <button
          type="button"
          className="fullscreen-btn"
          aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}
          onClick={toggleFullscreen}
        >
          {fullscreen ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
        </button>

        <button
          type="button"
          className={`play-btn${playing && !failed ? ' is-hidden' : ''}`}
          aria-label={playing ? 'Pause highlight' : 'Play highlight'}
          onClick={togglePlay}
        >
          <Play size={27} fill="#141b18" strokeWidth={1.5} />
        </button>

        {activelyLoading && (
          <span className="video-spinner" aria-hidden="true">
            <Loader2 size={26} />
          </span>
        )}

        {failed && (
          <div className="video-error" role="alert">
            <TriangleAlert size={22} />
            <p>Highlights video unavailable</p>
            <span>
              This clip could not be loaded. Check your connection, or pick another filter and try
              again.
            </span>
            <button type="button" onClick={retry}>
              Try again
            </button>
          </div>
        )}

        <div className="video-controls">
          <input
            type="range"
            className="seek"
            min="0"
            max={duration || 0}
            step="0.1"
            value={Math.min(currentTime, duration || 0)}
            onChange={(event) => seek(Number(event.target.value))}
            aria-label="Seek highlight"
            style={{ '--seek-progress': `${progress}%` }}
            disabled={failed || !duration}
          />
          <div className="video-controls-row">
            <button
              type="button"
              className="ctrl-btn"
              aria-label={playing ? 'Pause' : 'Play'}
              onClick={togglePlay}
              disabled={failed}
            >
              {playing ? (
                <Pause size={16} fill="#ffffff" strokeWidth={1} />
              ) : (
                <Play size={15} fill="#ffffff" strokeWidth={1} />
              )}
            </button>
            <span className="video-time">
              {formatTime(currentTime)} / {duration ? formatTime(duration) : '--:--'}
            </span>
            <span className="ctrl-spacer" />
            <button
              type="button"
              className="ctrl-btn"
              aria-label={muted ? 'Unmute' : 'Mute'}
              aria-pressed={muted}
              onClick={toggleMute}
            >
              {muted || volume === 0 ? (
                <VolumeX size={17} />
              ) : volume < 0.5 ? (
                <Volume1 size={17} />
              ) : (
                <Volume2 size={17} />
              )}
            </button>
            <input
              type="range"
              className="volume"
              min="0"
              max="1"
              step="0.05"
              value={muted ? 0 : volume}
              onChange={(event) => changeVolume(Number(event.target.value))}
              aria-label="Volume"
              style={{ '--volume-progress': `${(muted ? 0 : volume) * 100}%` }}
            />
          </div>
        </div>
      </div>

      <div className="clip-line">
        <span className="clip-dot" aria-hidden="true" />
        <span className="clip-title">{clip.title}</span>
        <span className="clip-count">
          {queue.length > 1 ? `${clipIndex + 1} of ${queue.length} clips` : `${clip.count} clips`}
        </span>
      </div>

      <p className="video-credit">
        Demo footage —{' '}
        <a href={clip.page} target="_blank" rel="noreferrer noopener">
          {highlightCredit.author}
        </a>
        , Wikimedia Commons ·{' '}
        <a href={highlightCredit.licenseUrl} target="_blank" rel="noreferrer noopener">
          {highlightCredit.license}
        </a>
      </p>
    </Card>
  );
}
