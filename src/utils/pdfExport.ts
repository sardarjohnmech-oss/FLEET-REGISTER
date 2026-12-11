import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { GlobalFilters, MatchingDocItem } from '../types/fleet';
import { formatCompactDate, MONTH_NAMES } from './dateUtils';
import { getBucketBadgeClasses } from './fleetEngine';

export function exportMatchingRecordsPdf(
  items: MatchingDocItem[],
  filters: GlobalFilters,
  unitCount: number
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const monthName = MONTH_NAMES[filters.month];
  const periodLabel = `${monthName} ${filters.year}`;

  // Deep Marine Navy Header Band with Green & Cyan accent strip
  doc.setFillColor(11, 62, 94); // #0B3E5E
  doc.rect(0, 0, pageWidth, 21.5, 'F');
  doc.setFillColor(34, 197, 94); // #22C55E
  doc.rect(0, 21.5, pageWidth * 0.65, 1, 'F');
  doc.setFillColor(0, 184, 238); // #00B8EE
  doc.rect(pageWidth * 0.65, 21.5, pageWidth * 0.35, 1, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('FLEET REGISTER — Matching Document Expiry Records', 12, 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const filterParts = [
    `Period: ${periodLabel}`,
    `Status: ${filters.listStatus}`,
    `Document: ${filters.documentType}`,
    `Vendor: ${filters.vendor}`,
    `Type: ${filters.equipmentType}`,
  ];
  if (filters.searchQuery.trim()) {
    filterParts.push(`Search: "${filters.searchQuery.trim()}"`);
  }
  doc.text(filterParts.join('  |  '), 12, 16.5);

  const generatedStamp = `Records: ${items.length} (${unitCount} units)  |  Printed: ${formatCompactDate(
    new Date().toISOString().slice(0, 10)
  )}`;
  doc.text(generatedStamp, pageWidth - 12, 10, { align: 'right' });

  const bodyRows = items.map((item, idx) => {
    const badge = getBucketBadgeClasses(item.bucket);
    return [
      String(idx + 1),
      item.docType,
      item.unit.docRecord.unitNumber,
      item.unit.docRecord.regNo,
      item.unit.resolvedCategory,
      item.unit.docRecord.description,
      item.unit.resolvedVendor,
      formatCompactDate(item.expiryDate),
      badge.label,
    ];
  });

  autoTable(doc, {
    startY: 26,
    margin: { left: 12, right: 12, bottom: 14 },
    head: [
      [
        'Sl.',
        'Document',
        'Unit No',
        'Reg No',
        'Category',
        'Description',
        'Vendor',
        'Expiry Date',
        'Status',
      ],
    ],
    body:
      bodyRows.length > 0
        ? bodyRows
        : [
            [
              {
                content: 'No document expiry records match the selected filters.',
                colSpan: 9,
                styles: { halign: 'center', textColor: [100, 116, 139] },
              },
            ],
          ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [11, 62, 94], // #0B3E5E
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8,
      halign: 'left',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 24, fontStyle: 'bold' },
      2: { cellWidth: 22, fontStyle: 'bold' },
      3: { cellWidth: 22 },
      4: { cellWidth: 40 },
      5: { cellWidth: 66 },
      6: { cellWidth: 39 },
      7: { cellWidth: 24, halign: 'center' },
      8: { cellWidth: 26, halign: 'center', fontStyle: 'bold' },
    },
    didParseCell(data) {
      if (data.section === 'body' && data.column.index === 8) {
        const val = String(data.cell.raw || '');
        if (val === 'Expired') {
          data.cell.styles.textColor = [220, 38, 38];
          data.cell.styles.fillColor = [254, 242, 242];
        } else if (val === 'Expiring') {
          data.cell.styles.textColor = [217, 119, 6];
          data.cell.styles.fillColor = [255, 251, 235];
        } else if (val === 'Next Month') {
          data.cell.styles.textColor = [37, 99, 235];
          data.cell.styles.fillColor = [239, 246, 255];
        } else if (val === 'Valid') {
          data.cell.styles.textColor = [22, 163, 74];
          data.cell.styles.fillColor = [240, 253, 244];
        }
      }
    },
    didDrawPage(data) {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `SOHAR FLEETS (PLS00015) · ${periodLabel} · ${filters.listStatus}`,
        12,
        pageHeight - 6
      );
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}`,
        pageWidth - 12,
        pageHeight - 6,
        { align: 'right' }
      );
    },
  });

  const safeStatus = filters.listStatus.replace(/[^a-zA-Z0-9]+/g, '_');
  const fileName = `SOHAR_FLEETS_${monthName}_${filters.year}_${safeStatus}.pdf`;
  doc.save(fileName);
}
