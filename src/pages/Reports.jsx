import { ArrowUpRight, FileText } from 'lucide-react';
import { reports } from '../data/matchData';
import Card from '../components/Card';

export default function Reports() {
  return (
    <div className="page-stack">
      <div className="section-intro">
        <h2>Saved reports</h2>
        <p>Generated match summaries, series reviews and player spotlights.</p>
      </div>

      <div className="reports-grid">
        {reports.map((report) => (
          <Card className="report-card" key={report.id}>
            <div className="report-top">
              <span className="report-icon">
                <FileText size={18} aria-hidden="true" />
              </span>
              <span className="report-tag">{report.tag}</span>
            </div>
            <h3>{report.title}</h3>
            <p>{report.summary}</p>
            <div className="report-foot">
              <span>{report.meta}</span>
              <span className="report-open">
                Open <ArrowUpRight size={13} aria-hidden="true" />
              </span>
            </div>
          </Card>
        ))}
      </div>
    </div>
  );
}
