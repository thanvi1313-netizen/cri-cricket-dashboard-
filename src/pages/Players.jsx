import { useEffect, useMemo, useState } from 'react';
import { ChevronRight, RotateCcw, Search, SearchX, Users } from 'lucide-react';
import TopPerformers from '../components/TopPerformers';
import PlayerModal from '../components/PlayerModal';
import Card, { CardHeader } from '../components/Card';
import { matches } from '../data/matchData';
import { formatEcon, formatSr, roleLabel } from '../data/playerStats';

const SORT_OPTIONS = [
  { id: 'runs', label: 'Runs (high to low)', read: (player) => player.runs, direction: -1 },
  { id: 'sr', label: 'Strike rate (high to low)', read: (player) => player.sr, direction: -1 },
  {
    id: 'wickets',
    label: 'Wickets (high to low)',
    read: (player) => (player.econ == null ? null : player.wickets),
    direction: -1,
  },
  {
    id: 'econ',
    label: 'Economy (low to high)',
    read: (player) => player.econ,
    direction: 1,
  },
];

const sortPlayers = (players, sortId) => {
  const option = SORT_OPTIONS.find((item) => item.id === sortId) ?? SORT_OPTIONS[0];

  return [...players].sort((a, b) => {
    const valueA = option.read(a);
    const valueB = option.read(b);
    // Missing stats always sort last instead of being treated as zero.
    if (valueA == null && valueB == null) return a.name.localeCompare(b.name);
    if (valueA == null) return 1;
    if (valueB == null) return -1;
    return option.direction === 1 ? valueA - valueB : valueB - valueA;
  });
};

export default function Players({ match, onNavigate, focusPlayer, onFocusConsumed }) {
  const [search, setSearch] = useState('');
  const [team, setTeam] = useState('all');
  const [role, setRole] = useState('all');
  const [sort, setSort] = useState('runs');
  const [selected, setSelected] = useState(null);

  const teams = [match.teamA, match.teamB];
  const roles = useMemo(
    () => [...new Set(match.playerStats.map((player) => player.role))],
    [match.playerStats],
  );

  // A new match brings different teams and players, so the filters start clean.
  useEffect(() => {
    setSearch('');
    setTeam('all');
    setRole('all');
    setSort('runs');
    setSelected(null);
  }, [match.id]);

  // A player chosen from global search opens their details modal in the matching fixture.
  // The request is consumed immediately so revisiting the page does not reopen the modal.
  useEffect(() => {
    if (!focusPlayer || focusPlayer.matchId !== match.id) return;
    const player = match.playerStats.find((item) => item.name === focusPlayer.playerName);
    if (player) setSelected(player);
    onFocusConsumed?.();
  }, [focusPlayer, match, onFocusConsumed]);

  const visiblePlayers = useMemo(() => {
    const term = search.trim().toLowerCase();

    const filtered = match.playerStats.filter((player) => {
      if (term && !player.name.toLowerCase().includes(term)) return false;
      if (team !== 'all' && player.team !== team) return false;
      if (role !== 'all' && player.role !== role) return false;
      return true;
    });

    return sortPlayers(filtered, sort);
  }, [match.playerStats, search, team, role, sort]);

  const resetFilters = () => {
    setSearch('');
    setTeam('all');
    setRole('all');
    setSort('runs');
  };

  return (
    <div className="page-stack">
      <div className="analysis-head">
        <div className="section-intro">
          <h2>
            {match.teamA.name} vs {match.teamB.name}
          </h2>
          <p>
            {match.format} · {match.matchNumber} · {match.venue} · {match.date}
          </p>
        </div>

        <label className="match-select">
          <span>Match</span>
          <select
            value={match.id}
            onChange={(event) => onNavigate('players', event.target.value)}
          >
            {matches.map((item) => (
              <option key={item.id} value={item.id}>
                {item.teamA.code} vs {item.teamB.code} · {item.format}
              </option>
            ))}
          </select>
        </label>
      </div>

      <TopPerformers match={match} />

      <Card className="table-card">
        <CardHeader icon={Users} title="Player Stats">
          <span className="sample-chip">Sample data</span>
        </CardHeader>

        <div className="player-toolbar">
          <label className="filter-field">
            <span>Search player</span>
            <div className="filter-search">
              <Search size={15} aria-hidden="true" />
              <input
                className="filter-input"
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Type a player name"
                autoComplete="off"
              />
            </div>
          </label>

          <label className="filter-field">
            <span>Team</span>
            <select
              className="filter-select"
              value={team}
              onChange={(event) => setTeam(event.target.value)}
            >
              <option value="all">All teams</option>
              {teams.map((item) => (
                <option key={item.code} value={item.code}>
                  {item.code} — {item.name}
                </option>
              ))}
            </select>
          </label>

          <label className="filter-field">
            <span>Role</span>
            <select
              className="filter-select"
              value={role}
              onChange={(event) => setRole(event.target.value)}
            >
              <option value="all">All roles</option>
              {roles.map((item) => (
                <option key={item} value={item}>
                  {roleLabel(item)}
                </option>
              ))}
            </select>
          </label>

          <label className="filter-field">
            <span>Sort by</span>
            <select
              className="filter-select"
              value={sort}
              onChange={(event) => setSort(event.target.value)}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>

          <button type="button" className="reset-btn" onClick={resetFilters}>
            <RotateCcw size={14} aria-hidden="true" />
            Reset filters
          </button>
        </div>

        <div className="player-count" aria-live="polite">
          <span>
            <strong>{visiblePlayers.length}</strong> of {match.playerStats.length} players match the
            current filters
          </span>
        </div>

        <div className="table-wrap">
          <table className="stats-table">
            <thead>
              <tr>
                <th>Player</th>
                <th>Runs</th>
                <th>Balls</th>
                <th>Strike rate</th>
                <th>Wickets</th>
                <th>Economy</th>
              </tr>
            </thead>
            <tbody>
              {visiblePlayers.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <div className="table-empty">
                      <SearchX size={22} aria-hidden="true" />
                      <p>No players match these filters.</p>
                      <span>Try another name, team or role — or reset the filters.</span>
                      <button type="button" className="reset-btn" onClick={resetFilters}>
                        <RotateCcw size={14} aria-hidden="true" />
                        Reset filters
                      </button>
                    </div>
                  </td>
                </tr>
              ) : (
                visiblePlayers.map((player) => (
                  <tr
                    key={`${player.name}-${player.team}`}
                    className="player-row"
                    tabIndex={0}
                    aria-label={`View match statistics for ${player.name}`}
                    onClick={() => setSelected(player)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        setSelected(player);
                      }
                    }}
                  >
                    <td>
                      <button
                        type="button"
                        className="player-name-btn"
                        onClick={(event) => {
                          event.stopPropagation();
                          setSelected(player);
                        }}
                      >
                        {player.name}
                        <ChevronRight className="row-chevron" size={14} aria-hidden="true" />
                      </button>
                      <span className="cell-team">{player.team}</span>
                      <span className="cell-role"> · {roleLabel(player.role)}</span>
                    </td>
                    <td className="num">{player.runs}</td>
                    <td className="num">{player.balls}</td>
                    <td className="num">{formatSr(player.sr)}</td>
                    <td className="num">{player.econ == null ? '—' : player.wickets}</td>
                    <td className="num">{formatEcon(player.econ)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {selected && (
        <PlayerModal player={selected} match={match} onClose={() => setSelected(null)} />
      )}
    </div>
  );
}
