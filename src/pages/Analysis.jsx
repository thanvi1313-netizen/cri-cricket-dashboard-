import { TrendingUp } from 'lucide-react';
import WinProbability from '../components/WinProbability';
import MatchSummary from '../components/MatchSummary';
import AiAnalysis from '../components/AiAnalysis';
import Card, { CardHeader } from '../components/Card';
import { aiAnalysis } from '../data/matchData';

export default function Analysis() {
  return (
    <div className="page-stack">
      <WinProbability className="full-card" />

      <div className="two-col">
        <MatchSummary />
        <Card>
          <CardHeader icon={TrendingUp} title="Key Insights" />
          <ul className="insight-list">
            {aiAnalysis.details.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </Card>
      </div>

      <AiAnalysis />
    </div>
  );
}
