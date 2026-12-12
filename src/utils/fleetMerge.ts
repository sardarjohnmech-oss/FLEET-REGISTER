import {
  BreakdownRecord,
  DOCUMENT_TYPES,
  DocumentRecord,
  DocumentType,
  FleetWorkbookData,
  MasterUnit,
  PMServiceRecord,
} from '../types/fleet';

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
    const incUnit = norm(inc.unitNumber);
    const incReg = norm(inc.regNo);
    const incSerial = norm(inc.serialNumber);

    let matchIdx = -1;
    if (isMeaningfulId(incUnit)) {
      matchIdx = result.findIndex((ex) => {
        if (norm(ex.unitNumber) !== incUnit) return false;
        const exReg = norm(ex.regNo);
        // If both have distinct valid registration numbers, treat as distinct vehicles
        if (isMeaningfulId(exReg) && isMeaningfulId(incReg) && exReg !== incReg) {
          return false;
        }
        return true;
      });
    }
    if (matchIdx === -1 && isMeaningfulId(incReg)) {
      matchIdx = result.findIndex(
        (ex) => isMeaningfulId(ex.regNo) && norm(ex.regNo) === incReg
      );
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

  for (const { record: inc, providedFields } of incoming) {
    const incReg = norm(inc.regNo);
    const incUnit = norm(inc.unitNumber);
    const incModel = norm(inc.model);
    const incDesc = norm(inc.description);
    const incBranch = norm(inc.branch || 'PLS00015');
    const unitIsOnlyModel =
      !providedFields.has('explicitUnitNumber') &&
      Boolean(incModel) &&
      incUnit === incModel;

    let matchIdx = -1;

    // 1. Primary match by meaningful REG NO
    if (isMeaningfulId(incReg)) {
      matchIdx = result.findIndex(
        (ex) => isMeaningfulId(ex.regNo) && norm(ex.regNo) === incReg
      );
    }

    // 2. Match by meaningful Unit Number (if not conflicting on REG NO)
    if (matchIdx === -1 && isMeaningfulId(incUnit)) {
      matchIdx = result.findIndex((ex) => {
        const exReg = norm(ex.regNo);
        if (isMeaningfulId(exReg) && isMeaningfulId(incReg) && exReg !== incReg) {
          return false;
        }
        const exUnit = norm(ex.unitNumber);
        const exModel = norm(ex.model);

        if (unitIsOnlyModel) {
          // When sheet only has MODEL (not UNIT NO), avoid merging distinct units of same generic model
          const unitOrModelMatch = exUnit === incModel || (Boolean(exModel) && exModel === incModel);
          if (!unitOrModelMatch) return false;
          // If both lack regNo, require matching description and branch so distinct assets don't collide
          if (!isMeaningfulId(exReg) && !isMeaningfulId(incReg)) {
            const sameDesc = !incDesc || !norm(ex.description) || norm(ex.description) === incDesc;
            const sameBranch = norm(ex.branch || 'PLS00015') === incBranch;
            return sameDesc && sameBranch;
          }
          return true;
        }

        return exUnit === incUnit || (Boolean(exModel) && exModel === incUnit);
      });
    }

    // 3. Fallback match for equipment without REG NO or Unit No by description + branch + make/vendor
    if (matchIdx === -1 && !isMeaningfulId(incReg) && !isMeaningfulId(incUnit) && incDesc) {
      matchIdx = result.findIndex(
        (ex) =>
          !isMeaningfulId(ex.regNo) &&
          norm(ex.description) === incDesc &&
          norm(ex.branch || 'PLS00015') === incBranch
      );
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

export function mergeWorkbookPayload(
  existing: FleetWorkbookData,
  payload: WorkbookMergePayload
): WorkbookMergeSummary {
  const masterRes = payload.masterList
    ? mergeMasterListItems(existing.masterList, payload.masterList)
    : { records: existing.masterList, stats: { added: 0, updated: 0 } };

  const docRes = payload.documents
    ? mergeDocumentItems(existing.documents, payload.documents)
    : { records: existing.documents, stats: { added: 0, updated: 0 } };

  const pmRes = payload.pmServices
    ? mergePMServiceItems(existing.pmServices, payload.pmServices)
    : { records: existing.pmServices, stats: { added: 0, updated: 0 } };

  const bdRes = payload.breakdowns
    ? mergeBreakdownItems(existing.breakdowns, payload.breakdowns)
    : { records: existing.breakdowns, stats: { added: 0, updated: 0 } };

  return {
    workbook: {
      masterList: masterRes.records,
      documents: docRes.records,
      pmServices: pmRes.records,
      breakdowns: bdRes.records,
      listsSheet: payload.listsSheet || existing.listsSheet,
      sourceFileName: payload.sourceFileName || existing.sourceFileName,
      lastImportedAt: new Date().toISOString(),
    },
    master: masterRes.stats,
    documents: docRes.stats,
    pmServices: pmRes.stats,
    breakdowns: bdRes.stats,
    totalAdded:
      masterRes.stats.added +
      docRes.stats.added +
      pmRes.stats.added +
      bdRes.stats.added,
    totalUpdated:
      masterRes.stats.updated +
      docRes.stats.updated +
      pmRes.stats.updated +
      bdRes.stats.updated,
  };
}
