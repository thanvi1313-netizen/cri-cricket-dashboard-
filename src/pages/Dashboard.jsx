import MatchOverview from '../components/MatchOverview';
import MatchHighlights from '../components/MatchHighlights';
import MatchSummary from '../components/MatchSummary';
import WinProbability from '../components/WinProbability';
import TopPerformers from '../components/TopPerformers';
import TeamComparison from '../components/TeamComparison';
import AiAnalysis from '../components/AiAnalysis';

export default function Dashboard() {
  return (
    <div className="dashboard">
      <MatchOverview />

      <div className="dash-row">
        <MatchHighlights />
        <div className="dash-stack">
          <MatchSummary />
          <WinProbability />
        </div>
      </div>

      <div className="dash-row">
        <TopPerformers />
        <TeamComparison />
      </div>

      <AiAnalysis />
    </div>
  );
}
