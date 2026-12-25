import * as XLSX from 'xlsx';
import {
  BreakdownRecord,
  BreakdownStatus,
  DOCUMENT_TYPES,
  DocumentRecord,
  DocumentType,
  EnrichedDocumentUnit,
  FleetWorkbookData,
  GlobalFilters,
  MasterUnit,
  PMServiceRecord,
  PMStatus,
  RepairType,
} from '../types/fleet';
import {
  addMonthsISODate,
  calculateDaysInclusive,
  classifyExpiryDate,
  computeBreakdownDays,
  formatDisplayDate,
  MONTH_NAMES,
  parseFleetDate,
  toISODate,
} from './dateUtils';
import {
  createEmptyDocsMap,
  inferCategory,
  normalizeCategory,
  normalizeEquipmentStatus,
  normalizeEquipmentType,
  sanitizeBranchValue,
} from './fleetEngine';
import { ImportMergeItem, WorkbookMergePayload } from './fleetMerge';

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

const EMPTY_CELL_TOKENS = new Set([
  '',
  '*',
  '-',
  '—',
  '--',
  'N/A',
  'NA',
  'NONE',
  'NULL',
]);

function isEmptyPlaceholder(val: string, treatNilAsEmpty = true): boolean {
  const upper = val.trim().toUpperCase();
  if (EMPTY_CELL_TOKENS.has(upper)) return true;
  if (treatNilAsEmpty && upper === 'NIL') return true;
  return false;
}

function cleanOptionalText(raw: unknown, treatNilAsEmpty = true): string {
  const str = cleanStr(raw);
  return isEmptyPlaceholder(str, treatNilAsEmpty) ? '' : str;
}

function getCellByAliases(
  row: unknown[],
  colMap: Record<string, number>,
  aliases: string[]
): unknown {
  for (const alias of aliases) {
    const key = normalizeHeader(alias);
    if (key && colMap[key] !== undefined) {
      return row[colMap[key]];
    }
  }
  return undefined;
}

function parseDocCellValue(raw: unknown): string {
  if (raw === null || raw === undefined) return '*';
  const str = cleanStr(raw);
  if (isEmptyPlaceholder(str, true)) return '*';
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

function parseMasterSheetItems(masterSheet: XLSX.WorkSheet): ImportMergeItem<MasterUnit>[] {
  const masterList: ImportMergeItem<MasterUnit>[] = [];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(masterSheet, {
    header: 1,
    defval: '',
  });
  const hIdx = findHeaderRow(rows, [
    'UNITNUMBER',
    'UNITNO',
    'FLEETNO',
    'COMPANY',
    'VENDER',
    'DESCRIPTION',
    'CATEGORY',
  ]);
  const colMap = buildColIndexMap(rows[hIdx] || []);
  let seq = 1;
  for (let r = hIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const fleetNoRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['FLEET NO', 'FLEET CODE', 'FLEETNO', 'Fleet No', 'FLEET']),
      false
    );
    const unitNumberRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['Unit Number', 'UNIT NO', 'UnitNumber', 'Unit No', 'UNIT']),
      false
    );
    const regNoRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['REG#', 'REG NO', 'REG NUMBER', 'REG', 'REGN NO']),
      false
    );
    const descriptionRaw = cleanOptionalText(
      getCellByAliases(row, colMap, [
        'Description',
        'VEH / EQPT DESCRIPTION',
        'VEH/EQPT DESCRIPTION',
        'VEHICLE DESCRIPTION',
        'EQUIPMENT DESCRIPTION',
        'EQPT DESCRIPTION',
        'Make/Model',
      ])
    );
    if (!unitNumberRaw && !fleetNoRaw && !regNoRaw && !descriptionRaw) continue;

    const companyRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['Company', 'Vendor', 'VENDER', 'VENDOR NAME'])
    );
    const rawCat = cleanOptionalText(getCellByAliases(row, colMap, ['Category', 'CATEGORY']));
    const rawType = cleanOptionalText(
      getCellByAliases(row, colMap, [
        'P&E/NON P&E',
        'Equipment Type',
        'STS/HIRE/SUB',
        'STS / HIRE / SUB',
        'Hire/Sub',
        'Hire / Sub',
        'STS/SUB-CONT',
        'STS / SUB-CONT',
        'STS/SUB',
        'Ownership',
        'Fleet Type',
        'Type',
      ])
    );
    const serialRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['Serial Number', 'Serial No', 'SERIAL'])
    );
    const statusRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['Equipment Status', 'Eqpt Status', 'Status', 'Eqpt'])
    );
    const branchRaw = sanitizeBranchValue(
      cleanOptionalText(
        getCellByAliases(row, colMap, ['Branch Plant', 'Branch', 'BRANCH'])
      )
    );
    const businessUnitRaw = cleanOptionalText(getCellByAliases(row, colMap, ['Business Unit']));
    const locationRaw = cleanOptionalText(getCellByAliases(row, colMap, ['Location']));
    const projectRaw = cleanOptionalText(getCellByAliases(row, colMap, ['Project']));
    const avLocationRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['AV Location', 'AV Loc'])
    );
    const firstConfRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['1st Confirmed By', '1st Confirmed', '1st Conf.'])
    );
    const secondConfRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['2nd Confirmed By', '2nd Confirmed', '2nd Conf.'])
    );
    const remarkRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['Remark', 'Remarks'])
    );

    const category =
      normalizeCategory(rawCat) || inferCategory(unitNumberRaw || fleetNoRaw, descriptionRaw);
    const slRaw = Number(
      cleanStr(getCellByAliases(row, colMap, ['Sl.No', 'SL#', 'Sl No', 'SL NO', 'Sl.', 'Sr No']))
    );

    const providedFields = new Set<string>();
    if (companyRaw) providedFields.add('company');
    if (fleetNoRaw) providedFields.add('fleetNo');
    if (unitNumberRaw) providedFields.add('unitNumber');
    if (regNoRaw) providedFields.add('regNo');
    if (serialRaw) providedFields.add('serialNumber');
    if (descriptionRaw) providedFields.add('description');
    if (rawCat) providedFields.add('category');
    if (rawType) providedFields.add('equipmentType');
    if (statusRaw) providedFields.add('equipmentStatus');
    if (branchRaw) providedFields.add('branchPlant');
    if (businessUnitRaw) providedFields.add('businessUnit');
    if (locationRaw) providedFields.add('location');
    if (projectRaw) providedFields.add('project');
    if (avLocationRaw) providedFields.add('avLocation');
    if (firstConfRaw) providedFields.add('firstConfirmedBy');
    if (secondConfRaw) providedFields.add('secondConfirmedBy');
    if (remarkRaw) providedFields.add('remark');

    masterList.push({
      record: {
        id: `ml-${Date.now()}-${seq}-${unitNumberRaw || fleetNoRaw || regNoRaw}`,
        slNo: slRaw > 0 ? slRaw : seq,
        company: companyRaw,
        fleetNo: fleetNoRaw || undefined,
        unitNumber: unitNumberRaw || fleetNoRaw || 'NIL',
        regNo: regNoRaw || 'NIL',
        serialNumber: serialRaw,
        description: descriptionRaw,
        category,
        equipmentType: rawType
          ? normalizeEquipmentType(rawType, companyRaw)
          : companyRaw
            ? normalizeEquipmentType(undefined, companyRaw)
            : '',
        equipmentStatus: statusRaw ? normalizeEquipmentStatus(statusRaw) : '',
        branchPlant: branchRaw,
        businessUnit: businessUnitRaw,
        location: locationRaw,
        project: projectRaw,
        avLocation: avLocationRaw,
        firstConfirmedBy: firstConfRaw,
        secondConfirmedBy: secondConfRaw,
        remark: remarkRaw,
      },
      providedFields,
    });
    seq++;
  }
  return masterList;
}

function parseDocumentSheetItems(docsSheet: XLSX.WorkSheet): ImportMergeItem<DocumentRecord>[] {
  const documents: ImportMergeItem<DocumentRecord>[] = [];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(docsSheet, {
    header: 1,
    defval: '',
  });
  const hIdx = findHeaderRow(rows, [
    'UNITNUMBER',
    'FLEETNO',
    'VEHEQPTDESCRIPTION',
    'VENDER',
    'VENDOR',
    'REGNO',
    'ROP',
    'RAS',
    'VOC',
    'IVMS',
  ]);
  const colMap = buildColIndexMap(rows[hIdx] || []);
  let seq = 1;
  const docAliases: Partial<Record<DocumentType, string[]>> = {
    ROP: ['ROP', 'ROP EXPIRY', 'ROP DATE'],
    RAS: ['RAS', 'RAS EXPIRY', 'RAS DATE'],
    VOC: ['VOC', 'VOC EXPIRY', 'VOC DATE'],
    DFMS: ['DFMS', 'DFMS EXPIRY', 'DFMS DATE'],
    TP: ['TP', 'TPI', 'THIRD PARTY', 'THIRD PARTY INSPECTION'],
    'Load Test': ['Load Test', 'LOAD TEST', 'LOADTEST'],
    'WIRE ROPE': ['WIRE ROPE', 'WIREROPE'],
    'HAND RAIL MPI': ['HAND RAIL MPI', 'HANDRAIL MPI', 'HANDRAILMPI'],
    MPI: ['MPI'],
    IVMS: ['IVMS', 'IVMS EXPIRY', 'IVMS DATE'],
    'Technical Specifcation': [
      'Technical Specifcation',
      'Technical Specification',
      'TECH SPEC',
    ],
    'Civil Defance': [
      'Civil Defance',
      'CIVIL DEFENCE',
      'Civil Defence',
      'CIVIL DEFENSE',
    ],
    'Relife Value': ['Relife Value', 'Relief Valve', 'RELIEF VALUE'],
    'SPEED LIMITER': ['SPEED LIMITER', 'SPEEDLIMIT', 'SPEED LIMIT'],
    'Center of Gravity': ['Center of Gravity', 'CENTRE OF GRAVITY', 'COG'],
  };

  for (let r = hIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const unitNumberRaw = cleanOptionalText(
      getCellByAliases(row, colMap, [
        'FLEET NO',
        'FLEET CODE',
        'FLEETNO',
        'Unit Number',
        'UNIT NO',
        'Unit No',
        'UNIT',
      ]),
      false
    );
    const regNoRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['REG NO', 'REG#', 'REG NUMBER', 'REG']),
      false
    );
    const descriptionRaw = cleanOptionalText(
      getCellByAliases(row, colMap, [
        'VEH / EQPT DESCRIPTION',
        'VEH/EQPT DESCRIPTION',
        'VEHICLE DESCRIPTION',
        'EQUIPMENT DESCRIPTION',
        'Description',
      ])
    );
    const modelRaw = cleanOptionalText(
      getCellByAliases(row, colMap, [
        'MODEL',
        'Model',
        'MODEL YEAR',
        'Model Year',
        'MFG YEAR',
        'YOM',
      ])
    );
    if (!unitNumberRaw && !regNoRaw && !descriptionRaw && !modelRaw) continue;

    const docs = createEmptyDocsMap();
    for (const dt of DOCUMENT_TYPES) {
      const val = getCellByAliases(row, colMap, docAliases[dt] || [dt]);
      docs[dt] = parseDocCellValue(val);
    }

    const branchRaw = sanitizeBranchValue(
      cleanOptionalText(
        getCellByAliases(row, colMap, ['BRANCH', 'Branch Plant', 'Branch'])
      )
    );
    const companyRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['VENDER', 'VENDOR', 'Company', 'VENDOR NAME'])
    );
    const makeRaw = cleanOptionalText(getCellByAliases(row, colMap, ['MAKE', 'BRAND']));
    const hireSubRaw = cleanOptionalText(
      getCellByAliases(row, colMap, [
        'STS/HIRE/SUB',
        'STS / HIRE / SUB',
        'Hire/Sub',
        'HIRE/SUB',
        'Hire / Sub',
        'STS/SUB-CONT',
        'STS / SUB-CONT',
        'STS/SUB',
        'Equipment Type',
        'P&E/NON P&E',
      ])
    );
    const categoryRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['CATEGORY', 'Category'])
    );
    const ivmsInstalledByRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['IVMS INSTALLED BY'])
    );
    const dfmsInstalledBy2Raw = cleanOptionalText(
      getCellByAliases(row, colMap, [
        'DFMS INSTALLED BY2',
        'DFMS INSTALLED BY 2',
        'DFMS INSTALLED BY',
      ])
    );
    const slRaw = Number(
      cleanStr(getCellByAliases(row, colMap, ['SL NO', 'Sl.No', 'SL#', 'Sl.', 'Sr No']))
    );
    const mobRaw = getCellByAliases(row, colMap, ['MOB DATE', 'MOBILIZATION DATE']);
    const mobParsed = parseDocCellValue(mobRaw);

    const providedFields = new Set<string>();
    if (branchRaw) providedFields.add('branch');
    if (companyRaw) providedFields.add('company');
    if (unitNumberRaw) providedFields.add('explicitUnitNumber');
    if (regNoRaw) providedFields.add('regNo');
    if (descriptionRaw) providedFields.add('description');
    if (makeRaw) providedFields.add('make');
    if (hireSubRaw) providedFields.add('hireSub');
    if (categoryRaw) providedFields.add('category');
    if (modelRaw) providedFields.add('model');
    if (ivmsInstalledByRaw) providedFields.add('ivmsInstalledBy');
    if (dfmsInstalledBy2Raw) providedFields.add('dfmsInstalledBy2');
    if (mobParsed && mobParsed !== '*') providedFields.add('mobDate');

    documents.push({
      record: {
        id: `doc-${Date.now()}-${seq}-${unitNumberRaw || regNoRaw || descriptionRaw}`,
        slNo: slRaw > 0 ? slRaw : seq,
        branch: branchRaw || undefined,
        company: companyRaw,
        unitNumber: unitNumberRaw || 'NIL',
        regNo: regNoRaw || 'NIL',
        description: descriptionRaw,
        make: makeRaw || undefined,
        hireSub: hireSubRaw || undefined,
        category: categoryRaw || undefined,
        model: modelRaw || undefined,
        ivmsInstalledBy: ivmsInstalledByRaw || undefined,
        dfmsInstalledBy2: dfmsInstalledBy2Raw || undefined,
        mobDate: mobParsed !== '*' ? mobParsed : undefined,
        docs,
      },
      providedFields,
    });
    seq++;
  }
  return documents;
}

function parsePMSheetItems(pmSheet: XLSX.WorkSheet): ImportMergeItem<PMServiceRecord>[] {
  const pmServices: ImportMergeItem<PMServiceRecord>[] = [];
  const rows = XLSX.utils.sheet_to_json<unknown[]>(pmSheet, {
    header: 1,
    defval: '',
  });
  const hIdx = findHeaderRow(rows, [
    'UNITNUMBER',
    'UNITNO',
    'FLEETNO',
    'NEXTPMSERVICEDATE',
    'LASTPMSERVICEDATE',
    'NEXTPMDATE',
    'LASTPMDATE',
    'PMTYPE',
    'STATUS',
  ]);
  const colMap = buildColIndexMap(rows[hIdx] || []);
  let seq = 1;
  for (let r = hIdx + 1; r < rows.length; r++) {
    const row = rows[r];
    if (!Array.isArray(row)) continue;
    const unitNumber = cleanOptionalText(
      getCellByAliases(row, colMap, ['Unit Number', 'UNIT NO', 'Unit No', 'Fleet No', 'FLEET NO', 'FLEET CODE']),
      false
    );
    const descriptionRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['Description', 'VEH / EQPT DESCRIPTION', 'VEH/EQPT DESCRIPTION'])
    );
    if (!unitNumber && !descriptionRaw) continue;

    const branchRaw = sanitizeBranchValue(
      cleanOptionalText(
        getCellByAliases(row, colMap, ['Branch Plant', 'Branch', 'BRANCH'])
      )
    );
    const slRaw = Number(
      cleanStr(getCellByAliases(row, colMap, ['Sl.No', 'SL#', 'SL NO', 'Sl.', 'Sr No']))
    );
    const pmStatusExplicit = cleanOptionalText(getCellByAliases(row, colMap, ['PM Status']));
    const rawStatus = (
      pmStatusExplicit || cleanOptionalText(getCellByAliases(row, colMap, ['STATUS', 'Status']))
    ).toUpperCase();
    const status: PMStatus = rawStatus === 'COMPLETED' ? 'COMPLETED' : 'PENDING';
    const lastRaw = getCellByAliases(row, colMap, ['Last PM Service Date', 'Last PM Date']);
    const nextRaw = getCellByAliases(row, colMap, ['NEXT PM Service Date', 'Next PM Date']);
    const eqStatusRaw = cleanOptionalText(
      getCellByAliases(
        row,
        colMap,
        pmStatusExplicit ? ['Equipment Status', 'Eqpt', 'Status'] : ['Equipment Status', 'Eqpt']
      )
    );
    const avLocationRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['AV Location', 'AV Loc'])
    );
    const secondConfRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['2nd Confirmed By', '2nd Conf.'])
    );
    const nextTypeRaw = cleanOptionalText(
      getCellByAliases(row, colMap, ['Type of Next PM service', 'PM Type'])
    );
    const remarkRaw = cleanOptionalText(getCellByAliases(row, colMap, ['Remark', 'Remarks']));
    const lastClean = cleanOptionalText(lastRaw);
    const nextClean = cleanOptionalText(nextRaw);
    const lastPmDate = lastClean ? parseFleetDate(lastRaw) || lastClean : '';
    const parsedNextPm = nextClean ? parseFleetDate(nextRaw) || nextClean : '';
    const nextPmDate =
      parsedNextPm || (lastPmDate ? addMonthsISODate(lastPmDate, 4) : '');

    const providedFields = new Set<string>();
    if (branchRaw) providedFields.add('branch');
    if (descriptionRaw) providedFields.add('description');
    if (eqStatusRaw) providedFields.add('equipmentStatus');
    if (avLocationRaw) providedFields.add('avLocation');
    if (secondConfRaw) providedFields.add('secondConfirmedBy');
    if (lastPmDate) providedFields.add('lastPmDate');
    if (nextPmDate) providedFields.add('nextPmDate');
    if (nextTypeRaw) providedFields.add('nextPmType');
    if (rawStatus === 'COMPLETED' || rawStatus === 'PENDING') providedFields.add('status');
    if (remarkRaw) providedFields.add('remark');

    pmServices.push({
      record: {
        id: `pm-${Date.now()}-${seq}-${unitNumber}`,
        slNo: slRaw > 0 ? slRaw : seq,
        branch: branchRaw || undefined,
        unitNumber: unitNumber || 'NIL',
        description: descriptionRaw,
        equipmentStatus: eqStatusRaw ? normalizeEquipmentStatus(eqStatusRaw) : '',
        avLocation: avLocationRaw,
        secondConfirmedBy: secondConfRaw,
        lastPmDate,
        nextPmDate,
        nextPmType: nextTypeRaw || 'STA REQUIRED',
        status,
        remark: remarkRaw,
      },
      providedFields,
    });
    seq++;
  }
  return pmServices;
}

export function parseMasterListItems(buffer: ArrayBuffer): ImportMergeItem<MasterUnit>[] {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheet =
    findSheetByNames(wb, ['MASTER LIST', 'MASTERLIST', 'MASTER']) ||
    (wb.SheetNames[0] ? wb.Sheets[wb.SheetNames[0]] : null);
  return sheet ? parseMasterSheetItems(sheet) : [];
}

export function parseDocumentsItems(buffer: ArrayBuffer): ImportMergeItem<DocumentRecord>[] {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheet =
    findSheetByNames(wb, ['DOCUMENTS', 'DOCUMENT REGISTER', 'DOCS']) ||
    (wb.SheetNames[0] ? wb.Sheets[wb.SheetNames[0]] : null);
  return sheet ? parseDocumentSheetItems(sheet) : [];
}

export function parsePMServiceItems(buffer: ArrayBuffer): ImportMergeItem<PMServiceRecord>[] {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });
  const sheet =
    findSheetByNames(wb, ['PM SERVICE', 'PMSERVICE', 'PM']) ||
    (wb.SheetNames[0] ? wb.Sheets[wb.SheetNames[0]] : null);
  return sheet ? parsePMSheetItems(sheet) : [];
}

export function parseMasterListSheet(buffer: ArrayBuffer): MasterUnit[] {
  return parseMasterListItems(buffer).map((item) => item.record);
}

export function parseDocumentsSheet(buffer: ArrayBuffer): DocumentRecord[] {
  return parseDocumentsItems(buffer).map((item) => item.record);
}

export function parsePMServiceSheet(buffer: ArrayBuffer): PMServiceRecord[] {
  return parsePMServiceItems(buffer).map((item) => item.record);
}

export function parseExcelWorkbookForMerge(
  buffer: ArrayBuffer,
  fileName: string
): WorkbookMergePayload {
  const wb = XLSX.read(buffer, { type: 'array', cellDates: true });

  const masterSheet = findSheetByNames(wb, ['MASTER LIST', 'MASTERLIST', 'MASTER']);
  const docsSheet = findSheetByNames(wb, ['DOCUMENTS', 'DOCUMENT REGISTER', 'DOCS']);
  const pmSheet = findSheetByNames(wb, ['PM SERVICE', 'PMSERVICE', 'PM']);
  const bdSheet = findSheetByNames(wb, ['BD', 'BREAKDOWN', 'DAILY BREAKDOWN']);
  const listsSheetRaw = findSheetByNames(wb, ['LISTS', 'LIST']);

  const masterList = masterSheet ? parseMasterSheetItems(masterSheet) : undefined;
  const documents = docsSheet ? parseDocumentSheetItems(docsSheet) : undefined;
  const pmServices = pmSheet ? parsePMSheetItems(pmSheet) : undefined;

  let breakdowns: ImportMergeItem<BreakdownRecord>[] | undefined;
  if (bdSheet) {
    breakdowns = [];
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
      const fleetCode = cleanOptionalText(
        getCellByAliases(row, colMap, ['Fleet Code', 'Unit Number', 'Fleet No', 'FLEET NO']),
        false
      );
      const repairDescription = cleanOptionalText(
        getCellByAliases(row, colMap, ['Repair Description', 'Description'])
      );
      if (!fleetCode || !repairDescription) continue;

      const srRaw = Number(cleanStr(getCellByAliases(row, colMap, ['Sr No', 'Sl.No', 'SL NO'])));
      const makeModelRaw = cleanOptionalText(
        getCellByAliases(row, colMap, ['Make/ Model', 'Make/Model'])
      );
      const rawType = cleanOptionalText(
        getCellByAliases(row, colMap, ['Repair Type', 'MIN / MJR / Accident'])
      ).toUpperCase();
      let repairType: RepairType = 'MJR';
      if (rawType.includes('MIN')) repairType = 'MIN';
      else if (rawType.includes('ACC')) repairType = 'Accident';

      const rawStatus = cleanOptionalText(getCellByAliases(row, colMap, ['Status'])).toUpperCase();
      const status: BreakdownStatus = rawStatus === 'WC' ? 'WC' : 'UP';

      const dateBD = parseFleetDate(getCellByAliases(row, colMap, ['Date B/D', 'Date BD'])) || '';
      const dateIn =
        parseFleetDate(getCellByAliases(row, colMap, ['Date In', 'Ghala W/S'])) || '';
      const bdClosedDate =
        parseFleetDate(getCellByAliases(row, colMap, ['B/D Closed Date', 'Closed Date'])) || '';
      const repairLocationRaw = cleanOptionalText(
        getCellByAliases(row, colMap, ['Repair Location'])
      );
      const byVendorWsRaw = cleanOptionalText(
        getCellByAliases(row, colMap, [
          'By Vendor WS',
          'Vendor WS',
          'By Vendor',
          'Vendor Workshop',
        ])
      );
      const branchPlantRaw = sanitizeBranchValue(
        cleanOptionalText(
          getCellByAliases(row, colMap, ['Branch Plant', 'Branch', 'BRANCH'])
        )
      );
      const remarksRaw = cleanOptionalText(getCellByAliases(row, colMap, ['Remarks', 'Remark']));
      const brNumberRaw = cleanOptionalText(getCellByAliases(row, colMap, ['BR Number']));

      const normalDaysStr = cleanStr(getCellByAliases(row, colMap, ['Normal breakdown days']));
      const demobDaysStr = cleanStr(getCellByAliases(row, colMap, ['Demob B/D days', 'Transport']));
      const totalDaysStr = cleanStr(getCellByAliases(row, colMap, ['Total breakdown days']));
      const normalDaysRaw = Number(normalDaysStr);
      const demobDaysRaw = Number(demobDaysStr);
      const totalDaysRaw = Number(totalDaysStr);

      const computedNormal =
        normalDaysRaw > 0
          ? normalDaysRaw
          : dateBD
            ? calculateDaysInclusive(dateBD, bdClosedDate || toISODate(new Date()))
            : 0;
      const demobBDDays = !isNaN(demobDaysRaw) && demobDaysRaw > 0 ? demobDaysRaw : 0;
      const totalBreakdownDays =
        totalDaysRaw > 0 ? totalDaysRaw : computedNormal + demobBDDays;

      const providedFields = new Set<string>();
      if (makeModelRaw) providedFields.add('makeModel');
      if (rawType) providedFields.add('repairType');
      if (repairDescription) providedFields.add('repairDescription');
      if (dateBD) providedFields.add('dateBD');
      if (dateIn) providedFields.add('dateIn');
      if (repairLocationRaw) providedFields.add('repairLocation');
      if (byVendorWsRaw) providedFields.add('byVendorWs');
      if (branchPlantRaw) providedFields.add('branchPlant');
      if (rawStatus === 'WC' || rawStatus === 'UP') providedFields.add('status');
      if (remarksRaw) providedFields.add('remarks');
      if (bdClosedDate) providedFields.add('bdClosedDate');
      if (normalDaysStr || dateBD) providedFields.add('normalBreakdownDays');
      if (demobDaysStr) providedFields.add('demobBDDays');
      if (totalDaysStr || dateBD) providedFields.add('totalBreakdownDays');
      if (brNumberRaw) providedFields.add('brNumber');

      breakdowns.push({
        record: {
          id: `bd-${Date.now()}-${seq}-${fleetCode}`,
          srNo: srRaw > 0 ? srRaw : seq,
          fleetCode,
          makeModel: makeModelRaw,
          repairType,
          repairDescription,
          dateBD,
          dateIn,
          repairLocation: repairLocationRaw,
          byVendorWs: byVendorWsRaw,
          branchPlant: branchPlantRaw,
          status,
          remarks: remarksRaw,
          bdClosedDate,
          normalBreakdownDays: computedNormal,
          demobBDDays,
          totalBreakdownDays,
          brNumber: brNumberRaw,
        },
        providedFields,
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
  };
}

export function parseExcelWorkbook(
  buffer: ArrayBuffer,
  fileName: string
): FleetWorkbookData {
  const payload = parseExcelWorkbookForMerge(buffer, fileName);
  return {
    masterList: payload.masterList?.map((i) => i.record) || [],
    documents: payload.documents?.map((i) => i.record) || [],
    pmServices: payload.pmServices?.map((i) => i.record) || [],
    breakdowns: payload.breakdowns?.map((i) => i.record) || [],
    listsSheet: payload.listsSheet,
    sourceFileName: payload.sourceFileName,
    lastImportedAt: new Date().toISOString(),
  };
}

export function exportFullWorkbook(data: FleetWorkbookData): void {
  const wb = XLSX.utils.book_new();

  // 1. MASTER LIST
  const masterRows = data.masterList.map((m, idx) => ({
    'SL NO': idx + 1,
    BRANCH: m.branchPlant,
    'FLEET NO': m.fleetNo && m.fleetNo !== 'NIL' ? m.fleetNo : m.unitNumber,
    'REG NO': m.regNo,
    'STS/HIRE/SUB': m.equipmentType,
    VENDER: m.company,
    'VEH / EQPT DESCRIPTION': m.description,
    CATEGORY: m.category,
    'Equipment Status': m.equipmentStatus,
    'Serial Number': m.serialNumber,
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
  const docRows = data.documents.map((d, idx) => {
    const fmt = (val?: string) => {
      if (!val || val === '*') return '*';
      if (val.toUpperCase() === 'AV') return 'AV';
      return formatDisplayDate(val);
    };
    const row: Record<string, string | number> = {
      'SL NO': idx + 1,
      BRANCH: d.branch || '',
      'FLEET NO': d.unitNumber || 'NIL',
      'REG NO': d.regNo,
      'STS/HIRE/SUB': d.hireSub || '',
      VENDER: d.company,
      MAKE: d.make || '',
      'VEH / EQPT DESCRIPTION': d.description,
      MODEL: d.model || '',
      CATEGORY: d.category || '',
      ROP: fmt(d.docs.ROP),
      RAS: fmt(d.docs.RAS),
      VOC: fmt(d.docs.VOC),
      DFMS: fmt(d.docs.DFMS),
      TP: fmt(d.docs.TP),
      'Load Test': fmt(d.docs['Load Test']),
      'WIRE ROPE': fmt(d.docs['WIRE ROPE']),
      'HAND RAIL MPI': fmt(d.docs['HAND RAIL MPI']),
      MPI: fmt(d.docs.MPI),
      IVMS: fmt(d.docs.IVMS),
      'Technical Specifcation': fmt(d.docs['Technical Specifcation']),
      'Civil Defance': fmt(d.docs['Civil Defance']),
      'Relife Value': fmt(d.docs['Relife Value']),
      'IVMS INSTALLED BY': d.ivmsInstalledBy || '*',
      'DFMS INSTALLED BY2': d.dfmsInstalledBy2 || '*',
      'SPEED LIMITER': fmt(d.docs['SPEED LIMITER']),
      'Center of Gravity': fmt(d.docs['Center of Gravity']),
      'MOB DATE': fmt(d.mobDate),
    };
    return row;
  });
  const wsDocs = XLSX.utils.json_to_sheet(docRows);
  XLSX.utils.book_append_sheet(wb, wsDocs, 'DOCUMENTS');

  // 3. PM SERVICE
  const pmRows = data.pmServices.map((p, idx) => ({
    'Sl.No': idx + 1,
    BRANCH: p.branch || '',
    'Fleet No': p.unitNumber,
    Description: p.description,
    'Equipment Status': p.equipmentStatus,
    'AV Location': p.avLocation,
    '2nd Confirmed By': p.secondConfirmedBy,
    'Last PM Service Date': p.lastPmDate ? formatDisplayDate(p.lastPmDate) : '',
    'NEXT PM Service Date': p.nextPmDate ? formatDisplayDate(p.nextPmDate) : '',
    'Type of Next PM service':
      p.nextPmType === 'STA REQUIRED_4TH' ? 'STA REQUIRED' : p.nextPmType,
    STATUS: p.status,
    Remark: p.remark,
  }));
  const wsPm = XLSX.utils.json_to_sheet(pmRows);
  XLSX.utils.book_append_sheet(wb, wsPm, 'PM SERVICE');

  // 4. BD
  const bdRows = data.breakdowns.map((b, idx) => {
    const liveDays = computeBreakdownDays(
      b.dateBD,
      b.bdClosedDate,
      b.totalBreakdownDays
    );
    return {
      'Sr No': idx + 1,
      'Fleet Code': b.fleetCode,
      'Make/ Model': b.makeModel,
      'Repair Type': b.repairType,
      'Repair Description': b.repairDescription,
      'Date B/D': b.dateBD ? formatDisplayDate(b.dateBD) : '',
      'Date In': b.dateIn ? formatDisplayDate(b.dateIn) : '',
      'Repair Location': b.repairLocation,
      'By Vendor WS': b.byVendorWs || '',
      'Branch Plant': b.branchPlant,
      Status: b.status,
      Remarks: b.remarks,
      'B/D Closed Date': b.bdClosedDate ? formatDisplayDate(b.bdClosedDate) : '',
      'Normal breakdown days': liveDays,
      'Demob B/D days': b.demobBDDays,
      'Total breakdown days': liveDays,
      'BR Number': b.brNumber,
    };
  });
  const wsBd = XLSX.utils.json_to_sheet(bdRows);
  XLSX.utils.book_append_sheet(wb, wsBd, 'BD');

  // 5. LISTS (preserve if imported, else generate standard lists)
  const listsObj = data.listsSheet || {
    DOCUMENTS: [...DOCUMENT_TYPES],
    CATEGORIES: ['STATIC EQUIPMENT', 'LIGHT VEHICLE', 'HEAVY VEHICLE', 'MOBILE EARTH MOVING EQUIPMENT', 'EARTH MOVING EQUIPMENT'],
    TYPES: ['STS', 'HIRE', 'SUB-CONT'],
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
  displayMode: 'MATCHING STATUS ONLY' | 'ALL DOCUMENTS',
  visibleDocTypes?: readonly DocumentType[]
): void {
  const wb = XLSX.utils.book_new();
  const activeDocTypes =
    visibleDocTypes && visibleDocTypes.length > 0
      ? visibleDocTypes
      : DOCUMENT_TYPES.filter((dt) =>
          units.some((u) => {
            const raw = (u.docRecord.docs[dt] || '').trim();
            const bucket = classifyExpiryDate(raw, filters.month, filters.year);
            if (displayMode === 'MATCHING STATUS ONLY') {
              const matchesDoc =
                filters.documentType === 'ALL' || filters.documentType === dt;
              return bucket !== null && matchesDoc && bucket === filters.listStatus;
            }
            return bucket !== null || raw.toUpperCase() === 'AV';
          })
        );

  const isMeaningful = (val?: string) => {
    const up = (val || '').trim().toUpperCase();
    return Boolean(up && up !== '—' && up !== '*' && up !== '-' && up !== 'NIL');
  };
  const showBranch = units.length === 0 || units.some((u) => isMeaningful(u.resolvedBranch));
  const showUnit = units.length === 0 || units.some((u) => isMeaningful(u.docRecord.unitNumber));
  const showReg = units.length === 0 || units.some((u) => isMeaningful(u.docRecord.regNo));
  const showVendor = units.length === 0 || units.some((u) => isMeaningful(u.resolvedVendor));

  const rows = units.map((u, idx) => {
    const row: Record<string, string | number> = {
      'SL#': idx + 1,
    };
    if (showBranch) row.BRANCH = u.resolvedBranch;
    if (showUnit) row['UNIT NO'] = u.docRecord.unitNumber;
    if (showReg) row['REG NO'] = u.docRecord.regNo;
    row.DESCRIPTION = u.docRecord.description;
    if (showVendor) row.VENDOR = u.resolvedVendor;

    for (const dt of activeDocTypes) {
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

export interface BreakdownExportItem {
  record: BreakdownRecord;
  srNo: number;
  liveDays: number;
}

export function exportBreakdownWorkbook(
  items: BreakdownExportItem[],
  summary: {
    monthLabel: string;
    statusFilter: string;
  }
): void {
  const wb = XLSX.utils.book_new();
  const rows = items.map(({ record: b, srNo, liveDays }) => ({
    Sr: srNo,
    'Fleet Code': b.fleetCode,
    'Make / Model': b.makeModel,
    Type: b.repairType,
    'Repair Description': b.repairDescription,
    'Date B/D': b.dateBD ? formatDisplayDate(b.dateBD) : '',
    'Date In': b.dateIn ? formatDisplayDate(b.dateIn) : '',
    Location: b.repairLocation,
    'By Vendor WS': b.byVendorWs || '',
    Branch: b.branchPlant || '',
    Status: b.status,
    'Closed Date': b.bdClosedDate ? formatDisplayDate(b.bdClosedDate) : '',
    Days: liveDays,
    'BR No': b.brNumber || '',
    Remarks: b.remarks || '',
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'BD');
  const safeMonth = summary.monthLabel.replace(/[^a-zA-Z0-9]+/g, '_');
  const safeStatus = summary.statusFilter.replace(/[^a-zA-Z0-9]+/g, '_');
  const stamp = toISODate(new Date());
  XLSX.writeFile(wb, `SOHAR_FLEETS_BD_${safeMonth}_${safeStatus}_${stamp}.xlsx`);
}
