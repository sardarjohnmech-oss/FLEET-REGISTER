import {
  BreakdownRecord,
  DOCUMENT_TYPES,
  DocumentRecord,
  DocumentType,
  FleetWorkbookData,
  MasterUnit,
  PMServiceRecord,
} from '../types/fleet';
import {
  createEmptyDocsMap,
  inferCategory,
  isSTSFleet,
  normalizeCategory,
  normalizeEquipmentType,
} from './fleetEngine';

export interface ImportMergeItem<T> {
  record: T;
  providedFields: Set<string>;
}

export interface TableMergeStats {
  added: number;
  updated: number;
}

export interface WorkbookMergePayload {
  masterList?: ImportMergeItem<MasterUnit>[];
  documents?: ImportMergeItem<DocumentRecord>[];
  pmServices?: ImportMergeItem<PMServiceRecord>[];
  breakdowns?: ImportMergeItem<BreakdownRecord>[];
  listsSheet?: Record<string, string[]>;
  sourceFileName: string;
}

export interface WorkbookMergeSummary {
  workbook: FleetWorkbookData;
  master: TableMergeStats;
  documents: TableMergeStats;
  pmServices: TableMergeStats;
  breakdowns: TableMergeStats;
  totalAdded: number;
  totalUpdated: number;
}

function norm(val: string | undefined | null): string {
  return (val || '').trim().toUpperCase();
}

function isMeaningfulId(val: string | undefined | null): boolean {
  const n = norm(val);
  return Boolean(n && n !== 'NIL' && n !== '-' && n !== 'N/A' && n !== '*');
}

export function mergeMasterListItems(
  existing: MasterUnit[],
  incoming: ImportMergeItem<MasterUnit>[]
): { records: MasterUnit[]; stats: TableMergeStats } {
  const result = existing.map((item) => ({ ...item }));
  let nextSl = result.reduce((max, m) => Math.max(max, m.slNo || 0), 0) + 1;
  let added = 0;
  let updated = 0;

  for (const { record: inc, providedFields } of incoming) {
    const incFleetNo = norm(inc.fleetNo);
    const incUnit = norm(inc.unitNumber);
    const incReg = norm(inc.regNo);
    const incSerial = norm(inc.serialNumber);

    let matchIdx = -1;
    const targetFleetId = isMeaningfulId(incUnit) ? incUnit : incFleetNo;
    if (isMeaningfulId(targetFleetId)) {
      matchIdx = result.findIndex((ex) => {
        const matchesUnitOrFleet =
          norm(ex.unitNumber) === targetFleetId ||
          (isMeaningfulId(ex.fleetNo) && norm(ex.fleetNo) === targetFleetId);
        if (!matchesUnitOrFleet) return false;
        const exReg = norm(ex.regNo);
        // If both have distinct valid registration numbers, treat as distinct vehicles
        if (isMeaningfulId(exReg) && isMeaningfulId(incReg) && exReg !== incReg) {
          return false;
        }
        return true;
      });
    }
    if (matchIdx === -1 && isMeaningfulId(incReg)) {
      matchIdx = result.findIndex((ex) => {
        if (!isMeaningfulId(ex.regNo) || norm(ex.regNo) !== incReg) return false;
        const exFleetId = isMeaningfulId(ex.unitNumber)
          ? norm(ex.unitNumber)
          : norm(ex.fleetNo);
        if (isMeaningfulId(exFleetId) && isMeaningfulId(targetFleetId) && exFleetId !== targetFleetId) {
          return false;
        }
        return true;
      });
    }
    if (matchIdx === -1 && isMeaningfulId(incSerial)) {
      matchIdx = result.findIndex(
        (ex) => isMeaningfulId(ex.serialNumber) && norm(ex.serialNumber) === incSerial
      );
    }

    if (matchIdx >= 0) {
      const ex = result[matchIdx];
      result[matchIdx] = {
        ...ex,
        company: providedFields.has('company') ? inc.company : ex.company,
        fleetNo: providedFields.has('fleetNo') ? inc.fleetNo : ex.fleetNo,
        unitNumber:
          providedFields.has('unitNumber') && isMeaningfulId(inc.unitNumber)
            ? inc.unitNumber
            : ex.unitNumber,
        regNo:
          providedFields.has('regNo') && isMeaningfulId(inc.regNo)
            ? inc.regNo
            : ex.regNo,
        serialNumber: providedFields.has('serialNumber')
          ? inc.serialNumber
          : ex.serialNumber,
        description: providedFields.has('description')
          ? inc.description
          : ex.description,
        category: providedFields.has('category') ? inc.category : ex.category,
        equipmentType: providedFields.has('equipmentType')
          ? inc.equipmentType
          : ex.equipmentType,
        equipmentStatus: providedFields.has('equipmentStatus')
          ? inc.equipmentStatus
          : ex.equipmentStatus,
        branchPlant: providedFields.has('branchPlant')
          ? inc.branchPlant
          : ex.branchPlant,
        businessUnit: providedFields.has('businessUnit')
          ? inc.businessUnit
          : ex.businessUnit,
        location: providedFields.has('location') ? inc.location : ex.location,
        project: providedFields.has('project') ? inc.project : ex.project,
        avLocation: providedFields.has('avLocation')
          ? inc.avLocation
          : ex.avLocation,
        firstConfirmedBy: providedFields.has('firstConfirmedBy')
          ? inc.firstConfirmedBy
          : ex.firstConfirmedBy,
        secondConfirmedBy: providedFields.has('secondConfirmedBy')
          ? inc.secondConfirmedBy
          : ex.secondConfirmedBy,
        remark: providedFields.has('remark') ? inc.remark : ex.remark,
      };
      updated++;
    } else {
      result.push({
        ...inc,
        id: inc.id || `ml-${Date.now()}-${nextSl}`,
        slNo: nextSl++,
      });
      added++;
    }
  }

  return { records: result, stats: { added, updated } };
}

export function mergeDocumentItems(
  existing: DocumentRecord[],
  incoming: ImportMergeItem<DocumentRecord>[]
): { records: DocumentRecord[]; stats: TableMergeStats } {
  const result = existing.map((item) => ({
    ...item,
    docs: { ...item.docs },
  }));
  let nextSl = result.reduce((max, d) => Math.max(max, d.slNo || 0), 0) + 1;
  let added = 0;
  let updated = 0;

  const initialCount = existing.length;
  const fallbackUsed = new Set<number>();

  for (const { record: inc, providedFields } of incoming) {
    const incReg = norm(inc.regNo);
    const incUnit = norm(inc.unitNumber);
    const incDesc = norm(inc.description);
    const incBranch = norm(inc.branch);

    let matchIdx = -1;

    // 1. Primary match by meaningful REG NO
    if (isMeaningfulId(incReg)) {
      matchIdx = result.findIndex(
        (ex) => isMeaningfulId(ex.regNo) && norm(ex.regNo) === incReg
      );
    }

    // 2. Match by meaningful Unit Number / Fleet No (if not conflicting on REG NO)
    if (matchIdx === -1 && isMeaningfulId(incUnit)) {
      matchIdx = result.findIndex((ex) => {
        const exReg = norm(ex.regNo);
        if (isMeaningfulId(exReg) && isMeaningfulId(incReg) && exReg !== incReg) {
          return false;
        }
        const exUnit = norm(ex.unitNumber);
        return exUnit === incUnit;
      });
    }

    // 3. Fallback match for unnumbered equipment only against pre-existing rows (so multiple new rows stay distinct lines)
    if (matchIdx === -1 && !isMeaningfulId(incReg) && !isMeaningfulId(incUnit) && incDesc) {
      matchIdx = result.findIndex(
        (ex, idx) =>
          idx < initialCount &&
          !fallbackUsed.has(idx) &&
          !isMeaningfulId(ex.regNo) &&
          !isMeaningfulId(ex.unitNumber) &&
          norm(ex.description) === incDesc &&
          (!incBranch || !norm(ex.branch) || norm(ex.branch) === incBranch)
      );
      if (matchIdx >= 0) {
        fallbackUsed.add(matchIdx);
      }
    }

    if (matchIdx >= 0) {
      const ex = result[matchIdx];
      const mergedDocs = { ...ex.docs } as Record<DocumentType, string>;
      for (const dt of DOCUMENT_TYPES) {
        const val = inc.docs[dt];
        if (val && val !== '*') {
          mergedDocs[dt] = val;
        }
      }

      result[matchIdx] = {
        ...ex,
        branch: providedFields.has('branch') ? inc.branch : ex.branch,
        company: providedFields.has('company') ? inc.company : ex.company,
        unitNumber:
          providedFields.has('explicitUnitNumber') && isMeaningfulId(inc.unitNumber)
            ? inc.unitNumber
            : !isMeaningfulId(ex.unitNumber) && isMeaningfulId(inc.unitNumber)
              ? inc.unitNumber
              : ex.unitNumber,
        regNo:
          providedFields.has('regNo') && isMeaningfulId(inc.regNo)
            ? inc.regNo
            : ex.regNo,
        description: providedFields.has('description')
          ? inc.description
          : ex.description,
        make: providedFields.has('make') ? inc.make : ex.make,
        hireSub: providedFields.has('hireSub') ? inc.hireSub : ex.hireSub,
        category: providedFields.has('category') ? inc.category : ex.category,
        model: providedFields.has('model') ? inc.model : ex.model,
        ivmsInstalledBy: providedFields.has('ivmsInstalledBy')
          ? inc.ivmsInstalledBy
          : ex.ivmsInstalledBy,
        dfmsInstalledBy2: providedFields.has('dfmsInstalledBy2')
          ? inc.dfmsInstalledBy2
          : ex.dfmsInstalledBy2,
        mobDate:
          providedFields.has('mobDate') && inc.mobDate && inc.mobDate !== '*'
            ? inc.mobDate
            : ex.mobDate,
        docs: mergedDocs,
      };
      updated++;
    } else {
      result.push({
        ...inc,
        id: inc.id || `doc-${Date.now()}-${nextSl}`,
        slNo: nextSl++,
      });
      added++;
    }
  }

  return { records: result, stats: { added, updated } };
}

export function mergePMServiceItems(
  existing: PMServiceRecord[],
  incoming: ImportMergeItem<PMServiceRecord>[]
): { records: PMServiceRecord[]; stats: TableMergeStats } {
  const result = existing.map((item) => ({ ...item }));
  let nextSl = result.reduce((max, p) => Math.max(max, p.slNo || 0), 0) + 1;
  let added = 0;
  let updated = 0;

  for (const { record: inc, providedFields } of incoming) {
    const incUnit = norm(inc.unitNumber);
    const incDesc = norm(inc.description);

    let matchIdx = -1;
    if (isMeaningfulId(incUnit)) {
      matchIdx = result.findIndex((ex) => norm(ex.unitNumber) === incUnit);
    } else if (incDesc) {
      matchIdx = result.findIndex(
        (ex) => norm(ex.unitNumber) === incUnit && norm(ex.description) === incDesc
      );
    }

    if (matchIdx >= 0) {
      const ex = result[matchIdx];
      result[matchIdx] = {
        ...ex,
        branch: providedFields.has('branch') ? inc.branch : ex.branch,
        description: providedFields.has('description')
          ? inc.description
          : ex.description,
        equipmentStatus: providedFields.has('equipmentStatus')
          ? inc.equipmentStatus
          : ex.equipmentStatus,
        avLocation: providedFields.has('avLocation')
          ? inc.avLocation
          : ex.avLocation,
        secondConfirmedBy: providedFields.has('secondConfirmedBy')
          ? inc.secondConfirmedBy
          : ex.secondConfirmedBy,
        lastPmDate: providedFields.has('lastPmDate')
          ? inc.lastPmDate
          : ex.lastPmDate,
        nextPmDate: providedFields.has('nextPmDate')
          ? inc.nextPmDate
          : ex.nextPmDate,
        nextPmType: providedFields.has('nextPmType')
          ? inc.nextPmType
          : ex.nextPmType,
        status: providedFields.has('status') ? inc.status : ex.status,
        remark: providedFields.has('remark') ? inc.remark : ex.remark,
      };
      updated++;
    } else {
      result.push({
        ...inc,
        id: inc.id || `pm-${Date.now()}-${nextSl}`,
        slNo: nextSl++,
      });
      added++;
    }
  }

  return { records: result, stats: { added, updated } };
}

export function mergeBreakdownItems(
  existing: BreakdownRecord[],
  incoming: ImportMergeItem<BreakdownRecord>[]
): { records: BreakdownRecord[]; stats: TableMergeStats } {
  const result = existing.map((item) => ({ ...item }));
  let nextSr = result.reduce((max, b) => Math.max(max, b.srNo || 0), 0) + 1;
  let added = 0;
  let updated = 0;

  for (const { record: inc, providedFields } of incoming) {
    const incBr = norm(inc.brNumber);
    const incFleet = norm(inc.fleetCode);
    const incDateBd = norm(inc.dateBD);
    const incDesc = norm(inc.repairDescription);

    let matchIdx = -1;
    if (isMeaningfulId(incBr)) {
      matchIdx = result.findIndex(
        (ex) => isMeaningfulId(ex.brNumber) && norm(ex.brNumber) === incBr
      );
    }
    if (matchIdx === -1 && isMeaningfulId(incFleet) && incDateBd) {
      matchIdx = result.findIndex(
        (ex) => norm(ex.fleetCode) === incFleet && norm(ex.dateBD) === incDateBd
      );
    }
    if (matchIdx === -1 && isMeaningfulId(incFleet) && incDesc) {
      matchIdx = result.findIndex(
        (ex) =>
          norm(ex.fleetCode) === incFleet &&
          norm(ex.repairDescription) === incDesc
      );
    }

    if (matchIdx >= 0) {
      const ex = result[matchIdx];
      result[matchIdx] = {
        ...ex,
        makeModel: providedFields.has('makeModel') ? inc.makeModel : ex.makeModel,
        repairType: providedFields.has('repairType')
          ? inc.repairType
          : ex.repairType,
        repairDescription: providedFields.has('repairDescription')
          ? inc.repairDescription
          : ex.repairDescription,
        dateBD: providedFields.has('dateBD') ? inc.dateBD : ex.dateBD,
        dateIn: providedFields.has('dateIn') ? inc.dateIn : ex.dateIn,
        repairLocation: providedFields.has('repairLocation')
          ? inc.repairLocation
          : ex.repairLocation,
        byVendorWs: providedFields.has('byVendorWs')
          ? inc.byVendorWs
          : ex.byVendorWs,
        branchPlant: providedFields.has('branchPlant')
          ? inc.branchPlant
          : ex.branchPlant,
        status: providedFields.has('status') ? inc.status : ex.status,
        remarks: providedFields.has('remarks') ? inc.remarks : ex.remarks,
        bdClosedDate: providedFields.has('bdClosedDate')
          ? inc.bdClosedDate
          : ex.bdClosedDate,
        normalBreakdownDays: providedFields.has('normalBreakdownDays')
          ? inc.normalBreakdownDays
          : ex.normalBreakdownDays,
        demobBDDays: providedFields.has('demobBDDays')
          ? inc.demobBDDays
          : ex.demobBDDays,
        totalBreakdownDays: providedFields.has('totalBreakdownDays')
          ? inc.totalBreakdownDays
          : ex.totalBreakdownDays,
        brNumber: providedFields.has('brNumber') ? inc.brNumber : ex.brNumber,
      };
      updated++;
    } else {
      result.push({
        ...inc,
        id: inc.id || `bd-${Date.now()}-${nextSr}`,
        srNo: nextSr++,
      });
      added++;
    }
  }

  return { records: result, stats: { added, updated } };
}

export function mapDocumentItemsToMasterItems(
  docItems: ImportMergeItem<DocumentRecord>[]
): ImportMergeItem<MasterUnit>[] {
  return docItems.map(({ record: doc, providedFields }, idx) => {
    const provided = new Set<string>();
    const hasBranch = providedFields.has('branch') && Boolean(doc.branch?.trim());
    const hasUnit =
      providedFields.has('explicitUnitNumber') && isMeaningfulId(doc.unitNumber);
    const hasReg = providedFields.has('regNo') && isMeaningfulId(doc.regNo);
    const hasVendor = providedFields.has('company') && Boolean(doc.company?.trim());
    const hasDesc = providedFields.has('description') && Boolean(doc.description?.trim());
    const hasCat = providedFields.has('category') && Boolean(doc.category?.trim());
    const hasHire = providedFields.has('hireSub') && Boolean(doc.hireSub?.trim());

    if (hasBranch) provided.add('branchPlant');
    if (hasUnit) {
      provided.add('fleetNo');
      provided.add('unitNumber');
    }
    if (hasReg) provided.add('regNo');
    if (hasVendor) provided.add('company');
    if (hasDesc) provided.add('description');
    if (hasCat) provided.add('category');
    if (hasHire) provided.add('equipmentType');

    const unitNum = isMeaningfulId(doc.unitNumber) ? doc.unitNumber : 'NIL';
    const company = hasVendor ? doc.company : '';

    return {
      record: {
        id: `ml-sync-${Date.now()}-${idx}-${unitNum || doc.regNo}`,
        slNo: doc.slNo || idx + 1,
        company,
        fleetNo: isMeaningfulId(unitNum) ? unitNum : undefined,
        unitNumber: unitNum,
        regNo: doc.regNo || 'NIL',
        serialNumber: '',
        description: hasDesc ? doc.description : '',
        category:
          normalizeCategory(doc.category) ||
          inferCategory(unitNum, doc.description || ''),
        equipmentType:
          hasHire || hasVendor ? normalizeEquipmentType(doc.hireSub, company) : '',
        equipmentStatus: '',
        branchPlant: hasBranch ? doc.branch || '' : '',
        businessUnit: '',
        location: '',
        project: '',
        avLocation: '',
        firstConfirmedBy: '',
        secondConfirmedBy: '',
        remark: '',
      },
      providedFields: provided,
    };
  });
}

export function mapMasterItemsToDocumentItems(
  masterItems: ImportMergeItem<MasterUnit>[]
): ImportMergeItem<DocumentRecord>[] {
  return masterItems.map(({ record: m, providedFields }, idx) => {
    const provided = new Set<string>();
    const effectiveFleet = isMeaningfulId(m.fleetNo)
      ? m.fleetNo!.trim().toUpperCase()
      : m.unitNumber;

    const hasBranch =
      providedFields.has('branchPlant') && Boolean(m.branchPlant?.trim());
    const hasFleet =
      (providedFields.has('fleetNo') || providedFields.has('unitNumber')) &&
      isMeaningfulId(effectiveFleet);
    const hasReg = providedFields.has('regNo') && isMeaningfulId(m.regNo);
    const hasType =
      providedFields.has('equipmentType') && Boolean(m.equipmentType?.trim());
    const hasVendor = providedFields.has('company') && Boolean(m.company?.trim());
    const hasDesc =
      providedFields.has('description') && Boolean(m.description?.trim());
    const hasCat = providedFields.has('category') && Boolean(m.category?.trim());

    if (hasBranch) provided.add('branch');
    if (hasFleet) provided.add('explicitUnitNumber');
    if (hasReg) provided.add('regNo');
    if (hasType) provided.add('hireSub');
    if (hasVendor) provided.add('company');
    if (hasDesc) provided.add('description');
    if (hasCat) provided.add('category');

    return {
      record: {
        id: `doc-sync-${Date.now()}-${idx}-${effectiveFleet || m.regNo}`,
        slNo: m.slNo || idx + 1,
        branch: hasBranch ? m.branchPlant : undefined,
        company: hasVendor ? m.company : '',
        unitNumber: isMeaningfulId(effectiveFleet) ? effectiveFleet : 'NIL',
        regNo: m.regNo || 'NIL',
        description: hasDesc ? m.description : '',
        hireSub: hasType ? m.equipmentType : undefined,
        category: hasCat ? m.category : undefined,
        docs: createEmptyDocsMap(),
      },
      providedFields: provided,
    };
  });
}

export function mergeWorkbookPayload(
  existing: FleetWorkbookData,
  payload: WorkbookMergePayload
): WorkbookMergeSummary {
  // Cross-sync matched columns bidirectionally so explicit sheet data takes precedence over derived cross-sync
  let nextMaster = existing.masterList;
  let masterStats: TableMergeStats = { added: 0, updated: 0 };

  if (payload.documents && payload.documents.length > 0) {
    const syncedFromDocs = mergeMasterListItems(
      nextMaster,
      mapDocumentItemsToMasterItems(payload.documents)
    );
    nextMaster = syncedFromDocs.records;
    masterStats = {
      added: masterStats.added + syncedFromDocs.stats.added,
      updated: masterStats.updated + syncedFromDocs.stats.updated,
    };
  }
  if (payload.masterList && payload.masterList.length > 0) {
    const explicitMaster = mergeMasterListItems(nextMaster, payload.masterList);
    nextMaster = explicitMaster.records;
    masterStats = {
      added: masterStats.added + explicitMaster.stats.added,
      updated: masterStats.updated + explicitMaster.stats.updated,
    };
  }

  let nextDocs = existing.documents;
  let docStats: TableMergeStats = { added: 0, updated: 0 };

  if (payload.masterList && payload.masterList.length > 0) {
    const syncedFromMaster = mergeDocumentItems(
      nextDocs,
      mapMasterItemsToDocumentItems(payload.masterList)
    );
    nextDocs = syncedFromMaster.records;
    docStats = {
      added: docStats.added + syncedFromMaster.stats.added,
      updated: docStats.updated + syncedFromMaster.stats.updated,
    };
  }
  if (payload.documents && payload.documents.length > 0) {
    const explicitDocs = mergeDocumentItems(nextDocs, payload.documents);
    nextDocs = explicitDocs.records;
    docStats = {
      added: docStats.added + explicitDocs.stats.added,
      updated: docStats.updated + explicitDocs.stats.updated,
    };
  }

  const hasExplicitPm = Boolean(payload.pmServices && payload.pmServices.length > 0);
  const pmRes = hasExplicitPm
    ? mergePMServiceItems(existing.pmServices, payload.pmServices!)
    : { records: existing.pmServices, stats: { added: 0, updated: 0 } };

  const bdRes = payload.breakdowns
    ? mergeBreakdownItems(existing.breakdowns, payload.breakdowns)
    : { records: existing.breakdowns, stats: { added: 0, updated: 0 } };

  const importedPmUnits = hasExplicitPm
    ? new Set(
        payload.pmServices!
          .map((item) => norm(item.record.unitNumber))
          .filter(Boolean)
      )
    : new Set<string>();
  const remainingSuppressed = (existing.suppressedPmUnits || []).filter(
    (u) => !importedPmUnits.has(norm(u))
  );

  const baseWorkbook: FleetWorkbookData = {
    masterList: nextMaster,
    documents: nextDocs,
    pmServices: pmRes.records,
    breakdowns: bdRes.records,
    listsSheet: payload.listsSheet || existing.listsSheet,
    sourceFileName: payload.sourceFileName || existing.sourceFileName,
    lastImportedAt: new Date().toISOString(),
    pmSyncDisabled: hasExplicitPm ? false : existing.pmSyncDisabled,
    suppressedPmUnits:
      remainingSuppressed.length > 0 ? remainingSuppressed : undefined,
  };

  const stsSync = syncSTSFleetsToPMServices(baseWorkbook);
  const pmAddedTotal = pmRes.stats.added + stsSync.added;
  const pmUpdatedTotal = pmRes.stats.updated + stsSync.updated;

  return {
    workbook: stsSync.workbook,
    master: masterStats,
    documents: docStats,
    pmServices: { added: pmAddedTotal, updated: pmUpdatedTotal },
    breakdowns: bdRes.stats,
    totalAdded:
      masterStats.added +
      docStats.added +
      pmAddedTotal +
      bdRes.stats.added,
    totalUpdated:
      masterStats.updated +
      docStats.updated +
      pmUpdatedTotal +
      bdRes.stats.updated,
  };
}

export function syncSTSFleetsToPMServices(
  workbook: FleetWorkbookData
): { workbook: FleetWorkbookData; added: number; updated: number } {
  if (workbook.pmSyncDisabled) {
    return { workbook, added: 0, updated: 0 };
  }

  const suppressedSet = new Set(
    (workbook.suppressedPmUnits || []).map((u) => norm(u)).filter(Boolean)
  );
  const pmItems: ImportMergeItem<PMServiceRecord>[] = [];
  const seenUnits = new Set<string>();

  const docIsSTSByUnit = new Set<string>();
  const docIsSTSByReg = new Set<string>();
  for (const d of workbook.documents) {
    if (!isSTSFleet(d.company, d.hireSub)) continue;
    const uKey = norm(d.unitNumber);
    const rKey = norm(d.regNo);
    if (isMeaningfulId(uKey)) docIsSTSByUnit.add(uKey);
    if (isMeaningfulId(rKey)) docIsSTSByReg.add(rKey);
  }

  // 1. Collect ALL STS fleets from Master Fleet List first (carries Branch, Status, AV Loc, 2nd Conf.)
  for (const m of workbook.masterList) {
    const mUnitKey = norm(m.unitNumber);
    const mFleetKey = norm(m.fleetNo);
    const mRegKey = norm(m.regNo);
    const eqTypeNorm = normalizeEquipmentType(m.equipmentType, m.company);
    const isMasterSTS =
      eqTypeNorm === 'STS' ||
      eqTypeNorm === 'P&E' ||
      eqTypeNorm === 'NON P&E' ||
      isSTSFleet(m.company, m.equipmentType) ||
      (eqTypeNorm !== 'HIRE' &&
        eqTypeNorm !== 'SUB-CONT' &&
        ((isMeaningfulId(mFleetKey) && docIsSTSByUnit.has(mFleetKey)) ||
          (isMeaningfulId(mUnitKey) && docIsSTSByUnit.has(mUnitKey)) ||
          (isMeaningfulId(mRegKey) && docIsSTSByReg.has(mRegKey))));
    if (!isMasterSTS) continue;
    const rawUnit = isMeaningfulId(m.fleetNo) ? m.fleetNo! : m.unitNumber;
    const unitNumber = isMeaningfulId(rawUnit)
      ? rawUnit.trim().toUpperCase()
      : isMeaningfulId(m.regNo)
        ? m.regNo.trim().toUpperCase()
        : '';
    if (!unitNumber || seenUnits.has(unitNumber) || suppressedSet.has(unitNumber)) {
      continue;
    }
    seenUnits.add(unitNumber);

    const provided = new Set<string>();
    if (m.branchPlant?.trim()) provided.add('branch');
    if (m.description?.trim()) provided.add('description');
    if (m.equipmentStatus?.trim()) provided.add('equipmentStatus');
    if (m.avLocation?.trim()) provided.add('avLocation');
    if (m.secondConfirmedBy?.trim()) provided.add('secondConfirmedBy');

    pmItems.push({
      record: {
        id: `pm-sts-${Date.now()}-${pmItems.length}-${unitNumber}`,
        slNo: pmItems.length + 1,
        branch: m.branchPlant?.trim() || undefined,
        unitNumber,
        description: m.description || '',
        equipmentStatus: m.equipmentStatus || '',
        avLocation: m.avLocation || '',
        secondConfirmedBy: m.secondConfirmedBy || '',
        lastPmDate: '',
        nextPmDate: '',
        nextPmType: 'STA REQUIRED',
        status: 'PENDING',
        remark: '',
      },
      providedFields: provided,
    });
  }

  // 2. Collect any additional STS fleets from Document Register Editor (DOCUMENTS)
  for (const d of workbook.documents) {
    if (!isSTSFleet(d.company, d.hireSub)) continue;
    const unitNumber = isMeaningfulId(d.unitNumber)
      ? d.unitNumber.trim().toUpperCase()
      : isMeaningfulId(d.regNo)
        ? d.regNo.trim().toUpperCase()
        : '';
    if (!unitNumber || seenUnits.has(unitNumber) || suppressedSet.has(unitNumber)) {
      continue;
    }
    seenUnits.add(unitNumber);

    const provided = new Set<string>();
    if (d.branch?.trim()) provided.add('branch');
    if (d.description?.trim()) provided.add('description');

    pmItems.push({
      record: {
        id: `pm-sts-${Date.now()}-${pmItems.length}-${unitNumber}`,
        slNo: pmItems.length + 1,
        branch: d.branch?.trim() || undefined,
        unitNumber,
        description: d.description || '',
        equipmentStatus: '',
        avLocation: '',
        secondConfirmedBy: '',
        lastPmDate: '',
        nextPmDate: '',
        nextPmType: 'STA REQUIRED',
        status: 'PENDING',
        remark: '',
      },
      providedFields: provided,
    });
  }

  if (pmItems.length === 0) {
    return { workbook, added: 0, updated: 0 };
  }

  // Track which units are explicitly non-STS so newly filtered HIRE/SUB-CONT aren't added
  const merged = mergePMServiceItems(workbook.pmServices, pmItems);
  const renumbered = merged.records.map((p, idx) => ({ ...p, slNo: idx + 1 }));

  return {
    workbook: {
      ...workbook,
      pmServices: renumbered,
    },
    added: merged.stats.added,
    updated: merged.stats.updated,
  };
}
