import { Users } from 'lucide-react';
import TopPerformers from '../components/TopPerformers';
import Card, { CardHeader } from '../components/Card';

export default function Players({ match }) {
  return (
    <div className="page-stack">
      <TopPerformers match={match} />

      <Card className="table-card">
        <CardHeader icon={Users} title="Player Stats">
          <span className="sample-chip">Sample data</span>
        </CardHeader>
        <div className="table-wrap">
          <table className="stats-table">
            <thead>
              <tr>
                <th>Player</th>
                <th>Runs</th>
                <th>Balls</th>
                <th>Strike rate</th>
                <th>Wickets</th>
                <th>Economy</th>
              </tr>
            </thead>
            <tbody>
              {match.playerStats.map((player) => (
                <tr key={`${player.name}-${player.team}`}>
                  <td>
                    {player.name}
                    <span className="cell-team">{player.team}</span>
                    <span className="cell-role"> · {player.role}</span>
                  </td>
                  <td className="num">{player.runs}</td>
                  <td className="num">{player.balls}</td>
                  <td className="num">{player.sr}</td>
                  <td className="num">{player.wickets}</td>
                  <td className="num">{player.econ}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
