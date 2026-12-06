// Local video helpers for the Upload Match page. Validation runs in the browser so a
// bad file is rejected before it is sent to the local analysis service.

export const MAX_VIDEO_BYTES = 2 * 1024 * 1024 * 1024; // 2 GB
export const ACCEPTED_VIDEO_MIME_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
export const ACCEPTED_VIDEO_EXTENSIONS = ['.mp4', '.mov', '.webm'];
export const VIDEO_ACCEPT_ATTRIBUTE = 'video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm';
export const VIDEO_MAX_LABEL = '2 GB';
export const VIDEO_FORMATS_LABEL = 'MP4, MOV or WebM';

export function formatFileSize(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';

  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;

  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }

  const digits = unit === 0 || value >= 100 ? 0 : 1;
  return `${value.toFixed(digits)} ${units[unit]}`;
}

// "12:04" for short clips and "1:02:07" once the recording passes an hour.
export function formatDuration(seconds) {
  if (!Number.isFinite(seconds) || seconds <= 0) return null;

  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

// Clip timestamps keep the hour segment so an event at 1:05:12 is unambiguous.
export function formatTimestamp(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return '--:--';

  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const short = `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;

  return hours > 0 ? `${hours}:${short}` : short;
}

const extensionOf = (name) => {
  const match = /\.[a-z0-9]+$/i.exec(String(name ?? ''));
  return match ? match[0].toLowerCase() : '';
};

export function validateVideoFile(file) {
  if (!file) {
    return { ok: false, message: `Choose an ${VIDEO_FORMATS_LABEL} recording of the match to continue.` };
  }

  const mime = String(file.type ?? '').toLowerCase();
  const typeSupported = ACCEPTED_VIDEO_MIME_TYPES.includes(mime);
  const extension = extensionOf(file.name);
  const extensionSupported = ACCEPTED_VIDEO_EXTENSIONS.includes(extension);

  // Some browsers report an empty or generic MIME type for local video files, so a
  // supported extension is accepted as a fallback — but never for another container.
  if (!typeSupported && !extensionSupported) {
    return {
      ok: false,
      message: `“${file.name}” is not a supported video. Use an MP4, MOV or WebM recording.`,
    };
  }

  if (file.size === 0) {
    return { ok: false, message: 'That file is empty (0 bytes). Choose a recorded match video.' };
  }

  if (file.size > MAX_VIDEO_BYTES) {
    return {
      ok: false,
      message: `That file is ${formatFileSize(
        file.size,
      )}. The upload limit is ${formatFileSize(MAX_VIDEO_BYTES)}.`,
    };
  }

  return { ok: true };
}
