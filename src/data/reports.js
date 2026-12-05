// Report definitions and builders. Every value in a generated report comes from the bundled
// sample fixtures in matchData.js — no series aggregates or ball-by-ball data is invented.

import { formatEcon, formatSr, roleLabel } from './playerStats';

export const SAMPLE_DATA_NOTE =
  'All scores, statistics, insights and win-probability readings in this report are fictional sample data bundled with the CricIQ demo. They do not describe a real cricket match.';

export const REPORT_TYPES = [
  {
    id: 'complete',
    label: 'Complete Match Report',
    tag: 'Match',
    blurb: 'Match details, scores, top performers, full batting and bowling tables, team comparison, insights, turning point and win probability.',
  },
  {
    id: 'player',
    label: 'Player Performance Report',
    tag: 'Player',
    blurb: 'Every player in the selected fixture ranked by runs and by wickets, with batting and bowling highlights.',
  },
  {
    id: 'team',
    label: 'Team Comparison Report',
    tag: 'Team',
    blurb: 'Head-to-head metrics, why the result went the winner’s way, the turning point and win-probability swings.',
  },
  {
    id: 'batting-bowling',
    label: 'Batting & Bowling Report',
    tag: 'Stats',
    blurb: 'Complete batting and bowling tables for both teams plus the standout figures of the match.',
  },
];

const BATTING_COLUMNS = [
  { key: 'player', label: 'Player' },
  { key: 'team', label: 'Team' },
  { key: 'role', label: 'Role' },
  { key: 'runs', label: 'Runs', numeric: true },
  { key: 'balls', label: 'Balls', numeric: true },
  { key: 'sr', label: 'Strike rate', numeric: true },
];

const BOWLING_COLUMNS = [
  { key: 'player', label: 'Player' },
  { key: 'team', label: 'Team' },
  { key: 'wickets', label: 'Wickets', numeric: true },
  { key: 'econ', label: 'Economy', numeric: true },
];

const pct = (value) => `${Math.round(value)}%`;

const teamName = (match, code) =>
  match.teamA.code === code ? match.teamA.name : match.teamB.name;

const teamBySide = (match, side) => (side === 'B' ? match.teamB : match.teamA);

const battingRows = (match) =>
  [...match.playerStats]
    .sort((a, b) => b.runs - a.runs || b.sr - a.sr)
    .map((player) => ({
      player: player.name,
      team: player.team,
      role: roleLabel(player.role),
      runs: player.runs,
      balls: player.balls,
      sr: formatSr(player.sr),
    }));

const bowlingRows = (match) =>
  match.playerStats
    .filter((player) => player.econ != null)
    .sort((a, b) => b.wickets - a.wickets || a.econ - b.econ)
    .map((player) => ({
      player: player.name,
      team: player.team,
      wickets: player.wickets,
      econ: formatEcon(player.econ),
    }));

const matchFacts = (match) => [
  { label: 'Fixture', value: `${match.teamA.name} vs ${match.teamB.name}` },
  { label: 'Format', value: `${match.format} — ${match.matchNumber}` },
  { label: 'Date', value: match.date },
  { label: 'Venue', value: match.venue },
  { label: 'Result', value: match.result },
  {
    label: 'Winner',
    value: `${teamName(match, match.winner)} (${match.winner})`,
  },
];

const scorecardSection = (match) => ({
  kind: 'scorecard',
  title: 'Team scores',
  columns: [
    { key: 'team', label: 'Team' },
    { key: 'score', label: 'Score', numeric: true },
    { key: 'overs', label: 'Overs', numeric: true },
  ],
  rows: [
    {
      team: `${match.teamA.name} (${match.teamA.code})`,
      score: match.teamA.score,
      overs: match.teamA.overs,
    },
    {
      team: `${match.teamB.name} (${match.teamB.code})`,
      score: match.teamB.score,
      overs: match.teamB.overs,
    },
  ],
});

const topPerformerBullets = (match) =>
  match.topPerformers.map(
    (player) =>
      `${player.name} — ${player.primary} ${player.secondary}${
        player.detail ? ` · ${player.detail}` : ''
      }`,
  );

const metricsSection = (match) => ({
  kind: 'metrics',
  title: 'Team comparison',
  aLabel: match.teamA.code,
  bLabel: match.teamB.code,
  rows: match.comparisonMetrics.map((metric) => ({
    label: metric.label,
    a: metric.a,
    b: metric.b,
  })),
});

const battingSection = (match) => ({
  kind: 'table',
  title: 'Batting — all players',
  columns: BATTING_COLUMNS,
  rows: battingRows(match),
});

const bowlingSection = (match) => ({
  kind: 'table',
  title: 'Bowling — players who bowled',
  columns: BOWLING_COLUMNS,
  rows: bowlingRows(match),
});

const probabilityPoints = (match) => {
  const points = match.winProbability ?? [];
  if (points.length === 0) return null;

  return {
    first: points[0],
    last: points[points.length - 1],
    peakA: points.reduce((best, point) => (point.a > best.a ? point : best), points[0]),
    peakB: points.reduce((best, point) => (point.b > best.b ? point : best), points[0]),
  };
};

const probabilityLine = (match, point) =>
  `${match.teamA.code} ${pct(point.a)} · ${match.teamB.code} ${pct(point.b)}`;

const winProbabilitySection = (match) => {
  const summary = probabilityPoints(match);
  if (!summary) return null;

  return {
    kind: 'facts',
    title: 'Win probability (sample model)',
    rows: [
      { label: 'Opening reading', value: probabilityLine(match, summary.first) },
      {
        label: `Highest for ${match.teamA.code}`,
        value: `${pct(summary.peakA.a)} at ${summary.peakA.over} overs`,
      },
      {
        label: `Highest for ${match.teamB.code}`,
        value: `${pct(summary.peakB.b)} at ${summary.peakB.over} overs`,
      },
      { label: 'Final reading', value: probabilityLine(match, summary.last) },
    ],
  };
};

const turningPointSection = (match) => {
  const point = match.turningPoint;
  if (!point) return null;
  const team = teamBySide(match, point.team);

  return {
    kind: 'facts',
    title: 'Match turning point',
    rows: [
      { label: 'Score at the shift', value: `${point.score} after ${point.overs} overs` },
      {
        label: 'Win probability at that point',
        value: `${team.name} (${team.code}) ${pct(point.probability)}`,
      },
      { label: 'Final result', value: match.result },
    ],
  };
};

const battingHighlightsSection = (match) => {
  const batters = [...match.playerStats].sort((a, b) => b.runs - a.runs || b.sr - a.sr);
  if (batters.length === 0) return null;

  const top = batters[0];
  const qualified = match.playerStats.filter((player) => player.balls >= 10);
  const strikeCandidates = qualified.length > 0 ? qualified : match.playerStats;
  const bestStrikeRate = strikeCandidates.reduce((best, player) =>
    player.sr > best.sr ? player : best,
  );

  return {
    kind: 'facts',
    title: 'Batting highlights',
    rows: [
      {
        label: 'Leading run scorer',
        value: `${top.name} (${top.team}) — ${top.runs} runs off ${top.balls} balls`,
      },
      {
        label: 'Best strike rate',
        value: `${bestStrikeRate.name} (${bestStrikeRate.team}) — ${formatSr(
          bestStrikeRate.sr,
        )} from ${bestStrikeRate.balls} balls`,
      },
    ],
  };
};

const bowlingHighlightsSection = (match) => {
  const bowlers = match.playerStats.filter((player) => player.econ != null);
  if (bowlers.length === 0) return null;

  const mostWickets = [...bowlers].sort(
    (a, b) => b.wickets - a.wickets || a.econ - b.econ,
  )[0];
  const bestEconomy = [...bowlers].sort((a, b) => a.econ - b.econ)[0];

  return {
    kind: 'facts',
    title: 'Bowling highlights',
    rows: [
      {
        label: 'Most wickets',
        value: `${mostWickets.name} (${mostWickets.team}) — ${mostWickets.wickets} wicket${
          mostWickets.wickets === 1 ? '' : 's'
        } at ${formatEcon(mostWickets.econ)} an over`,
      },
      {
        label: 'Best economy',
        value: `${bestEconomy.name} (${bestEconomy.team}) — ${formatEcon(
          bestEconomy.econ,
        )} runs per over`,
      },
      {
        label: 'Bowling figures available',
        value: `${bowlers.length} of ${match.playerStats.length} players in the sample squads bowled`,
      },
    ],
  };
};

const keyInsightsSection = (match) =>
  match.keyInsights.length > 0
    ? { kind: 'bullets', title: 'Key insights', items: [...match.keyInsights] }
    : null;

const analysisSections = (match) => {
  const analysis = match.aiAnalysis;
  if (!analysis) return [];
  return [
    { kind: 'text', title: 'Analysis summary', paragraphs: [analysis.headline] },
    analysis.details.length > 0
      ? { kind: 'bullets', title: analysis.whyTitle, items: [...analysis.details] }
      : null,
  ].filter(Boolean);
};

const buildSections = (match, typeId) => {
  const base = [{ kind: 'facts', title: 'Match details', rows: matchFacts(match) }];
  const sections = [];

  switch (typeId) {
    case 'player':
      sections.push(
        ...base,
        scorecardSection(match),
        { kind: 'bullets', title: 'Top performers', items: topPerformerBullets(match) },
        battingSection(match),
        bowlingSection(match),
        battingHighlightsSection(match),
        bowlingHighlightsSection(match),
        keyInsightsSection(match),
      );
      break;

    case 'team':
      sections.push(
        ...base,
        scorecardSection(match),
        metricsSection(match),
        { kind: 'bullets', title: 'Top performers', items: topPerformerBullets(match) },
        {
          kind: 'bullets',
          title: match.aiAnalysis?.whyTitle ?? 'Where the match was decided',
          items: [...(match.aiAnalysis?.details ?? []), ...match.keyInsights],
        },
        turningPointSection(match),
        winProbabilitySection(match),
      );
      break;

    case 'batting-bowling':
      sections.push(
        ...base,
        scorecardSection(match),
        battingSection(match),
        bowlingSection(match),
        battingHighlightsSection(match),
        bowlingHighlightsSection(match),
        keyInsightsSection(match),
      );
      break;

    case 'complete':
    default:
      sections.push(
        ...base,
        scorecardSection(match),
        { kind: 'bullets', title: 'Top performers', items: topPerformerBullets(match) },
        metricsSection(match),
        battingSection(match),
        bowlingSection(match),
        keyInsightsSection(match),
        turningPointSection(match),
        winProbabilitySection(match),
        ...analysisSections(match),
      );
      break;
  }

  return sections.filter(Boolean);
};

const slug = (text) =>
  text
    .replace(/&/g, 'and')
    .replace(/[^a-zA-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const generatedLabel = (date) =>
  new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  }).format(date);

export function buildReport(match, typeId, now = new Date()) {
  const type = REPORT_TYPES.find((item) => item.id === typeId) ?? REPORT_TYPES[0];
  const matchLabel = `${match.teamA.name} vs ${match.teamB.name}`;

  return {
    version: 1,
    reportId: `${match.id}::${type.id}`,
    matchId: match.id,
    type: type.id,
    typeLabel: type.label,
    typeTag: type.tag,
    title: `${matchLabel} — ${type.label}`,
    matchLabel,
    subtitle: `${match.format} · ${match.matchNumber} · ${match.venue} · ${match.date}`,
    fileStem: `CricIQ_${match.teamA.code}-vs-${match.teamB.code}_${match.format}_${slug(
      type.label,
    )}`,
    generatedAt: now.toISOString(),
    generatedLabel: generatedLabel(now),
    sampleNote: SAMPLE_DATA_NOTE,
    metaRows: matchFacts(match),
    sections: buildSections(match, type.id),
  };
}

export const reportFilename = (report, extension) => {
  const stamp = String(report.generatedAt ?? new Date().toISOString()).slice(0, 10);
  return `${report.fileStem}_${stamp}.${extension}`;
};

const csvCell = (value) => {
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  const text = value == null ? '' : String(value);
  // Keep numeric-looking values unquoted so Excel treats runs, wickets and rates as numbers.
  if (/^-?\d+(\.\d+)?$/.test(text)) return text;
  return `"${text.replace(/"/g, '""')}"`;
};

// A UTF-8 BOM plus CRLF keeps Excel happy with names such as "Virat Kohli" and accented text.
export function reportToCsv(report) {
  const rows = [
    ['CricIQ — Cricket Analytics Dashboard'],
    ['Report', report.typeLabel],
    ['Match', report.matchLabel],
    ...report.metaRows.map((row) => [row.label, row.value]),
    ['Generated', report.generatedLabel],
    ['Sample data', report.sampleNote],
  ];

  report.sections.forEach((section) => {
    rows.push([]);
    rows.push([section.title]);

    switch (section.kind) {
      case 'facts':
        section.rows.forEach((row) => rows.push([row.label, row.value]));
        break;
      case 'scorecard':
      case 'table':
        rows.push(section.columns.map((column) => column.label));
        section.rows.forEach((row) => {
          rows.push(section.columns.map((column) => row[column.key] ?? ''));
        });
        break;
      case 'metrics':
        rows.push(['Metric', section.aLabel, section.bLabel]);
        section.rows.forEach((row) => rows.push([row.label, row.a, row.b]));
        break;
      case 'bullets':
        section.items.forEach((item, index) => rows.push([`${index + 1}.`, item]));
        break;
      case 'text':
        section.paragraphs.forEach((paragraph) => rows.push([paragraph]));
        break;
      default:
        break;
    }
  });

  rows.push([]);
  rows.push(['CricIQ — Sample data only. Not official cricket statistics.']);

  const text = rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
  return `\uFEFF${text}\r\n`;
}
