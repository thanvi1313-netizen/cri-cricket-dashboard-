import { useState } from 'react';
import { Scale } from 'lucide-react';
import Card, { CardHeader } from './Card';
import { formatEcon, formatSr, playerInitials, roleLabel } from '../data/playerStats';

// `better` drives the highlight rule: runs, strike rate and wickets are better when higher,
// economy is better when lower, and balls faced is context only.
const METRICS = [
  { key: 'runs', label: 'Runs', better: 'high', read: (player) => player.runs },
  { key: 'balls', label: 'Balls faced', better: null, read: (player) => player.balls },
  { key: 'sr', label: 'Strike rate', better: 'high', read: (player) => player.sr, format: formatSr },
  {
    key: 'wickets',
    label: 'Wickets',
    better: 'high',
    read: (player) => player.wickets,
    available: (player) => player.econ != null,
  },
  {
    key: 'econ',
    label: 'Bowling economy',
    better: 'low',
    read: (player) => player.econ,
    format: formatEcon,
    available: (player) => player.econ != null,
  },
];

const readValue = (metric, player) => {
  if (metric.available && !metric.available(player)) return null;
  const value = metric.read(player);
  return value == null ? null : value;
};

// Bar length uses strength, so a lower economy produces a longer bar.
const strength = (metric, value) => {
  if (value == null || value <= 0) return 0;
  return metric.better === 'low' ? 1 / value : value;
};

const betterSide = (metric, a, b) => {
  if (!metric.better || a == null || b == null || a === b) return null;
  const aIsBetter = metric.better === 'low' ? a < b : a > b;
  return aIsBetter ? 'a' : 'b';
};

const initialPair = (match) => {
  const first = match.playerStats[0];
  const otherTeam = match.playerStats.find((player) => player.team !== first.team);
  return { a: first.name, b: (otherTeam ?? match.playerStats[1] ?? first).name };
};

function PlayerCard({ player, side }) {
  return (
    <div className={`pcompare-player pcompare-player--${side}`}>
      <span className="pcompare-avatar" aria-hidden="true">
        {playerInitials(player.name)}
      </span>
      <div className="pcompare-info">
        <span className="pcompare-name">{player.name}</span>
        <span className="pcompare-sub">
          {player.team} · {roleLabel(player.role)}
        </span>
      </div>
    </div>
  );
}

export default function PlayerComparison({ match }) {
  const initial = initialPair(match);
  const [playerA, setPlayerA] = useState(initial.a);
  const [playerB, setPlayerB] = useState(initial.b);

  const a = match.playerStats.find((player) => player.name === playerA) ?? match.playerStats[0];
  const b = match.playerStats.find((player) => player.name === playerB) ?? match.playerStats[1] ?? a;

  return (
    <Card>
      <CardHeader icon={Scale} title="Player Comparison">
        <span className="sample-chip">Sample data</span>
      </CardHeader>

      <div className="pcompare-pickers">
        <label className="filter-field">
          <span>Player A</span>
          <select
            className="filter-select"
            value={a.name}
            onChange={(event) => setPlayerA(event.target.value)}
          >
            {match.playerStats
              .filter((player) => player.name !== b.name)
              .map((player) => (
                <option key={player.name} value={player.name}>
                  {player.name} ({player.team})
                </option>
              ))}
          </select>
        </label>

        <span className="pcompare-vs" aria-hidden="true">
          vs
        </span>

        <label className="filter-field">
          <span>Player B</span>
          <select
            className="filter-select"
            value={b.name}
            onChange={(event) => setPlayerB(event.target.value)}
          >
            {match.playerStats
              .filter((player) => player.name !== a.name)
              .map((player) => (
                <option key={player.name} value={player.name}>
                  {player.name} ({player.team})
                </option>
              ))}
          </select>
        </label>
      </div>

      <div className="pcompare-players">
        <PlayerCard player={a} side="a" />
        <PlayerCard player={b} side="b" />
      </div>

      <div className="pcompare-metrics">
        {METRICS.map((metric) => {
          const valueA = readValue(metric, a);
          const valueB = readValue(metric, b);
          const format = metric.format ?? String;
          const textA = valueA == null ? '—' : format(valueA);
          const textB = valueB == null ? '—' : format(valueB);
          const strengthA = strength(metric, valueA);
          const strengthB = strength(metric, valueB);
          const total = strengthA + strengthB;
          const shareA = total ? Math.round((strengthA / total) * 100) : 0;
          const shareB = total ? 100 - shareA : 0;
          const better = betterSide(metric, valueA, valueB);

          return (
            <div className="pcompare-row" key={metric.key}>
              <span
                className={`pcompare-val${better === 'a' ? ' is-better' : ''}${
                  valueA == null ? ' is-missing' : ''
                }`}
              >
                {textA}
              </span>

              <div className="pcompare-metric">
                <span className="pcompare-label">{metric.label}</span>
                <div
                  className="pcompare-track"
                  role="img"
                  aria-label={`${metric.label}: ${a.name} ${textA}, ${b.name} ${textB}`}
                >
                  <span className="pcompare-fill pcompare-fill--a" style={{ width: `${shareA}%` }} />
                  <span className="pcompare-fill pcompare-fill--b" style={{ width: `${shareB}%` }} />
                </div>
              </div>

              <span
                className={`pcompare-val pcompare-val--b${better === 'b' ? ' is-better' : ''}${
                  valueB == null ? ' is-missing' : ''
                }`}
              >
                {textB}
              </span>
            </div>
          );
        })}
      </div>

      <p className="sample-note pcompare-note">
        Higher is better for runs, strike rate and wickets; a lower bowling economy is better. Bars
        are scaled per metric, balls faced is context only, and “—” means the stat is unavailable
        rather than zero.
      </p>
    </Card>
  );
}
