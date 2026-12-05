// Client-side PDF generation. jsPDF and its AutoTable plugin are loaded on demand so the
// dashboard's initial bundle stays small; no server, API key or paid service is involved.

import { reportFilename } from '../data/reports';

const MARGIN = 40;

const green = [31, 138, 60];
const greenDark = [20, 86, 42];
const greenSoft = [242, 251, 240];
const greenBorder = [207, 231, 200];
const ink = [20, 27, 24];
const muted = [111, 121, 115];
const rule = [232, 236, 232];
const white = [255, 255, 255];

const drawBrandBand = (doc, pageWidth, report) => {
  doc.setFillColor(...green);
  doc.rect(0, 0, pageWidth, 92, 'F');

  // The three rising strokes echo the CricIQ logo used in the sidebar.
  doc.setDrawColor(...white);
  doc.setLineWidth(4.2);
  doc.line(44, 66, 52, 40);
  doc.line(58, 66, 66, 43);
  doc.line(72, 66, 80, 48);

  doc.setTextColor(...white);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('CricIQ', 90, 54);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('CRICKET ANALYSIS', 90, 67);

  doc.text('MATCH INTELLIGENCE REPORT', pageWidth - MARGIN, 46, { align: 'right' });
  doc.setFont('helvetica', 'bold');
  doc.text('SAMPLE DATA - FICTIONAL', pageWidth - MARGIN, 60, { align: 'right' });

  doc.setFont('helvetica', 'normal');
  if (report?.typeLabel) {
    doc.text(report.typeLabel.toUpperCase(), pageWidth - MARGIN, 74, { align: 'right' });
  }
};

export async function downloadReportPdf(report) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([
    import('jspdf'),
    import('jspdf-autotable'),
  ]);

  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: false });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const usable = pageWidth - MARGIN * 2;
  let y = 0;

  doc.setProperties({
    title: report.title,
    subject: `${report.typeLabel} — CricIQ fictional sample data`,
    author: 'CricIQ Cricket Analysis',
    keywords: 'cricket, match report, sample data, fictional',
    creator: 'CricIQ',
  });

  drawBrandBand(doc, pageWidth, report);

  y = 124;
  doc.setTextColor(...ink);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  const titleLines = doc.splitTextToSize(report.title, usable);
  doc.text(titleLines, MARGIN, y);
  y += titleLines.length * 21;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...muted);
  const subtitleLines = doc.splitTextToSize(report.subtitle, usable);
  doc.text(subtitleLines, MARGIN, y);
  y += subtitleLines.length * 12 + 3;

  doc.setFontSize(8.5);
  doc.text(`Generated ${report.generatedLabel}`, MARGIN, y);
  y += 18;

  // Sample-data disclaimer, repeated on the cover of every PDF.
  const noteLines = doc.splitTextToSize(report.sampleNote, usable - 20);
  const noteHeight = noteLines.length * 11 + 14;
  doc.setFillColor(...greenSoft);
  doc.setDrawColor(...greenBorder);
  doc.setLineWidth(0.6);
  doc.roundedRect(MARGIN, y, usable, noteHeight, 4, 4, 'FD');
  doc.setTextColor(28, 119, 51);
  doc.setFontSize(8);
  doc.text(noteLines, MARGIN + 10, y + 13);
  y += noteHeight + 18;

  const ensureSpace = (needed) => {
    if (y + needed > pageHeight - 58) {
      doc.addPage();
      y = 56;
    }
  };

  const sectionTitle = (title) => {
    ensureSpace(36);
    doc.setFillColor(...green);
    doc.rect(MARGIN, y - 8, 3.2, 10, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(...greenDark);
    doc.text(title, MARGIN + 10, y);
    y += 10;
  };

  const drawTable = (head, body, columnStyles = {}, gap = 8) => {
    autoTable(doc, {
      startY: y + gap,
      margin: { left: MARGIN, right: MARGIN, bottom: 58 },
      head: head.length > 0 ? [head] : undefined,
      body,
      theme: 'grid',
      showHead: head.length > 0 ? 'everyPage' : 'never',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        cellPadding: 4.2,
        textColor: ink,
        lineColor: rule,
        lineWidth: 0.5,
        overflow: 'linebreak',
      },
      headStyles: {
        fillColor: green,
        textColor: white,
        fontStyle: 'bold',
        fontSize: 7.4,
      },
      alternateRowStyles: { fillColor: [250, 252, 250] },
      columnStyles,
    });

    y = (doc.lastAutoTable?.finalY ?? y) + 4;
  };

  const drawBullets = (items) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.6);
    doc.setTextColor(...ink);

    items.forEach((item) => {
      const lines = doc.splitTextToSize(item, usable - 14);
      ensureSpace(lines.length * 11 + 7);
      doc.setFillColor(...green);
      doc.circle(MARGIN + 2.5, y - 2.5, 1.7, 'F');
      doc.text(lines, MARGIN + 12, y);
      y += lines.length * 11 + 6;
    });
  };

  const drawParagraphs = (paragraphs) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(60, 70, 64);

    paragraphs.forEach((paragraph) => {
      const lines = doc.splitTextToSize(paragraph, usable);
      ensureSpace(lines.length * 11.5 + 9);
      doc.text(lines, MARGIN, y);
      y += lines.length * 11.5 + 7;
    });
  };

  report.sections.forEach((section) => {
    sectionTitle(section.title);

    switch (section.kind) {
      case 'facts':
        drawTable(
          [],
          section.rows.map((row) => [row.label, row.value]),
          {
            0: { fontStyle: 'bold', textColor: muted, cellWidth: 150 },
          },
        );
        break;

      case 'scorecard':
      case 'table': {
        const columnStyles = { 0: { cellWidth: section.kind === 'scorecard' ? 300 : 150 } };
        section.columns.forEach((column, index) => {
          if (column.numeric) columnStyles[index] = { halign: 'right' };
        });
        drawTable(
          section.columns.map((column) => column.label),
          section.rows.map((row) =>
            section.columns.map((column) => row[column.key] ?? '—'),
          ),
          columnStyles,
        );
        break;
      }

      case 'metrics':
        drawTable(
          ['Metric', section.aLabel, section.bLabel],
          section.rows.map((row) => [row.label, row.a, row.b]),
          {
            1: { halign: 'right', cellWidth: 80 },
            2: { halign: 'right', cellWidth: 80 },
          },
        );
        break;

      case 'bullets':
        drawBullets(section.items);
        break;

      case 'text':
        drawParagraphs(section.paragraphs);
        break;

      default:
        break;
    }

    y += 10;
  });

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(...rule);
    doc.setLineWidth(0.6);
    doc.line(MARGIN, pageHeight - 44, pageWidth - MARGIN, pageHeight - 44);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7);
    doc.setTextColor(...muted);
    doc.text(
      'CricIQ - Cricket Analysis | Sample data: all statistics are fictional',
      MARGIN,
      pageHeight - 29,
    );
    doc.text(`Page ${page} of ${pageCount}`, pageWidth - MARGIN, pageHeight - 29, {
      align: 'right',
    });
  }

  doc.save(reportFilename(report, 'pdf'));
}
