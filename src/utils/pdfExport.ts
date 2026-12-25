import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  DocumentType,
  EnrichedDocumentUnit,
  GlobalFilters,
  MatchingDocItem,
} from '../types/fleet';
import {
  classifyExpiryDate,
  formatCompactDate,
  MONTH_NAMES,
} from './dateUtils';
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

  // Chrome Gold (#FFC000) Header Band
  doc.setFillColor(255, 192, 0); // #FFC000
  doc.rect(0, 0, pageWidth, 21.5, 'F');
  doc.setFillColor(179, 134, 0); // #B38600
  doc.rect(0, 21.5, pageWidth, 1, 'F');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('FLEET REGISTER — Matching Document Expiry Records', 12, 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const filterParts = [
    `Branch: ${filters.branch}`,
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
      fillColor: [255, 192, 0], // #FFC000
      textColor: [15, 23, 42],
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

export interface PMServicePdfRow {
  slNo: number;
  branch: string;
  unitNumber: string;
  description: string;
  equipmentStatus: string;
  avLocation: string;
  secondConfirmedBy: string;
  lastPmDate: string;
  nextPmDate: string;
  nextPmType: string;
  status: string;
  remark: string;
}

export function exportPMServicePdf(
  rows: PMServicePdfRow[],
  summary: {
    branchFilter: string;
    monthFilterLabel?: string;
    pmFilterStatus: string;
    searchQuery: string;
    activeHeaderFilterCount: number;
    pendingCount: number;
    completedCount: number;
  }
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Chrome Gold (#FFC000) Header Band
  doc.setFillColor(255, 192, 0);
  doc.rect(0, 0, pageWidth, 21.5, 'F');
  doc.setFillColor(179, 134, 0);
  doc.rect(0, 21.5, pageWidth, 1, 'F');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('FLEET REGISTER — PM Service Schedule', 12, 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const filterParts = [
    `Branch: ${summary.branchFilter}`,
    ...(summary.monthFilterLabel ? [summary.monthFilterLabel] : []),
    `PM Status: ${summary.pmFilterStatus}`,
    `Pending: ${summary.pendingCount}`,
    `Completed: ${summary.completedCount}`,
  ];
  if (summary.activeHeaderFilterCount > 0) {
    filterParts.push(`Column Filters: ${summary.activeHeaderFilterCount} active`);
  }
  if (summary.searchQuery.trim()) {
    filterParts.push(`Search: "${summary.searchQuery.trim()}"`);
  }
  doc.text(filterParts.join('  |  '), 12, 16.5);

  const generatedStamp = `Records: ${rows.length}  |  Printed: ${formatCompactDate(
    new Date().toISOString().slice(0, 10)
  )}`;
  doc.text(generatedStamp, pageWidth - 12, 10, { align: 'right' });

  const bodyRows = rows.map((r) => [
    String(r.slNo),
    r.branch,
    r.unitNumber,
    r.description || '—',
    r.equipmentStatus,
    r.avLocation || '—',
    r.secondConfirmedBy || '—',
    r.lastPmDate ? formatCompactDate(r.lastPmDate) : '—',
    r.nextPmDate ? formatCompactDate(r.nextPmDate) : '—',
    r.nextPmType === 'STA REQUIRED_4TH' ? 'STA REQUIRED' : r.nextPmType || '—',
    r.status,
    r.remark || '',
  ]);

  autoTable(doc, {
    startY: 26,
    margin: { left: 12, right: 12, bottom: 14 },
    head: [
      [
        'Sl.',
        'BRANCH',
        'Fleet No',
        'Description',
        'Status',
        'AV Loc',
        '2nd Conf.',
        'Last PM Date',
        'Next PM Date',
        'PM Type',
        'PM Status',
        'Remark',
      ],
    ],
    body:
      bodyRows.length > 0
        ? bodyRows
        : [
            [
              {
                content: 'No PM service records match the selected filters.',
                colSpan: 12,
                styles: { halign: 'center', textColor: [100, 116, 139] },
              },
            ],
          ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 1.8,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [255, 192, 0],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'left',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 18, halign: 'center' },
      2: { cellWidth: 19, fontStyle: 'bold' },
      3: { cellWidth: 44 },
      4: { cellWidth: 17, halign: 'center', fontStyle: 'bold' },
      5: { cellWidth: 18 },
      6: { cellWidth: 23 },
      7: { cellWidth: 23, halign: 'center' },
      8: { cellWidth: 23, halign: 'center' },
      9: { cellWidth: 27, fontStyle: 'bold' },
      10: { cellWidth: 22, halign: 'center', fontStyle: 'bold' },
      11: { cellWidth: 29 },
    },
    didParseCell(data) {
      if (data.section !== 'body' || rows.length === 0) return;
      const src = rows[data.row.index];
      if (!src) return;

      if (data.column.index === 4) {
        const val = String(data.cell.raw || '');
        if (val === 'BD') {
          data.cell.styles.textColor = [220, 38, 38];
          data.cell.styles.fillColor = [254, 242, 242];
        } else if (val === 'Stand By') {
          data.cell.styles.textColor = [217, 119, 6];
          data.cell.styles.fillColor = [255, 251, 235];
        } else {
          data.cell.styles.textColor = [22, 163, 74];
          data.cell.styles.fillColor = [240, 253, 244];
        }
      } else if (data.column.index === 8) {
        if (src.status === 'PENDING' && src.nextPmDate) {
          data.cell.styles.textColor = [220, 38, 38];
          data.cell.styles.fillColor = [254, 242, 242];
          data.cell.styles.fontStyle = 'bold';
        }
      } else if (data.column.index === 9) {
        if (src.nextPmType === 'STA REQUIRED_4TH') {
          data.cell.styles.textColor = [15, 23, 42];
          data.cell.styles.fillColor = [245, 230, 163];
        } else if (src.nextPmType === 'STB+ REQUIRED') {
          data.cell.styles.textColor = [153, 27, 27];
          data.cell.styles.fillColor = [253, 226, 226];
        } else {
          data.cell.styles.fontStyle = 'normal';
        }
      } else if (data.column.index === 10) {
        if (src.status === 'COMPLETED') {
          data.cell.styles.textColor = [22, 163, 74];
          data.cell.styles.fillColor = [240, 253, 244];
        } else {
          data.cell.styles.textColor = [220, 38, 38];
          data.cell.styles.fillColor = [254, 242, 242];
        }
      }
    },
    didDrawPage(data) {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `SOHAR FLEETS · PM Service Schedule · Branch: ${summary.branchFilter}${
          summary.monthFilterLabel ? ` · ${summary.monthFilterLabel}` : ''
        } · Filter: ${summary.pmFilterStatus}`,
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

  const safeBranch = summary.branchFilter.replace(/[^a-zA-Z0-9]+/g, '_');
  const safeStatus = summary.pmFilterStatus.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`SOHAR_FLEETS_PM_SERVICE_${safeBranch}_${safeStatus}.pdf`);
}

export interface BreakdownPdfRow {
  srNo: number;
  fleetCode: string;
  makeModel: string;
  repairType: string;
  repairDescription: string;
  dateBD: string;
  dateIn: string;
  repairLocation: string;
  byVendorWs?: string;
  status: string;
  bdClosedDate: string;
  days: number;
  brNumber: string;
}

export function exportBreakdownPdf(
  rows: BreakdownPdfRow[],
  summary: {
    branchFilter: string;
    monthLabel: string;
    statusFilter: string;
    locationFilter: string;
    searchQuery: string;
    activeHeaderFilterCount: number;
    upCount: number;
    wcCount: number;
  }
): void {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  // Chrome Gold (#FFC000) Header Band
  doc.setFillColor(255, 192, 0);
  doc.rect(0, 0, pageWidth, 21.5, 'F');
  doc.setFillColor(179, 134, 0);
  doc.rect(0, 21.5, pageWidth, 1, 'F');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('FLEET REGISTER — STS P&E Daily Breakdown Tracker (BD)', 12, 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const filterParts = [
    `Branch: ${summary.branchFilter}`,
    `Month: ${summary.monthLabel}`,
    `Status: ${summary.statusFilter}`,
    `Workshop: ${summary.locationFilter}`,
    `UP: ${summary.upCount}`,
    `WC: ${summary.wcCount}`,
  ];
  if (summary.activeHeaderFilterCount > 0) {
    filterParts.push(`Column Filters: ${summary.activeHeaderFilterCount} active`);
  }
  if (summary.searchQuery.trim()) {
    filterParts.push(`Search: "${summary.searchQuery.trim()}"`);
  }
  doc.text(filterParts.join('  |  '), 12, 16.5);

  const generatedStamp = `Records: ${rows.length}  |  Printed: ${formatCompactDate(
    new Date().toISOString().slice(0, 10)
  )}`;
  doc.text(generatedStamp, pageWidth - 12, 10, { align: 'right' });

  const bodyRows = rows.map((r) => [
    String(r.srNo),
    r.fleetCode || '—',
    r.makeModel || '—',
    r.repairType || '—',
    r.repairDescription || '—',
    r.dateBD ? formatCompactDate(r.dateBD) : '—',
    r.dateIn ? formatCompactDate(r.dateIn) : '—',
    r.repairLocation || '—',
    r.byVendorWs || '—',
    r.status || 'UP',
    r.bdClosedDate ? formatCompactDate(r.bdClosedDate) : '—',
    String(r.days),
    r.brNumber || '—',
  ]);

  autoTable(doc, {
    startY: 26,
    margin: { left: 12, right: 12, bottom: 14 },
    head: [
      [
        'Sr',
        'Fleet Code',
        'Make / Model',
        'Type',
        'Repair Description',
        'Date B/D',
        'Date In',
        'Location',
        'By Vendor WS',
        'Status',
        'Closed Date',
        'Days',
        'BR No',
      ],
    ],
    body:
      bodyRows.length > 0
        ? bodyRows
        : [
            [
              {
                content: 'No breakdown tickets match the selected filters.',
                colSpan: 13,
                styles: { halign: 'center', textColor: [100, 116, 139] },
              },
            ],
          ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: 7.5,
      cellPadding: 1.8,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [255, 192, 0],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: 7.5,
      halign: 'left',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 19, fontStyle: 'bold' },
      2: { cellWidth: 36 },
      3: { cellWidth: 12, halign: 'center', fontStyle: 'bold' },
      4: { cellWidth: 50 },
      5: { cellWidth: 20, halign: 'center' },
      6: { cellWidth: 20, halign: 'center' },
      7: { cellWidth: 19 },
      8: { cellWidth: 22 },
      9: { cellWidth: 14, halign: 'center', fontStyle: 'bold' },
      10: { cellWidth: 20, halign: 'center' },
      11: { cellWidth: 12, halign: 'right', fontStyle: 'bold' },
      12: { cellWidth: 20 },
    },
    didParseCell(data) {
      if (data.section !== 'body' || rows.length === 0) return;
      const src = rows[data.row.index];
      if (!src) return;

      if (src.status === 'WC') {
        data.cell.styles.fillColor = [239, 255, 246]; // #EFFFF6
      }

      if (data.column.index === 9) {
        if (src.status === 'WC') {
          data.cell.styles.textColor = [22, 163, 74];
          data.cell.styles.fillColor = [240, 253, 244];
        } else {
          data.cell.styles.textColor = [220, 38, 38];
          data.cell.styles.fillColor = [254, 242, 242];
        }
      }
    },
    didDrawPage(data) {
      const pageCount = doc.getNumberOfPages();
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(
        `SOHAR FLEETS · Daily Breakdown Tracker · Branch: ${summary.branchFilter} · Month: ${summary.monthLabel} · Status: ${summary.statusFilter}`,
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

  const safeMonth = summary.monthLabel.replace(/[^a-zA-Z0-9]+/g, '_');
  const safeStatus = summary.statusFilter.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`SOHAR_FLEETS_BD_TRACKER_${safeMonth}_${safeStatus}.pdf`);
}

export function exportDownListPdf(
  units: EnrichedDocumentUnit[],
  filters: GlobalFilters,
  displayMode: 'MATCHING STATUS ONLY' | 'ALL DOCUMENTS',
  visibleDocTypes: readonly DocumentType[]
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

  // Chrome Gold (#FFC000) Header Band
  doc.setFillColor(255, 192, 0);
  doc.rect(0, 0, pageWidth, 21.5, 'F');
  doc.setFillColor(179, 134, 0);
  doc.rect(0, 21.5, pageWidth, 1, 'F');

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('FLEET REGISTER — Down List / Compliance Action List', 10, 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  const filterParts = [
    `Branch: ${filters.branch}`,
    `Period: ${periodLabel}`,
    `Status: ${filters.listStatus}`,
    `Document: ${filters.documentType}`,
    `Mode: ${displayMode === 'MATCHING STATUS ONLY' ? 'Matching Status Only' : 'All Documents'}`,
  ];
  if (filters.vendor !== 'ALL') filterParts.push(`Vendor: ${filters.vendor}`);
  if (filters.equipmentType !== 'ALL') filterParts.push(`Type: ${filters.equipmentType}`);
  if (filters.searchQuery.trim()) {
    filterParts.push(`Search: "${filters.searchQuery.trim()}"`);
  }
  doc.text(filterParts.join('  |  '), 10, 16.5);

  const generatedStamp = `Units: ${units.length}  |  Printed: ${formatCompactDate(
    new Date().toISOString().slice(0, 10)
  )}`;
  doc.text(generatedStamp, pageWidth - 10, 10, { align: 'right' });

  const isMeaningful = (val?: string) => {
    const up = (val || '').trim().toUpperCase();
    return Boolean(up && up !== '—' && up !== '*' && up !== '-' && up !== 'NIL');
  };
  const showBranch = units.length === 0 || units.some((u) => isMeaningful(u.resolvedBranch));
  const showUnit = units.length === 0 || units.some((u) => isMeaningful(u.docRecord.unitNumber));
  const showReg = units.length === 0 || units.some((u) => isMeaningful(u.docRecord.regNo));
  const showVendor = units.length === 0 || units.some((u) => isMeaningful(u.resolvedVendor));

  const fixedCols: Array<{
    header: string;
    cellWidth?: number;
    halign?: 'left' | 'center' | 'right';
    fontStyle?: 'bold' | 'normal';
    getter: (u: EnrichedDocumentUnit, idx: number) => string;
  }> = [
    { header: 'SL#', cellWidth: 9, halign: 'center', getter: (_u, idx) => String(idx + 1) },
    ...(showBranch
      ? [{ header: 'BRANCH', cellWidth: 16, halign: 'center' as const, getter: (u: EnrichedDocumentUnit) => u.resolvedBranch }]
      : []),
    ...(showUnit
      ? [{ header: 'UNIT NO', cellWidth: 17, fontStyle: 'bold' as const, getter: (u: EnrichedDocumentUnit) => u.docRecord.unitNumber }]
      : []),
    ...(showReg
      ? [{ header: 'REG NO', cellWidth: 18, getter: (u: EnrichedDocumentUnit) => u.docRecord.regNo }]
      : []),
    {
      header: 'DESCRIPTION',
      cellWidth: visibleDocTypes.length > 7 ? 38 : 48,
      getter: (u) => u.docRecord.description,
    },
    ...(showVendor
      ? [{ header: 'VENDOR', cellWidth: visibleDocTypes.length > 7 ? 24 : 30, getter: (u: EnrichedDocumentUnit) => u.resolvedVendor }]
      : []),
  ];

  const docColStartIndex = fixedCols.length;
  const headers = [...fixedCols.map((c) => c.header), ...visibleDocTypes];
  const cellBuckets: Array<Array<ReturnType<typeof classifyExpiryDate> | null>> = [];

  const bodyRows = units.map((u, idx) => {
    const rowBuckets: Array<ReturnType<typeof classifyExpiryDate> | null> = [];
    const docCells = visibleDocTypes.map((dt) => {
      const raw = u.docRecord.docs[dt];
      const bucket = classifyExpiryDate(raw, filters.month, filters.year);
      if (displayMode === 'MATCHING STATUS ONLY') {
        const matchesDoc =
          filters.documentType === 'ALL' || filters.documentType === dt;
        const isMatch =
          bucket !== null && matchesDoc && bucket === filters.listStatus;
        rowBuckets.push(isMatch ? bucket : null);
        return isMatch ? formatCompactDate(raw) : '*';
      }
      rowBuckets.push(bucket);
      return bucket ? formatCompactDate(raw) : raw || '*';
    });
    cellBuckets.push(rowBuckets);
    return [...fixedCols.map((c) => c.getter(u, idx)), ...docCells];
  });

  const colCount = headers.length;
  const compactFont = colCount > 13 ? 6.5 : colCount > 10 ? 7.2 : 7.8;

  const columnStyles: Record<number, { cellWidth?: number; halign?: 'left' | 'center' | 'right'; fontStyle?: 'bold' | 'normal' }> = {};
  fixedCols.forEach((c, i) => {
    columnStyles[i] = {
      ...(c.cellWidth ? { cellWidth: c.cellWidth } : {}),
      ...(c.halign ? { halign: c.halign } : {}),
      ...(c.fontStyle ? { fontStyle: c.fontStyle } : {}),
    };
  });
  for (let i = docColStartIndex; i < colCount; i++) {
    columnStyles[i] = { halign: 'center' };
  }

  autoTable(doc, {
    startY: 26,
    margin: { left: 10, right: 10, bottom: 14 },
    head: [headers],
    body:
      bodyRows.length > 0
        ? bodyRows
        : [
            [
              {
                content: 'No units match the selected Down List criteria.',
                colSpan: headers.length,
                styles: { halign: 'center', textColor: [100, 116, 139] },
              },
            ],
          ],
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: compactFont,
      cellPadding: 1.5,
      textColor: [15, 23, 42],
      lineColor: [226, 232, 240],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [128, 128, 128],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: compactFont,
      halign: 'left',
    },
    alternateRowStyles: {
      fillColor: [248, 250, 252],
    },
    columnStyles,
    didParseCell(data) {
      if (data.section === 'head' && data.column.index >= docColStartIndex) {
        data.cell.styles.halign = 'center';
      }
      if (
        data.section === 'body' &&
        data.column.index >= docColStartIndex &&
        units.length > 0
      ) {
        const bucket =
          cellBuckets[data.row.index]?.[data.column.index - docColStartIndex];
        if (!bucket) {
          data.cell.styles.textColor = [148, 163, 184];
          return;
        }
        data.cell.styles.fontStyle = 'bold';
        if (bucket === 'Expired before month') {
          data.cell.styles.textColor = [220, 38, 38];
          data.cell.styles.fillColor = [254, 242, 242];
        } else if (bucket === 'Expiring in month') {
          data.cell.styles.textColor = [217, 119, 6];
          data.cell.styles.fillColor = [255, 251, 235];
        } else if (bucket === 'Expiring next month') {
          data.cell.styles.textColor = [37, 99, 235];
          data.cell.styles.fillColor = [239, 246, 255];
        } else if (bucket === 'Valid later') {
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
        `SOHAR FLEETS · Down List · ${periodLabel} · ${filters.listStatus}`,
        10,
        pageHeight - 6
      );
      doc.text(
        `Page ${data.pageNumber} of ${pageCount}`,
        pageWidth - 10,
        pageHeight - 6,
        { align: 'right' }
      );
    },
  });

  const safeMonth = monthName.slice(0, 3).toUpperCase();
  const safeStatus = filters.listStatus.replace(/[^a-zA-Z0-9]+/g, '_');
  doc.save(`SOHAR_DOWN_LIST_${safeMonth}_${filters.year}_${safeStatus}.pdf`);
}
