import { BarChart3 } from 'lucide-react';
import Card, { CardHeader } from './Card';

export default function TeamComparison({ match, title = 'Team Comparison' }) {
  const { teamA, teamB } = match;

  return (
    <Card className="card--comparison">
      <CardHeader icon={BarChart3} title={title}>
        <div className="legend">
          <span>
            <i className="legend-dot legend-dot--a" /> {teamA.code}
          </span>
          <span>
            <i className="legend-dot legend-dot--b" /> {teamB.code}
          </span>
        </div>
      </CardHeader>

      <div className="comparison-list">
        {match.teamComparison.map((row) => {
          const total = row.aValue + row.bValue;
          const share = total ? Math.round((row.aValue / total) * 100) : 50;

          return (
            <div className="comparison-row" key={row.label}>
              <span className="comparison-label">{row.label}</span>
              <span className="comparison-value">{row.a}</span>
              <div
                className="comparison-track"
                role="img"
                aria-label={`${row.label}: ${teamA.code} ${row.a}, ${teamB.code} ${row.b}`}
              >
                <span className="comparison-fill" style={{ width: `${share}%` }} />
              </div>
              <span className="comparison-value comparison-value--right">{row.b}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
