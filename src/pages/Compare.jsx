import { Scale } from 'lucide-react';
import TeamComparison from '../components/TeamComparison';
import Card, { CardHeader } from '../components/Card';

export default function Compare({ match }) {
  return (
    <div className="page-stack">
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
    </div>
  );
}
