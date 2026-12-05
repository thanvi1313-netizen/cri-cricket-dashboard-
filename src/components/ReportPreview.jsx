// Printable, on-screen preview of a generated report. The same structured sections feed the
// page, the PDF and the CSV so all three always carry identical content.

function sectionTable(section) {
  return (
    <div className="report-table-wrap">
      <table className="report-table">
        <thead>
          <tr>
            {section.columns.map((column) => (
              <th key={column.key} className={column.numeric ? 'num' : undefined} scope="col">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {section.rows.map((row, rowIndex) => (
            <tr key={`${row[section.columns[0].key]}-${rowIndex}`}>
              {section.columns.map((column) => (
                <td key={column.key} className={column.numeric ? 'num' : undefined}>
                  {row[column.key] ?? '—'}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ReportSection({ section }) {
  return (
    <section className="report-section">
      <h4>{section.title}</h4>

      {section.kind === 'facts' && (
        <dl className="report-facts">
          {section.rows.map((row) => (
            <div className="report-fact" key={row.label}>
              <dt>{row.label}</dt>
              <dd>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}

      {(section.kind === 'table' || section.kind === 'scorecard') && sectionTable(section)}

      {section.kind === 'metrics' && (
        <div className="report-table-wrap">
          <table className="report-table report-table--metrics">
            <thead>
              <tr>
                <th scope="col">Metric</th>
                <th className="num" scope="col">
                  {section.aLabel}
                </th>
                <th className="num" scope="col">
                  {section.bLabel}
                </th>
              </tr>
            </thead>
            <tbody>
              {section.rows.map((row) => (
                <tr key={row.label}>
                  <td>{row.label}</td>
                  <td className="num">{row.a}</td>
                  <td className="num">{row.b}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {section.kind === 'bullets' && (
        <ul className="report-list">
          {section.items.map((item, index) => (
            <li key={`${index}-${item.slice(0, 24)}`}>{item}</li>
          ))}
        </ul>
      )}

      {section.kind === 'text' &&
        section.paragraphs.map((paragraph) => (
          <p className="report-paragraph" key={paragraph.slice(0, 40)}>
            {paragraph}
          </p>
        ))}
    </section>
  );
}

export default function ReportPreview({ report }) {
  return (
    <article className="report-paper" aria-labelledby="report-preview-title">
      <header className="report-brand">
        <div className="report-brand-left">
          <svg
            className="report-brand-mark"
            width="34"
            height="32"
            viewBox="0 0 38 36"
            fill="none"
            aria-hidden="true"
          >
            <g strokeLinecap="round" strokeWidth="5">
              <path d="M7 31 L14 8" stroke="#ffffff" />
              <path d="M17 31 L25 11" stroke="#d9f2d3" />
              <path d="M27 31 L34 17" stroke="#ffffff" />
            </g>
          </svg>
          <div className="report-brand-text">
            <span className="report-brand-name">CricIQ</span>
            <span className="report-brand-sub">Cricket Analysis</span>
          </div>
        </div>
        <div className="report-brand-right">
          <span>Match intelligence report</span>
          <strong>Sample data — fictional</strong>
        </div>
      </header>

      <div className="report-doc">
        <div className="report-title-row">
          <div>
            <span className="report-kicker">{report.typeLabel}</span>
            <h3 className="report-title" id="report-preview-title">
              {report.title}
            </h3>
            <p className="report-subtitle">{report.subtitle}</p>
          </div>
          <span className="report-sample-badge">Sample data</span>
        </div>

        <p className="report-disclaimer">{report.sampleNote}</p>

        {report.sections.map((section) => (
          <ReportSection key={section.title} section={section} />
        ))}

        <footer className="report-footer">
          <span>Generated {report.generatedLabel} · CricIQ Cricket Analysis</span>
          <span>Fictional sample data · Not official statistics</span>
        </footer>
      </div>
    </article>
  );
}
