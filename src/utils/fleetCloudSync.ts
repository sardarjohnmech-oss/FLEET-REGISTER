import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BreakdownRecord,
  BreakdownStatus,
  DOCUMENT_TYPES,
  DocumentRecord,
  DocumentType,
  FLEET_CATEGORIES,
  FleetCategory,
  FleetWorkbookData,
  MasterUnit,
  PMServiceRecord,
  PMStatus,
  RepairType,
} from '../types/fleet';
import { db, handleFirestoreError, OperationType } from '../firebase';

const VALID_CATEGORIES = new Set<string>(FLEET_CATEGORIES);
const VALID_PM_STATUS = new Set<string>(['PENDING', 'COMPLETED']);
const VALID_REPAIR_TYPES = new Set<string>(['MIN', 'MJR', 'Accident']);
const VALID_BD_STATUS = new Set<string>(['UP', 'WC']);

const MAX_QUERY_LIMIT = 2000;
const MAX_BATCH_OPS = 380;

export function toSafeDocId(rawId: string, prefix: string): string {
  const cleaned = (rawId || '')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!cleaned) {
    return `${prefix}-${Date.now()}`;
  }
  return cleaned.slice(0, 120);
}

function clampStr(val: unknown, maxLen: number): string {
  if (val === undefined || val === null) return '';
  return String(val).slice(0, maxLen);
}

function clampNum(val: unknown, minVal: number, maxVal: number): number {
  const n = Number(val);
  if (!Number.isFinite(n)) return minVal;
  return Math.min(maxVal, Math.max(minVal, n));
}

function clampInt(val: unknown, minVal: number, maxVal: number): number {
  return Math.round(clampNum(val, minVal, maxVal));
}

function sanitizeDocsMap(
  docs: Record<DocumentType, string> | undefined
): Record<DocumentType, string> {
  const next = {} as Record<DocumentType, string>;
  for (const dt of DOCUMENT_TYPES) {
    const raw = docs?.[dt];
    next[dt] = raw ? clampStr(raw, 40) : '*';
  }
  return next;
}

export function normalizeIdForCloud<T extends { id: string }>(
  item: T,
  prefix: string
): T {
  const safeId = toSafeDocId(item.id, prefix);
  return safeId === item.id ? item : { ...item, id: safeId };
}

export function ensureCloudSafeIds(data: FleetWorkbookData): FleetWorkbookData {
  const makeUnique = <T extends { id: string }>(items: T[], prefix: string): T[] => {
    const used = new Set<string>();
    return items.map((item, idx) => {
      let base = toSafeDocId(item.id, prefix);
      if (used.has(base)) {
        base = `${base.slice(0, 108)}-${idx + 1}`;
      }
      used.add(base);
      return base === item.id ? item : { ...item, id: base };
    });
  };
  return {
    ...data,
    masterList: makeUnique(data.masterList || [], 'ml'),
    documents: makeUnique(data.documents || [], 'doc'),
    pmServices: makeUnique(data.pmServices || [], 'pm'),
    breakdowns: makeUnique(data.breakdowns || [], 'bd'),
  };
}

function buildMasterPayload(ownerId: string, unit: MasterUnit) {
  const safeId = toSafeDocId(unit.id, 'ml');
  const category: FleetCategory = VALID_CATEGORIES.has(unit.category)
    ? unit.category
    : 'HEAVY VEHICLE';
  const payload: Record<string, unknown> = {
    ownerId,
    id: safeId,
    slNo: clampInt(unit.slNo, 0, 1000000),
    company: clampStr(unit.company, 150),
    unitNumber: clampStr(unit.unitNumber, 60),
    regNo: clampStr(unit.regNo, 60),
    serialNumber: clampStr(unit.serialNumber, 100),
    description: clampStr(unit.description, 240),
    category,
    equipmentType: clampStr(unit.equipmentType, 60),
    equipmentStatus: clampStr(unit.equipmentStatus, 60),
    branchPlant: clampStr(unit.branchPlant, 60),
    businessUnit: clampStr(unit.businessUnit, 80),
    location: clampStr(unit.location, 120),
    project: clampStr(unit.project, 120),
    avLocation: clampStr(unit.avLocation, 120),
    firstConfirmedBy: clampStr(unit.firstConfirmedBy, 100),
    secondConfirmedBy: clampStr(unit.secondConfirmedBy, 100),
    remark: clampStr(unit.remark, 500),
  };
  if (unit.fleetNo !== undefined && unit.fleetNo !== '') {
    payload.fleetNo = clampStr(unit.fleetNo, 60);
  }
  return { safeId, payload };
}

function buildDocumentPayload(ownerId: string, record: DocumentRecord) {
  const safeId = toSafeDocId(record.id, 'doc');
  const payload: Record<string, unknown> = {
    ownerId,
    id: safeId,
    slNo: clampInt(record.slNo, 0, 1000000),
    company: clampStr(record.company, 150),
    unitNumber: clampStr(record.unitNumber, 60),
    regNo: clampStr(record.regNo, 60),
    description: clampStr(record.description, 240),
    docs: sanitizeDocsMap(record.docs),
  };
  if (record.branch) payload.branch = clampStr(record.branch, 60);
  if (record.make) payload.make = clampStr(record.make, 80);
  if (record.hireSub) payload.hireSub = clampStr(record.hireSub, 60);
  if (record.category) payload.category = clampStr(record.category, 80);
  if (record.model) payload.model = clampStr(record.model, 80);
  if (record.ivmsInstalledBy)
    payload.ivmsInstalledBy = clampStr(record.ivmsInstalledBy, 100);
  if (record.dfmsInstalledBy2)
    payload.dfmsInstalledBy2 = clampStr(record.dfmsInstalledBy2, 100);
  if (record.mobDate) payload.mobDate = clampStr(record.mobDate, 40);
  return { safeId, payload };
}

function buildPMPayload(ownerId: string, pm: PMServiceRecord) {
  const safeId = toSafeDocId(pm.id, 'pm');
  const status: PMStatus = VALID_PM_STATUS.has(pm.status)
    ? pm.status
    : 'PENDING';
  const payload: Record<string, unknown> = {
    ownerId,
    id: safeId,
    slNo: clampInt(pm.slNo, 0, 1000000),
    unitNumber: clampStr(pm.unitNumber, 60),
    description: clampStr(pm.description, 240),
    equipmentStatus: clampStr(pm.equipmentStatus, 60),
    avLocation: clampStr(pm.avLocation, 120),
    secondConfirmedBy: clampStr(pm.secondConfirmedBy, 100),
    lastPmDate: clampStr(pm.lastPmDate, 40),
    nextPmDate: clampStr(pm.nextPmDate, 40),
    nextPmType: clampStr(pm.nextPmType, 80),
    status,
    remark: clampStr(pm.remark, 500),
  };
  if (pm.branch) payload.branch = clampStr(pm.branch, 60);
  return { safeId, payload };
}

function buildBreakdownPayload(ownerId: string, bd: BreakdownRecord) {
  const safeId = toSafeDocId(bd.id, 'bd');
  const repairType: RepairType = VALID_REPAIR_TYPES.has(bd.repairType)
    ? bd.repairType
    : 'MJR';
  const status: BreakdownStatus = VALID_BD_STATUS.has(bd.status)
    ? bd.status
    : 'UP';
  const payload: Record<string, unknown> = {
    ownerId,
    id: safeId,
    srNo: clampInt(bd.srNo, 0, 1000000),
    fleetCode: clampStr(bd.fleetCode, 60),
    makeModel: clampStr(bd.makeModel, 200),
    repairType,
    repairDescription: clampStr(bd.repairDescription, 500),
    dateBD: clampStr(bd.dateBD, 40),
    dateIn: clampStr(bd.dateIn, 40),
    repairLocation: clampStr(bd.repairLocation, 120),
    byVendorWs: clampStr(bd.byVendorWs, 120),
    branchPlant: clampStr(bd.branchPlant, 60),
    status,
    remarks: clampStr(bd.remarks, 500),
    bdClosedDate: clampStr(bd.bdClosedDate, 40),
    normalBreakdownDays: clampNum(bd.normalBreakdownDays, 0, 100000),
    demobBDDays: clampNum(bd.demobBDDays, 0, 100000),
    totalBreakdownDays: clampNum(bd.totalBreakdownDays, 0, 200000),
    brNumber: clampStr(bd.brNumber, 80),
  };
  return { safeId, payload };
}

function buildMetaPayload(ownerId: string, data: FleetWorkbookData) {
  const payload: Record<string, unknown> = {
    ownerId,
  };
  if (data.sourceFileName) {
    payload.sourceFileName = clampStr(data.sourceFileName, 200);
  }
  if (data.lastImportedAt) {
    payload.lastImportedAt = clampStr(data.lastImportedAt, 64);
  }
  if (data.pmSyncDisabled !== undefined) {
    payload.pmSyncDisabled = Boolean(data.pmSyncDisabled);
  }
  if (data.suppressedPmUnits && data.suppressedPmUnits.length > 0) {
    payload.suppressedPmUnits = data.suppressedPmUnits
      .slice(0, 500)
      .map((u) => clampStr(u, 60))
      .filter(Boolean);
  } else {
    payload.suppressedPmUnits = [];
  }
  return payload;
}

function stableSignature(obj: Record<string, unknown>): string {
  const keys = Object.keys(obj).sort();
  const ordered: Record<string, unknown> = {};
  for (const k of keys) {
    const v = obj[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      ordered[k] = Object.fromEntries(
        Object.keys(v as Record<string, unknown>)
          .sort()
          .map((sk) => [sk, (v as Record<string, unknown>)[sk]])
      );
    } else {
      ordered[k] = v;
    }
  }
  return JSON.stringify(ordered);
}

type BatchOp =
  | { kind: 'set'; path: string[]; data: Record<string, unknown> }
  | { kind: 'update'; path: string[]; data: Record<string, unknown> }
  | { kind: 'delete'; path: string[] };

async function commitBatchedOps(ops: BatchOp[]): Promise<void> {
  for (let i = 0; i < ops.length; i += MAX_BATCH_OPS) {
    const chunk = ops.slice(i, i + MAX_BATCH_OPS);
    const batch = writeBatch(db);
    for (const op of chunk) {
      const ref = doc(db, op.path[0], ...op.path.slice(1));
      if (op.kind === 'set') {
        batch.set(ref, {
          ...op.data,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } else if (op.kind === 'update') {
        batch.update(ref, {
          ...op.data,
          updatedAt: serverTimestamp(),
        });
      } else {
        batch.delete(ref);
      }
    }
    try {
      await batch.commit();
    } catch (error) {
      const samplePath = chunk[0]?.path.join('/') || 'workspaces';
      const opType =
        chunk[0]?.kind === 'delete'
          ? OperationType.DELETE
          : chunk[0]?.kind === 'update'
            ? OperationType.UPDATE
            : OperationType.CREATE;
      handleFirestoreError(error, opType, samplePath);
    }
  }
}

export async function initializeEmptyCloudWorkspace(uid: string): Promise<void> {
  const ops: BatchOp[] = [
    {
      kind: 'set',
      path: ['workspaces', uid],
      data: {
        ownerId: uid,
        sourceFileName: '',
        pmSyncDisabled: false,
        suppressedPmUnits: [],
      },
    },
  ];
  await commitBatchedOps(ops);
}

export async function initializeCloudWorkspaceWithData(
  uid: string,
  workbook: FleetWorkbookData
): Promise<FleetWorkbookData> {
  const safeWorkbook = ensureCloudSafeIds(workbook);
  const ops: BatchOp[] = [];

  ops.push({
    kind: 'set',
    path: ['workspaces', uid],
    data: buildMetaPayload(uid, safeWorkbook),
  });

  for (const unit of safeWorkbook.masterList) {
    const { safeId, payload } = buildMasterPayload(uid, unit);
    ops.push({
      kind: 'set',
      path: ['workspaces', uid, 'masterUnits', safeId],
      data: payload,
    });
  }
  for (const rec of safeWorkbook.documents) {
    const { safeId, payload } = buildDocumentPayload(uid, rec);
    ops.push({
      kind: 'set',
      path: ['workspaces', uid, 'documentRecords', safeId],
      data: payload,
    });
  }
  for (const pm of safeWorkbook.pmServices) {
    const { safeId, payload } = buildPMPayload(uid, pm);
    ops.push({
      kind: 'set',
      path: ['workspaces', uid, 'pmServices', safeId],
      data: payload,
    });
  }
  for (const bd of safeWorkbook.breakdowns) {
    const { safeId, payload } = buildBreakdownPayload(uid, bd);
    ops.push({
      kind: 'set',
      path: ['workspaces', uid, 'breakdowns', safeId],
      data: payload,
    });
  }

  await commitBatchedOps(ops);
  return safeWorkbook;
}

function diffCollection<T extends { id: string }>(
  uid: string,
  collectionName: string,
  prevItems: T[],
  nextItems: T[],
  builder: (ownerId: string, item: T) => { safeId: string; payload: Record<string, unknown> }
): BatchOp[] {
  const ops: BatchOp[] = [];
  const prevMap = new Map<string, { sig: string; payload: Record<string, unknown> }>();
  for (const item of prevItems) {
    const { safeId, payload } = builder(uid, item);
    prevMap.set(safeId, { sig: stableSignature(payload), payload });
  }

  const nextIds = new Set<string>();
  for (const item of nextItems) {
    const { safeId, payload } = builder(uid, item);
    nextIds.add(safeId);
    const existing = prevMap.get(safeId);
    if (!existing) {
      ops.push({
        kind: 'set',
        path: ['workspaces', uid, collectionName, safeId],
        data: payload,
      });
    } else if (existing.sig !== stableSignature(payload)) {
      // Only send keys that actually changed to strictly satisfy affectedKeys().hasOnly(...)
      const updatePatch: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(payload)) {
        if (k === 'ownerId' || k === 'id') continue;
        if (JSON.stringify(existing.payload[k]) !== JSON.stringify(v)) {
          updatePatch[k] = v;
        }
      }
      if (Object.keys(updatePatch).length > 0) {
        ops.push({
          kind: 'update',
          path: ['workspaces', uid, collectionName, safeId],
          data: updatePatch,
        });
      }
    }
  }

  for (const prevId of prevMap.keys()) {
    if (!nextIds.has(prevId)) {
      ops.push({
        kind: 'delete',
        path: ['workspaces', uid, collectionName, prevId],
      });
    }
  }

  return ops;
}

export async function syncWorkbookDiffToCloud(
  uid: string,
  prev: FleetWorkbookData,
  next: FleetWorkbookData,
  workspaceInitialized: boolean
): Promise<void> {
  const safeNext = ensureCloudSafeIds(next);
  const ops: BatchOp[] = [];

  const prevMeta = buildMetaPayload(uid, prev);
  const nextMeta = buildMetaPayload(uid, safeNext);

  if (!workspaceInitialized) {
    ops.push({
      kind: 'set',
      path: ['workspaces', uid],
      data: nextMeta,
    });
  } else if (stableSignature(prevMeta) !== stableSignature(nextMeta)) {
    const metaPatch: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(nextMeta)) {
      if (k === 'ownerId') continue;
      if (JSON.stringify(prevMeta[k]) !== JSON.stringify(v)) {
        metaPatch[k] = v;
      }
    }
    if (Object.keys(metaPatch).length > 0) {
      ops.push({
        kind: 'update',
        path: ['workspaces', uid],
        data: metaPatch,
      });
    }
  }

  ops.push(
    ...diffCollection(uid, 'masterUnits', prev.masterList, safeNext.masterList, buildMasterPayload),
    ...diffCollection(uid, 'documentRecords', prev.documents, safeNext.documents, buildDocumentPayload),
    ...diffCollection(uid, 'pmServices', prev.pmServices, safeNext.pmServices, buildPMPayload),
    ...diffCollection(uid, 'breakdowns', prev.breakdowns, safeNext.breakdowns, buildBreakdownPayload)
  );

  if (ops.length === 0) return;
  await commitBatchedOps(ops);
}

export interface LiveWorkspaceCallbacks {
  onMetaLoaded: (
    exists: boolean,
    meta: {
      sourceFileName?: string;
      lastImportedAt?: string;
      pmSyncDisabled?: boolean;
      suppressedPmUnits?: string[];
    }
  ) => void;
  onMasterUnits: (units: MasterUnit[]) => void;
  onDocumentRecords: (docs: DocumentRecord[]) => void;
  onPMServices: (pms: PMServiceRecord[]) => void;
  onBreakdowns: (bds: BreakdownRecord[]) => void;
  onError: (err: unknown) => void;
}

export function subscribeToLiveWorkspace(
  uid: string,
  callbacks: LiveWorkspaceCallbacks
): () => void {
  const unsubs: Array<() => void> = [];

  const metaPath = `workspaces/${uid}`;
  unsubs.push(
    onSnapshot(
      doc(db, 'workspaces', uid),
      (snap) => {
        if (!snap.exists()) {
          callbacks.onMetaLoaded(false, {});
          return;
        }
        const d = snap.data() as Record<string, unknown>;
        callbacks.onMetaLoaded(true, {
          sourceFileName:
            typeof d.sourceFileName === 'string' && d.sourceFileName
              ? d.sourceFileName
              : undefined,
          lastImportedAt:
            typeof d.lastImportedAt === 'string' && d.lastImportedAt
              ? d.lastImportedAt
              : undefined,
          pmSyncDisabled:
            typeof d.pmSyncDisabled === 'boolean' ? d.pmSyncDisabled : undefined,
          suppressedPmUnits: Array.isArray(d.suppressedPmUnits)
            ? d.suppressedPmUnits.filter((v): v is string => typeof v === 'string')
            : undefined,
        });
      },
      (err) => {
        callbacks.onError(err);
        handleFirestoreError(err, OperationType.GET, metaPath);
      }
    )
  );

  const subscribeSub = <T extends { id: string }>(
    subName: string,
    sortFn: (a: T, b: T) => number,
    deliver: (items: T[]) => void
  ) => {
    const colPath = `workspaces/${uid}/${subName}`;
    const q = query(
      collection(db, 'workspaces', uid, subName),
      where('ownerId', '==', uid),
      limit(MAX_QUERY_LIMIT)
    );
    unsubs.push(
      onSnapshot(
        q,
        (snap) => {
          const items: T[] = snap.docs.map((d) => {
            const raw = d.data() as Record<string, unknown>;
            // Strip Firestore-only metadata keys before passing into React state
            const cleaned: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(raw)) {
              if (k === 'ownerId' || k === 'createdAt' || k === 'updatedAt') {
                continue;
              }
              cleaned[k] = v;
            }
            cleaned.id = d.id;
            return cleaned as T;
          });
          items.sort(sortFn);
          deliver(items);
        },
        (err) => {
          callbacks.onError(err);
          handleFirestoreError(err, OperationType.LIST, colPath);
        }
      )
    );
  };

  subscribeSub<MasterUnit>(
    'masterUnits',
    (a, b) => (a.slNo || 0) - (b.slNo || 0),
    callbacks.onMasterUnits
  );
  subscribeSub<DocumentRecord>(
    'documentRecords',
    (a, b) => (a.slNo || 0) - (b.slNo || 0),
    callbacks.onDocumentRecords
  );
  subscribeSub<PMServiceRecord>(
    'pmServices',
    (a, b) => (a.slNo || 0) - (b.slNo || 0),
    callbacks.onPMServices
  );
  subscribeSub<BreakdownRecord>(
    'breakdowns',
    (a, b) => (a.srNo || 0) - (b.srNo || 0),
    callbacks.onBreakdowns
  );

  return () => {
    for (const unsub of unsubs) {
      unsub();
    }
  };
}
