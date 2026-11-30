// Public assets must respect Vite's base path so they resolve under /cri-cricket-dashboard-/ on GitHub Pages.
const asset = (file) => `${import.meta.env.BASE_URL}images/${file}`;

export const match = {
  id: 'ind-aus-odi-3',
  teamA: { code: 'IND', name: 'India', flag: 'india', score: '352/6', overs: '50.0' },
  teamB: { code: 'AUS', name: 'Australia', flag: 'australia', score: '316/10', overs: '48.3' },
  format: 'ODI',
  matchNumber: 'Match 3',
  venue: 'Wankhede, Mumbai',
  result: 'India Won by 36 Runs',
  date: 'Nov 26, 2026',
};

export const highlightFilters = ['All', 'Wickets', 'Sixes', 'Fours', 'Key Moments'];

// Demonstration footage: real, freely licensed club-cricket clips (Acabashi, Wikimedia
// Commons, CC BY-SA 4.0), hosted with the app so they resolve under the Vite base path.
const video = (file) => `${import.meta.env.BASE_URL}videos/${file}`;

export const highlightClips = {
  bowled: {
    id: 'bowled',
    title: 'Clean bowled — off stump uprooted',
    count: 9,
    webm: video('bowled.webm'),
    mov: video('bowled.mov'),
    page: 'https://commons.wikimedia.org/wiki/File:Aythorpe_Roding_CC_v_Terling_CC,_Essex,_England_Video_1_batsman_clean_bowled_out.webm',
  },
  drives: {
    id: 'drives',
    title: 'Two crisp cover drives',
    count: 8,
    webm: video('cover-drives.webm'),
    mov: video('cover-drives.mov'),
    page: 'https://commons.wikimedia.org/wiki/File:Aythorpe_Roding_CC_v_Terling_CC,_Essex,_England_Video_2_batsman_hits_cover_drives.webm',
  },
  six: {
    id: 'six',
    title: 'Bowler hit for six over midwicket',
    count: 7,
    webm: video('six.webm'),
    mov: video('six.mov'),
    page: 'https://commons.wikimedia.org/wiki/File:Aythorpe_Roding_CC_v_Terling_CC,_Essex,_England_Video_4_bowler_hit_for_six.webm',
  },
  beamer: {
    id: 'beamer',
    title: 'Full-toss beamer clipped to the leg side',
    count: 5,
    webm: video('beamer.webm'),
    mov: video('beamer.mov'),
    page: 'https://commons.wikimedia.org/wiki/File:Aythorpe_Roding_CC_v_Terling_CC,_Essex,_England_Video_6_full_toss_beamer_hit_to_on_side_for_run.webm',
  },
};

// "All" plays the clips as a reel; each other filter starts its matching clip.
export const highlightPlaylists = {
  All: ['bowled', 'drives', 'six', 'beamer'],
  Wickets: ['bowled'],
  Sixes: ['six'],
  Fours: ['drives'],
  'Key Moments': ['beamer'],
};

export const highlightCredit = {
  author: 'Acabashi',
  license: 'CC BY-SA 4.0',
  licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
};

export const matchSummary = [
  { id: 'top-scorer', icon: 'trophy', label: 'Top Scorer', name: 'Virat Kohli', detail: '128 (119)' },
  { id: 'best-bowler', icon: 'target', label: 'Best Bowler', name: 'J. Bumrah', detail: '3/42' },
  { id: 'turning-point', icon: 'zap', label: 'Turning Point', name: 'IND 280/4', detail: '(38.2 ov)' },
];

export const topPerformers = [
  {
    id: 'virat',
    name: 'Virat Kohli',
    image: asset('player-kohli.jpg'),
    primary: '128',
    secondary: '(119)',
    detail: 'SR 107.6',
  },
  {
    id: 'shreyas',
    name: 'Shreyas Iyer',
    image: asset('player-shreyas.jpg'),
    primary: '72',
    secondary: '(62)',
    detail: 'SR 116.1',
  },
  {
    id: 'bumrah',
    name: 'J. Bumrah',
    image: asset('player-bumrah.jpg'),
    primary: '3/42',
    secondary: '(10.0)',
    detail: 'Econ 4.2',
  },
];

export const winProbability = [
  { over: 0, ind: 20, aus: 50 },
  { over: 2, ind: 27, aus: 45 },
  { over: 4, ind: 30, aus: 42 },
  { over: 6, ind: 25, aus: 40 },
  { over: 8, ind: 28, aus: 38 },
  { over: 10, ind: 33, aus: 36 },
  { over: 12, ind: 30, aus: 34 },
  { over: 14, ind: 34, aus: 32 },
  { over: 16, ind: 38, aus: 31 },
  { over: 18, ind: 36, aus: 28 },
  { over: 20, ind: 40, aus: 30 },
  { over: 22, ind: 45, aus: 31 },
  { over: 24, ind: 43, aus: 27 },
  { over: 26, ind: 48, aus: 25 },
  { over: 28, ind: 44, aus: 23 },
  { over: 30, ind: 47, aus: 22 },
  { over: 32, ind: 50, aus: 24 },
  { over: 34, ind: 48, aus: 21 },
  { over: 36, ind: 52, aus: 20 },
  { over: 38.2, ind: 56, aus: 18 },
  { over: 40, ind: 62, aus: 16 },
  { over: 42, ind: 67, aus: 17 },
  { over: 44, ind: 72, aus: 14 },
  { over: 46, ind: 75, aus: 12 },
  { over: 48, ind: 80, aus: 10 },
  { over: 50, ind: 86, aus: 8 },
];

export const turningPoint = { over: 38.2, probability: 56, score: 'IND 280/4', overs: '38.2' };

export const teamComparison = [
  { label: 'Runs', ind: '352', aus: '316', indValue: 352, ausValue: 316 },
  { label: 'Wickets', ind: '6', aus: '10', indValue: 6, ausValue: 10 },
  { label: 'Run Rate', ind: '7.04', aus: '6.52', indValue: 7.04, ausValue: 6.52 },
];

export const comparisonMetrics = [
  { label: 'Total runs', ind: '352', aus: '316' },
  { label: 'Wickets lost', ind: '6', aus: '10' },
  { label: 'Run rate', ind: '7.04', aus: '6.52' },
  { label: 'Fours', ind: '29', aus: '24' },
  { label: 'Sixes', ind: '9', aus: '7' },
  { label: 'Extras', ind: '12', aus: '24' },
];

export const aiAnalysis = {
  headline:
    'India won the match due to a strong middle-order performance and better control in the final overs.',
  details: [
    'India rebuilt through the middle overs, adding 141 runs between overs 20 and 40 to set up a total above par.',
    "Jasprit Bumrah's three-wicket burst in the death overs broke Australia's chase just as it was gathering momentum.",
    'Australia conceded 24 extras and lost their last five wickets for 38 runs, which proved decisive in a 36-run defeat.',
  ],
};

export const playerStats = [
  { name: 'Virat Kohli', team: 'IND', role: 'Batter', runs: 128, balls: 119, sr: '107.6', wickets: 0, econ: '—' },
  { name: 'Shreyas Iyer', team: 'IND', role: 'Batter', runs: 72, balls: 62, sr: '116.1', wickets: 0, econ: '—' },
  { name: 'KL Rahul', team: 'IND', role: 'WK-Batter', runs: 41, balls: 38, sr: '107.9', wickets: 0, econ: '—' },
  { name: 'Jasprit Bumrah', team: 'IND', role: 'Bowler', runs: 2, balls: 4, sr: '50.0', wickets: 3, econ: '4.20' },
  { name: 'Steve Smith', team: 'AUS', role: 'Batter', runs: 74, balls: 81, sr: '91.4', wickets: 0, econ: '—' },
  { name: 'Josh Hazlewood', team: 'AUS', role: 'Bowler', runs: 5, balls: 9, sr: '55.6', wickets: 2, econ: '5.10' },
];

export const recentMatches = [
  {
    id: 'ind-aus-odi-3',
    teams: ['IND', 'AUS'],
    format: 'ODI · Match 3',
    venue: 'Wankhede, Mumbai',
    date: 'Nov 26, 2026',
    score: ['352/6 (50.0)', '316/10 (48.3)'],
    result: 'India won by 36 runs',
    featured: true,
  },
  {
    id: 'eng-sa-t20-1',
    teams: ['ENG', 'SA'],
    format: 'T20I · Match 1',
    venue: 'Newlands, Cape Town',
    date: 'Nov 24, 2026',
    score: ['186/5 (20.0)', '172/8 (20.0)'],
    result: 'England won by 14 runs',
  },
  {
    id: 'nz-pak-odi-2',
    teams: ['NZ', 'PAK'],
    format: 'ODI · Match 2',
    venue: 'Eden Park, Auckland',
    date: 'Nov 22, 2026',
    score: ['241/9 (50.0)', '245/6 (47.2)'],
    result: 'Pakistan won by 4 wickets',
  },
  {
    id: 'wi-sl-t20-2',
    teams: ['WI', 'SL'],
    format: 'T20I · Match 2',
    venue: 'Kensington Oval, Barbados',
    date: 'Nov 20, 2026',
    score: ['168/7 (20.0)', '169/6 (19.4)'],
    result: 'Sri Lanka won by 4 wickets',
  },
];

export const reports = [
  {
    id: 'match-report',
    title: 'India vs Australia — Match Report',
    meta: 'ODI · Match 3 · Nov 26, 2026',
    summary: 'Full scorecard, momentum shifts and a ball-by-ball win probability breakdown.',
    tag: 'Match',
  },
  {
    id: 'series-review',
    title: 'Border-Gavaskar Series Review',
    meta: '3 Matches · Nov 2026',
    summary: 'Series aggregates, phase-wise scoring rates and the players who shaped the outcome.',
    tag: 'Series',
  },
  {
    id: 'player-spotlight',
    title: 'Player Spotlight — Virat Kohli',
    meta: 'Performance Report · Nov 2026',
    summary: 'Shot distribution, strike rotation and control percentage across the series.',
    tag: 'Player',
  },
];

export const faqs = [
  {
    q: 'How is the win probability calculated?',
    a: 'The dashboard uses a sample momentum model that weighs current score, wickets in hand, required run rate and phase of the innings. It is illustrative data for this frontend demo.',
  },
  {
    q: 'Where does the match data come from?',
    a: 'All scores, clips and player statistics on this screen are bundled sample data. No backend or paid cricket API is connected yet.',
  },
  {
    q: 'Can I compare more than two teams?',
    a: 'The Compare view is built around a head-to-head matchup. Multi-team comparisons are on the roadmap.',
  },
  {
    q: 'How often is the dashboard updated?',
    a: 'This demo is static. When a data provider is connected, live matches will refresh at the end of every over.',
  },
];
