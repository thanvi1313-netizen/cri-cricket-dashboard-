import { useEffect, useState } from 'react';
import { Check, ChevronDown, Send, Sparkles } from 'lucide-react';
import { answerQuestion } from '../data/askMatch';
import Card, { CardHeader } from './Card';

export default function AiAnalysis({ match }) {
  const [expanded, setExpanded] = useState(false);
  const [question, setQuestion] = useState('');
  const [exchange, setExchange] = useState(null);

  // Switching fixture should not carry an answer from the previous match.
  useEffect(() => {
    setQuestion('');
    setExchange(null);
  }, [match.id]);

  const ask = (value) => {
    const text = value ?? question;
    if (!text.trim()) return;
    setQuestion(text);
    setExchange({ question: text, answer: answerQuestion(match, text) });
  };

  return (
    <Card className="card--ai">
      <CardHeader icon={Sparkles} title="AI Match Analysis">
        <span className="sample-chip">Sample data</span>
      </CardHeader>

      <div className="ai-panel">
        <span className="ai-icon" aria-hidden="true">
          <Sparkles size={21} strokeWidth={1.9} />
        </span>
        <p className="ai-copy">{match.aiAnalysis.headline}</p>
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
          <p className="ai-details-title">{match.aiAnalysis.whyTitle}</p>
          <ul>
            {match.aiAnalysis.details.map((item) => (
              <li key={item}>
                <span className="ai-check" aria-hidden="true">
                  <Check size={12} strokeWidth={3} />
                </span>
                {item}
              </li>
            ))}
          </ul>

          <div className="ai-ask">
            <p className="ai-details-title">
              Ask about {match.teamA.code} vs {match.teamB.code}
            </p>
            <form
              className="ai-ask-form"
              onSubmit={(event) => {
                event.preventDefault();
                ask();
              }}
            >
              <label className="sr-only" htmlFor="ai-question">
                Ask a question about this match
              </label>
              <input
                id="ai-question"
                type="text"
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                placeholder={`e.g. Why did ${match.teamA.code} win?`}
                autoComplete="off"
              />
              <button type="submit" className="ai-ask-btn" disabled={!question.trim()}>
                <Send size={14} strokeWidth={2} aria-hidden="true" />
                Ask
              </button>
            </form>

            <div className="ai-chips">
              {match.questionPrompts.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  className="ai-chip"
                  onClick={() => ask(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>

            {exchange && (
              <div className="ai-answer" role="status">
                <span className="ai-answer-tag">Demo analysis · sample data</span>
                <p className="ai-answer-question">“{exchange.question}”</p>
                <p className="ai-answer-text">{exchange.answer}</p>
              </div>
            )}

            <p className="ai-demo-note">
              Answers come from a rule-based helper that reads this match’s bundled sample data. No
              AI model, live scores or cricket API is connected.
            </p>
          </div>
        </div>
      )}
    </Card>
  );
}
