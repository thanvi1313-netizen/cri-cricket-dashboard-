import { FileText, Target, Trophy, Zap } from 'lucide-react';
import { matchSummary } from '../data/matchData';
import Card, { CardHeader } from './Card';

const icons = {
  trophy: Trophy,
  target: Target,
  zap: Zap,
};

export default function MatchSummary() {
  return (
    <Card className="card--summary">
      <CardHeader icon={FileText} title="Match Summary" />
      <div className="summary-list">
        {matchSummary.map((row) => {
          const Icon = icons[row.icon] ?? Trophy;
          return (
            <div className="summary-row" key={row.id}>
              <Icon className="summary-icon" size={19} strokeWidth={1.8} aria-hidden="true" />
              <span className="summary-label">{row.label}</span>
              <span className="summary-value">
                {row.name} <span>— {row.detail}</span>
              </span>
            </div>
          );
        })}
      </div>
    </Card>
  );
}
