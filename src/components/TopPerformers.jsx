import { Trophy } from 'lucide-react';
import Card, { CardHeader } from './Card';

const initials = (name) =>
  name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase();

export default function TopPerformers({ match }) {
  return (
    <Card className="card--performers">
      <CardHeader icon={Trophy} title="Top Performers" />
      <div className="performers-grid">
        {match.topPerformers.map((player, index) => (
          <div className={`performer${index === 0 ? ' active' : ''}`} key={player.id}>
            {player.image ? (
              <img className="performer-avatar" src={player.image} alt={player.name} />
            ) : (
              <span className="performer-avatar performer-avatar--initials" aria-hidden="true">
                {initials(player.name)}
              </span>
            )}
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
