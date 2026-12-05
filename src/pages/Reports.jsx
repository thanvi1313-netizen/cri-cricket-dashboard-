import { useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Download,
  Eye,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  History,
  ListChecks,
  Loader2,
  Printer,
  Save,
  Sparkles,
  Trash2,
  Users,
} from 'lucide-react';
import Card, { CardHeader } from '../components/Card';
import ReportPreview from '../components/ReportPreview';
import { matches } from '../data/matchData';
import { buildReport, REPORT_TYPES, reportFilename, reportToCsv } from '../data/reports';
import { downloadFile } from '../lib/downloadFile';
import { downloadReportPdf } from '../lib/reportPdf';
import { deleteReport, loadSavedReports, saveReport } from '../lib/reportStorage';

const TYPE_ICONS = {
  complete: FileText,
  player: Users,
  team: BarChart3,
  'batting-bowling': ListChecks,
};

const formatSavedAt = (iso) => {
  try {
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return 'earlier';
  }
};

const printReport = () => {
  document.body.classList.add('print-report');
  const cleanup = () => document.body.classList.remove('print-report');

  window.addEventListener('afterprint', cleanup, { once: true });
  window.print();
  // afterprint is not reliable in every browser; this fallback only clears the print class.
  window.setTimeout(cleanup, 5000);
};

export default function Reports({ match, onNavigate, onNotify }) {
  const [type, setType] = useState('complete');
  const [generation, setGeneration] = useState(0);
  const [saved, setSaved] = useState(() => loadSavedReports());
  const [viewing, setViewing] = useState(null);
  const [notice, setNotice] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);
  const previewRef = useRef(null);

  const generated = useMemo(
    () => buildReport(match, type),
    // `generation` deliberately forces a fresh timestamp when Generate report is pressed.
    [match, type, generation],
  );
  const activeReport = viewing ?? generated;

  const scrollToPreview = () => {
    window.setTimeout(() => {
      previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const handleMatchChange = (event) => {
    setViewing(null);
    setNotice('');
    onNavigate('reports', event.target.value);
  };

  const selectType = (nextType) => {
    setType(nextType);
    setViewing(null);
    setNotice('');
  };

  const generateNow = () => {
    setViewing(null);
    setGeneration((value) => value + 1);
    setNotice(`Report generated for ${match.teamA.code} vs ${match.teamB.code}.`);
    onNotify?.({
      kind: 'report',
      title: 'Report generated',
      description: `${REPORT_TYPES.find((item) => item.id === type)?.label ?? 'Report'} for ${
        match.teamA.code
      } vs ${match.teamB.code} is ready in the preview.`,
    });
    scrollToPreview();
  };

  const handlePdf = async () => {
    setPdfBusy(true);
    setNotice('');
    try {
      const filename = reportFilename(activeReport, 'pdf');
      await downloadReportPdf(activeReport);
      setNotice(`PDF downloaded as ${filename}.`);
      onNotify?.({
        kind: 'pdf',
        title: 'PDF downloaded',
        description: `${filename} · ${activeReport.title}`,
      });
    } catch {
      setNotice('The PDF could not be generated in this browser. Please try again.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleCsv = () => {
    try {
      const filename = reportFilename(activeReport, 'csv');
      downloadFile(filename, reportToCsv(activeReport), 'text/csv;charset=utf-8');
      setNotice(`CSV exported as ${filename}.`);
      onNotify?.({
        kind: 'csv',
        title: 'CSV exported',
        description: `${filename} · ${activeReport.title}`,
      });
    } catch {
      setNotice('The CSV could not be exported in this browser. Please try again.');
    }
  };

  const handleSave = () => {
    const next = saveReport(activeReport);
    if (!next) {
      setNotice('Could not save this report — browser storage is unavailable.');
      return;
    }
    setSaved(next);
    setNotice('Report saved in this browser. It stays available after a refresh.');
    onNotify?.({
      kind: 'save',
      title: 'Report saved',
      description: `“${activeReport.title}” is stored in this browser and stays available after a refresh.`,
    });
  };

  const openSaved = (entry) => {
    if (entry.matchId !== match.id) onNavigate('reports', entry.matchId);
    setType(entry.type);
    setViewing(entry);
    setNotice(`Opened the saved report from ${formatSavedAt(entry.savedAt)}.`);
    scrollToPreview();
  };

  const removeSaved = (entry) => {
    if (!window.confirm(`Delete the saved “${entry.title}” report? This only affects this browser.`)) {
      return;
    }

    const next = deleteReport(entry.reportId);
    if (!next) {
      setNotice('Could not delete this report — browser storage is unavailable.');
      return;
    }

    setSaved(next);
    if (viewing?.reportId === entry.reportId) setViewing(null);
    setNotice('Saved report deleted.');
  };

  return (
    <div className="page-stack">
      <div className="analysis-head report-screen-only">
        <div className="section-intro">
          <h2>Match reports</h2>
          <p>
            Build a branded report from the active match, then preview it, print it, download it or
            keep a copy in this browser.
          </p>
        </div>
      </div>

      <Card className="report-builder report-screen-only">
        <CardHeader icon={FilePlus2} title="Generate report">
          <span className="sample-chip">Sample data</span>
        </CardHeader>

        <div className="report-builder-top">
          <label className="filter-field report-match-field">
            <span>Match</span>
            <select
              className="filter-select"
              value={match.id}
              onChange={handleMatchChange}
              aria-label="Match for the report"
            >
              {matches.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.teamA.name} vs {item.teamB.name} · {item.format}
                </option>
              ))}
            </select>
          </label>

          <div className="report-context">
            <span className="report-context-score">
              {match.teamA.name} <strong>{match.teamA.score}</strong>
              <em>({match.teamA.overs})</em>
            </span>
            <span className="report-context-vs">vs</span>
            <span className="report-context-score">
              {match.teamB.name} <strong>{match.teamB.score}</strong>
              <em>({match.teamB.overs})</em>
            </span>
            <span className="result-chip">{match.result}</span>
            <span className="report-context-meta">
              {match.format} · {match.matchNumber} · {match.venue} · {match.date}
            </span>
          </div>
        </div>

        <div className="report-types" role="radiogroup" aria-label="Report type">
          {REPORT_TYPES.map((reportType) => {
            const Icon = TYPE_ICONS[reportType.id] ?? FileText;
            const selected = type === reportType.id;

            return (
              <button
                key={reportType.id}
                type="button"
                role="radio"
                aria-checked={selected}
                className={`report-type${selected ? ' selected' : ''}`}
                onClick={() => selectType(reportType.id)}
              >
                <span className="report-type-top">
                  <span className="report-type-icon">
                    <Icon size={17} aria-hidden="true" />
                  </span>
                  <span className="report-type-tag">{reportType.tag}</span>
                </span>
                <strong>{reportType.label}</strong>
                <span className="report-type-blurb">{reportType.blurb}</span>
              </button>
            );
          })}
        </div>

        <div className="report-generate-row">
          <p className="report-generate-hint">
            The preview updates as you change the match or report type. All four sample fixtures
            are supported.
          </p>
          <button type="button" className="report-generate-btn" onClick={generateNow}>
            <Sparkles size={15} aria-hidden="true" />
            Generate report
          </button>
        </div>
      </Card>

      <div ref={previewRef} className="report-preview-anchor">
        <Card className="report-preview-card">
          <div className="report-preview-head report-screen-only">
            <FileText className="head-icon" size={20} aria-hidden="true" />
            <h3>Report preview</h3>
            {viewing && <span className="saved-copy-chip">Saved copy</span>}

            <div className="report-actions">
              <button
                type="button"
                className="report-action report-action--primary"
                onClick={handlePdf}
                disabled={pdfBusy}
              >
                {pdfBusy ? (
                  <Loader2 size={14} className="spin" aria-hidden="true" />
                ) : (
                  <Download size={14} aria-hidden="true" />
                )}
                {pdfBusy ? 'Preparing…' : 'Download PDF'}
              </button>
              <button type="button" className="report-action" onClick={handleCsv}>
                <FileSpreadsheet size={14} aria-hidden="true" />
                Export CSV
              </button>
              <button type="button" className="report-action" onClick={printReport}>
                <Printer size={14} aria-hidden="true" />
                Print
              </button>
              <button type="button" className="report-action" onClick={handleSave}>
                <Save size={14} aria-hidden="true" />
                Save report
              </button>
            </div>
          </div>

          {notice && (
            <p className="report-notice report-screen-only" role="status">
              {notice}
            </p>
          )}

          <div className="report-stage">
            <ReportPreview report={activeReport} />
          </div>
        </Card>
      </div>

      <Card className="saved-reports report-screen-only">
        <CardHeader icon={History} title="Saved reports">
          <span className="saved-count">
            {saved.length} {saved.length === 1 ? 'report' : 'reports'}
          </span>
        </CardHeader>

        {saved.length === 0 ? (
          <div className="saved-empty">
            <History size={22} aria-hidden="true" />
            <p>No saved reports yet.</p>
            <span>
              Generate a report and choose “Save report” to keep it here. Saved copies stay
              available after a refresh because they are stored in this browser.
            </span>
          </div>
        ) : (
          <div className="saved-reports-grid">
            {saved.map((entry) => (
              <article className="saved-report" key={entry.reportId}>
                <div className="saved-report-top">
                  <span className="report-tag">{entry.typeTag}</span>
                  <span className="saved-report-when">{formatSavedAt(entry.savedAt)}</span>
                </div>
                <h3>{entry.title}</h3>
                <p className="saved-report-meta">
                  {entry.matchLabel} · {entry.subtitle}
                </p>
                <div className="saved-actions">
                  <button type="button" className="report-action" onClick={() => openSaved(entry)}>
                    <Eye size={14} aria-hidden="true" />
                    Open
                  </button>
                  <button
                    type="button"
                    className="report-action report-action--danger"
                    onClick={() => removeSaved(entry)}
                    aria-label={`Delete the saved report ${entry.title}`}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                    Delete
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
