import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Download,
  Film,
  Info,
  Loader2,
  MapPin,
  MoveRight,
  Scissors,
  ScanLine,
  Sparkles,
  Star,
  Target,
  Wand2,
  Zap,
} from 'lucide-react';
import Card, { CardHeader } from '../components/Card';
import ScoreboardPicker from '../components/ScoreboardPicker';
import VideoDropzone from '../components/VideoDropzone';
import {
  HIGHLIGHTS_API_URL,
  HighlightsApiError,
  cancelHighlightJob,
  createHighlightJob,
  getHighlightJob,
  highlightAssetUrl,
  isHighlightsApiConfigured,
  normalizeJobSnapshot,
} from '../lib/highlightsApi';
import {
  VIDEO_FORMATS_LABEL,
  VIDEO_MAX_LABEL,
  formatDuration,
  formatTimestamp,
  validateVideoFile,
} from '../lib/video';

const MATCH_FORMATS = ['ODI', 'T20', 'Test'];

const PREFERENCES = [
  {
    id: 'wickets',
    label: 'Wickets',
    description: 'Falls of wicket, run-outs and reviews.',
    icon: Target,
  },
  {
    id: 'fours',
    label: 'Fours',
    description: 'Boundaries along the ground to the rope.',
    icon: MoveRight,
  },
  {
    id: 'sixes',
    label: 'Sixes',
    description: 'Clean hits that clear the boundary.',
    icon: Zap,
  },
  {
    id: 'keyMoments',
    label: 'Key moments',
    description: 'Milestones, dropped catches and tight finishes.',
    icon: Star,
  },
];

const PIPELINE = [
  { id: 'upload', label: 'Upload the recording', hint: 'Send it to the local analysis service' },
  {
    id: 'detect',
    label: 'Analyse the footage',
    hint: 'Audio, crowd, motion and scene-change signals',
  },
  { id: 'render', label: 'Render highlight clips', hint: 'Trim clips and build the combined reel' },
];

const SIGNALS = [
  ['audio', 'Audio'],
  ['crowd', 'Crowd'],
  ['motion', 'Motion'],
  ['scene', 'Scene'],
  ['ocr', 'OCR'],
];

const CATEGORY_META = {
  wicket: { label: 'Wicket', className: 'upload-category--wicket' },
  four: { label: 'Four', className: 'upload-category--four' },
  six: { label: 'Six', className: 'upload-category--six' },
  key_moment: { label: 'Key Moment', className: 'upload-category--key' },
  unclassified: { label: 'Unclassified', className: 'upload-category--unknown' },
};

const eventCategory = (event) =>
  CATEGORY_META[event?.type] ?? {
    label: event?.category ?? 'Unclassified',
    className: 'upload-category--unknown',
  };

const formatOvers = (overs) => {
  if (overs === null || overs === undefined || overs === '') return null;
  return Number.isFinite(Number(overs)) ? `${Number(overs).toFixed(1)} ov` : null;
};

const POLL_INTERVAL_MS = 1200;

const EMPTY_FORM = { title: '', teamA: '', teamB: '', format: 'ODI', date: '', venue: '' };

const localToday = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
};

const eventLabel = (event) => event?.event ?? event?.type ?? event?.label ?? 'Event';
const eventConfidence = (event) =>
  Number.isFinite(event?.confidence) ? `${Math.round(event.confidence * 100)}%` : '—';

const wait = (ms, signal) =>
  new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        const error = new Error('Aborted');
        error.name = 'AbortError';
        reject(error);
      },
      { once: true },
    );
  });

function SignalList({ signals }) {
  if (!signals || typeof signals !== 'object') return '—';

  const entries = SIGNALS.filter(([key]) => Number.isFinite(signals[key]) && signals[key] > 0);
  if (entries.length === 0) return '—';

  return (
    <span className="upload-signals">
      {entries.map(([key, label]) => (
        <span key={key} title={`${label} signal ${Math.round(signals[key] * 100)}%`}>
          {label} {Math.round(signals[key] * 100)}%
        </span>
      ))}
    </span>
  );
}

function CategoryBreakdown({ events }) {
  const counts = events.reduce((totals, event) => {
    const key = event?.type && CATEGORY_META[event.type] ? event.type : 'unclassified';
    totals[key] = (totals[key] ?? 0) + 1;
    return totals;
  }, {});

  if (Object.keys(counts).length === 0) return null;

  return (
    <div className="upload-category-summary">
      {Object.entries(counts).map(([key, count]) => (
        <span key={key} className={`upload-category ${CATEGORY_META[key].className}`}>
          {CATEGORY_META[key].label} {count}
        </span>
      ))}
    </div>
  );
}

export default function UploadMatch() {
  const today = localToday();
  const [video, setVideo] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [preferences, setPreferences] = useState([]);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorKind, setErrorKind] = useState(null);
  const [uploadPercent, setUploadPercent] = useState(0);
  const [job, setJob] = useState(null);
  const [notes, setNotes] = useState([]);
  const [scoreboardRegion, setScoreboardRegion] = useState(null);
  const [scoreboardFrame, setScoreboardFrame] = useState(null);

  const videoUrlRef = useRef(null);
  const abortRef = useRef(null);
  const activeJobIdRef = useRef(null);

  useEffect(
    () => () => {
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      abortRef.current?.abort();
      if (activeJobIdRef.current) {
        // Best effort: stop the backend job when the page unmounts mid-processing.
        cancelHighlightJob(activeJobIdRef.current).catch(() => {});
      }
    },
    [],
  );

  const releaseVideoUrl = () => {
    if (videoUrlRef.current) {
      URL.revokeObjectURL(videoUrlRef.current);
      videoUrlRef.current = null;
    }
  };

  const selectVideo = (file) => {
    const check = validateVideoFile(file);
    if (!check.ok) {
      setUploadError(check.message);
      return;
    }

    releaseVideoUrl();
    const url = URL.createObjectURL(file);
    videoUrlRef.current = url;
    setVideo({ file, url, duration: null, durationStatus: 'loading' });
    setUploadError('');
    setErrors((current) => ({ ...current, video: undefined }));
    setStatus('idle');
    setStatusMessage('');
    setErrorKind(null);
    setJob(null);
    setNotes([]);
    setScoreboardRegion(null);
    setScoreboardFrame(null);
    activeJobIdRef.current = null;
  };

  const handleDuration = (duration) => {
    setVideo((current) => {
      if (!current) return current;
      const known = Number.isFinite(duration) && duration > 0;
      return {
        ...current,
        duration: known ? duration : null,
        durationStatus: known ? 'ready' : 'error',
      };
    });
  };

  const removeVideo = () => {
    releaseVideoUrl();
    setVideo(null);
    setUploadError('');
    setErrors((current) => ({ ...current, video: undefined }));
    setStatus('idle');
    setStatusMessage('');
    setErrorKind(null);
    setJob(null);
    setNotes([]);
    setScoreboardRegion(null);
    setScoreboardFrame(null);
    activeJobIdRef.current = null;
  };

  const updateField = (field, value) => {
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  };

  const togglePreference = (id) => {
    setPreferences((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
    setErrors((current) => ({ ...current, preferences: undefined }));
  };

  const allSelected = preferences.length === PREFERENCES.length;

  const toggleAllPreferences = () => {
    setPreferences(allSelected ? [] : PREFERENCES.map((item) => item.id));
    setErrors((current) => ({ ...current, preferences: undefined }));
  };

  const validate = () => {
    const next = {};

    if (!video) next.video = `Add an ${VIDEO_FORMATS_LABEL} recording of the match before generating highlights.`;

    const title = form.title.trim();
    if (!title) next.title = 'Give the match a title so the results are easy to find.';
    else if (title.length < 3) next.title = 'Use at least 3 characters for the match title.';

    const teamA = form.teamA.trim();
    const teamB = form.teamB.trim();
    if (!teamA) next.teamA = 'Add the first team.';
    if (!teamB) next.teamB = 'Add the second team.';
    if (teamA && teamB && teamA.toLowerCase() === teamB.toLowerCase()) {
      next.teamB = 'Team 1 and Team 2 must be different teams.';
    }

    if (!MATCH_FORMATS.includes(form.format)) next.format = 'Choose ODI, T20 or Test.';

    if (!form.date) next.date = 'Pick the date the match was played.';
    else if (form.date > today) next.date = 'The match date cannot be in the future.';

    if (preferences.length === 0) {
      next.preferences = 'Choose at least one highlight preference.';
    }

    return next;
  };

  const matchPayload = {
    title: form.title.trim(),
    teamA: form.teamA.trim(),
    teamB: form.teamB.trim(),
    format: form.format,
    date: form.date,
    venue: form.venue.trim() || null,
  };

  const applyJob = (normalized) => {
    setJob(normalized);
    setNotes(normalized.notes);
    activeJobIdRef.current = normalized.status === 'processing' ? normalized.id : null;

    if (normalized.status === 'completed') {
      if (normalized.events.length === 0) {
        setStatus('empty');
        setErrorKind(null);
        setStatusMessage(
          normalized.message ||
            'No highlight moments were detected in this recording. The heuristic engine found no audio, motion or scene-change spikes above its threshold.',
        );
        return;
      }

      if (normalized.clips.length === 0) {
        setStatus('error');
        setErrorKind('job');
        setStatusMessage('The analysis service finished but returned no playable clips.');
        return;
      }

      setStatus('completed');
      setErrorKind(null);
      setStatusMessage(
        normalized.message || `${normalized.events.length} potential highlight moments clipped.`,
      );
      return;
    }

    if (normalized.status === 'error') {
      setStatus('error');
      setErrorKind('job');
      setStatusMessage(normalized.error || normalized.stage || 'The analysis job failed.');
      return;
    }

    if (normalized.status === 'cancelled') {
      setStatus('idle');
      setErrorKind(null);
      setStatusMessage('Processing was cancelled by the analysis service.');
      return;
    }

    setStatus('processing');
    setErrorKind(null);
  };

  const pollJob = async (jobId, signal) => {
    while (!signal.aborted) {
      await wait(POLL_INTERVAL_MS, signal);
      if (signal.aborted) return null;

      const snapshot = await getHighlightJob(jobId, { signal });
      const normalized = normalizeJobSnapshot(snapshot);
      if (!normalized) {
        throw new HighlightsApiError('The analysis service returned an empty job update.');
      }

      applyJob(normalized);
      if (normalized.status !== 'processing') return normalized;
    }

    return null;
  };

  const handleGenerate = async () => {
    const nextErrors = validate();
    setErrors(nextErrors);
    setStatusMessage('');
    setErrorKind(null);
    if (Object.keys(nextErrors).length > 0) {
      setStatus('idle');
      return;
    }
    if (!video) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus('uploading');
    setUploadPercent(0);
    setJob(null);
    setNotes([]);

    try {
      const snapshot = await createHighlightJob({
        file: video.file,
        match: matchPayload,
        preferences,
        scoreboardRegion,
        scoreboardFrame,
        signal: controller.signal,
        onUploadProgress: (percent) => {
          if (controller.signal.aborted) return;
          setUploadPercent(percent);
        },
      });

      const normalized = normalizeJobSnapshot(snapshot);
      if (!normalized) {
        throw new HighlightsApiError('The analysis service returned an empty job.');
      }

      setUploadPercent(100);
      applyJob(normalized);

      if (normalized.status === 'processing') {
        const finalSnapshot = await pollJob(normalized.id, controller.signal);
        if (finalSnapshot) applyJob(finalSnapshot);
      }
    } catch (error) {
      if (error?.name === 'AbortError') {
        setStatus('idle');
        setStatusMessage('Processing cancelled. Any clips generated for that job were removed.');
        return;
      }

      setStatus('error');
      setErrorKind(
        error instanceof HighlightsApiError &&
          (error.code === 'backend-unavailable' || error.code === 'network-error')
          ? 'backend'
          : 'job',
      );
      setStatusMessage(
        error instanceof HighlightsApiError
          ? error.message
          : 'The highlights service could not be reached. Check the backend terminal and try again.',
      );
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
    }
  };

  const cancelProcessing = async () => {
    const jobId = job?.id ?? activeJobIdRef.current;
    abortRef.current?.abort();
    abortRef.current = null;
    activeJobIdRef.current = null;
    setStatus('idle');
    setStatusMessage('Processing cancelled. Any clips generated for that job were removed.');
    setJob(null);
    setNotes([]);
    setUploadPercent(0);

    if (jobId) {
      try {
        await cancelHighlightJob(jobId);
      } catch {
        // The job may already have finished; the backend sweep still removes its files.
      }
    }
  };

  const events = job?.events ?? [];
  const clips = job?.clips ?? [];
  const combined = job?.combined ?? null;
  const detection = job?.detection ?? null;
  const debugImages = detection?.debug_images ?? [];
  const debugReads = detection?.debug_reads ?? [];
  const combinedUrl = highlightAssetUrl(combined);
  const busy = status === 'uploading' || status === 'processing';
  const progress = status === 'uploading' ? uploadPercent : job?.progress ?? 0;
  const finished = status === 'completed' || status === 'empty';
  const activeStep =
    status === 'uploading' ? 0 : progress >= 70 ? 2 : progress >= 8 ? 1 : 0;

  const triggerDownload = (url, filename) => {
    if (!url) return;
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const downloadCombined = () => {
    triggerDownload(
      highlightAssetUrl(combined, { download: true }),
      `criciq-highlights-${job?.id ?? 'combined'}.mp4`,
    );
  };

  const downloadAllClips = () => {
    clips.forEach((clip, index) => {
      const url = highlightAssetUrl(clip, { download: true });
      if (!url) return;
      setTimeout(() => {
        triggerDownload(url, clip.filename ?? `criciq-clip-${index + 1}.mp4`);
      }, index * 400);
    });
  };

  const statusChip =
    status === 'idle'
      ? 'Idle'
      : status === 'uploading'
        ? 'Uploading'
        : status === 'processing'
          ? 'Processing'
          : status === 'completed'
            ? 'Ready'
            : status === 'empty'
              ? 'No highlights'
              : errorKind === 'backend'
                ? 'Offline'
                : 'Failed';

  return (
    <div className="page-stack">
      <div className="upload-head">
        <div className="section-intro">
          <h2>Automatic match highlights</h2>
          <p>
            Upload a match recording, describe the fixture and pick the moments worth clipping. This
            match lives here on the Upload Match page — the four sample fixtures on Dashboard, Matches,
            Analysis and Reports stay untouched.
          </p>
        </div>
        <span className="sample-chip">Sample dashboard data is still fictional</span>
      </div>

      <div
        className={`upload-banner${isHighlightsApiConfigured ? ' upload-banner--ready' : ''}`}
        role="note"
      >
        <Info size={16} aria-hidden="true" />
        <div>
          <strong>
            {isHighlightsApiConfigured
              ? `Local analysis service configured at ${HIGHLIGHTS_API_URL}`
              : 'Automatic video processing is unavailable'}
          </strong>
          <span>
            {isHighlightsApiConfigured
              ? 'Generate highlights uploads the recording to the FastAPI service on this computer. It validates the file with FFprobe, detects moments with FFmpeg and OpenCV, renders MP4 clips and deletes the upload when processing ends.'
              : 'VITE_HIGHLIGHTS_API_URL is not set, so no events are detected and no clips are generated. Uploading and previewing the video here is fully local; nothing is sent anywhere.'}
          </span>
        </div>
      </div>

      <div className="upload-grid">
        <Card className="upload-video-card">
          <CardHeader icon={Film} title="Match video">
            <span className="upload-format-chip">MP4 · MOV · WebM</span>
          </CardHeader>
          <VideoDropzone
            video={video}
            error={uploadError || errors.video}
            disabled={busy}
            onSelect={selectVideo}
            onRemove={removeVideo}
            onDuration={handleDuration}
          />
          <p className="upload-field-hint">
            The browser previews the file through a temporary object URL. Uploading happens only when
            you press Generate highlights, and the backend deletes its copy of the recording as soon as
            processing finishes. Nothing is stored in localStorage or committed to the repository.
          </p>
        </Card>

        <Card>
          <CardHeader icon={Wand2} title="Match information" />

          <div className="upload-form">
            <label className="upload-field upload-field--wide">
              <span>Match title</span>
              <input
                className="upload-input"
                type="text"
                value={form.title}
                placeholder="e.g. India vs Australia — 3rd ODI"
                aria-invalid={Boolean(errors.title)}
                onChange={(event) => updateField('title', event.target.value)}
              />
              {errors.title && <small className="upload-field-error">{errors.title}</small>}
            </label>

            <label className="upload-field">
              <span>Team 1</span>
              <input
                className="upload-input"
                type="text"
                value={form.teamA}
                placeholder="e.g. India"
                aria-invalid={Boolean(errors.teamA)}
                onChange={(event) => updateField('teamA', event.target.value)}
              />
              {errors.teamA && <small className="upload-field-error">{errors.teamA}</small>}
            </label>

            <label className="upload-field">
              <span>Team 2</span>
              <input
                className="upload-input"
                type="text"
                value={form.teamB}
                placeholder="e.g. Australia"
                aria-invalid={Boolean(errors.teamB)}
                onChange={(event) => updateField('teamB', event.target.value)}
              />
              {errors.teamB && <small className="upload-field-error">{errors.teamB}</small>}
            </label>

            <label className="upload-field">
              <span>Match format</span>
              <select
                className="upload-select"
                value={form.format}
                aria-invalid={Boolean(errors.format)}
                onChange={(event) => updateField('format', event.target.value)}
              >
                {MATCH_FORMATS.map((format) => (
                  <option key={format} value={format}>
                    {format}
                  </option>
                ))}
              </select>
              {errors.format && <small className="upload-field-error">{errors.format}</small>}
            </label>

            <label className="upload-field">
              <span>Match date</span>
              <input
                className="upload-input"
                type="date"
                value={form.date}
                max={today}
                aria-invalid={Boolean(errors.date)}
                onChange={(event) => updateField('date', event.target.value)}
              />
              {errors.date && <small className="upload-field-error">{errors.date}</small>}
            </label>

            <label className="upload-field upload-field--wide">
              <span>
                <MapPin size={12} aria-hidden="true" /> Venue <em>optional</em>
              </span>
              <input
                className="upload-input"
                type="text"
                value={form.venue}
                placeholder="e.g. Wankhede Stadium, Mumbai"
                onChange={(event) => updateField('venue', event.target.value)}
              />
            </label>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader icon={Wand2} title="Highlight preferences">
          <button
            type="button"
            role="checkbox"
            aria-checked={allSelected}
            className={`upload-selectall${allSelected ? ' selected' : ''}`}
            onClick={toggleAllPreferences}
          >
            <span className="upload-check" aria-hidden="true">
              {allSelected && <Check size={12} />}
            </span>
            Select all
          </button>
        </CardHeader>

        <p className="upload-field-hint">
          These filters are applied by the local analysis service. Wickets, fours and sixes are only
          reported when the scoreboard OCR validates the score change; key moments cover strong
          audio, crowd, motion or scene-change peaks. Unclassified score changes are kept under Key
          moments for review.
        </p>

        <div className="pref-grid">
          {PREFERENCES.map((preference) => {
            const Icon = preference.icon;
            const selected = preferences.includes(preference.id);

            return (
              <button
                key={preference.id}
                type="button"
                role="checkbox"
                aria-checked={selected}
                className={`pref-card${selected ? ' selected' : ''}`}
                onClick={() => togglePreference(preference.id)}
              >
                <span className="pref-icon" aria-hidden="true">
                  <Icon size={17} />
                </span>
                <span className="pref-text">
                  <strong>{preference.label}</strong>
                  <span>{preference.description}</span>
                </span>
                <span className="pref-check" aria-hidden="true">
                  {selected && <Check size={12} />}
                </span>
              </button>
            );
          })}
        </div>

        {errors.preferences && (
          <p className="upload-field-error" role="alert">
            {errors.preferences}
          </p>
        )}
      </Card>

      <Card>
        <CardHeader icon={ScanLine} title="Scoreboard region">
          <span className="upload-format-chip">
            {scoreboardRegion ? 'Manual selection' : 'Automatic detection'}
          </span>
        </CardHeader>
        <ScoreboardPicker
          video={video}
          region={scoreboardRegion}
          frame={scoreboardFrame}
          onChange={setScoreboardRegion}
          onFrameChange={setScoreboardFrame}
          disabled={busy}
        />
      </Card>

      <Card>
        <CardHeader icon={Sparkles} title="Generate highlights">
          <span className={`upload-status-chip upload-status-chip--${status}`}>{statusChip}</span>
        </CardHeader>

        <p className="upload-field-hint">
          {isHighlightsApiConfigured
            ? 'The recording is uploaded to the local FastAPI service, analysed with FFmpeg/OpenCV, and turned into MP4 clips. Progress below comes from the backend job itself.'
            : 'Set VITE_HIGHLIGHTS_API_URL to http://127.0.0.1:8000 and start the Python backend to enable automatic processing. Until then the button reports that processing is unavailable instead of faking a result.'}
        </p>

        <div className="upload-generate-row">
          <div className="upload-status-slot">
            {!busy && status === 'idle' && statusMessage && (
              <p className="upload-field-hint">{statusMessage}</p>
            )}

            {status === 'error' && (
              <div className="upload-status upload-status--error" role="alert">
                <AlertTriangle size={15} aria-hidden="true" />
                <div>
                  <strong>
                    {errorKind === 'backend'
                      ? 'Analysis service unavailable'
                      : 'Highlights were not generated'}
                  </strong>
                  <span>{statusMessage}</span>
                  {!isHighlightsApiConfigured && (
                    <code>Set VITE_HIGHLIGHTS_API_URL in .env.local and restart bun run dev</code>
                  )}
                </div>
              </div>
            )}

            {status === 'empty' && (
              <div className="upload-status upload-status--neutral" role="status">
                <Info size={15} aria-hidden="true" />
                <div>
                  <strong>No highlight moments detected</strong>
                  <span>{statusMessage}</span>
                </div>
              </div>
            )}

            {status === 'completed' && (
              <div className="upload-status upload-status--success" role="status">
                <CheckCircle2 size={15} aria-hidden="true" />
                <div>
                  <strong>{statusMessage || 'Highlights are ready'}</strong>
                  <span>
                    {events.length} detected moments · {clips.length} playable clips
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="upload-generate-actions">
            <button
              type="button"
              className="upload-generate-btn"
              onClick={handleGenerate}
              disabled={busy}
            >
              {busy ? (
                <Loader2 size={15} className="spin" aria-hidden="true" />
              ) : (
                <Sparkles size={15} aria-hidden="true" />
              )}
              {status === 'uploading'
                ? 'Uploading…'
                : status === 'processing'
                  ? 'Processing…'
                  : 'Generate highlights'}
            </button>

            {busy && (
              <button type="button" className="upload-btn upload-btn--ghost" onClick={cancelProcessing}>
                Cancel
              </button>
            )}
          </div>
        </div>

        {busy && (
          <div className="upload-progress-block" aria-live="polite">
            <div className="upload-progress-head">
              <span>
                {status === 'uploading' ? 'Uploading recording' : job?.stage || 'Processing video'}
              </span>
              <strong>{progress}%</strong>
            </div>
            <div
              className="upload-progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={progress}
              aria-label="Highlight generation progress"
            >
              <span style={{ width: `${progress}%` }} />
            </div>
            <ol className="pipeline">
              {PIPELINE.map((step, index) => {
                const state =
                  finished || index < activeStep
                    ? 'done'
                    : index === activeStep
                      ? 'active'
                      : 'pending';

                return (
                  <li key={step.id} className={`pipeline-step ${state}`}>
                    <span className="pipeline-marker" aria-hidden="true">
                      {state === 'done' ? <Check size={12} /> : index + 1}
                    </span>
                    <span className="pipeline-text">
                      <strong>{step.label}</strong>
                      <span>{step.hint}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
            <span className="upload-progress-note">
              Uploads are processed one at a time. Cancelling stops FFmpeg and removes the job files.
            </span>
          </div>
        )}
      </Card>

      <div className="upload-results">
        <Card className="upload-events-card">
          <CardHeader icon={Film} title="Detected events">
            <span className="sample-chip">Uploaded match only</span>
          </CardHeader>

          {job?.video && (
            <p className="upload-analyzed">
              <Info size={13} aria-hidden="true" />
              Analysed {formatDuration(job.video.duration) ?? '—'} · {job.video.width}×
              {job.video.height} · {job.video.codec}
              {job.video.has_audio === false ? ' · no audio track' : ''}
            </p>
          )}

          {detection && (
            <div
              className={`upload-detection${detection.scoreboard_detected ? ' upload-detection--active' : ''}`}
            >
              <Info size={13} aria-hidden="true" />
              <span>
                {detection.ocr_available === false
                  ? 'Scoreboard OCR unavailable — score: N/A. Events are heuristic key moments only.'
                  : detection.scoreboard_detected
                    ? `Scoreboard OCR: ${detection.region_label ?? 'overlay'} (${
                        detection.scoreboard_source === 'manual' ? 'manual' : 'automatic'
                      }) · ${detection.score_reads ?? 0} score reads · ${
                        detection.score_changes ?? 0
                      } changes${
                        Number.isFinite(Number(detection.region_time))
                          ? ` · found at ${formatTimestamp(Number(detection.region_time))}`
                          : ''
                      }${
                        detection.search_frames ? ` · ${detection.search_frames} frames searched` : ''
                      }${
                        (detection.score_reads ?? 0) === 0 ? ' · score: N/A' : ''
                      }`
                    : 'No readable scoreboard found — score: N/A. Events are heuristic key moments only.'}
              </span>
              {detection.scoreboard_detected && detection.rejected_reads > 0 && (
                <em>
                  {detection.rejected_reads} reads rejected (ads, graphics or replays)
                  {detection.replay_rejections
                    ? ` · ${detection.replay_rejections} replay/duplicate`
                    : ''}
                </em>
              )}
              {detection.manual_region && <em>Manual region</em>}
            </div>
          )}

          {events.length > 0 && <CategoryBreakdown events={events} />}

          {events.length === 0 ? (
            <div className="upload-empty">
              <Film size={22} aria-hidden="true" />
              <p>{status === 'empty' ? 'No potential key moments detected.' : 'No detected events yet.'}</p>
              <span>
                {status === 'empty'
                  ? 'Nothing matched this recording and your selected preferences. Check the notes below for whether a scoreboard was found, then widen the preferences or try another recording.'
                  : 'Events appear here after the local service analyses a recording, each with its category, timestamp, supporting evidence and a downloadable clip.'}
              </span>
            </div>
          ) : (
            <div className="upload-table-wrap">
              <table className="upload-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Category</th>
                    <th>Supporting evidence</th>
                    <th>Confidence</th>
                    <th>Clip</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event, index) => {
                    const category = eventCategory(event);
                    const change = event.score_change;
                    const overs =
                      formatOvers(event.over) ?? formatOvers(change?.to?.overs) ?? null;

                    return (
                      <tr key={event.id ?? `${index}-${event.timestamp ?? index}`}>
                        <td>
                          <span className="upload-timestamp">
                            {formatTimestamp(Number(event.timestamp ?? event.start))}
                          </span>
                          <span className="upload-over">{overs ?? 'Overs N/A'}</span>
                        </td>
                        <td>
                          <span className={`upload-category ${category.className}`}>
                            {category.label}
                          </span>
                          {eventLabel(event) !== category.label && (
                            <span className="upload-category-name">{eventLabel(event)}</span>
                          )}
                        </td>
                        <td>
                          {change ? (
                            <span className="upload-score-change">
                              {change.from.runs}/{change.from.wickets} → {change.to.runs}/
                              {change.to.wickets}
                            </span>
                          ) : (
                            <span className="upload-score-change upload-score-change--na">
                              Score: N/A
                            </span>
                          )}
                          {Array.isArray(event.evidence) && event.evidence.length > 0 ? (
                            <ul className="upload-evidence">
                              {event.evidence.slice(0, 4).map((line, lineIndex) => (
                                <li key={lineIndex}>{line}</li>
                              ))}
                            </ul>
                          ) : (
                            <ul className="upload-evidence">
                              <li>No additional evidence recorded for this moment.</li>
                            </ul>
                          )}
                          <SignalList signals={event.signals} />
                        </td>
                        <td>{eventConfidence(event)}</td>
                        <td>
                          {event.clip ? (
                            <a
                              href={highlightAssetUrl(event.clip, { download: true })}
                              download={`criciq-${event.id ?? `event-${index + 1}`}.mp4`}
                            >
                              <Download size={12} aria-hidden="true" /> MP4
                            </a>
                          ) : (
                            '—'
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card>
          <CardHeader icon={Scissors} title="Highlight clips" />
          {clips.length === 0 ? (
            <div className="upload-empty">
              <Scissors size={22} aria-hidden="true" />
              <p>{status === 'empty' ? 'Nothing to clip.' : 'No highlight clips yet.'}</p>
              <span>
                {status === 'empty'
                  ? 'A job that detects no moments produces no clips.'
                  : 'Each rendered MP4 appears here with playback and a download link.'}
              </span>
            </div>
          ) : (
            <ul className="upload-clip-list">
              {clips.map((clip, index) => {
                const clipUrl = highlightAssetUrl(clip);
                return (
                  <li key={clip.id ?? `${index}-clip`} className="upload-clip-item">
                    <div className="upload-clip-head">
                      <span className="upload-clip-title">
                        {clip.label ?? `Clip ${index + 1}`}
                      </span>
                      <span className="upload-clip-time">
                        {formatTimestamp(Number(clip.start))} –{' '}
                        {formatTimestamp(Number(clip.end))}
                      </span>
                      <a
                        href={highlightAssetUrl(clip, { download: true })}
                        download={clip.filename ?? `criciq-clip-${index + 1}.mp4`}
                      >
                        <Download size={12} aria-hidden="true" /> Download
                      </a>
                    </div>
                    {clipUrl && (
                      <video
                        className="upload-clip-player"
                        src={clipUrl}
                        controls
                        playsInline
                        preload="metadata"
                      >
                        Your browser cannot play this clip.
                      </video>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader icon={Film} title="Combined highlights" />
          <p className="upload-field-hint">
            One reel that stitches every rendered segment together, built with FFmpeg from the actual
            uploaded recording.
          </p>

          {combinedUrl && (
            <>
              <video
                className="upload-combined-player"
                src={combinedUrl}
                controls
                playsInline
                preload="metadata"
              >
                Your browser cannot play the combined reel.
              </video>
              <span className="upload-combined-meta">
                {combined?.clip_count ?? clips.length} clips ·{' '}
                {formatDuration(combined?.duration) ?? '—'}
                {combined?.size_bytes
                  ? ` · ${(combined.size_bytes / (1024 * 1024)).toFixed(1)} MB`
                  : ''}
              </span>
            </>
          )}

          <div className="upload-downloads">
            <button
              type="button"
              className="upload-btn upload-btn--primary"
              onClick={downloadCombined}
              disabled={!combinedUrl}
              title={combinedUrl ? 'Download the combined highlights MP4' : 'No generated file yet'}
            >
              <Download size={14} aria-hidden="true" />
              Download highlights MP4
            </button>
            <button
              type="button"
              className="upload-btn upload-btn--ghost"
              onClick={downloadAllClips}
              disabled={clips.length === 0}
              title={clips.length > 0 ? 'Download each clip' : 'No generated clips yet'}
            >
              <Download size={14} aria-hidden="true" />
              Download all clips
            </button>
          </div>
          <span className="upload-downloads-note">
            {combinedUrl
              ? 'The reel streams from the local backend; downloads are served as attachments.'
              : 'Downloads unlock when the analysis service returns generated files.'}
          </span>
        </Card>

        {detection && (debugImages.length > 0 || debugReads.length > 0) && (
          <Card className="upload-debug-card">
            <CardHeader icon={ScanLine} title="OCR debugging preview">
              <span className="sample-chip">What the OCR actually read</span>
            </CardHeader>
            <p className="upload-field-hint">
              These are the real crops the backend used. A rejected or unreadable read is shown as
              N/A, never replaced with a guessed score.
            </p>

            {debugImages.length > 0 && (
              <div className="upload-debug-grid">
                {debugImages.map((image) => (
                  <figure key={image.filename} className="upload-debug-figure">
                    <img
                      src={highlightAssetUrl(image)}
                      alt={`${image.label} scoreboard crop at ${formatTimestamp(Number(image.time))}`}
                      loading="lazy"
                    />
                    <figcaption>
                      <span>
                        {image.label} · {formatTimestamp(Number(image.time))}
                      </span>
                      <span className="upload-debug-summary">
                        {image.runs != null
                          ? `${image.runs}/${image.wickets ?? '—'}${
                              Number.isFinite(Number(image.overs))
                                ? ` · ${Number(image.overs).toFixed(1)} ov`
                                : ' · overs N/A'
                            }`
                          : image.status === 'read'
                            ? 'score N/A'
                            : image.status || 'unreadable'}
                      </span>
                      {image.text && <span className="upload-debug-raw">{image.text}</span>}
                      {image.reason && <span className="upload-debug-raw">{image.reason}</span>}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}

            {debugReads.length > 0 && (
              <details className="upload-debug-reads">
                <summary>Raw OCR reads ({debugReads.length})</summary>
                <div className="upload-table-wrap">
                  <table className="upload-table upload-debug-table">
                    <thead>
                      <tr>
                        <th>Time</th>
                        <th>Status</th>
                        <th>Phase</th>
                        <th>Runs</th>
                        <th>Wkts</th>
                        <th>Overs</th>
                        <th>Recognised text</th>
                      </tr>
                    </thead>
                    <tbody>
                      {debugReads.slice(-80).map((read, index) => (
                        <tr key={`${read.time}-${index}`}>
                          <td>{formatTimestamp(Number(read.time))}</td>
                          <td>
                            <span className={`upload-read-status upload-read-status--${read.status}`}>
                              {read.status}
                            </span>
                          </td>
                          <td>{read.phase ?? 'tracking'}</td>
                          <td>{read.runs ?? 'N/A'}</td>
                          <td>{read.wickets ?? 'N/A'}</td>
                          <td>{
                            Number.isFinite(Number(read.overs)) ? Number(read.overs).toFixed(1) : 'N/A'
                          }</td>
                          <td className="upload-debug-text">
                            {read.text || (read.lines && read.lines.length > 0 ? read.lines.join(' / ') : '—')}
                            {read.reason && <em>{read.reason}</em>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            )}
          </Card>
        )}
      </div>

      {notes.length > 0 && (
        <Card className="upload-notes-card">
          <CardHeader icon={Info} title="How these moments were detected" />
          <ul className="upload-notes">
            {notes.map((note, index) => (
              <li key={index}>{note}</li>
            ))}
          </ul>
        </Card>
      )}

      <p className="sample-note">
        Uploaded matches are kept apart from the fictional sample fixtures. Clips are rendered from
        the real recording, the upload is deleted when processing ends, and generated files expire
        after the backend retention window. No video is committed to Git or stored in localStorage.
      </p>
    </div>
  );
}
