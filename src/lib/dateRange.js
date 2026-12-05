// The sample fixtures store human-readable dates such as "Nov 26, 2026". Parsing them
// explicitly keeps date filtering predictable across browsers (no timezone surprises).

const MONTHS = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

export const DEFAULT_DATE_FILTER = { preset: 'all', from: '', to: '' };

export const DATE_PRESETS = [
  { id: 'all', label: 'All matches' },
  { id: 'today', label: 'Today' },
  { id: '7d', label: 'Last 7 days' },
  { id: '30d', label: 'Last 30 days' },
  { id: 'custom', label: 'Custom date range' },
];

const startOfDay = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate());
const endOfDay = (date) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate(), 23, 59, 59, 999);

export function parseMatchDate(value) {
  if (!value || typeof value !== 'string') return null;
  const parts = /^([A-Za-z]{3})[a-z]*\s+(\d{1,2}),\s*(\d{4})$/.exec(value.trim());
  if (!parts) return null;

  const month = MONTHS[parts[1].toLowerCase()];
  const day = Number(parts[2]);
  const year = Number(parts[3]);
  if (month == null || !day || !year) return null;

  const date = new Date(year, month, day);
  return Number.isNaN(date.getTime()) ? null : date;
}

export function parseInputDate(value) {
  if (!value) return null;
  const parts = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!parts) return null;
  const date = new Date(Number(parts[1]), Number(parts[2]) - 1, Number(parts[3]));
  return Number.isNaN(date.getTime()) ? null : date;
}

export const toInputDate = (date) => {
  if (!date) return '';
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
};

const longDate = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

const shortDateWithYear = new Intl.DateTimeFormat('en-US', {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

export const formatLongDate = (date) => (date ? longDate.format(date) : '');

const formatRange = (start, end) => {
  if (!start || !end) return '';
  const sameYear = start.getFullYear() === end.getFullYear();
  if (start.getTime() === end.getTime()) {
    return longDate.format(start);
  }
  if (!sameYear) {
    return `${shortDateWithYear.format(start)} – ${shortDateWithYear.format(end)}`;
  }
  return `${shortDate.format(start)} – ${shortDateWithYear.format(end)}`;
};

// Returns an inclusive start/end range for a preset. `null` means no date restriction.
export function resolveDateRange(filter, now = new Date()) {
  const preset = filter?.preset ?? 'all';
  if (preset === 'all') return null;

  if (preset === 'today') {
    return { start: startOfDay(now), end: endOfDay(now) };
  }

  if (preset === '7d' || preset === '30d') {
    const days = preset === '7d' ? 7 : 30;
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (days - 1));
    return { start: startOfDay(start), end: endOfDay(now) };
  }

  if (preset === 'custom') {
    const from = parseInputDate(filter.from);
    const to = parseInputDate(filter.to);
    if (!from && !to) return null;

    return {
      start: from ? startOfDay(from) : null,
      end: to ? endOfDay(to) : null,
      invalid: Boolean(from && to && from > to),
    };
  }

  return null;
}

export const matchDate = (match) => parseMatchDate(match?.date);

export function isMatchInRange(match, range) {
  if (!range || range.invalid) return true;
  const date = matchDate(match);
  if (!date) return true;
  if (range.start && date < range.start) return false;
  if (range.end && date > range.end) return false;
  return true;
}

export function filterMatchesByDate(list, filter, now = new Date()) {
  const range = resolveDateRange(filter, now);
  if (!range || range.invalid) return [...list];
  return list.filter((match) => isMatchInRange(match, range));
}

export function dateFilterLabel(filter, compact = false) {
  const preset = filter?.preset ?? 'all';

  if (preset === 'all') return compact ? 'All dates' : 'All matches';

  if (preset === 'today') {
    return compact ? 'Today' : `Today · ${longDate.format(new Date())}`;
  }

  if (preset === '7d' || preset === '30d') {
    const label = preset === '7d' ? 'Last 7 days' : 'Last 30 days';
    if (compact) return preset === '7d' ? '7 days' : '30 days';
    const range = resolveDateRange(filter);
    return `${label} · ${formatRange(range.start, range.end)}`;
  }

  const from = parseInputDate(filter?.from);
  const to = parseInputDate(filter?.to);

  if (!from && !to) return compact ? 'Custom' : 'Custom date range';
  if (compact) {
    if (from && to) {
      if (from.getTime() === to.getTime()) return shortDate.format(from);
      return from.getFullYear() === to.getFullYear()
        ? `${shortDate.format(from)}–${shortDate.format(to)}`
        : `${shortDateWithYear.format(from)}–${shortDateWithYear.format(to)}`;
    }
    return from ? `From ${shortDate.format(from)}` : `Until ${shortDate.format(to)}`;
  }
  if (from && to) return formatRange(from, to);
  return from ? `From ${longDate.format(from)}` : `Until ${longDate.format(to)}`;
}

// A short summary of the dates actually present in the bundled sample data.
export function sampleDateRangeLabel(list) {
  const dates = list
    .map(matchDate)
    .filter(Boolean)
    .sort((a, b) => a - b);
  if (dates.length === 0) return '';
  return formatRange(dates[0], dates[dates.length - 1]);
}

export const sampleDateBounds = (list) => {
  const dates = list
    .map(matchDate)
    .filter(Boolean)
    .sort((a, b) => a - b);
  if (dates.length === 0) return { first: null, last: null };
  return { first: dates[0], last: dates[dates.length - 1] };
};
