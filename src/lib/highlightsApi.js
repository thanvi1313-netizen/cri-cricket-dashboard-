// Client for the future Python (FastAPI) highlights service.
//
// The service is not implemented yet, so every call fails fast with a clear,
// honest "backend unavailable" error instead of pretending a job ran. When the
// backend exists, point the app at it with VITE_HIGHLIGHTS_API_URL and the same
// functions will work unchanged.
//
// Expected FastAPI contract:
//   POST {base}/api/highlights/jobs        multipart: video=<file>, match=<json>, preferences=<json>
//        -> { id, status, progress, events[], clips[], combined }
//   GET  {base}/api/highlights/jobs/{id}   -> the same job snapshot
//   DELETE {base}/api/highlights/jobs/{id} -> { id, status: "cancelled" }
//   Clip and combined reel URLs are absolute or relative to the base URL.

const rawBase = String(import.meta.env?.VITE_HIGHLIGHTS_API_URL ?? '').trim();

export const HIGHLIGHTS_API_URL = rawBase.replace(/\/+$/, '');
export const isHighlightsApiConfigured = HIGHLIGHTS_API_URL.length > 0;

export const HIGHLIGHTS_ROUTES = {
  jobs: '/api/highlights/jobs',
  job: (jobId) => `/api/highlights/jobs/${encodeURIComponent(jobId)}`,
};

export const BACKEND_UNAVAILABLE_MESSAGE =
  'Automatic video processing is unavailable: the CricIQ Python analysis backend is not connected yet. Your recording and match details stayed in this browser — nothing was uploaded and no events were detected.';

export class HighlightsApiError extends Error {
  constructor(message, { code = 'request-failed', status = 0, details = null } = {}) {
    super(message);
    this.name = 'HighlightsApiError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

async function readJson(response) {
  const text = await response.text();
  if (!text) return null;

  try {
    return JSON.parse(text);
  } catch {
    return { detail: text.slice(0, 300) };
  }
}

async function apiRequest(path, { method = 'GET', body, signal } = {}) {
  if (!isHighlightsApiConfigured) {
    throw new HighlightsApiError(BACKEND_UNAVAILABLE_MESSAGE, { code: 'backend-unavailable' });
  }

  let response;

  try {
    response = await fetch(`${HIGHLIGHTS_API_URL}${path}`, {
      method,
      body,
      signal,
      headers: body instanceof FormData ? undefined : { Accept: 'application/json' },
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;

    throw new HighlightsApiError(
      'Could not reach the highlights service. Check that the FastAPI backend is running and reachable from this browser, then try again.',
      { code: 'network-error' },
    );
  }

  const payload = await readJson(response);

  if (!response.ok) {
    throw new HighlightsApiError(
      payload?.detail || payload?.message || `The highlights service rejected the request (HTTP ${response.status}).`,
      { code: 'http-error', status: response.status, details: payload },
    );
  }

  return payload;
}

/**
 * Hand a recording and its match context to the analysis service.
 * Returns the raw job snapshot created by the backend.
 */
export async function createHighlightJob({ file, match, preferences, signal } = {}) {
  if (!file) {
    throw new HighlightsApiError('Add a match recording before requesting highlights.', {
      code: 'missing-video',
    });
  }

  const body = new FormData();
  body.append('video', file, file.name);
  body.append('match', JSON.stringify(match ?? {}));
  body.append('preferences', JSON.stringify({ events: preferences ?? [] }));

  return apiRequest(HIGHLIGHTS_ROUTES.jobs, { method: 'POST', body, signal });
}

/** Poll one analysis job. */
export async function getHighlightJob(jobId, { signal } = {}) {
  if (!jobId) {
    throw new HighlightsApiError('A job id is required to read highlight progress.', {
      code: 'missing-job-id',
    });
  }

  return apiRequest(HIGHLIGHTS_ROUTES.job(jobId), { signal });
}

/** Ask the backend to stop working on a job. */
export async function cancelHighlightJob(jobId, { signal } = {}) {
  if (!jobId) return null;
  return apiRequest(HIGHLIGHTS_ROUTES.job(jobId), { method: 'DELETE', signal });
}

/** Resolve a clip or combined-reel path returned by the backend. */
export function highlightAssetUrl(asset) {
  const path = typeof asset === 'string' ? asset : asset?.url ?? asset?.href ?? '';
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  if (!isHighlightsApiConfigured) return null;

  return `${HIGHLIGHTS_API_URL}${path.startsWith('/') ? path : `/${path}`}`;
}

const JOB_STATES = {
  queued: 'queued',
  pending: 'queued',
  uploading: 'processing',
  processing: 'processing',
  running: 'processing',
  completed: 'completed',
  complete: 'completed',
  succeeded: 'completed',
  success: 'completed',
  failed: 'error',
  error: 'error',
  cancelled: 'cancelled',
  canceled: 'cancelled',
};

const clampPercent = (value) => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(100, Math.max(0, Math.round(parsed)));
};

/**
 * Turn whatever the backend returns into the shape the UI renders.
 * Kept deliberately forgiving so a FastAPI response with snake_case fields works too.
 */
export function normalizeJobSnapshot(job) {
  if (!job || typeof job !== 'object') return null;

  const rawStatus = String(job.status ?? job.state ?? '').toLowerCase();
  const status = JOB_STATES[rawStatus] ?? 'processing';
  const progressValue =
    typeof job.progress === 'object' && job.progress !== null
      ? job.progress.percent ?? job.progress.progress
      : job.progress;

  return {
    id: job.id ?? job.job_id ?? job.jobId ?? null,
    status,
    progress: status === 'completed' ? 100 : clampPercent(progressValue),
    stage: job.stage ?? job.message ?? '',
    events: Array.isArray(job.events) ? job.events : [],
    clips: Array.isArray(job.clips) ? job.clips : [],
    combined: job.combined ?? job.combined_highlights ?? job.combinedHighlights ?? null,
  };
}
