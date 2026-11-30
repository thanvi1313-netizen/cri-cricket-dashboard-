import { BarChart3 } from 'lucide-react';
import { teamComparison } from '../data/matchData';
import Card, { CardHeader } from './Card';

export default function TeamComparison({ title = 'Team Comparison' }) {
  return (
    <Card className="card--comparison">
      <CardHeader icon={BarChart3} title={title}>
        <div className="legend">
          <span>
            <i className="legend-dot ind" /> IND
          </span>
          <span>
            <i className="legend-dot aus" /> AUS
          </span>
        </div>
      </CardHeader>

      <div className="comparison-list">
        {teamComparison.map((row) => {
          const total = row.indValue + row.ausValue;
          const share = total ? Math.round((row.indValue / total) * 100) : 50;

          return (
            <div className="comparison-row" key={row.label}>
              <span className="comparison-label">{row.label}</span>
              <span className="comparison-value">{row.ind}</span>
              <div
                className="comparison-track"
                role="img"
                aria-label={`${row.label}: IND ${row.ind}, AUS ${row.aus}`}
              >
                <span className="comparison-fill" style={{ width: `${share}%` }} />
              </div>
              <span className="comparison-value comparison-value--right">{row.aus}</span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
