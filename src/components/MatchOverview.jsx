import { Trophy } from 'lucide-react';
import { TeamFlag } from './Flag';

export default function MatchOverview({ match }) {
  return (
    <section className="card match-overview">
      <div className="mo-title">
        <h2>
          {match.teamA.code} vs {match.teamB.code}
        </h2>
        <p>
          {match.format} • {match.matchNumber} • {match.venue}
        </p>
        <span className="sample-chip">Sample data</span>
      </div>

      <div className="mo-divider" />

      <div className="mo-team">
        <TeamFlag flag={match.teamA.flag} size={42} />
        <div className="mo-team-text">
          <span className="team-code">{match.teamA.code}</span>
          <span className="team-score">
            <strong>{match.teamA.score}</strong>
            <span>({match.teamA.overs})</span>
          </span>
        </div>
      </div>

      <div className="mo-divider" />

      <div className="mo-team">
        <TeamFlag flag={match.teamB.flag} size={42} />
        <div className="mo-team-text">
          <span className="team-code">{match.teamB.code}</span>
          <span className="team-score">
            <strong>{match.teamB.score}</strong>
            <span>({match.teamB.overs})</span>
          </span>
        </div>
      </div>

      <div className="mo-result">
        <Trophy size={19} strokeWidth={1.9} aria-hidden="true" />
        {match.result}
      </div>
    </section>
  );
}
