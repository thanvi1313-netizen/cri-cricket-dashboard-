import { BookOpen, ChevronDown, LifeBuoy, MessageSquare } from 'lucide-react';
import Card, { CardHeader } from '../components/Card';
import { faqs } from '../data/matchData';

export default function Help() {
  return (
    <div className="page-stack">
      <Card>
        <CardHeader icon={LifeBuoy} title="Frequently asked questions" />
        <div className="faq-list">
          {faqs.map((faq) => (
            <details className="faq" key={faq.q}>
              <summary>
                {faq.q}
                <ChevronDown size={16} aria-hidden="true" />
              </summary>
              <p>{faq.a}</p>
            </details>
          ))}
        </div>
      </Card>

      <div className="help-contact">
        <Card className="help-card">
          <span className="help-card-icon">
            <MessageSquare size={19} aria-hidden="true" />
          </span>
          <h3>Talk to the team</h3>
          <p>Questions about your workspace or data sources? We usually reply within a day.</p>
          <span className="help-link">support@criciq.app</span>
        </Card>

        <Card className="help-card">
          <span className="help-card-icon">
            <BookOpen size={19} aria-hidden="true" />
          </span>
          <h3>Getting started</h3>
          <p>Learn how win probability, match phases and player comparisons are calculated.</p>
          <span className="help-link">Read the analysis guide</span>
        </Card>
      </div>
    </div>
  );
}
