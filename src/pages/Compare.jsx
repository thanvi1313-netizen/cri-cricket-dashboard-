import { useState } from 'react';
import { Scale } from 'lucide-react';
import TeamComparison from '../components/TeamComparison';
import PlayerComparison from '../components/PlayerComparison';
import Card, { CardHeader } from '../components/Card';
import { matches } from '../data/matchData';

export default function Compare({ match, onNavigate }) {
  const [tab, setTab] = useState('team');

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
          <select value={match.id} onChange={(event) => onNavigate('compare', event.target.value)}>
            {matches.map((item) => (
              <option key={item.id} value={item.id}>
                {item.teamA.code} vs {item.teamB.code} · {item.format}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="tabs compare-tabs" role="tablist" aria-label="Comparison type">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'team'}
          className={`tab${tab === 'team' ? ' active' : ''}`}
          onClick={() => setTab('team')}
        >
          Team Comparison
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'player'}
          className={`tab${tab === 'player' ? ' active' : ''}`}
          onClick={() => setTab('player')}
        >
          Player Comparison
        </button>
      </div>

      {tab === 'team' ? (
        <>
          <TeamComparison match={match} title="Team Comparison" />

          <p className="sample-note">
            Sample data — comparison figures are fictional demo values for the selected match.
          </p>

          <Card>
            <CardHeader icon={Scale} title="All Metrics">
              <div className="legend">
                <span>
                  <i className="legend-dot legend-dot--a" /> {match.teamA.code}
                </span>
                <span>
                  <i className="legend-dot legend-dot--b" /> {match.teamB.code}
                </span>
              </div>
            </CardHeader>

            <div className="compare-grid">
              {match.comparisonMetrics.map((metric) => (
                <div className="compare-row" key={metric.label}>
                  <span className="compare-val compare-val--a">{metric.a}</span>
                  <span className="compare-label">{metric.label}</span>
                  <span className="compare-val compare-val--b">{metric.b}</span>
                </div>
              ))}
            </div>
          </Card>
        </>
      ) : (
        <PlayerComparison key={match.id} match={match} />
      )}
    </div>
  );
}
