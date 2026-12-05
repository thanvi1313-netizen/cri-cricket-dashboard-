import { ArrowUpRight, CalendarDays, MapPin, Trophy } from 'lucide-react';
import { recentMatches } from '../data/matchData';
import Card from '../components/Card';

export default function Matches({ onNavigate, activeMatchId }) {
  return (
    <div className="page-stack">
      <div className="section-intro">
        <h2>Recent matches</h2>
        <p>Sample fixtures from the current international window. Every card opens its own analysis.</p>
      </div>

      <div className="matches-grid">
        {recentMatches.map((item) => (
          <Card
            key={item.id}
            className={`match-card${item.featured ? ' featured' : ''}${
              item.id === activeMatchId ? ' is-active' : ''
            }`}
          >
            <div className="match-card-head">
              <span className="match-format">{item.format}</span>
              <span className="result-chip">
                <Trophy size={14} aria-hidden="true" />
                {item.result}
              </span>
            </div>

            <div className="match-teams">
              <div className="match-team">
                <span className="team-badge">{item.teams[0]}</span>
                <strong>{item.score[0]}</strong>
              </div>
              <span className="match-vs">vs</span>
              <div className="match-team">
                <span className="team-badge">{item.teams[1]}</span>
                <strong>{item.score[1]}</strong>
              </div>
            </div>

            <div className="match-meta">
              <span>
                <CalendarDays size={14} aria-hidden="true" />
                {item.date}
              </span>
              <span>
                <MapPin size={14} aria-hidden="true" />
                {item.venue}
              </span>
            </div>

            <button
              type="button"
              className="ghost-btn"
              onClick={() => onNavigate('analysis', item.id)}
            >
              View analysis
              <ArrowUpRight size={15} aria-hidden="true" />
            </button>
          </Card>
        ))}
      </div>
    </div>
  );
}
