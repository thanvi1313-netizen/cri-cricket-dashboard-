import MatchOverview from '../components/MatchOverview';
import MatchHighlights from '../components/MatchHighlights';
import MatchSummary from '../components/MatchSummary';
import WinProbability from '../components/WinProbability';
import TopPerformers from '../components/TopPerformers';
import TeamComparison from '../components/TeamComparison';
import AiAnalysis from '../components/AiAnalysis';

export default function Dashboard({ match }) {
  return (
    <div className="dashboard">
      <MatchOverview match={match} />

      <div className="dash-row">
        <MatchHighlights />
        <div className="dash-stack">
          <MatchSummary match={match} />
          <WinProbability match={match} />
        </div>
      </div>

      <div className="dash-row">
        <TopPerformers match={match} />
        <TeamComparison match={match} />
      </div>

      <AiAnalysis match={match} />
    </div>
  );
}
