import { TrendingUp, Trophy } from 'lucide-react';
import WinProbability from '../components/WinProbability';
import MatchSummary from '../components/MatchSummary';
import AiAnalysis from '../components/AiAnalysis';
import Card, { CardHeader } from '../components/Card';
import { matches } from '../data/matchData';

export default function Analysis({ match, onNavigate }) {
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
            onChange={(event) => onNavigate('analysis', event.target.value)}
          >
            {matches.map((item) => (
              <option key={item.id} value={item.id}>
                {item.teamA.code} vs {item.teamB.code} · {item.format}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="scorebar">
        <span className="scorebar-team">
          <span className="team-badge">{match.teamA.code}</span>
          <strong>{match.teamA.score}</strong>
          <span className="scorebar-overs">({match.teamA.overs})</span>
        </span>
        <span className="scorebar-result">
          <Trophy size={14} aria-hidden="true" />
          {match.result}
        </span>
        <span className="scorebar-team scorebar-team--right">
          <span className="team-badge">{match.teamB.code}</span>
          <strong>{match.teamB.score}</strong>
          <span className="scorebar-overs">({match.teamB.overs})</span>
        </span>
      </div>

      <p className="sample-note">
        Sample data — every score, win probability and insight here is fictional demo content, not
        live cricket data.
      </p>

      <WinProbability match={match} className="full-card" />

      <div className="two-col">
        <MatchSummary match={match} />
        <Card>
          <CardHeader icon={TrendingUp} title="Key Insights" />
          <ul className="insight-list">
            {match.keyInsights.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Card>
      </div>

      <AiAnalysis match={match} />
    </div>
  );
}
