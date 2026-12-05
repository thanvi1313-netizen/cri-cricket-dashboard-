// Saved reports live in localStorage so they survive a refresh without any backend.
// The full generated report is stored, not just an id, so a saved copy keeps rendering
// even if the sample dataset changes later.

const STORAGE_KEY = 'criciq.savedReports.v1';
const MAX_SAVED = 25;

const isReport = (value) =>
  Boolean(
    value &&
      typeof value === 'object' &&
      typeof value.reportId === 'string' &&
      typeof value.title === 'string' &&
      Array.isArray(value.sections) &&
      typeof value.savedAt === 'string',
  );

export function loadSavedReports() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .filter(isReport)
      .sort((a, b) => String(b.savedAt).localeCompare(String(a.savedAt)));
  } catch {
    return [];
  }
}

function persist(reports) {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(reports));
  return reports;
}

// Saving the same fixture + report type again updates the existing entry rather than
// piling up duplicates. Returns null when browser storage is unavailable.
export function saveReport(report) {
  try {
    const entry = { ...report, savedAt: new Date().toISOString() };
    const others = loadSavedReports().filter((item) => item.reportId !== report.reportId);
    const next = [entry, ...others].slice(0, MAX_SAVED);
    return persist(next);
  } catch {
    return null;
  }
}

export function deleteReport(reportId) {
  try {
    const next = loadSavedReports().filter((item) => item.reportId !== reportId);
    return persist(next);
  } catch {
    return null;
  }
}

export const savedReportKey = STORAGE_KEY;
