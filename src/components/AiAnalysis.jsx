import { useState } from 'react';
import { Check, ChevronDown, Sparkles } from 'lucide-react';
import { aiAnalysis } from '../data/matchData';
import Card, { CardHeader } from './Card';

export default function AiAnalysis() {
  const [expanded, setExpanded] = useState(false);

  return (
    <Card className="card--ai">
      <CardHeader icon={Sparkles} title="AI Match Analysis" />

      <div className="ai-panel">
        <span className="ai-icon" aria-hidden="true">
          <Sparkles size={21} strokeWidth={1.9} />
        </span>
        <p className="ai-copy">{aiAnalysis.headline}</p>
        <button
          type="button"
          className="ai-btn"
          onClick={() => setExpanded((value) => !value)}
          aria-expanded={expanded}
        >
          <Sparkles size={16} strokeWidth={2} aria-hidden="true" />
          {expanded ? 'Hide Analysis' : 'Ask a Question'}
          <ChevronDown
            size={15}
            className={`ai-btn-chevron${expanded ? ' open' : ''}`}
            aria-hidden="true"
          />
        </button>
      </div>

      {expanded && (
        <div className="ai-details">
          <p className="ai-details-title">Why the result went India's way</p>
          <ul>
            {aiAnalysis.details.map((item) => (
              <li key={item}>
                <span className="ai-check" aria-hidden="true">
                  <Check size={12} strokeWidth={3} />
                </span>
                {item}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}
