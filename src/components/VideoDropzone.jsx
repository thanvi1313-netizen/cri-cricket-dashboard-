import { useRef, useState } from 'react';
import { AlertTriangle, Clock, Film, HardDrive, RefreshCw, Trash2, Upload } from 'lucide-react';
import {
  VIDEO_ACCEPT_ATTRIBUTE,
  VIDEO_FORMATS_LABEL,
  VIDEO_MAX_LABEL,
  formatDuration,
  formatFileSize,
} from '../lib/video';

function DurationValue({ video }) {
  if (video.durationStatus === 'loading') return 'Reading video…';
  if (video.durationStatus === 'error') return 'Unavailable';
  return formatDuration(video.duration) ?? 'Unavailable';
}

export default function VideoDropzone({ video, error, disabled, onSelect, onRemove, onDuration }) {
  const inputRef = useRef(null);
  const dragDepth = useRef(0);
  const [dragging, setDragging] = useState(false);

  const openPicker = () => {
    if (disabled) return;
    inputRef.current?.click();
  };

  const handleInput = (event) => {
    const file = event.target.files?.[0];
    // Reset immediately so re-picking the same file still fires a change event.
    event.target.value = '';
    if (file) onSelect(file);
  };

  const handleDrop = (event) => {
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (disabled) return;
    const file = event.dataTransfer?.files?.[0];
    if (file) onSelect(file);
  };

  return (
    <div
      className={`upload-drop${dragging && !disabled ? ' dragging' : ''}${error ? ' has-error' : ''}${
        video ? ' has-video' : ''
      }`}
      onDragEnter={(event) => {
        event.preventDefault();
        if (disabled) return;
        dragDepth.current += 1;
        setDragging(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => {
        event.preventDefault();
        dragDepth.current -= 1;
        if (dragDepth.current <= 0) {
          dragDepth.current = 0;
          setDragging(false);
        }
      }}
      onDrop={handleDrop}
    >
      <input
        ref={inputRef}
        type="file"
        accept={VIDEO_ACCEPT_ATTRIBUTE}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        disabled={disabled}
        onChange={handleInput}
      />

      {video ? (
        <div className="upload-preview">
          <video
            key={video.url}
            className="upload-player"
            src={video.url}
            controls
            playsInline
            preload="metadata"
            onLoadedMetadata={(event) => onDuration(event.currentTarget.duration)}
            onError={() => onDuration(null)}
          >
            Your browser cannot play this recording inline.
          </video>

          <div className="upload-file">
            <span className="upload-file-name" title={video.file.name}>
              <Film size={15} aria-hidden="true" />
              {video.file.name}
            </span>
          </div>

          <dl className="upload-meta">
            <div>
              <dt>
                <HardDrive size={13} aria-hidden="true" />
                Size
              </dt>
              <dd>{formatFileSize(video.file.size)}</dd>
            </div>
            <div>
              <dt>
                <Clock size={13} aria-hidden="true" />
                Duration
              </dt>
              <dd>
                <DurationValue video={video} />
              </dd>
            </div>
            <div>
              <dt>Format</dt>
              <dd>{video.file.type || video.file.name.split('.').pop()?.toUpperCase() || 'Video'}</dd>
            </div>
          </dl>

          <div className="upload-drop-actions">
            <button
              type="button"
              className="upload-btn upload-btn--ghost"
              onClick={openPicker}
              disabled={disabled}
            >
              <RefreshCw size={14} aria-hidden="true" />
              Replace video
            </button>
            <button
              type="button"
              className="upload-btn upload-btn--danger"
              onClick={onRemove}
              disabled={disabled}
            >
              <Trash2 size={14} aria-hidden="true" />
              Remove video
            </button>
          </div>
          {disabled && (
            <span className="upload-field-hint">
              The recording is being processed. Cancel the job before changing it.
            </span>
          )}
        </div>
      ) : (
        <div className="upload-drop-empty">
          <span className="upload-drop-icon" aria-hidden="true">
            <Upload size={22} />
          </span>
          <strong>Drag &amp; drop your match recording</strong>
          <span className="upload-hint">
            {VIDEO_FORMATS_LABEL} · up to {VIDEO_MAX_LABEL} · preview stays on this device
          </span>
          <button
            type="button"
            className="upload-btn upload-btn--primary"
            onClick={openPicker}
            disabled={disabled}
          >
            <Upload size={14} aria-hidden="true" />
            Browse files
          </button>
        </div>
      )}

      {error && (
        <p className="upload-error" role="alert">
          <AlertTriangle size={14} aria-hidden="true" />
          {error}
        </p>
      )}
    </div>
  );
}
