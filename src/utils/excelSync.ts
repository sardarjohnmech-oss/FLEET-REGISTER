import * as XLSX from 'xlsx';
import {
  BreakdownRecord,
  BreakdownStatus,
  DOCUMENT_TYPES,
  DocumentRecord,
  DocumentType,
  EnrichedDocumentUnit,
  EXTRA_REGISTER_DOC_TYPES,
  ExtraRegisterDocType,
  FleetWorkbookData,
  GlobalFilters,
  MasterUnit,
  PMServiceRecord,
  PMStatus,
  RepairType,
} from '../types/fleet';
import {
  calculateDaysInclusive,
  classifyExpiryDate,
  formatDisplayDate,
  MONTH_NAMES,
  parseFleetDate,
  toISODate,
} from './dateUtils';
import {
  createEmptyDocsMap,
  inferCategory,
  normalizeCategory,
  normalizeEquipmentType,
} from './fleetEngine';

function cleanStr(val: unknown): string {
  if (val === null || val === undefined) return '';
  return String(val).replace(/\s+/g, ' ').trim();
}

function normalizeHeader(h: unknown): string {
  return cleanStr(h).toUpperCase().replace(/[^A-Z0-9]/g, '');
}

/**
 * Finds the header row index in a sheet's 2D array by matching expected column keywords.
 */
function findHeaderRow(rows: unknown[][], keywords: string[]): number {
  const maxScan = Math.min(rows.length, 15);
  for (let r = 0; r < maxScan; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const normalizedCells = row.map(normalizeHeader);
    let matches = 0;
    for (const kw of keywords) {
      if (normalizedCells.some((c) => c === kw || c.includes(kw))) {
        matches++;
      }
    }
    if (matches >= 2) return r;
  }
  return 0;
}

function buildColIndexMap(headerRow: unknown[]): Record<string, number> {
  const map: Record<string, number> = {};
  headerRow.forEach((cell, idx) => {
    const key = normalizeHeader(cell);
    if (key && map[key] === undefined) {
      map[key] = idx;
    }
  });
  return map;
}

function getCellByAliases(
  row: unknown[],
  colMap: Record<string, number>,
  aliases: string[]
): unknown {
  for (const alias of aliases) {
    const key = normalizeHeader(alias);
    if (colMap[key] !== undefined) {
      return row[colMap[key]];
    }
  }
  // Partial match fallback
  const keys = Object.keys(colMap);
  for (const alias of aliases) {
    const norm = normalizeHeader(alias);
    const found = keys.find((k) => k.includes(norm));
    if (found) return row[colMap[found]];
  }
  return undefined;
}

function parseDocCellValue(raw: unknown): string {
  if (raw === null || raw === undefined) return '*';
  const str = cleanStr(raw);
  if (!str || str === '*') return '*';
  if (str.toUpperCase() === 'AV') return 'AV';
  const iso = parseFleetDate(raw);
  return iso || str;
}

function findSheetByNames(wb: XLSX.WorkBook, candidates: string[]): XLSX.WorkSheet | null {
  for (const name of candidates) {
    const exact = wb.SheetNames.find(
      (s) => s.trim().toUpperCase() === name.toUpperCase()
    );
    if (exact) return wb.Sheets[exact];
  }
  for (const name of candidates) {
    const partial = wb.SheetNames.find((s) =>
      s.trim().toUpperCase().includes(name.toUpperCase())
    );
    if (partial) return wb.Sheets[partial];
  }
  return null;
}

export function parseExcelWorkbook(
  buffer: ArrayBuffer,
  fileName: string
): FleetWorkbookData {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });

  const masterSheet = findSheetByNames(wb, ['MASTER LIST', 'MASTERLIST', 'MASTER']);
  const docsSheet = findSheetByNames(wb, ['DOCUMENTS', 'DOCUMENT REGISTER', 'DOCS']);
  const pmSheet = findSheetByNames(wb, ['PM SERVICE', 'PMSERVICE', 'PM']);
  const bdSheet = findSheetByNames(wb, ['BD', 'BREAKDOWN', 'DAILY BREAKDOWN']);
  const listsSheetRaw = findSheetByNames(wb, ['LISTS', 'LIST']);

  const masterList: MasterUnit[] = [];
  if (masterSheet) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(masterSheet, {
      header: 1,
      defval: '',
    });
    const hIdx = findHeaderRow(rows, ['UNITNUMBER', 'COMPANY', 'DESCRIPTION', 'CATEGORY']);
    const colMap = buildColIndexMap(rows[hIdx] || []);
    let seq = 1;
    for (let r = hIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!Array.isArray(row)) continue;
      const unitNumber = cleanStr(
        getCellByAliases(row, colMap, ['Unit Number', 'UNIT NO', 'UnitNumber'])
      );
      const regNo = cleanStr(getCellByAliases(row, colMap, ['REG#', 'REG NO', 'REG']));
      const description = cleanStr(
        getCellByAliases(row, colMap, ['Description', 'Make/Model'])
      );
      if (!unitNumber && !regNo && !description) continue;

      const company = cleanStr(
        getCellByAliases(row, colMap, ['Company', 'Vendor'])
      ) || 'STS';
      const rawCat = cleanStr(getCellByAliases(row, colMap, ['Category']));
      const category = normalizeCategory(rawCat) || inferCategory(unitNumber, description);
      const rawType = cleanStr(
        getCellByAliases(row, colMap, ['P&E/NON P&E', 'Equipment Type', 'Type'])
      );
      const slRaw = Number(cleanStr(getCellByAliases(row, colMap, ['Sl.No', 'SL#', 'Sl No'])));

      masterList.push({
        id: `ml-${seq}-${unitNumber || regNo}`,
        slNo: slRaw > 0 ? slRaw : seq,
        company,
        unitNumber: unitNumber || 'NIL',
        regNo: regNo || 'NIL',
        serialNumber: cleanStr(getCellByAliases(row, colMap, ['Serial Number', 'Serial No'])),
        description,
        category,
        equipmentType: normalizeEquipmentType(rawType, company),
        equipmentStatus:
          cleanStr(getCellByAliases(row, colMap, ['Equipment Status', 'Status'])) || 'AV',
        branchPlant:
          cleanStr(getCellByAliases(row, colMap, ['Branch Plant'])) || 'PLS00015',
        businessUnit: cleanStr(getCellByAliases(row, colMap, ['Business Unit'])),
        location: cleanStr(getCellByAliases(row, colMap, ['Location'])),
        project: cleanStr(getCellByAliases(row, colMap, ['Project'])),
        avLocation: cleanStr(getCellByAliases(row, colMap, ['AV Location'])) || 'SOHAR',
        firstConfirmedBy: cleanStr(
          getCellByAliases(row, colMap, ['1st Confirmed By', '1st Confirmed'])
        ),
        secondConfirmedBy: cleanStr(
          getCellByAliases(row, colMap, ['2nd Confirmed By', '2nd Confirmed'])
        ),
        remark: cleanStr(getCellByAliases(row, colMap, ['Remark', 'Remarks'])),
      });
      seq++;
    }
  }

  const documents: DocumentRecord[] = [];
  if (docsSheet) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(docsSheet, {
      header: 1,
      defval: '',
    });
    const hIdx = findHeaderRow(rows, ['UNITNUMBER', 'VEHEQPTDESCRIPTION', 'REGNO', 'ROP', 'RAS', 'VOC', 'IVMS']);
    const colMap = buildColIndexMap(rows[hIdx] || []);
    let seq = 1;
    const docAliases: Partial<Record<DocumentType, string[]>> = {
      TPI: ['TPI', 'TP'],
      'LOAD TEST': ['LOAD TEST', 'Load Test'],
      'CIVIL DEFENCE': ['CIVIL DEFENCE', 'Civil Defance', 'Civil Defence'],
      SPEEDLIMIT: ['SPEEDLIMIT', 'SPEED LIMITER', 'SPEED LIMIT'],
    };
    const extraAliases: Record<ExtraRegisterDocType, string[]> = {
      'WIRE ROPE': ['WIRE ROPE'],
      'HAND RAIL MPI': ['HAND RAIL MPI'],
      'Technical Specifcation': ['Technical Specifcation', 'Technical Specification'],
      'Relife Value': ['Relife Value', 'Relief Valve'],
      'Center of Gravity': ['Center of Gravity'],
    };

    for (let r = hIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!Array.isArray(row)) continue;
      const unitNumber = cleanStr(
        getCellByAliases(row, colMap, ['Unit Number', 'UNIT NO', 'UNIT'])
      );
      const regNo = cleanStr(getCellByAliases(row, colMap, ['REG NO', 'REG#', 'REG']));
      const description = cleanStr(
        getCellByAliases(row, colMap, ['VEH / EQPT DESCRIPTION', 'Description'])
      );
      const model = cleanStr(getCellByAliases(row, colMap, ['MODEL', 'Model']));
      if (!unitNumber && !regNo && !description && !model) continue;

      const docs = createEmptyDocsMap();
      for (const dt of DOCUMENT_TYPES) {
        const val = getCellByAliases(row, colMap, docAliases[dt] || [dt]);
        docs[dt] = parseDocCellValue(val);
      }
      const extraDocs: Partial<Record<ExtraRegisterDocType, string>> = {};
      for (const edt of EXTRA_REGISTER_DOC_TYPES) {
        const val = getCellByAliases(row, colMap, extraAliases[edt]);
        const parsed = parseDocCellValue(val);
        if (parsed !== '*') {
          extraDocs[edt] = parsed;
        }
      }

      const slRaw = Number(cleanStr(getCellByAliases(row, colMap, ['SL NO', 'Sl.No', 'SL#'])));
      const mobRaw = getCellByAliases(row, colMap, ['MOB DATE']);
      const mobParsed = parseDocCellValue(mobRaw);

      documents.push({
        id: `doc-${seq}-${unitNumber || regNo || model}`,
        slNo: slRaw > 0 ? slRaw : seq,
        company: cleanStr(getCellByAliases(row, colMap, ['VENDER', 'VENDOR', 'Company'])) || 'STS',
        unitNumber: unitNumber || model || 'NIL',
        regNo: regNo || 'NIL',
        description,
        make: cleanStr(getCellByAliases(row, colMap, ['MAKE'])) || undefined,
        hireSub: cleanStr(getCellByAliases(row, colMap, ['Hire/Sub', 'HIRE/SUB'])) || undefined,
        category: cleanStr(getCellByAliases(row, colMap, ['CATEGORY', 'Category'])) || undefined,
        model: model || undefined,
        ivmsInstalledBy: cleanStr(getCellByAliases(row, colMap, ['IVMS INSTALLED BY'])) || undefined,
        dfmsInstalledBy2:
          cleanStr(
            getCellByAliases(row, colMap, ['DFMS INSTALLED BY2', 'DFMS INSTALLED BY 2', 'DFMS INSTALLED BY'])
          ) || undefined,
        mobDate: mobParsed !== '*' ? mobParsed : undefined,
        extraDocs: Object.keys(extraDocs).length > 0 ? extraDocs : undefined,
        docs,
      });
      seq++;
    }
  }

  const pmServices: PMServiceRecord[] = [];
  if (pmSheet) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(pmSheet, {
      header: 1,
      defval: '',
    });
    const hIdx = findHeaderRow(rows, [
      'UNITNUMBER',
      'NEXTPMSERVICEDATE',
      'LASTPMSERVICEDATE',
      'STATUS',
    ]);
    const colMap = buildColIndexMap(rows[hIdx] || []);
    let seq = 1;
    for (let r = hIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!Array.isArray(row)) continue;
      const unitNumber = cleanStr(getCellByAliases(row, colMap, ['Unit Number', 'UNIT NO']));
      const description = cleanStr(getCellByAliases(row, colMap, ['Description']));
      if (!unitNumber && !description) continue;

      const slRaw = Number(cleanStr(getCellByAliases(row, colMap, ['Sl.No', 'SL#'])));
      const rawStatus = cleanStr(getCellByAliases(row, colMap, ['STATUS', 'Status'])).toUpperCase();
      const status: PMStatus = rawStatus === 'COMPLETED' ? 'COMPLETED' : 'PENDING';
      const lastRaw = getCellByAliases(row, colMap, ['Last PM Service Date', 'Last PM Date']);
      const nextRaw = getCellByAliases(row, colMap, ['NEXT PM Service Date', 'Next PM Date']);

      pmServices.push({
        id: `pm-${seq}-${unitNumber}`,
        slNo: slRaw > 0 ? slRaw : seq,
        unitNumber,
        description,
        equipmentStatus:
          cleanStr(getCellByAliases(row, colMap, ['Equipment Status'])) || 'AV',
        avLocation: cleanStr(getCellByAliases(row, colMap, ['AV Location'])) || 'SOHAR',
        secondConfirmedBy: cleanStr(getCellByAliases(row, colMap, ['2nd Confirmed By'])),
        lastPmDate: parseFleetDate(lastRaw) || cleanStr(lastRaw),
        nextPmDate: parseFleetDate(nextRaw) || cleanStr(nextRaw),
        nextPmType:
          cleanStr(getCellByAliases(row, colMap, ['Type of Next PM service', 'PM Type'])) ||
          'STA REQUIRED',
        status,
        remark: cleanStr(getCellByAliases(row, colMap, ['Remark', 'Remarks'])),
      });
      seq++;
    }
  }

  const breakdowns: BreakdownRecord[] = [];
  if (bdSheet) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(bdSheet, {
      header: 1,
      defval: '',
    });
    const hIdx = findHeaderRow(rows, ['FLEETCODE', 'REPAIRDESCRIPTION', 'DATEBD', 'STATUS']);
    const colMap = buildColIndexMap(rows[hIdx] || []);
    let seq = 1;
    for (let r = hIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!Array.isArray(row)) continue;
      const fleetCode = cleanStr(getCellByAliases(row, colMap, ['Fleet Code', 'Unit Number']));
      const repairDescription = cleanStr(
        getCellByAliases(row, colMap, ['Repair Description', 'Description'])
      );
      if (!fleetCode || !repairDescription) continue;

      const srRaw = Number(cleanStr(getCellByAliases(row, colMap, ['Sr No', 'Sl.No'])));
      const rawType = cleanStr(
        getCellByAliases(row, colMap, ['Repair Type', 'MIN / MJR / Accident'])
      ).toUpperCase();
      let repairType: RepairType = 'MJR';
      if (rawType.includes('MIN')) repairType = 'MIN';
      else if (rawType.includes('ACC')) repairType = 'Accident';

      const rawStatus = cleanStr(getCellByAliases(row, colMap, ['Status'])).toUpperCase();
      const status: BreakdownStatus = rawStatus === 'WC' ? 'WC' : 'UP';

      const dateBD = parseFleetDate(getCellByAliases(row, colMap, ['Date B/D', 'Date BD'])) || '';
      const dateIn =
        parseFleetDate(getCellByAliases(row, colMap, ['Date In', 'Ghala W/S'])) || '';
      const bdClosedDate =
        parseFleetDate(getCellByAliases(row, colMap, ['B/D Closed Date', 'Closed Date'])) || '';

      const normalDaysRaw = Number(
        cleanStr(getCellByAliases(row, colMap, ['Normal breakdown days']))
      );
      const demobDaysRaw = Number(
        cleanStr(getCellByAliases(row, colMap, ['Demob B/D days', 'Transport']))
      );
      const totalDaysRaw = Number(
        cleanStr(getCellByAliases(row, colMap, ['Total breakdown days']))
      );

      const computedNormal =
        normalDaysRaw > 0
          ? normalDaysRaw
          : dateBD
            ? calculateDaysInclusive(dateBD, bdClosedDate || toISODate(new Date()))
            : 0;
      const demobBDDays = !isNaN(demobDaysRaw) && demobDaysRaw > 0 ? demobDaysRaw : 0;
      const totalBreakdownDays =
        totalDaysRaw > 0 ? totalDaysRaw : computedNormal + demobBDDays;

      breakdowns.push({
        id: `bd-${seq}-${fleetCode}`,
        srNo: srRaw > 0 ? srRaw : seq,
        fleetCode,
        makeModel: cleanStr(getCellByAliases(row, colMap, ['Make/ Model', 'Make/Model'])),
        repairType,
        repairDescription,
        dateBD,
        dateIn,
        repairLocation:
          cleanStr(getCellByAliases(row, colMap, ['Repair Location'])) || 'SOHAR',
        branchPlant:
          cleanStr(getCellByAliases(row, colMap, ['Branch Plant'])) || 'PLS00015',
        status,
        remarks: cleanStr(getCellByAliases(row, colMap, ['Remarks', 'Remark'])),
        bdClosedDate,
        normalBreakdownDays: computedNormal,
        demobBDDays,
        totalBreakdownDays,
        brNumber: cleanStr(getCellByAliases(row, colMap, ['BR Number'])),
      });
      seq++;
    }
  }

  let listsSheet: Record<string, string[]> | undefined;
  if (listsSheetRaw) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(listsSheetRaw, {
      header: 1,
      defval: '',
    });
    if (rows.length > 0 && Array.isArray(rows[0])) {
      listsSheet = {};
      rows[0].forEach((header, colIdx) => {
        const key = cleanStr(header);
        if (!key) return;
        const vals: string[] = [];
        for (let r = 1; r < rows.length; r++) {
          const v = cleanStr(rows[r]?.[colIdx]);
          if (v) vals.push(v);
        }
        listsSheet![key] = vals;
      });
    }
  }

  return {
    masterList,
    documents,
    pmServices,
    breakdowns,
    listsSheet,
    sourceFileName: fileName,
    lastImportedAt: new Date().toISOString(),
  };
}

export function exportFullWorkbook(data: FleetWorkbookData): void {
  const wb = XLSX.utils.book_new();

  // 1. MASTER LIST
  const masterRows = data.masterList.map((m) => ({
    'Sl.No': m.slNo,
    Company: m.company,
    'Unit Number': m.unitNumber,
    'REG#': m.regNo,
    'Serial Number': m.serialNumber,
    Description: m.description,
    Category: m.category,
    'P&E/NON P&E': m.equipmentType,
    'Equipment Status': m.equipmentStatus,
    'Branch Plant': m.branchPlant,
    'Business Unit': m.businessUnit,
    Location: m.location,
    Project: m.project,
    'AV Location': m.avLocation,
    '1st Confirmed By': m.firstConfirmedBy,
    '2nd Confirmed By': m.secondConfirmedBy,
    Remark: m.remark,
  }));
  const wsMaster = XLSX.utils.json_to_sheet(masterRows);
  XLSX.utils.book_append_sheet(wb, wsMaster, 'MASTER LIST');

  // 2. DOCUMENTS
  const docRows = data.documents.map((d) => {
    const fmt = (val?: string) => {
      if (!val || val === '*') return '*';
      if (val.toUpperCase() === 'AV') return 'AV';
      return formatDisplayDate(val);
    };
    const row: Record<string, string | number> = {
      'SL NO': d.slNo,
      MAKE: d.make || '',
      'Hire/Sub': d.hireSub || '',
      VENDER: d.company,
      CATEGORY: d.category || '',
      'VEH / EQPT DESCRIPTION': d.description,
      'REG NO': d.regNo,
      MODEL: d.model || d.unitNumber,
      ROP: fmt(d.docs.ROP),
      RAS: fmt(d.docs.RAS),
      VOC: fmt(d.docs.VOC),
      DFMS: fmt(d.docs.DFMS),
      TP: fmt(d.docs.TPI),
      'Load Test': fmt(d.docs['LOAD TEST']),
      'WIRE ROPE': fmt(d.extraDocs?.['WIRE ROPE']),
      'HAND RAIL MPI': fmt(d.extraDocs?.['HAND RAIL MPI']),
      MPI: fmt(d.docs.MPI),
      IVMS: fmt(d.docs.IVMS),
      'Technical Specifcation': fmt(d.extraDocs?.['Technical Specifcation']),
      'Civil Defance': fmt(d.docs['CIVIL DEFENCE']),
      'Relife Value': fmt(d.extraDocs?.['Relife Value']),
      'IVMS INSTALLED BY': d.ivmsInstalledBy || '*',
      'DFMS INSTALLED BY2': d.dfmsInstalledBy2 || '*',
      'SPEED LIMITER': fmt(d.docs.SPEEDLIMIT),
      'Center of Gravity': fmt(d.extraDocs?.['Center of Gravity']),
      'MOB DATE': fmt(d.mobDate),
    };
    return row;
  });
  const wsDocs = XLSX.utils.json_to_sheet(docRows);
  XLSX.utils.book_append_sheet(wb, wsDocs, 'DOCUMENTS');

  // 3. PM SERVICE
  const pmRows = data.pmServices.map((p) => ({
    'Sl.No': p.slNo,
    'Unit Number': p.unitNumber,
    Description: p.description,
    'Equipment Status': p.equipmentStatus,
    'AV Location': p.avLocation,
    '2nd Confirmed By': p.secondConfirmedBy,
    'Last PM Service Date': p.lastPmDate ? formatDisplayDate(p.lastPmDate) : '',
    'NEXT PM Service Date': p.nextPmDate ? formatDisplayDate(p.nextPmDate) : '',
    'Type of Next PM service': p.nextPmType,
    STATUS: p.status,
    Remark: p.remark,
  }));
  const wsPm = XLSX.utils.json_to_sheet(pmRows);
  XLSX.utils.book_append_sheet(wb, wsPm, 'PM SERVICE');

  // 4. BD
  const bdRows = data.breakdowns.map((b) => ({
    'Sr No': b.srNo,
    'Fleet Code': b.fleetCode,
    'Make/ Model': b.makeModel,
    'Repair Type': b.repairType,
    'Repair Description': b.repairDescription,
    'Date B/D': b.dateBD ? formatDisplayDate(b.dateBD) : '',
    'Date In': b.dateIn ? formatDisplayDate(b.dateIn) : '',
    'Repair Location': b.repairLocation,
    'Branch Plant': b.branchPlant,
    Status: b.status,
    Remarks: b.remarks,
    'B/D Closed Date': b.bdClosedDate ? formatDisplayDate(b.bdClosedDate) : '',
    'Normal breakdown days': b.normalBreakdownDays,
    'Demob B/D days': b.demobBDDays,
    'Total breakdown days': b.totalBreakdownDays,
    'BR Number': b.brNumber,
  }));
  const wsBd = XLSX.utils.json_to_sheet(bdRows);
  XLSX.utils.book_append_sheet(wb, wsBd, 'BD');

  // 5. LISTS (preserve if imported, else generate standard lists)
  const listsObj = data.listsSheet || {
    DOCUMENTS: [...DOCUMENT_TYPES],
    CATEGORIES: ['STATIC EQUIPMENT', 'LIGHT VEHICLE', 'HEAVY VEHICLE', 'MOBILE EARTH MOVING EQUIPMENT', 'EARTH MOVING EQUIPMENT'],
    TYPES: ['P&E', 'NON P&E', 'HIRE'],
    PM_TYPES: ['STA REQUIRED', 'STB REQUIRED', 'STB+ REQUIRED', 'STC REQUIRED', 'STD REQUIRED'],
  };
  const listKeys = Object.keys(listsObj);
  const maxListLen = Math.max(0, ...listKeys.map((k) => listsObj[k].length));
  const listAoA: string[][] = [listKeys];
  for (let i = 0; i < maxListLen; i++) {
    listAoA.push(listKeys.map((k) => listsObj[k][i] || ''));
  }
  const wsLists = XLSX.utils.aoa_to_sheet(listAoA);
  XLSX.utils.book_append_sheet(wb, wsLists, 'LISTS');

  const stamp = toISODate(new Date());
  XLSX.writeFile(wb, `SOHAR_FLEETS_PLS00015_${stamp}.xlsx`);
}

export function exportDownListWorkbook(
  units: EnrichedDocumentUnit[],
  filters: GlobalFilters,
  displayMode: 'MATCHING STATUS ONLY' | 'ALL DOCUMENTS'
): void {
  const wb = XLSX.utils.book_new();
  const rows = units.map((u, idx) => {
    const row: Record<string, string | number> = {
      'SL#': idx + 1,
      'UNIT NO': u.docRecord.unitNumber,
      'REG NO': u.docRecord.regNo,
      CATEGORY: u.resolvedCategory,
      DESCRIPTION: u.docRecord.description,
      VENDOR: u.resolvedVendor,
    };

    for (const dt of DOCUMENT_TYPES) {
      const val = u.docRecord.docs[dt];
      const bucket = classifyExpiryDate(val, filters.month, filters.year);
      if (displayMode === 'MATCHING STATUS ONLY') {
        const matchesDoc =
          filters.documentType === 'ALL' || filters.documentType === dt;
        const matchesStatus = bucket === filters.listStatus;
        row[dt] = bucket && matchesDoc && matchesStatus ? formatDisplayDate(val) : '*';
      } else {
        row[dt] =
          val === '*' || val === 'AV' ? val : bucket ? formatDisplayDate(val) : '*';
      }
    }
    return row;
  });

  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'DOWN LIST');
  const monthLabel = MONTH_NAMES[filters.month].slice(0, 3).toUpperCase();
  XLSX.writeFile(wb, `SOHAR_DOWN_LIST_${monthLabel}_${filters.year}.xlsx`);
}
