// Global search runs entirely against the bundled sample dataset — no API or backend.
import { matches } from './matchData';
import { roleLabel } from './playerStats';

export const SEARCH_GROUP_LIMIT = 5;

const normalize = (value) => String(value ?? '').toLowerCase();

// Prefix matches rank above mid-word matches so "ko" surfaces Kohli before Ashwin-like hits.
const score = (value, term) => {
  const text = normalize(value);
  if (!text) return Number.POSITIVE_INFINITY;
  if (text === term) return 0;
  if (text.startsWith(term)) return 1;
  if (text.split(/[\s.'-]+/).some((part) => part.startsWith(term))) return 2;
  if (text.includes(term)) return 3;
  return Number.POSITIVE_INFINITY;
};

const byScoreThenName = (a, b) => a.sortScore - b.sortScore || a.label.localeCompare(b.label);

const matchItem = (match) => ({
  kind: 'match',
  key: `match:${match.id}`,
  matchId: match.id,
  label: `${match.teamA.name} vs ${match.teamB.name}`,
  meta: `${match.teamA.code} vs ${match.teamB.code} · ${match.format} · ${match.date} · ${match.venue}`,
});

const collectTeams = () => {
  const map = new Map();

  matches.forEach((match) => {
    [match.teamA, match.teamB].forEach((team) => {
      const entry = map.get(team.code) ?? {
        kind: 'team',
        key: `team:${team.code}`,
        teamCode: team.code,
        teamName: team.name,
        label: team.name,
        matchIds: [],
      };
      if (!entry.matchIds.includes(match.id)) entry.matchIds.push(match.id);
      map.set(team.code, entry);
    });
  });

  return [...map.values()];
};

const TEAMS = collectTeams();

export function searchCriciq(query, limit = SEARCH_GROUP_LIMIT) {
  const term = normalize(query).trim();
  if (!term) return { matches: [], players: [], teams: [], total: 0 };

  const matchHits = [];
  const playerHits = [];

  matches.forEach((match) => {
    const fields = [
      match.teamA.name,
      match.teamA.code,
      match.teamB.name,
      match.teamB.code,
      match.venue,
      match.format,
      match.result,
      match.matchNumber,
      `${match.teamA.name} vs ${match.teamB.name}`,
      `${match.teamA.code} vs ${match.teamB.code}`,
    ];
    const best = Math.min(...fields.map((field) => score(field, term)));
    if (Number.isFinite(best)) {
      matchHits.push({ ...matchItem(match), sortScore: best });
    }

    match.playerStats.forEach((player) => {
      const playerBest = Math.min(
        score(player.name, term),
        score(player.team, term) + 1,
        score(roleLabel(player.role), term) + 2,
      );
      if (!Number.isFinite(playerBest)) return;

      playerHits.push({
        kind: 'player',
        key: `player:${match.id}:${player.name}`,
        matchId: match.id,
        playerName: player.name,
        label: player.name,
        meta: `${player.team} · ${roleLabel(player.role)} · ${match.teamA.code} vs ${
          match.teamB.code
        } · ${match.date}`,
        sortScore: playerBest,
      });
    });
  });

  const teamHits = TEAMS.filter((team) => {
    const best = Math.min(score(team.teamName, term), score(team.teamCode, term));
    if (!Number.isFinite(best)) return false;
    team.sortScore = best;
    return true;
  }).map((team) => ({
    ...team,
    meta: `${team.teamCode} · ${team.matchIds.length} sample ${
      team.matchIds.length === 1 ? 'match' : 'matches'
    }`,
  }));

  const sortGroup = (items) => [...items].sort(byScoreThenName).slice(0, limit);

  const groups = {
    matches: sortGroup(matchHits).map(({ sortScore, ...item }) => item),
    players: sortGroup(playerHits).map(({ sortScore, ...item }) => item),
    teams: sortGroup(teamHits).map(({ sortScore, ...item }) => item),
  };

  return {
    ...groups,
    total: groups.matches.length + groups.players.length + groups.teams.length,
  };
}

export const flatSearchResults = (results) => [
  ...results.matches,
  ...results.players,
  ...results.teams,
];
