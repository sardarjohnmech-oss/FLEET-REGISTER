import {
  DOCUMENT_TYPES,
  DocumentRecord,
  DocumentType,
  EnrichedDocumentUnit,
  EquipmentType,
  EQUIPMENT_TYPES,
  EXPIRY_BUCKETS,
  ExpiryBucket,
  FLEET_CATEGORIES,
  FleetCategory,
  FleetWorkbookData,
  GlobalFilters,
  MasterUnit,
  MatchingDocItem,
} from '../types/fleet';
import { classifyExpiryDate, parseFleetDate } from './dateUtils';

const VALID_CATEGORIES = new Set<string>(FLEET_CATEGORIES);
const VALID_EQUIP_TYPES = new Set<string>(EQUIPMENT_TYPES);

export const DEFAULT_VENDORS = [
  'STS',
  'Resource Allocation LLC',
  'Mnathar Sad Bathin LilTijara',
  'Al Asfer Technical Services',
  'Sinan LLC',
  'Al Nahdha',
  'AL - KHANJRY TRANSPORT',
  'ALAMRAT NEW STAR',
  'AL MUZAN INTERNATIONAL',
];

export function normalizeCategory(raw: string | undefined | null): FleetCategory | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if (VALID_CATEGORIES.has(upper)) return upper as FleetCategory;
  if (upper.includes('STATIC')) return 'STATIC EQUIPMENT';
  if (upper.includes('LIGHT')) return 'LIGHT VEHICLE';
  if (upper.includes('HEAVY')) return 'HEAVY VEHICLE';
  if (upper.includes('MOBILE')) {
    return 'MOBILE EARTH MOVING EQUIPMENT';
  }
  if (upper.includes('EARTH')) {
    return 'EARTH MOVING EQUIPMENT';
  }
  return null;
}

export function normalizeEquipmentType(
  raw: string | undefined | null,
  company?: string
): EquipmentType {
  if (raw && raw.trim()) {
    const upper = raw.trim().toUpperCase();
    if (VALID_EQUIP_TYPES.has(upper)) return upper;
    if (
      upper === 'SUB CONT' ||
      upper === 'SUBCONT' ||
      upper === 'SUB' ||
      upper.includes('SUB-CONT') ||
      upper.includes('SUB CONT') ||
      upper.includes('SUBCON')
    ) {
      return 'SUB-CONT';
    }
    if (upper === 'STS') return 'STS';
    if (upper.includes('NON')) return 'NON P&E';
    if (upper.includes('HIRE') || upper.includes('RENT')) return 'HIRE';
    if (upper.includes('P&E')) return 'P&E';
    return upper;
  }
  const compUpper = (company || '').trim().toUpperCase();
  if (!compUpper) return '';
  if (compUpper === 'STS') return 'STS';
  return 'HIRE';
}

export function isSTSFleet(
  company: string | undefined | null,
  typeOrHireSub: string | undefined | null
): boolean {
  const t = (typeOrHireSub || '').trim().toUpperCase();
  const c = (company || '').trim().toUpperCase();
  if (
    t === 'STS' ||
    t === 'P&E' ||
    t === 'NON P&E' ||
    t === 'NON-P&E' ||
    t === 'NON P & E'
  ) {
    return true;
  }
  if (
    t === 'HIRE' ||
    t === 'SUB-CONT' ||
    t === 'SUB CONT' ||
    t === 'SUBCONT' ||
    t.includes('SUB-CONT') ||
    t.includes('HIRE')
  ) {
    return false;
  }
  return c === 'STS';
}

export function normalizeEquipmentStatus(
  raw: string | undefined | null
): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'AV';
  const upper = trimmed.toUpperCase();
  if (
    upper === 'DS' ||
    upper === 'STAND BY' ||
    upper === 'STANDBY' ||
    upper === 'STAND-BY'
  ) {
    return 'Stand By';
  }
  if (upper === 'AV' || upper === 'BD') return upper;
  return trimmed;
}

export function inferCategory(unitNumber: string, description: string): FleetCategory {
  const unit = (unitNumber || '').trim().toUpperCase();
  const desc = (description || '').trim().toUpperCase();

  // Unit prefix inference (check longer prefixes first)
  if (
    unit.startsWith('VRC') ||
    unit.startsWith('VRT') ||
    unit.startsWith('VR') ||
    unit.startsWith('SL')
  ) {
    return 'MOBILE EARTH MOVING EQUIPMENT';
  }
  if (
    unit.startsWith('EC') ||
    unit.startsWith('EG') ||
    unit.startsWith('EW') ||
    unit.startsWith('JC') ||
    unit.startsWith('VPC')
  ) {
    return 'STATIC EQUIPMENT';
  }
  if (unit.startsWith('VP') || unit.startsWith('VC')) {
    return 'LIGHT VEHICLE';
  }
  if (unit.startsWith('VB') || unit.startsWith('VT')) {
    return 'HEAVY VEHICLE';
  }

  // Description keyword inference
  if (
    desc.includes('BUS') ||
    desc.includes('TRAILER') ||
    desc.includes('PRIME MOVER') ||
    desc.includes('TIPPER') ||
    desc.includes('TRUCK') ||
    desc.includes('TANKER')
  ) {
    return 'HEAVY VEHICLE';
  }
  if (
    desc.includes('CRANE') ||
    desc.includes('FORKLIFT') ||
    desc.includes('TELEHANDLER') ||
    desc.includes('TELESCOPIC') ||
    desc.includes('LOADER') ||
    desc.includes('EXCAVATOR') ||
    desc.includes('ROLLER') ||
    desc.includes('JCB')
  ) {
    return 'MOBILE EARTH MOVING EQUIPMENT';
  }
  if (
    desc.includes('PICKUP') ||
    desc.includes('LAND CRUISER') ||
    desc.includes('PRADO') ||
    desc.includes('SALOON') ||
    desc.includes('COASTER') ||
    desc.includes('HIACE') ||
    desc.includes('SEDAN')
  ) {
    return 'LIGHT VEHICLE';
  }
  if (
    desc.includes('GENERATOR') ||
    desc.includes('COMPRESSOR') ||
    desc.includes('WELDING') ||
    desc.includes('COMPACTOR') ||
    desc.includes('TOWER LIGHT')
  ) {
    return 'STATIC EQUIPMENT';
  }

  return 'HEAVY VEHICLE';
}

export function buildMasterLookups(masterList: MasterUnit[]): {
  byUnit: Map<string, MasterUnit>;
  byReg: Map<string, MasterUnit>;
} {
  const byUnit = new Map<string, MasterUnit>();
  const byReg = new Map<string, MasterUnit>();

  for (const unit of masterList) {
    const uKey = unit.unitNumber.trim().toUpperCase();
    if (uKey && uKey !== 'NIL') {
      byUnit.set(uKey, unit);
    }
    const rKey = unit.regNo.trim().toUpperCase();
    if (rKey && rKey !== 'NIL') {
      byReg.set(rKey, unit);
    }
  }

  return { byUnit, byReg };
}

export function resolveEnrichedUnits(data: FleetWorkbookData): EnrichedDocumentUnit[] {
  const { byUnit, byReg } = buildMasterLookups(data.masterList);

  return data.documents.map((docRecord) => {
    const uKey = docRecord.unitNumber.trim().toUpperCase();
    const rKey = docRecord.regNo.trim().toUpperCase();

    let masterUnit: MasterUnit | undefined;
    if (uKey && uKey !== 'NIL') {
      masterUnit = byUnit.get(uKey);
    }
    if (!masterUnit && rKey && rKey !== 'NIL') {
      masterUnit = byReg.get(rKey);
    }

    const resolvedCategory =
      normalizeCategory(docRecord.category) ||
      masterUnit?.category ||
      inferCategory(docRecord.unitNumber, docRecord.description);
    const resolvedVendor = (docRecord.company || masterUnit?.company || '').trim();
    const resolvedEquipmentType = docRecord.hireSub?.trim()
      ? normalizeEquipmentType(docRecord.hireSub, resolvedVendor)
      : masterUnit?.equipmentType
        ? normalizeEquipmentType(masterUnit.equipmentType, resolvedVendor)
        : normalizeEquipmentType(undefined, resolvedVendor);
    const resolvedBranch = (
      sanitizeBranchValue(docRecord.branch) ||
      sanitizeBranchValue(masterUnit?.branchPlant) ||
      ''
    ).trim();

    return {
      docRecord,
      masterUnit,
      resolvedCategory,
      resolvedEquipmentType,
      resolvedVendor,
      resolvedBranch,
    };
  });
}

export function getUniqueVendors(data: FleetWorkbookData): string[] {
  const set = new Set<string>(DEFAULT_VENDORS);
  for (const m of data.masterList) {
    if (m.company.trim()) set.add(m.company.trim());
  }
  for (const d of data.documents) {
    if (d.company.trim()) set.add(d.company.trim());
  }
  return Array.from(set);
}

export function sanitizeBranchValue(val: string | undefined | null): string {
  const trimmed = (val || '').trim();
  const upper = trimmed.toUpperCase();
  if (
    !upper ||
    upper === '-' ||
    upper === '—' ||
    upper === '*' ||
    upper === 'NIL' ||
    upper === 'N/A' ||
    upper === 'NA' ||
    upper === 'NONE' ||
    upper === 'NULL'
  ) {
    return '';
  }
  return trimmed;
}

function isValidBranchToken(val: string | undefined | null): string | null {
  const cleaned = sanitizeBranchValue(val);
  return cleaned ? cleaned.toUpperCase() : null;
}

export function buildUnitBranchMap(data: FleetWorkbookData): Map<string, string> {
  const map = new Map<string, string>();
  for (const d of data.documents) {
    const br = sanitizeBranchValue(d.branch);
    if (!br) continue;
    const uKey = (d.unitNumber || '').trim().toUpperCase();
    const rKey = (d.regNo || '').trim().toUpperCase();
    if (uKey && uKey !== 'NIL') map.set(uKey, br);
    if (rKey && rKey !== 'NIL' && !map.has(rKey)) map.set(rKey, br);
  }
  for (const m of data.masterList) {
    const br = sanitizeBranchValue(m.branchPlant);
    if (!br) continue;
    const k1 = (m.fleetNo || '').trim().toUpperCase();
    const k2 = (m.unitNumber || '').trim().toUpperCase();
    const k3 = (m.regNo || '').trim().toUpperCase();
    if (k1 && k1 !== 'NIL') map.set(k1, br);
    if (k2 && k2 !== 'NIL') map.set(k2, br);
    if (k3 && k3 !== 'NIL' && !map.has(k3)) map.set(k3, br);
  }
  return map;
}

export function resolvePMBranch(
  pm: { branch?: string; unitNumber: string },
  unitBranchMap: Map<string, string>
): string {
  const direct = sanitizeBranchValue(pm.branch);
  if (direct) return direct;
  const key = (pm.unitNumber || '').trim().toUpperCase();
  return (key && key !== 'NIL' ? unitBranchMap.get(key) : undefined) || '';
}

export function resolveBreakdownBranch(
  bd: { branchPlant?: string; fleetCode: string },
  unitBranchMap: Map<string, string>
): string {
  const direct = sanitizeBranchValue(bd.branchPlant);
  if (direct) return direct;
  const key = (bd.fleetCode || '').trim().toUpperCase();
  return (key && key !== 'NIL' ? unitBranchMap.get(key) : undefined) || '';
}

export function getUniqueBranches(
  data: FleetWorkbookData,
  activeTab?: string
): string[] {
  const set = new Set<string>();
  const unitBranchMap = buildUnitBranchMap(data);

  const addMasterBranches = () => {
    for (const m of data.masterList) {
      const br = isValidBranchToken(m.branchPlant);
      if (br) set.add(br);
    }
  };

  const addDocumentBranches = () => {
    const { byUnit, byReg } = buildMasterLookups(data.masterList);
    for (const d of data.documents) {
      let br = isValidBranchToken(d.branch);
      if (!br) {
        const uKey = d.unitNumber.trim().toUpperCase();
        const rKey = d.regNo.trim().toUpperCase();
        const mu =
          (uKey && uKey !== 'NIL' ? byUnit.get(uKey) : undefined) ||
          (rKey && rKey !== 'NIL' ? byReg.get(rKey) : undefined);
        br = isValidBranchToken(mu?.branchPlant);
      }
      if (br) set.add(br);
    }
  };

  const addPMBranches = () => {
    for (const pm of data.pmServices) {
      const br = isValidBranchToken(resolvePMBranch(pm, unitBranchMap));
      if (br) set.add(br);
    }
  };

  const addBreakdownBranches = () => {
    for (const b of data.breakdowns) {
      const br = isValidBranchToken(resolveBreakdownBranch(b, unitBranchMap));
      if (br) set.add(br);
    }
  };

  if (activeTab === 'MASTER') {
    addMasterBranches();
  } else if (activeTab === 'DOCUMENTS') {
    addDocumentBranches();
  } else if (activeTab === 'PM SERVICE') {
    addPMBranches();
  } else if (activeTab === 'BD') {
    addBreakdownBranches();
  } else if (activeTab === 'DOWN LIST') {
    addDocumentBranches();
  } else {
    addMasterBranches();
    addDocumentBranches();
    addPMBranches();
    addBreakdownBranches();
  }

  return Array.from(set).sort();
}

export function getUniqueEquipmentTypes(data: FleetWorkbookData): string[] {
  const set = new Set<string>(EQUIPMENT_TYPES);
  for (const m of data.masterList) {
    if (m.equipmentType?.trim()) {
      set.add(normalizeEquipmentType(m.equipmentType, m.company));
    }
  }
  for (const d of data.documents) {
    if (d.hireSub?.trim()) {
      set.add(normalizeEquipmentType(d.hireSub, d.company));
    }
  }
  return Array.from(set);
}

export function matchesVendorTypeSearch(
  vendor: string,
  equipmentType: EquipmentType,
  unitNumber: string,
  regNo: string,
  description: string,
  filters: GlobalFilters,
  branch?: string
): boolean {
  if (filters.branch && filters.branch !== 'ALL') {
    const resolvedBranch = sanitizeBranchValue(branch).toLowerCase();
    if (resolvedBranch !== filters.branch.trim().toLowerCase()) {
      return false;
    }
  }
  if (filters.vendor !== 'ALL') {
    if (vendor.trim().toLowerCase() !== filters.vendor.trim().toLowerCase()) {
      return false;
    }
  }
  if (filters.equipmentType !== 'ALL') {
    const targetType = filters.equipmentType.trim().toUpperCase();
    const actualType = equipmentType.trim().toUpperCase();
    if (targetType === 'STS') {
      if (actualType !== 'STS' && actualType !== 'P&E' && actualType !== 'NON P&E') {
        return false;
      }
    } else if (actualType !== targetType) {
      return false;
    }
  }
  if (filters.searchQuery.trim()) {
    const q = filters.searchQuery.trim().toLowerCase();
    const hay = `${unitNumber} ${regNo} ${description} ${vendor} ${branch || ''}`.toLowerCase();
    if (!hay.includes(q)) return false;
  }
  return true;
}

export interface DocumentMatrixRow {
  documentType: DocumentType;
  expiredBeforeMonth: number;
  expiringInMonth: number;
  expiringNextMonth: number;
  validLater: number;
  totalActiveDocs: number;
}

export interface FleetCategoryMatrixRow {
  category: FleetCategory;
  sts: number;
  hire: number;
  subCont: number;
  total: number;
}

export interface DescriptionBreakdownRow {
  description: string;
  sts: number;
  hire: number;
  subCont: number;
  total: number;
}

export interface DashboardComputation {
  totalUnits: number;
  unitsWithExpiryInMonth: number;
  docsExpiringInMonth: number;
  expiredBeforeMonth: number;
  expiringNextMonth: number;
  validLater: number;
  docMatrix: DocumentMatrixRow[];
  docTotals: Omit<DocumentMatrixRow, 'documentType'>;
  categoryMatrix: FleetCategoryMatrixRow[];
  categoryTotals: Omit<FleetCategoryMatrixRow, 'category'>;
  matchingItems: MatchingDocItem[];
  downListUnits: EnrichedDocumentUnit[];
}

function buildDocHireSubLookup(documents: DocumentRecord[]): {
  byUnit: Map<string, EquipmentType>;
  byReg: Map<string, EquipmentType>;
} {
  const byUnit = new Map<string, EquipmentType>();
  const byReg = new Map<string, EquipmentType>();
  for (const d of documents) {
    if (!d.hireSub?.trim()) continue;
    const normType = normalizeEquipmentType(d.hireSub, d.company);
    const uKey = d.unitNumber.trim().toUpperCase();
    if (uKey && uKey !== 'NIL') byUnit.set(uKey, normType);
    const rKey = d.regNo.trim().toUpperCase();
    if (rKey && rKey !== 'NIL') byReg.set(rKey, normType);
  }
  return { byUnit, byReg };
}

export function resolveMasterEquipmentType(
  m: MasterUnit,
  docLookup: { byUnit: Map<string, EquipmentType>; byReg: Map<string, EquipmentType> }
): EquipmentType {
  const normalizedMaster = normalizeEquipmentType(m.equipmentType, m.company);
  if (normalizedMaster === 'STS' || normalizedMaster === 'SUB-CONT') {
    return normalizedMaster;
  }
  const uKey = m.unitNumber.trim().toUpperCase();
  const rKey = m.regNo.trim().toUpperCase();
  const docType =
    (uKey && uKey !== 'NIL' ? docLookup.byUnit.get(uKey) : undefined) ||
    (rKey && rKey !== 'NIL' ? docLookup.byReg.get(rKey) : undefined);
  if (docType && (docType === 'STS' || docType === 'SUB-CONT')) {
    return docType;
  }
  return normalizedMaster;
}

export function computeDashboardMetrics(
  data: FleetWorkbookData,
  filters: GlobalFilters
): DashboardComputation {
  const enrichedUnits = resolveEnrichedUnits(data);
  const docHireLookup = buildDocHireSubLookup(data.documents);

  // Filter master list for Total Units & Fleet Count by Category
  const filteredMaster = data.masterList
    .map((m) => ({
      master: m,
      resolvedType: resolveMasterEquipmentType(m, docHireLookup),
    }))
    .filter(({ master: m, resolvedType }) =>
      matchesVendorTypeSearch(
        m.company,
        resolvedType,
        m.unitNumber,
        m.regNo,
        m.description,
        filters,
        m.branchPlant
      )
    );

  // Filter document register units by Branch, Vendor, Type, and Search
  const filteredDocUnits = enrichedUnits.filter((u) =>
    matchesVendorTypeSearch(
      u.resolvedVendor,
      u.resolvedEquipmentType,
      u.docRecord.unitNumber,
      u.docRecord.regNo,
      u.docRecord.description,
      filters,
      u.resolvedBranch
    )
  );

  // Build Document-Wise Compliance Matrix
  const matrixMap = new Map<DocumentType, DocumentMatrixRow>();
  for (const dt of DOCUMENT_TYPES) {
    matrixMap.set(dt, {
      documentType: dt,
      expiredBeforeMonth: 0,
      expiringInMonth: 0,
      expiringNextMonth: 0,
      validLater: 0,
      totalActiveDocs: 0,
    });
  }

  const unitsDueInMonthSet = new Set<string>();
  const matchingItems: MatchingDocItem[] = [];
  const downListUnits: EnrichedDocumentUnit[] = [];

  for (const unit of filteredDocUnits) {
    let unitHasMonthExpiry = false;
    let unitMatchesActiveFilter = false;

    for (const dt of DOCUMENT_TYPES) {
      const rawDate = unit.docRecord.docs[dt];
      const bucket = classifyExpiryDate(rawDate, filters.month, filters.year);
      if (!bucket) continue;

      const row = matrixMap.get(dt)!;
      row.totalActiveDocs += 1;

      if (bucket === 'Expired before month') {
        row.expiredBeforeMonth += 1;
      } else if (bucket === 'Expiring in month') {
        row.expiringInMonth += 1;
        unitHasMonthExpiry = true;
      } else if (bucket === 'Expiring next month') {
        row.expiringNextMonth += 1;
      } else {
        row.validLater += 1;
      }

      const matchesDocFilter =
        filters.documentType === 'ALL' || filters.documentType === dt;
      const matchesBucketFilter = bucket === filters.listStatus;

      if (matchesDocFilter && matchesBucketFilter) {
        unitMatchesActiveFilter = true;
        const iso = parseFleetDate(rawDate) || rawDate;
        matchingItems.push({
          unit,
          docType: dt,
          expiryDate: iso,
          bucket,
        });
      }
    }

    if (unitHasMonthExpiry) {
      unitsDueInMonthSet.add(unit.docRecord.id);
    }
    if (unitMatchesActiveFilter) {
      downListUnits.push(unit);
    }
  }

  // Sort matchingItems by Document type order, then expiry date ascending
  matchingItems.sort((a, b) => {
    const idxA = DOCUMENT_TYPES.indexOf(a.docType);
    const idxB = DOCUMENT_TYPES.indexOf(b.docType);
    if (idxA !== idxB) return idxA - idxB;
    return a.expiryDate.localeCompare(b.expiryDate);
  });

  const docMatrix = DOCUMENT_TYPES.map((dt) => matrixMap.get(dt)!);
  const docTotals = docMatrix.reduce(
    (acc, r) => ({
      expiredBeforeMonth: acc.expiredBeforeMonth + r.expiredBeforeMonth,
      expiringInMonth: acc.expiringInMonth + r.expiringInMonth,
      expiringNextMonth: acc.expiringNextMonth + r.expiringNextMonth,
      validLater: acc.validLater + r.validLater,
      totalActiveDocs: acc.totalActiveDocs + r.totalActiveDocs,
    }),
    {
      expiredBeforeMonth: 0,
      expiringInMonth: 0,
      expiringNextMonth: 0,
      validLater: 0,
      totalActiveDocs: 0,
    }
  );

  // Fleet Count by Category & Type (uses MASTER LIST if populated/matched, else enriched doc units)
  const categorySource =
    filteredMaster.length > 0 ||
    (data.masterList.length > 0 && filteredDocUnits.length === 0)
      ? filteredMaster.map(({ master: m, resolvedType }) => ({
          category: m.category,
          equipmentType: resolvedType,
        }))
      : filteredDocUnits.map((u) => ({
          category: u.resolvedCategory,
          equipmentType: u.resolvedEquipmentType,
        }));

  const catMap = new Map<FleetCategory, FleetCategoryMatrixRow>();
  for (const cat of FLEET_CATEGORIES) {
    catMap.set(cat, {
      category: cat,
      sts: 0,
      hire: 0,
      subCont: 0,
      total: 0,
    });
  }

  for (const item of categorySource) {
    const row = catMap.get(item.category);
    if (!row) continue;
    const t = item.equipmentType.trim().toUpperCase();
    if (t === 'P&E' || t === 'NON P&E' || t === 'STS') row.sts += 1;
    else if (t === 'SUB-CONT') row.subCont += 1;
    else row.hire += 1;
    row.total += 1;
  }

  const categoryMatrix = FLEET_CATEGORIES.map((c) => catMap.get(c)!);
  const categoryTotals = categoryMatrix.reduce(
    (acc, r) => ({
      sts: acc.sts + r.sts,
      hire: acc.hire + r.hire,
      subCont: acc.subCont + r.subCont,
      total: acc.total + r.total,
    }),
    { sts: 0, hire: 0, subCont: 0, total: 0 }
  );

  return {
    totalUnits: categoryTotals.total,
    unitsWithExpiryInMonth: unitsDueInMonthSet.size,
    docsExpiringInMonth: docTotals.expiringInMonth,
    expiredBeforeMonth: docTotals.expiredBeforeMonth,
    expiringNextMonth: docTotals.expiringNextMonth,
    validLater: docTotals.validLater,
    docMatrix,
    docTotals,
    categoryMatrix,
    categoryTotals,
    matchingItems,
    downListUnits,
  };
}

export function computeDescriptionBreakdown(
  data: FleetWorkbookData,
  filters: GlobalFilters,
  selectedCategory: FleetCategory
): { rows: DescriptionBreakdownRow[]; totals: Omit<DescriptionBreakdownRow, 'description'> } {
  const map = new Map<string, DescriptionBreakdownRow>();
  const docHireLookup = buildDocHireSubLookup(data.documents);

  const filteredMaster = data.masterList
    .map((m) => ({
      master: m,
      resolvedType: resolveMasterEquipmentType(m, docHireLookup),
    }))
    .filter(({ master: m, resolvedType }) =>
      matchesVendorTypeSearch(
        m.company,
        resolvedType,
        m.unitNumber,
        m.regNo,
        m.description,
        filters,
        m.branchPlant
      )
    );

  const filteredDocs = resolveEnrichedUnits(data).filter((u) =>
    matchesVendorTypeSearch(
      u.resolvedVendor,
      u.resolvedEquipmentType,
      u.docRecord.unitNumber,
      u.docRecord.regNo,
      u.docRecord.description,
      filters,
      u.resolvedBranch
    )
  );

  const source =
    filteredMaster.length > 0 ||
    (data.masterList.length > 0 && filteredDocs.length === 0)
      ? filteredMaster.map(({ master: m, resolvedType }) => ({
          category: m.category,
          description: m.description || 'UNSPECIFIED',
          equipmentType: resolvedType,
        }))
      : filteredDocs.map((u) => ({
          category: u.resolvedCategory,
          description: u.docRecord.description || 'UNSPECIFIED',
          equipmentType: u.resolvedEquipmentType,
        }));

  for (const item of source) {
    if (item.category !== selectedCategory) continue;
    const descKey = item.description.trim().toUpperCase() || 'UNSPECIFIED';
    if (!map.has(descKey)) {
      map.set(descKey, {
        description: descKey,
        sts: 0,
        hire: 0,
        subCont: 0,
        total: 0,
      });
    }
    const row = map.get(descKey)!;
    const t = item.equipmentType.trim().toUpperCase();
    if (t === 'P&E' || t === 'NON P&E' || t === 'STS') row.sts += 1;
    else if (t === 'SUB-CONT') row.subCont += 1;
    else row.hire += 1;
    row.total += 1;
  }

  const rows = Array.from(map.values()).sort((a, b) => b.total - a.total || a.description.localeCompare(b.description));
  const totals = rows.reduce(
    (acc, r) => ({
      sts: acc.sts + r.sts,
      hire: acc.hire + r.hire,
      subCont: acc.subCont + r.subCont,
      total: acc.total + r.total,
    }),
    { sts: 0, hire: 0, subCont: 0, total: 0 }
  );

  return { rows, totals };
}

export function createEmptyDocsMap(): Record<DocumentType, string> {
  const docs = {} as Record<DocumentType, string>;
  for (const dt of DOCUMENT_TYPES) {
    docs[dt] = '*';
  }
  return docs;
}

export function getBucketBadgeClasses(bucket: ExpiryBucket): {
  bg: string;
  text: string;
  border: string;
  label: string;
} {
  switch (bucket) {
    case 'Expired before month':
      return {
        bg: 'bg-[#FEF2F2]',
        text: 'text-[#DC2626]',
        border: 'border-red-200',
        label: 'Expired',
      };
    case 'Expiring in month':
      return {
        bg: 'bg-[#FFFBEB]',
        text: 'text-[#D97706]',
        border: 'border-amber-200',
        label: 'Expiring',
      };
    case 'Expiring next month':
      return {
        bg: 'bg-[#EFF6FF]',
        text: 'text-[#2563EB]',
        border: 'border-blue-200',
        label: 'Next Month',
      };
    case 'Valid later':
      return {
        bg: 'bg-[#F0FDF4]',
        text: 'text-[#16A34A]',
        border: 'border-emerald-200',
        label: 'Valid',
      };
  }
}

export function getBucketOrderIndex(bucket: ExpiryBucket): number {
  return EXPIRY_BUCKETS.indexOf(bucket);
}

const KNOWN_MAKES = [
  'ASHOK LEYLAND',
  'ATLAS COPCO',
  'ATLAS CO',
  'MITSUBISHI',
  'CATERPILLAR',
  'TOYOTA',
  'TADANO',
  'KOMATSU',
  'MANITOU',
  'HYUNDAI',
  'GORICA',
  'MAMMUT',
  'MILLER',
  'PERKINS',
  'KUBOTA',
  'ISUZU',
  'NISSAN',
  'HONDA',
  'ASTRA',
  'HINO',
  'XCMG',
  'JCB',
  'CAT',
  'MAN',
  'UD',
];

export function inferMake(description: string): string {
  const upper = (description || '').trim().toUpperCase();
  if (!upper) return '—';
  for (const brand of KNOWN_MAKES) {
    if (brand === 'MAN') {
      if (/\bMAN\b/.test(upper)) return 'MAN';
      continue;
    }
    if (brand === 'UD') {
      if (/\bUD\b/.test(upper) || upper.includes('-UD')) return 'UD';
      continue;
    }
    if (brand === 'CAT') {
      if (/\bCAT\b/.test(upper)) return 'CAT';
      continue;
    }
    if (upper.includes(brand)) {
      return brand === 'ATLAS CO' ? 'ATLAS COPCO' : brand;
    }
  }
  if (upper.includes('HIN') || upper.includes('DUTRO')) return 'HINO';
  if (upper.includes('LAND CRUISER') || upper.includes('PRADO') || upper.includes('HILUX') || upper.includes('COASTER')) {
    return 'TOYOTA';
  }
  if (upper.includes('MTX')) return 'MANITOU';
  return '—';
}

export function inferModel(description: string, unitNumber?: string): string {
  const upper = (description || '').trim().toUpperCase();
  if (upper) {
    const modelPatterns: Array<[RegExp, string]> = [
      [/\bHILUX\b/, 'HILUX'],
      [/\bPRADO\b/, 'PRADO'],
      [/\bLAND CRUISER\b/, 'LAND CRUISER'],
      [/\bCOASTER\b/, 'COASTER'],
      [/\bROSA\b/, 'ROSA'],
      [/\bL200\b/, 'L200'],
      [/\bCANTER\b/, 'CANTER'],
      [/\bDUTRO\b/, 'DUTRO'],
      [/\bXZU\s*720L\b|\bHINXU720L\b/, 'XZU720L'],
      [/\bHINOXZU6\b/, 'XZU6'],
      [/\bHD9\b/, 'HD9 6X4'],
      [/\bACCORD\b/, 'ACCORD'],
      [/\bMTX[- ]?1840\b/, 'MTX1840'],
      [/\bC3\.3\b/, 'C3.3'],
      [/\b352\s*CFM\b/, '352CFM'],
      [/\b2500\s*IG\b/, '2500IG'],
      [/\b3500\s*IG\b/, '3500IG'],
      [/\b66 SEATER\b/, '66 SEATER'],
      [/\b40FT\b/, '40FT'],
      [/\b(\d+\s*TON)\b/, '$1'],
      [/\b(\d+\s*KVA)\b/, '$1'],
    ];
    for (const [rx, out] of modelPatterns) {
      const m = rx.exec(upper);
      if (m) {
        return out === '$1' ? m[1].replace(/\s+/g, ' ') : out;
      }
    }
  }
  if (unitNumber && unitNumber !== 'NIL') return unitNumber;
  return '—';
}

export function getAllRegisterExpiryValues(rec: DocumentRecord): string[] {
  return DOCUMENT_TYPES.map((dt) => rec.docs[dt] || '*');
}

const FLEET_KEY_PLACEHOLDERS = new Set([
  '',
  'NIL',
  'NA',
  'N/A',
  '—',
  '-',
  '*',
  'NONE',
  'NULL',
]);

export function normalizeFleetKey(val: string | undefined | null): string {
  const upper = (val || '').trim().toUpperCase();
  if (FLEET_KEY_PLACEHOLDERS.has(upper)) return '';
  return upper;
}

export function findDuplicateDocumentUnit(
  documents: DocumentRecord[],
  unitNumber: string | undefined | null,
  excludeId?: string
): DocumentRecord | undefined {
  const key = normalizeFleetKey(unitNumber);
  if (!key) return undefined;
  return documents.find(
    (d) => d.id !== excludeId && normalizeFleetKey(d.unitNumber) === key
  );
}

export function findDuplicateMasterUnit(
  masterList: MasterUnit[],
  fleetNo: string | undefined | null,
  excludeId?: string
): MasterUnit | undefined {
  const key = normalizeFleetKey(fleetNo);
  if (!key) return undefined;
  return masterList.find((m) => {
    if (m.id === excludeId) return false;
    const fKey = normalizeFleetKey(m.fleetNo);
    const uKey = normalizeFleetKey(m.unitNumber);
    return fKey === key || uKey === key;
  });
}

