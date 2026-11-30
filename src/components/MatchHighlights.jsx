import { useState } from 'react';
import { Maximize2, Play, Settings, Volume2 } from 'lucide-react';
import { highlightClips, highlightFilters } from '../data/matchData';
import Card, { CardHeader } from './Card';

export default function MatchHighlights() {
  const [filter, setFilter] = useState('All');
  const clip = highlightClips[filter];

  return (
    <Card className="card--highlights">
      <CardHeader icon={Play} badge title="Match Highlights" />

      <div className="tabs" role="tablist" aria-label="Highlight filters">
        {highlightFilters.map((item) => (
          <button
            key={item}
            type="button"
            role="tab"
            aria-selected={filter === item}
            className={`tab${filter === item ? ' active' : ''}`}
            onClick={() => setFilter(item)}
          >
            {item}
          </button>
        ))}
      </div>

      <div className="video">
        <img
          src={`${import.meta.env.BASE_URL}images/highlights-hero.jpg`}
          alt="Cricket batter celebrating a century in front of a stadium crowd"
        />
        <div className="video-shade" aria-hidden="true" />

        <button type="button" className="fullscreen-btn" aria-label="Full screen">
          <Maximize2 size={18} />
        </button>

        <button type="button" className="play-btn" aria-label="Play highlight">
          <Play size={27} fill="#141b18" strokeWidth={1.5} />
        </button>

        <div className="video-controls">
          <div className="video-progress" aria-hidden="true">
            <span style={{ width: `${clip.progress}%` }} />
          </div>
          <div className="video-controls-row">
            <button type="button" className="ctrl-btn" aria-label="Play">
              <Play size={15} fill="#ffffff" strokeWidth={1} />
            </button>
            <span className="video-time">
              {clip.time} / {clip.duration}
            </span>
            <span className="ctrl-spacer" />
            <button type="button" className="ctrl-btn" aria-label="Volume">
              <Volume2 size={17} />
            </button>
            <button type="button" className="ctrl-btn" aria-label="Player settings">
              <Settings size={17} />
            </button>
          </div>
        </div>
      </div>

      <div className="clip-line">
        <span className="clip-dot" aria-hidden="true" />
        <span className="clip-title">{clip.title}</span>
        <span className="clip-count">{clip.count} clips</span>
      </div>
    </Card>
  );
}
