import { Scale } from 'lucide-react';
import TeamComparison from '../components/TeamComparison';
import Card, { CardHeader } from '../components/Card';
import { comparisonMetrics } from '../data/matchData';

export default function Compare() {
  return (
    <div className="page-stack">
      <TeamComparison title="Team Comparison" />

      <Card>
        <CardHeader icon={Scale} title="All Metrics">
          <div className="legend">
            <span>
              <i className="legend-dot ind" /> IND
            </span>
            <span>
              <i className="legend-dot aus" /> AUS
            </span>
          </div>
        </CardHeader>

        <div className="compare-grid">
          {comparisonMetrics.map((metric) => (
            <div className="compare-row" key={metric.label}>
              <span className="compare-val compare-val--ind">{metric.ind}</span>
              <span className="compare-label">{metric.label}</span>
              <span className="compare-val compare-val--aus">{metric.aus}</span>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
