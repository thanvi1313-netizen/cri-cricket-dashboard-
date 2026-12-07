// Client for the local Python (FastAPI) highlights service in backend/.
//
// Point the app at it with VITE_HIGHLIGHTS_API_URL. When the variable is missing
// every call fails with an honest "backend unavailable" error instead of pretending
// a job ran.
//
// FastAPI contract (see backend/README.md):
//   POST {base}/api/highlights/jobs        multipart: video=<file>, match=<json>, preferences=<json>
//        -> 202 { id, status, progress, stage, events[], clips[], combined, notes[] }
//   GET  {base}/api/highlights/jobs/{id}   -> the same job snapshot
//   DELETE {base}/api/highlights/jobs/{id} -> { id, status: "cancelled" }
//   GET  {base}/api/highlights/jobs/{id}/files/{name}[?download=1]
//   Clip and combined reel URLs are absolute or relative to the base URL.

const rawBase = String(import.meta.env?.VITE_HIGHLIGHTS_API_URL ?? '').trim();

export const HIGHLIGHTS_API_URL = rawBase.replace(/\/+$/, '');
export const isHighlightsApiConfigured = HIGHLIGHTS_API_URL.length > 0;

export const HIGHLIGHTS_ROUTES = {
  jobs: '/api/highlights/jobs',
  job: (jobId) => `/api/highlights/jobs/${encodeURIComponent(jobId)}`,
};

export const BACKEND_UNAVAILABLE_MESSAGE =
  'Automatic video processing is unavailable: no CricIQ analysis backend URL is configured. Your recording and match details stayed in this browser — nothing was uploaded and no events were detected.';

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
      'Could not reach the highlights service. Check that the FastAPI backend is running on port 8000, then try again.',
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
 * Upload a recording plus its match context using XMLHttpRequest so the browser can
 * report real upload progress for large files (2 GB uploads take a while).
 */
function uploadJob({ body, signal, onUploadProgress }) {
  if (!isHighlightsApiConfigured) {
    return Promise.reject(
      new HighlightsApiError(BACKEND_UNAVAILABLE_MESSAGE, { code: 'backend-unavailable' }),
    );
  }

  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      const aborted = new Error('Aborted');
      aborted.name = 'AbortError';
      reject(aborted);
      return;
    }

    const request = new XMLHttpRequest();
    const abortRequest = () => request.abort();

    const cleanup = () => {
      signal?.removeEventListener('abort', abortRequest);
    };

    request.open('POST', `${HIGHLIGHTS_API_URL}${HIGHLIGHTS_ROUTES.jobs}`);
    request.responseType = 'text';

    request.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) {
        onUploadProgress?.(Math.min(99, Math.round((event.loaded / event.total) * 100)));
      }
    };

    request.onload = () => {
      cleanup();
      let payload = null;
      try {
        payload = request.responseText ? JSON.parse(request.responseText) : null;
      } catch {
        payload = { detail: String(request.responseText ?? '').slice(0, 300) };
      }

      if (request.status >= 200 && request.status < 300) {
        onUploadProgress?.(100);
        resolve(payload);
        return;
      }

      reject(
        new HighlightsApiError(
          payload?.detail || payload?.message || `The highlights service rejected the upload (HTTP ${request.status}).`,
          { code: 'http-error', status: request.status, details: payload },
        ),
      );
    };

    request.onerror = () => {
      cleanup();
      reject(
        new HighlightsApiError(
          'The upload could not reach the highlights service. Check that the FastAPI backend is running on port 8000.',
          { code: 'network-error' },
        ),
      );
    };

    request.onabort = () => {
      cleanup();
      const aborted = new Error('Aborted');
      aborted.name = 'AbortError';
      reject(aborted);
    };

    signal?.addEventListener('abort', abortRequest, { once: true });
    request.send(body);
  });
}

/**
 * Hand a recording and its match context to the analysis service.
 * Resolves with the job snapshot created by the backend (normally `queued`).
 */
export async function createHighlightJob({
  file,
  match,
  preferences,
  scoreboardRegion,
  scoreboardFrame,
  signal,
  onUploadProgress,
} = {}) {
  if (!file) {
    throw new HighlightsApiError('Add a match recording before requesting highlights.', {
      code: 'missing-video',
    });
  }

  const body = new FormData();
  body.append('video', file, file.name);
  body.append('match', JSON.stringify(match ?? {}));
  body.append('preferences', JSON.stringify({ events: preferences ?? [] }));
  const frame = Number(scoreboardFrame);
  body.append(
    'scoreboard',
    JSON.stringify(
      scoreboardRegion
        ? {
            region: scoreboardRegion,
            ...(Number.isFinite(frame) && frame >= 0 ? { frame } : {}),
          }
        : {},
    ),
  );

  return uploadJob({ body, signal, onUploadProgress });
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

/** Ask the backend to stop working on a job and remove its files. */
export async function cancelHighlightJob(jobId, { signal } = {}) {
  if (!jobId) return null;
  return apiRequest(HIGHLIGHTS_ROUTES.job(jobId), { method: 'DELETE', signal });
}

const absoluteUrl = (path) => {
  if (!path) return null;
  if (/^https?:\/\//i.test(path)) return path;
  if (!isHighlightsApiConfigured) return null;
  return `${HIGHLIGHTS_API_URL}${path.startsWith('/') ? path : `/${path}`}`;
};

/**
 * Resolve a clip or combined-reel path returned by the backend.
 * Pass `{ download: true }` for the attachment URL that forces a file download.
 */
export function highlightAssetUrl(asset, { download = false } = {}) {
  if (!asset) return null;

  if (typeof asset === 'string') {
    const path = download && !/^https?:\/\//i.test(asset)
      ? `${asset}${asset.includes('?') ? '&' : '?'}download=1`
      : asset;
    return absoluteUrl(path);
  }

  const path = download
    ? asset.download_url ?? asset.url ?? asset.href
    : asset.url ?? asset.href ?? asset.path;
  return absoluteUrl(path);
}

const JOB_STATES = {
  queued: 'processing',
  pending: 'processing',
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
 * Kept deliberately forgiving so snake_case fields work too.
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
    rawStatus,
    progress: status === 'completed' ? 100 : clampPercent(progressValue),
    stage: job.stage ?? job.message ?? '',
    message: job.message ?? '',
    error: job.error ?? '',
    notes: Array.isArray(job.notes) ? job.notes : [],
    video: job.video ?? null,
    match: job.match ?? null,
    events: Array.isArray(job.events) ? job.events : [],
    clips: Array.isArray(job.clips) ? job.clips : [],
    combined: job.combined ?? job.combined_highlights ?? job.combinedHighlights ?? null,
    detection: job.detection ?? null,
  };
}
