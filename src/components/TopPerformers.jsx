import { Trophy } from 'lucide-react';
import { topPerformers } from '../data/matchData';
import Card, { CardHeader } from './Card';

export default function TopPerformers() {
  return (
    <Card className="card--performers">
      <CardHeader icon={Trophy} title="Top Performers" />
      <div className="performers-grid">
        {topPerformers.map((player, index) => (
          <div className={`performer${index === 0 ? ' active' : ''}`} key={player.id}>
            <img className="performer-avatar" src={player.image} alt={player.name} />
            <div className="performer-info">
              <span className="performer-name">{player.name}</span>
              <span className="performer-main">
                {player.primary}
                <span>{player.secondary}</span>
              </span>
              <span className="performer-sub">{player.detail}</span>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
