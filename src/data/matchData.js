// Public assets must respect Vite's base path so they resolve under /cri-cricket-dashboard-/ on GitHub Pages.
const asset = (file) => `${import.meta.env.BASE_URL}images/${file}`;

// All fixture scores, player statistics, win-probability points and written analysis below are
// fictional SAMPLE DATA bundled with this front-end demo. No cricket API or backend is connected.

// Each point stores both teams' probability so the two chart series always sum to 100%.
const winSeries = (points) => points.map(([over, a]) => ({ over, a, b: 100 - a }));

export const matches = [
  {
    id: 'ind-aus-odi-3',
    teamA: { code: 'IND', name: 'India', flag: 'india', score: '352/6', overs: '50.0' },
    teamB: { code: 'AUS', name: 'Australia', flag: 'australia', score: '316/10', overs: '48.3' },
    format: 'ODI',
    matchNumber: 'Match 3',
    venue: 'Wankhede, Mumbai',
    date: 'Nov 26, 2026',
    result: 'India won by 36 runs',
    winner: 'IND',
    totalOvers: 50,
    featured: true,
    summary: [
      { id: 'top-scorer', icon: 'trophy', label: 'Top Scorer', name: 'Virat Kohli', detail: '128 (119)' },
      { id: 'best-bowler', icon: 'target', label: 'Best Bowler', name: 'J. Bumrah', detail: '3/42' },
      { id: 'turning-point', icon: 'zap', label: 'Turning Point', name: 'IND 280/4', detail: '(38.2 ov)' },
    ],
    topPerformers: [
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
    ],
    winProbability: winSeries(
      [
        [0, 20],
        [2, 27],
        [4, 30],
        [6, 25],
        [8, 28],
        [10, 33],
        [12, 30],
        [14, 34],
        [16, 38],
        [18, 36],
        [20, 40],
        [22, 45],
        [24, 43],
        [26, 48],
        [28, 44],
        [30, 47],
        [32, 50],
        [34, 48],
        [36, 52],
        [38.2, 56],
        [40, 62],
        [42, 67],
        [44, 72],
        [46, 75],
        [48, 80],
        [50, 86],
      ],
    ),
    turningPoint: { over: 38.2, team: 'A', probability: 56, score: 'IND 280/4', overs: '38.2' },
    teamComparison: [
      { label: 'Runs', a: '352', b: '316', aValue: 352, bValue: 316 },
      { label: 'Wickets', a: '6', b: '10', aValue: 6, bValue: 10 },
      { label: 'Run Rate', a: '7.04', b: '6.52', aValue: 7.04, bValue: 6.52 },
    ],
    comparisonMetrics: [
      { label: 'Total runs', a: '352', b: '316' },
      { label: 'Wickets lost', a: '6', b: '10' },
      { label: 'Run rate', a: '7.04', b: '6.52' },
      { label: 'Fours', a: '29', b: '24' },
      { label: 'Sixes', a: '9', b: '7' },
      { label: 'Extras', a: '12', b: '24' },
    ],
    keyInsights: [
      'India scored 141 runs between overs 20 and 40 without losing a wicket, turning a steady start into a total above par.',
      'Jasprit Bumrah took 3/42 and conceded just 11 runs across his last three overs, strangling the chase at the death.',
      'Australia lost their last five wickets for 38 runs and conceded 24 extras, which decided a 36-run margin.',
    ],
    aiAnalysis: {
      headline:
        'India won because a 141-run middle-over platform and Bumrah’s death-overs spell kept Australia behind the rate throughout the chase.',
      whyTitle: 'Why the result went India’s way',
      details: [
        'India rebuilt through the middle overs, adding 141 runs between overs 20 and 40 to set up a total above par.',
        'Jasprit Bumrah’s three-wicket burst in the death overs broke Australia’s chase just as it was gathering momentum.',
        'Australia conceded 24 extras and lost their last five wickets for 38 runs, which proved decisive in a 36-run defeat.',
      ],
    },
    // `sr` is a strike rate and `econ` a bowling economy. A null `econ` means the player did
    // not bowl in this match, so those columns render as unavailable rather than zero.
    playerStats: [
      { name: 'Virat Kohli', team: 'IND', role: 'Batter', runs: 128, balls: 119, sr: 107.6, wickets: 0, econ: null },
      { name: 'Shreyas Iyer', team: 'IND', role: 'Batter', runs: 72, balls: 62, sr: 116.1, wickets: 0, econ: null },
      { name: 'KL Rahul', team: 'IND', role: 'WK-Batter', runs: 41, balls: 38, sr: 107.9, wickets: 0, econ: null },
      { name: 'Hardik Pandya', team: 'IND', role: 'All-rounder', runs: 34, balls: 21, sr: 161.9, wickets: 1, econ: 5.8 },
      { name: 'Jasprit Bumrah', team: 'IND', role: 'Bowler', runs: 2, balls: 4, sr: 50, wickets: 3, econ: 4.2 },
      { name: 'Steve Smith', team: 'AUS', role: 'Batter', runs: 74, balls: 81, sr: 91.4, wickets: 0, econ: null },
      { name: 'Glenn Maxwell', team: 'AUS', role: 'All-rounder', runs: 45, balls: 30, sr: 150, wickets: 1, econ: 6.1 },
      { name: 'Josh Hazlewood', team: 'AUS', role: 'Bowler', runs: 5, balls: 9, sr: 55.6, wickets: 2, econ: 5.1 },
    ],
    questionPrompts: ['Who won?', 'Top scorer?', 'Turning point?', 'Win probability?'],
  },
  {
    id: 'eng-sa-t20-1',
    teamA: { code: 'ENG', name: 'England', flag: 'england', score: '186/5', overs: '20.0' },
    teamB: { code: 'SA', name: 'South Africa', flag: 'southafrica', score: '172/8', overs: '20.0' },
    format: 'T20I',
    matchNumber: 'Match 1',
    venue: 'Newlands, Cape Town',
    date: 'Nov 24, 2026',
    result: 'England won by 14 runs',
    winner: 'ENG',
    totalOvers: 20,
    summary: [
      { id: 'top-scorer', icon: 'trophy', label: 'Top Scorer', name: 'Jos Buttler', detail: '78 (46)' },
      { id: 'best-bowler', icon: 'target', label: 'Best Bowler', name: 'Jofra Archer', detail: '3/28' },
      { id: 'turning-point', icon: 'zap', label: 'Turning Point', name: 'ENG 148/3', detail: '(16.4 ov)' },
    ],
    topPerformers: [
      { id: 'buttler', name: 'Jos Buttler', primary: '78', secondary: '(46)', detail: 'SR 169.6' },
      { id: 'salt', name: 'Phil Salt', primary: '54', secondary: '(33)', detail: 'SR 163.6' },
      { id: 'archer', name: 'Jofra Archer', primary: '3/28', secondary: '(4.0)', detail: 'Econ 7.0' },
    ],
    winProbability: winSeries(
      [
        [0, 50],
        [2, 56],
        [4, 52],
        [6, 58],
        [8, 61],
        [10, 64],
        [12, 60],
        [14, 66],
        [16, 70],
        [16.4, 72],
        [18, 80],
        [20, 89],
      ],
    ),
    turningPoint: { over: 16.4, team: 'A', probability: 72, score: 'ENG 148/3', overs: '16.4' },
    teamComparison: [
      { label: 'Runs', a: '186', b: '172', aValue: 186, bValue: 172 },
      { label: 'Wickets', a: '5', b: '8', aValue: 5, bValue: 8 },
      { label: 'Run Rate', a: '9.30', b: '8.60', aValue: 9.3, bValue: 8.6 },
    ],
    comparisonMetrics: [
      { label: 'Total runs', a: '186', b: '172' },
      { label: 'Wickets lost', a: '5', b: '8' },
      { label: 'Run rate', a: '9.30', b: '8.60' },
      { label: 'Fours', a: '17', b: '15' },
      { label: 'Sixes', a: '10', b: '8' },
      { label: 'Extras', a: '8', b: '11' },
    ],
    keyInsights: [
      'England added 58 runs in the last four overs, with Jos Buttler striking 78 off 46 balls at a strike rate of 169.6.',
      'Jofra Archer’s 3/28 included both South African openers inside the powerplay, leaving a required rate above ten.',
      'South Africa lost wickets in three consecutive overs between 15 and 17, which ended their chase at 172/8.',
    ],
    aiAnalysis: {
      headline:
        'England won because Buttler’s 78 anchored a late acceleration to 186, and Archer’s new-ball burst kept South Africa behind the rate.',
      whyTitle: 'Why the result went England’s way',
      details: [
        'England were 128/3 after 16 overs before taking 58 from the last four, lifting the total to 186/5.',
        'Jofra Archer removed both openers in the powerplay and finished with 3/28 from his four overs.',
        'South Africa needed 54 from the last four overs and lost three wickets in that span, closing on 172/8.',
      ],
    },
    playerStats: [
      { name: 'Jos Buttler', team: 'ENG', role: 'WK-Batter', runs: 78, balls: 46, sr: 169.6, wickets: 0, econ: null },
      { name: 'Phil Salt', team: 'ENG', role: 'Batter', runs: 54, balls: 33, sr: 163.6, wickets: 0, econ: null },
      { name: 'Harry Brook', team: 'ENG', role: 'Batter', runs: 26, balls: 18, sr: 144.4, wickets: 0, econ: null },
      { name: 'Liam Livingstone', team: 'ENG', role: 'All-rounder', runs: 22, balls: 14, sr: 157.1, wickets: 1, econ: 8.5 },
      { name: 'Jofra Archer', team: 'ENG', role: 'Bowler', runs: 4, balls: 3, sr: 133.3, wickets: 3, econ: 7 },
      { name: 'Heinrich Klaasen', team: 'SA', role: 'Batter', runs: 61, balls: 38, sr: 160.5, wickets: 0, econ: null },
      { name: 'Marco Jansen', team: 'SA', role: 'All-rounder', runs: 18, balls: 12, sr: 150, wickets: 1, econ: 7.75 },
      { name: 'Kagiso Rabada', team: 'SA', role: 'Bowler', runs: 6, balls: 5, sr: 120, wickets: 2, econ: 8.25 },
    ],
    questionPrompts: ['Who won?', 'Top scorer?', 'Best bowler?', 'Why did England win?'],
  },
  {
    id: 'nz-pak-odi-2',
    teamA: { code: 'NZ', name: 'New Zealand', flag: 'newzealand', score: '241/9', overs: '50.0' },
    teamB: { code: 'PAK', name: 'Pakistan', flag: 'pakistan', score: '245/6', overs: '47.2' },
    format: 'ODI',
    matchNumber: 'Match 2',
    venue: 'Eden Park, Auckland',
    date: 'Nov 22, 2026',
    result: 'Pakistan won by 4 wickets',
    winner: 'PAK',
    totalOvers: 50,
    summary: [
      { id: 'top-scorer', icon: 'trophy', label: 'Top Scorer', name: 'Babar Azam', detail: '96 (104)' },
      { id: 'best-bowler', icon: 'target', label: 'Best Bowler', name: 'Shaheen Afridi', detail: '3/38' },
      { id: 'turning-point', icon: 'zap', label: 'Turning Point', name: 'PAK 188/4', detail: '(39.1 ov)' },
    ],
    topPerformers: [
      { id: 'babar', name: 'Babar Azam', primary: '96', secondary: '(104)', detail: 'SR 92.3' },
      { id: 'rizwan', name: 'Mohammad Rizwan', primary: '61', secondary: '(58)', detail: 'SR 105.2' },
      { id: 'shaheen', name: 'Shaheen Afridi', primary: '3/38', secondary: '(10.0)', detail: 'Econ 3.8' },
    ],
    winProbability: winSeries(
      [
        [0, 48],
        [4, 52],
        [8, 55],
        [12, 50],
        [16, 47],
        [20, 44],
        [24, 49],
        [28, 52],
        [32, 45],
        [36, 41],
        [39.1, 36],
        [42, 31],
        [45, 22],
        [47.2, 14],
        [50, 14],
      ],
    ),
    turningPoint: { over: 39.1, team: 'B', probability: 64, score: 'PAK 188/4', overs: '39.1' },
    teamComparison: [
      { label: 'Runs', a: '241', b: '245', aValue: 241, bValue: 245 },
      { label: 'Wickets', a: '9', b: '6', aValue: 9, bValue: 6 },
      { label: 'Run Rate', a: '4.82', b: '5.18', aValue: 4.82, bValue: 5.18 },
    ],
    comparisonMetrics: [
      { label: 'Total runs', a: '241', b: '245' },
      { label: 'Wickets lost', a: '9', b: '6' },
      { label: 'Run rate', a: '4.82', b: '5.18' },
      { label: 'Fours', a: '19', b: '21' },
      { label: 'Sixes', a: '6', b: '5' },
      { label: 'Extras', a: '14', b: '9' },
    ],
    keyInsights: [
      'New Zealand lost 4/28 in the last five overs, keeping them to 241/9 on a surface that rewarded set batters.',
      'Babar Azam’s 96 from 104 balls and a 78-run stand with Mohammad Rizwan carried Pakistan through the middle overs.',
      'Shaheen Afridi struck twice in his second spell to leave New Zealand 132/5, a collapse they never fully repaired.',
    ],
    aiAnalysis: {
      headline:
        'Pakistan won because Babar Azam’s 96 and a 78-run stand with Rizwan steadied the chase after New Zealand’s late collapse to 241/9.',
      whyTitle: 'Why the result went Pakistan’s way',
      details: [
        'New Zealand were 213/5 after 45 overs but lost 4/28 at the death, finishing 30 runs short of a par total at Eden Park.',
        'Babar Azam’s 96 from 104 balls and his 78-run partnership with Mohammad Rizwan took Pakistan from 94/2 to 172/3.',
        'Shaheen Afridi’s 3/38 kept the required rate manageable, and Pakistan closed the chase with 16 balls to spare.',
      ],
    },
    playerStats: [
      { name: 'Kane Williamson', team: 'NZ', role: 'Batter', runs: 58, balls: 67, sr: 86.6, wickets: 0, econ: null },
      { name: 'Daryl Mitchell', team: 'NZ', role: 'Batter', runs: 44, balls: 39, sr: 112.8, wickets: 0, econ: null },
      { name: 'Rachin Ravindra', team: 'NZ', role: 'All-rounder', runs: 31, balls: 24, sr: 129.2, wickets: 1, econ: 5.2 },
      { name: 'Trent Boult', team: 'NZ', role: 'Bowler', runs: 8, balls: 11, sr: 72.7, wickets: 2, econ: 4.9 },
      { name: 'Babar Azam', team: 'PAK', role: 'Batter', runs: 96, balls: 104, sr: 92.3, wickets: 0, econ: null },
      { name: 'Mohammad Rizwan', team: 'PAK', role: 'WK-Batter', runs: 61, balls: 58, sr: 105.2, wickets: 0, econ: null },
      { name: 'Shadab Khan', team: 'PAK', role: 'All-rounder', runs: 24, balls: 19, sr: 126.3, wickets: 2, econ: 4.6 },
      { name: 'Shaheen Afridi', team: 'PAK', role: 'Bowler', runs: 3, balls: 6, sr: 50, wickets: 3, econ: 3.8 },
    ],
    questionPrompts: ['Who won?', 'Top scorer?', 'Best bowler?', 'Turning point?'],
  },
  {
    id: 'wi-sl-t20-2',
    teamA: { code: 'WI', name: 'West Indies', flag: 'westindies', score: '168/7', overs: '20.0' },
    teamB: { code: 'SL', name: 'Sri Lanka', flag: 'srilanka', score: '169/6', overs: '19.4' },
    format: 'T20I',
    matchNumber: 'Match 2',
    venue: 'Kensington Oval, Barbados',
    date: 'Nov 20, 2026',
    result: 'Sri Lanka won by 4 wickets',
    winner: 'SL',
    totalOvers: 20,
    summary: [
      { id: 'top-scorer', icon: 'trophy', label: 'Top Scorer', name: 'Pathum Nissanka', detail: '72 (51)' },
      { id: 'best-bowler', icon: 'target', label: 'Best Bowler', name: 'W. Hasaranga', detail: '3/24' },
      { id: 'turning-point', icon: 'zap', label: 'Turning Point', name: 'SL 132/4', detail: '(16.2 ov)' },
    ],
    topPerformers: [
      { id: 'nissanka', name: 'Pathum Nissanka', primary: '72', secondary: '(51)', detail: 'SR 141.2' },
      { id: 'asalanka', name: 'Charith Asalanka', primary: '46', secondary: '(28)', detail: 'SR 164.3' },
      { id: 'hasaranga', name: 'W. Hasaranga', primary: '3/24', secondary: '(4.0)', detail: 'Econ 6.0' },
    ],
    winProbability: winSeries(
      [
        [0, 50],
        [2, 54],
        [4, 58],
        [6, 52],
        [8, 48],
        [10, 44],
        [12, 49],
        [14, 38],
        [16.2, 32],
        [18, 26],
        [19.4, 22],
        [20, 22],
      ],
    ),
    turningPoint: { over: 16.2, team: 'B', probability: 68, score: 'SL 132/4', overs: '16.2' },
    teamComparison: [
      { label: 'Runs', a: '168', b: '169', aValue: 168, bValue: 169 },
      { label: 'Wickets', a: '7', b: '6', aValue: 7, bValue: 6 },
      { label: 'Run Rate', a: '8.40', b: '8.59', aValue: 8.4, bValue: 8.59 },
    ],
    comparisonMetrics: [
      { label: 'Total runs', a: '168', b: '169' },
      { label: 'Wickets lost', a: '7', b: '6' },
      { label: 'Run rate', a: '8.40', b: '8.59' },
      { label: 'Fours', a: '14', b: '16' },
      { label: 'Sixes', a: '9', b: '7' },
      { label: 'Extras', a: '10', b: '6' },
    ],
    keyInsights: [
      'Pathum Nissanka’s 72 from 51 balls gave Sri Lanka a platform that survived Wanindu Hasaranga’s 3/24 in the middle overs.',
      'West Indies lost 5/34 between overs 12 and 18, turning 126/2 into 168/7.',
      'Charith Asalanka’s 46 from 28 balls kept the chase on schedule before Sri Lanka finished with two balls to spare.',
    ],
    aiAnalysis: {
      headline:
        'Sri Lanka won because Nissanka’s 72 absorbed Hasaranga’s 3/24, and Asalanka’s late 46 kept the chase ahead of the rate.',
      whyTitle: 'Why the result went Sri Lanka’s way',
      details: [
        'West Indies were 126/2 after 12 overs but lost 5/34 in the closing eight, finishing 20 runs short of a winning score.',
        'Pathum Nissanka’s 72 from 51 balls held the innings together after two early wickets in the powerplay.',
        'Charith Asalanka’s 46 from 28 balls brought the equation down to seven off the last over, which Sri Lanka closed with two balls left.',
      ],
    },
    playerStats: [
      { name: 'Nicholas Pooran', team: 'WI', role: 'WK-Batter', runs: 63, balls: 41, sr: 153.7, wickets: 0, econ: null },
      { name: 'Rovman Powell', team: 'WI', role: 'Batter', runs: 38, balls: 21, sr: 181, wickets: 0, econ: null },
      { name: 'Jason Holder', team: 'WI', role: 'All-rounder', runs: 27, balls: 18, sr: 150, wickets: 1, econ: 7.4 },
      { name: 'Alzarri Joseph', team: 'WI', role: 'Bowler', runs: 5, balls: 4, sr: 125, wickets: 2, econ: 8.25 },
      { name: 'Pathum Nissanka', team: 'SL', role: 'Batter', runs: 72, balls: 51, sr: 141.2, wickets: 0, econ: null },
      { name: 'Charith Asalanka', team: 'SL', role: 'Batter', runs: 46, balls: 28, sr: 164.3, wickets: 0, econ: null },
      { name: 'Dasun Shanaka', team: 'SL', role: 'All-rounder', runs: 20, balls: 15, sr: 133.3, wickets: 1, econ: 8 },
      { name: 'W. Hasaranga', team: 'SL', role: 'Bowler', runs: 12, balls: 9, sr: 133.3, wickets: 3, econ: 6 },
    ],
    questionPrompts: ['Who won?', 'Top scorer?', 'Turning point?', 'Was it close?'],
  },
];

export const getMatch = (id) => matches.find((item) => item.id === id) ?? matches[0];

export const recentMatches = matches.map((item) => ({
  id: item.id,
  teams: [item.teamA.code, item.teamB.code],
  format: `${item.format} · ${item.matchNumber}`,
  venue: item.venue,
  date: item.date,
  score: [`${item.teamA.score} (${item.teamA.overs})`, `${item.teamB.score} (${item.teamB.overs})`],
  result: item.result,
  featured: Boolean(item.featured),
}));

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
