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
  Sparkles,
  Star,
  Target,
  Wand2,
  Zap,
} from 'lucide-react';
import Card, { CardHeader } from '../components/Card';
import VideoDropzone from '../components/VideoDropzone';
import {
  HighlightsApiError,
  createHighlightJob,
  highlightAssetUrl,
  isHighlightsApiConfigured,
  normalizeJobSnapshot,
} from '../lib/highlightsApi';
import { VIDEO_MAX_LABEL, formatDuration, validateVideoFile } from '../lib/video';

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
  { id: 'upload', label: 'Upload the recording', hint: 'Send the MP4 to the analysis service' },
  { id: 'detect', label: 'Detect key events', hint: 'Wickets, fours, sixes and key moments' },
  { id: 'render', label: 'Render highlight clips', hint: 'Trim clips and build the combined reel' },
];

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

export default function UploadMatch() {
  const today = localToday();
  const [video, setVideo] = useState(null);
  const [uploadError, setUploadError] = useState('');
  const [form, setForm] = useState(EMPTY_FORM);
  const [preferences, setPreferences] = useState([]);
  const [errors, setErrors] = useState({});
  const [status, setStatus] = useState('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [job, setJob] = useState(null);
  const videoUrlRef = useRef(null);
  const abortRef = useRef(null);

  useEffect(
    () => () => {
      if (videoUrlRef.current) URL.revokeObjectURL(videoUrlRef.current);
      abortRef.current?.abort();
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
    setJob(null);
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
    setJob(null);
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

    if (!video) next.video = 'Add an MP4 recording of the match before generating highlights.';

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

  const handleGenerate = async () => {
    const nextErrors = validate();
    setErrors(nextErrors);
    setStatusMessage('');
    if (Object.keys(nextErrors).length > 0) {
      setStatus('idle');
      return;
    }
    if (!video) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setStatus('processing');
    setJob(null);

    try {
      const snapshot = await createHighlightJob({
        file: video.file,
        match: matchPayload,
        preferences,
        signal: controller.signal,
      });
      const normalized = normalizeJobSnapshot(snapshot);

      if (!normalized) {
        setStatus('error');
        setStatusMessage('The analysis service returned an empty job. Please try again.');
        return;
      }

      setJob(normalized);

      if (normalized.status === 'completed') {
        setStatus('completed');
        setStatusMessage('Highlights are ready.');
      } else if (normalized.status === 'error') {
        setStatus('error');
        setStatusMessage(normalized.stage || 'The analysis service could not finish this match.');
      } else if (normalized.status === 'cancelled') {
        setStatus('idle');
        setStatusMessage('The analysis job was cancelled by the service.');
      } else {
        // Polling arrives with the backend; this phase only accepts finished jobs.
        setStatus('error');
        setStatusMessage(
          'The analysis service queued this job but this frontend does not poll for progress yet. No results were produced.',
        );
      }
    } catch (error) {
      if (error?.name === 'AbortError') {
        setStatus('idle');
        setStatusMessage('Processing cancelled.');
        return;
      }

      setStatus('error');
      setStatusMessage(
        error instanceof HighlightsApiError
          ? error.message
          : 'The highlights service could not be reached. Please try again.',
      );
    } finally {
      abortRef.current = null;
    }
  };

  const cancelProcessing = () => {
    abortRef.current?.abort();
    abortRef.current = null;
  };

  const events = job?.events ?? [];
  const clips = job?.clips ?? [];
  const combinedUrl = highlightAssetUrl(job?.combined);
  const progress = job?.progress ?? 0;
  const stepDone = progress >= 100;
  const activeStep = progress >= 70 ? 2 : progress >= 20 ? 1 : 0;

  const downloadCombined = () => {
    if (!combinedUrl) return;
    const link = document.createElement('a');
    link.href = combinedUrl;
    link.download = `criciq-highlights-${job?.id ?? 'combined'}.mp4`;
    link.rel = 'noopener';
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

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
              ? 'Analysis service endpoint configured'
              : 'Automatic video processing is unavailable in this phase'}
          </strong>
          <span>
            {isHighlightsApiConfigured
              ? 'The Generate Highlights button hands your recording to the configured FastAPI service.'
              : 'The Python analysis backend is not connected yet, so no events are detected and no clips are generated. Uploading and previewing the video here is fully local; nothing is sent anywhere.'}
          </span>
        </div>
      </div>

      <div className="upload-grid">
        <Card className="upload-video-card">
          <CardHeader icon={Film} title="Match video">
            <span className="upload-format-chip">MP4</span>
          </CardHeader>
          <VideoDropzone
            video={video}
            error={uploadError || errors.video}
            onSelect={selectVideo}
            onRemove={removeVideo}
            onDuration={handleDuration}
          />
          <p className="upload-field-hint">
            Recordings stay in this browser using a temporary object URL that is released when the video
            is replaced or removed. Nothing is uploaded in this phase, and no video is stored in
            localStorage or committed to the repository.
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
          Pick the moments the analysis service should look for. At least one preference is required.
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
        <CardHeader icon={Sparkles} title="Generate highlights">
          <span className={`upload-status-chip upload-status-chip--${status}`}>
            {status === 'idle' && 'Idle'}
            {status === 'processing' && 'Processing'}
            {status === 'completed' && 'Ready'}
            {status === 'error' && 'Unavailable'}
          </span>
        </CardHeader>

        <p className="upload-field-hint">
          The button sends the recording, match details and preferences to the CricIQ highlights API. Until
          that Python backend exists, it reports that automatic processing is unavailable instead of faking
          a result.
        </p>

        <div className="upload-generate-row">
          <div className="upload-status-slot">
            {status === 'idle' && statusMessage && (
              <p className="upload-field-hint">{statusMessage}</p>
            )}

            {status === 'error' && (
              <div className="upload-status upload-status--error" role="alert">
                <AlertTriangle size={15} aria-hidden="true" />
                <div>
                  <strong>Highlights were not generated</strong>
                  <span>{statusMessage}</span>
                  {!isHighlightsApiConfigured && (
                    <code>Set VITE_HIGHLIGHTS_API_URL when the FastAPI backend exists</code>
                  )}
                </div>
              </div>
            )}

            {status === 'completed' && (
              <div className="upload-status upload-status--success" role="status">
                <CheckCircle2 size={15} aria-hidden="true" />
                <div>
                  <strong>{statusMessage || 'Highlights are ready'}</strong>
                  <span>
                    {events.length} detected events · {clips.length} clips
                  </span>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            className="upload-generate-btn"
            onClick={handleGenerate}
            disabled={status === 'processing'}
          >
            {status === 'processing' ? (
              <Loader2 size={15} className="spin" aria-hidden="true" />
            ) : (
              <Sparkles size={15} aria-hidden="true" />
            )}
            {status === 'processing' ? 'Processing…' : 'Generate highlights'}
          </button>
        </div>

        {status === 'processing' && (
          <div className="upload-progress-block" aria-live="polite">
            <div className="upload-progress-head">
              <span>Processing video</span>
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
                const state = stepDone || index < activeStep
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
            <button type="button" className="upload-btn upload-btn--ghost" onClick={cancelProcessing}>
              Cancel processing
            </button>
          </div>
        )}
      </Card>

      <div className="upload-results">
        <Card className="upload-events-card">
          <CardHeader icon={Film} title="Detected events">
            <span className="sample-chip">Uploaded match only</span>
          </CardHeader>

          {events.length === 0 ? (
            <div className="upload-empty">
              <Film size={22} aria-hidden="true" />
              <p>No detected events yet.</p>
              <span>
                Wickets, fours, sixes and key moments appear here with their timestamp and clip once
                the analysis backend processes a recording. Nothing is predicted or invented in the
                meantime.
              </span>
            </div>
          ) : (
            <div className="upload-table-wrap">
              <table className="upload-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Event</th>
                    <th>Over</th>
                    <th>Confidence</th>
                    <th>Clip</th>
                  </tr>
                </thead>
                <tbody>
                  {events.map((event, index) => (
                    <tr key={event.id ?? `${index}-${event.timestamp ?? index}`}>
                      <td>{formatDuration(event.start ?? event.timestamp) ?? '—'}</td>
                      <td>{eventLabel(event)}</td>
                      <td>{event.over ?? '—'}</td>
                      <td>{eventConfidence(event)}</td>
                      <td>
                        {highlightAssetUrl(event.clip) ? (
                          <a href={highlightAssetUrl(event.clip)} download>
                            <Download size={12} aria-hidden="true" /> MP4
                          </a>
                        ) : (
                          '—'
                        )}
                      </td>
                    </tr>
                  ))}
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
              <p>No highlight clips yet.</p>
              <span>Individual clips are listed here after the service renders them.</span>
            </div>
          ) : (
            <ul className="upload-clip-list">
              {clips.map((clip, index) => (
                <li key={clip.id ?? `${index}-clip`}>
                  <span>{clip.label ?? clip.event ?? `Clip ${index + 1}`}</span>
                  <span>
                    {formatDuration(clip.start) ?? '—'} – {formatDuration(clip.end) ?? '—'}
                  </span>
                  <a href={highlightAssetUrl(clip)} download>
                    <Download size={12} aria-hidden="true" /> Download
                  </a>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card>
          <CardHeader icon={Film} title="Combined highlights" />
          <p className="upload-field-hint">
            One reel that stitches every detected event together. Downloads stay disabled until real
            generated files exist.
          </p>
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
              disabled
              title="No generated clips yet"
            >
              <Download size={14} aria-hidden="true" />
              Download all clips
            </button>
          </div>
          <span className="upload-downloads-note">
            {combinedUrl
              ? 'Combined reel is ready to download.'
              : 'Downloads unlock only when the analysis service returns generated files.'}
          </span>
        </Card>
      </div>

      <p className="sample-note">
        Uploaded matches are kept apart from the fictional sample fixtures. The {VIDEO_MAX_LABEL} size
        limit applies to this phase only, and no video is committed to GitHub or stored in localStorage.
      </p>
    </div>
  );
}
