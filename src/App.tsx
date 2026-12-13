import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { INITIAL_SAMPLE_WORKBOOK } from './data/sampleData';
import {
  ActiveTab,
  BreakdownRecord,
  DOCUMENT_TYPES,
  DocumentRecord,
  DocumentType,
  FleetWorkbookData,
  GlobalFilters,
  MasterUnit,
  PMServiceRecord,
} from './types/fleet';
import {
  exportFullWorkbook,
  parseDocumentsItems,
  parseExcelWorkbookForMerge,
  parseMasterListItems,
  parsePMServiceItems,
} from './utils/excelSync';
import {
  buildUnitBranchMap,
  computeDashboardMetrics,
  getUniqueBranches,
  getUniqueEquipmentTypes,
  getUniqueVendors,
  normalizeEquipmentStatus,
  resolveBreakdownBranch,
  resolvePMBranch,
  sanitizeBranchValue,
} from './utils/fleetEngine';
import {
  mapDocumentItemsToMasterItems,
  mapMasterItemsToDocumentItems,
  mergeDocumentItems,
  mergeMasterListItems,
  mergePMServiceItems,
  mergeWorkbookPayload,
  syncSTSFleetsToPMServices,
} from './utils/fleetMerge';
import { addMonthsISODate } from './utils/dateUtils';
import {
  loadActiveWorkbookFromIDB,
  loadUploadedSnapshotFromIDB,
  saveActiveWorkbookToIDB,
  saveUploadedSnapshotToIDB,
} from './utils/fleetStorage';
import { SidebarNav } from './components/SidebarNav';
import { TopNavHeader } from './components/TopNavHeader';
import { GlobalFilterBar } from './components/GlobalFilterBar';
import {
  DocumentAlertFilter,
  DocumentRegisterTopBar,
} from './components/DocumentRegisterTopBar';
import { ExecutiveDashboard } from './components/ExecutiveDashboard';
import { DownListView } from './components/DownListView';
import { DocumentRegisterEditor } from './components/DocumentRegisterEditor';
import { MasterFleetView } from './components/MasterFleetView';
import { PMServiceView } from './components/PMServiceView';
import { BreakdownTrackerView } from './components/BreakdownTrackerView';
import { BDPMDeleteManagerView } from './components/BDPMDeleteManagerView';
import { OfflineIndicator } from './components/PWAInstallButton';

const STORAGE_ACTIVE_KEY = 'sohar_fleets_active_workbook_v1';
const STORAGE_UPLOADED_KEY = 'sohar_fleets_uploaded_snapshot_v1';

function createDefaultFilters(): GlobalFilters {
  const now = new Date();
  const yr = now.getFullYear();
  return {
    branch: 'ALL',
    month: now.getMonth(),
    year: yr >= 2025 && yr <= 2031 ? yr : 2026,
    documentType: 'ALL',
    listStatus: 'Expiring in month',
    vendor: 'ALL',
    equipmentType: 'ALL',
    searchQuery: '',
  };
}

function normalizeWorkbookDocuments(parsed: FleetWorkbookData): FleetWorkbookData {
  const aliasMap: Record<string, DocumentType> = {
    TPI: 'TP',
    'LOAD TEST': 'Load Test',
    SPEEDLIMIT: 'SPEED LIMITER',
    'CIVIL DEFENCE': 'Civil Defance',
  };
  return syncSTSFleetsToPMServices({
    ...parsed,
    masterList: parsed.masterList.map((m) => ({
      ...m,
      branchPlant: sanitizeBranchValue(m.branchPlant),
      equipmentStatus: normalizeEquipmentStatus(m.equipmentStatus),
    })),
    pmServices: (parsed.pmServices || []).map((pm) => {
      const nextPmDate =
        pm.nextPmDate ||
        (pm.lastPmDate ? addMonthsISODate(pm.lastPmDate, 4) : '');
      const cleanedBranch =
        pm.branch !== undefined ? sanitizeBranchValue(pm.branch) : undefined;
      return {
        ...pm,
        ...(cleanedBranch !== undefined ? { branch: cleanedBranch || undefined } : {}),
        equipmentStatus: normalizeEquipmentStatus(pm.equipmentStatus),
        nextPmDate,
      };
    }),
    breakdowns: (parsed.breakdowns || []).map((b) => ({
      ...b,
      branchPlant: sanitizeBranchValue(b.branchPlant),
    })),
    documents: parsed.documents.map((doc) => {
      const legacy = doc as DocumentRecord & {
        extraDocs?: Record<string, string>;
        docs: Record<string, string>;
      };
      const nextDocs = {} as Record<DocumentType, string>;
      for (const dt of DOCUMENT_TYPES) {
        nextDocs[dt] = '*';
      }
      if (legacy.docs) {
        for (const [k, v] of Object.entries(legacy.docs)) {
          if (!v) continue;
          const mapped = aliasMap[k] || (DOCUMENT_TYPES.includes(k as DocumentType) ? (k as DocumentType) : null);
          if (mapped) nextDocs[mapped] = v;
        }
      }
      if (legacy.extraDocs) {
        for (const [k, v] of Object.entries(legacy.extraDocs)) {
          if (v && DOCUMENT_TYPES.includes(k as DocumentType)) {
            nextDocs[k as DocumentType] = v;
          }
        }
      }
      const cleanedDocBranch =
        doc.branch !== undefined ? sanitizeBranchValue(doc.branch) : undefined;
      return {
        ...doc,
        ...(cleanedDocBranch !== undefined ? { branch: cleanedDocBranch || undefined } : {}),
        docs: nextDocs,
      };
    }),
  }).workbook;
}

function loadInitialWorkbook(): FleetWorkbookData {
  try {
    const raw = localStorage.getItem(STORAGE_ACTIVE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as FleetWorkbookData;
      if (
        parsed &&
        Array.isArray(parsed.masterList) &&
        Array.isArray(parsed.documents)
      ) {
        return normalizeWorkbookDocuments(parsed);
      }
    }
  } catch {
    // Fallback to sample workbook
  }
  return syncSTSFleetsToPMServices(INITIAL_SAMPLE_WORKBOOK).workbook;
}

function hasSavedUploadSnapshot(): boolean {
  try {
    return Boolean(localStorage.getItem(STORAGE_UPLOADED_KEY));
  } catch {
    return false;
  }
}

export default function App() {
  const [workbook, setWorkbook] = useState<FleetWorkbookData>(loadInitialWorkbook);
  const [hasUploadedSource, setHasUploadedSource] = useState<boolean>(
    hasSavedUploadSnapshot
  );
  const [activeTab, setActiveTab] = useState<ActiveTab>('DASHBOARD');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [filters, setFilters] = useState<GlobalFilters>(createDefaultFilters);
  const [docAlertFilter, setDocAlertFilter] =
    useState<DocumentAlertFilter>('ALL');
  const [highlightedTarget, setHighlightedTarget] = useState<{
    unitId: string;
    docType?: DocumentType;
    nonce: number;
  } | null>(null);
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const workbookRef = useRef<FleetWorkbookData>(workbook);
  workbookRef.current = workbook;
  const hasUserMutatedRef = useRef(false);
  const idbHydratedRef = useRef(false);

  // Hydrate full workbook & uploaded snapshot from IndexedDB on startup
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [idbActive, idbUploaded] = await Promise.all([
          loadActiveWorkbookFromIDB(),
          loadUploadedSnapshotFromIDB(),
        ]);
        if (cancelled) return;
        if (idbUploaded) {
          setHasUploadedSource(true);
          const cleanedSnapshot = normalizeWorkbookDocuments(idbUploaded);
          void saveUploadedSnapshotToIDB(cleanedSnapshot);
          try {
            localStorage.setItem(STORAGE_UPLOADED_KEY, JSON.stringify(cleanedSnapshot));
          } catch {
            // IndexedDB holds full uploaded snapshot
          }
        }
        if (
          !hasUserMutatedRef.current &&
          idbActive &&
          Array.isArray(idbActive.masterList) &&
          Array.isArray(idbActive.documents)
        ) {
          const normalized = normalizeWorkbookDocuments(idbActive);
          workbookRef.current = normalized;
          setWorkbook(normalized);
          void saveActiveWorkbookToIDB(normalized);
          try {
            localStorage.setItem(STORAGE_ACTIVE_KEY, JSON.stringify(normalized));
          } catch {
            // IndexedDB holds full active workbook
          }
        }
      } finally {
        idbHydratedRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist every workbook state change to IndexedDB + localStorage
  useEffect(() => {
    if (!idbHydratedRef.current && !hasUserMutatedRef.current) {
      return;
    }
    void saveActiveWorkbookToIDB(workbook);
    try {
      localStorage.setItem(STORAGE_ACTIVE_KEY, JSON.stringify(workbook));
    } catch {
      // IndexedDB holds full data even if localStorage hits quota
    }
  }, [workbook]);

  const persistWorkbookAndSnapshot = async (nextWorkbook: FleetWorkbookData) => {
    hasUserMutatedRef.current = true;
    workbookRef.current = nextWorkbook;
    setWorkbook(nextWorkbook);
    setHasUploadedSource(true);

    await Promise.all([
      saveActiveWorkbookToIDB(nextWorkbook),
      saveUploadedSnapshotToIDB(nextWorkbook),
    ]);

    try {
      localStorage.setItem(STORAGE_ACTIVE_KEY, JSON.stringify(nextWorkbook));
      localStorage.setItem(STORAGE_UPLOADED_KEY, JSON.stringify(nextWorkbook));
    } catch {
      // IndexedDB preserves full snapshot even if localStorage quota is reached
    }
  };

  const applyWorkbookEdit = (
    updater: (prev: FleetWorkbookData) => FleetWorkbookData
  ) => {
    hasUserMutatedRef.current = true;
    setWorkbook((prev) => {
      const next = updater(prev);
      workbookRef.current = next;
      return next;
    });
  };

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  };

  const vendors = useMemo(() => getUniqueVendors(workbook), [workbook]);
  const branches = useMemo(
    () => getUniqueBranches(workbook, activeTab),
    [workbook, activeTab]
  );
  const equipmentTypes = useMemo(
    () => getUniqueEquipmentTypes(workbook),
    [workbook]
  );

  useEffect(() => {
    if (
      filters.branch !== 'ALL' &&
      !branches.some((b) => b.toUpperCase() === filters.branch.trim().toUpperCase())
    ) {
      setFilters((prev) => ({ ...prev, branch: 'ALL' }));
    }
  }, [branches, filters.branch]);

  const sidebarCounts = useMemo(() => {
    const computed = computeDashboardMetrics(workbook, filters);
    const unitBranchMap = buildUnitBranchMap(workbook);
    const selectedBranch =
      filters.branch && filters.branch !== 'ALL'
        ? filters.branch.trim().toUpperCase()
        : '';

    const branchPMs = selectedBranch
      ? workbook.pmServices.filter(
          (p) =>
            resolvePMBranch(p, unitBranchMap).toUpperCase() === selectedBranch
        )
      : workbook.pmServices;

    const branchBDs = selectedBranch
      ? workbook.breakdowns.filter(
          (b) =>
            resolveBreakdownBranch(b, unitBranchMap).toUpperCase() ===
            selectedBranch
        )
      : workbook.breakdowns;

    return {
      downListUnits: computed.downListUnits.length,
      documents: workbook.documents.length,
      masterUnits: workbook.masterList.length,
      pendingPM: branchPMs.filter((p) => p.status === 'PENDING').length,
      activeBD: branchBDs.filter((b) => b.status === 'UP').length,
      bdAndPmTotal: branchBDs.length + branchPMs.length,
    };
  }, [workbook, filters]);

  const handleImportExcel = async (files: File[]) => {
    try {
      let current = workbookRef.current;
      let totalAdded = 0;
      let totalUpdated = 0;
      let recognizedFiles = 0;

      for (const file of files) {
        const buffer = await file.arrayBuffer();
        const payload = parseExcelWorkbookForMerge(buffer, file.name);
        const hasAnySheet =
          (payload.masterList && payload.masterList.length > 0) ||
          (payload.documents && payload.documents.length > 0) ||
          (payload.pmServices && payload.pmServices.length > 0) ||
          (payload.breakdowns && payload.breakdowns.length > 0);

        if (!hasAnySheet) {
          continue;
        }
        recognizedFiles++;
        const summary = mergeWorkbookPayload(current, payload);
        current = summary.workbook;
        totalAdded += summary.totalAdded;
        totalUpdated += summary.totalUpdated;
      }

      if (recognizedFiles === 0) {
        showToast(
          'error',
          `No recognizable sheets (MASTER LIST, DOCUMENTS, PM SERVICE, BD) found in selected file(s).`
        );
        return;
      }

      await persistWorkbookAndSnapshot(current);
      const fileLabel =
        files.length === 1 ? `"${files[0].name}"` : `${recognizedFiles} files`;
      showToast(
        'success',
        `Saved & merged ${fileLabel}: +${totalAdded} new added, ${totalUpdated} existing fleet records matched & updated.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse Excel file.';
      showToast('error', `Import failed: ${msg}`);
    }
  };

  const handleImportDocuments = async (files: File[]) => {
    try {
      let currentDocs = workbookRef.current.documents;
      let currentMaster = workbookRef.current.masterList;
      let totalAdded = 0;
      let totalUpdated = 0;
      let masterSynced = 0;
      let importedCount = 0;
      let lastFileName = workbookRef.current.sourceFileName;

      for (const file of files) {
        const buffer = await file.arrayBuffer();
        const items = parseDocumentsItems(buffer);
        if (items.length === 0) continue;
        importedCount++;
        lastFileName = file.name;

        const mergedDocs = mergeDocumentItems(currentDocs, items);
        currentDocs = mergedDocs.records;
        totalAdded += mergedDocs.stats.added;
        totalUpdated += mergedDocs.stats.updated;

        const syncedMaster = mergeMasterListItems(
          currentMaster,
          mapDocumentItemsToMasterItems(items)
        );
        currentMaster = syncedMaster.records;
        masterSynced += syncedMaster.stats.added + syncedMaster.stats.updated;
      }

      if (importedCount === 0) {
        showToast(
          'error',
          `No recognizable Document Register rows found in selected file(s).`
        );
        return;
      }

      const nextWorkbook = syncSTSFleetsToPMServices({
        ...workbookRef.current,
        documents: currentDocs,
        masterList: currentMaster,
        sourceFileName: lastFileName,
        lastImportedAt: new Date().toISOString(),
      }).workbook;
      await persistWorkbookAndSnapshot(nextWorkbook);
      setHighlightedTarget(null);
      const fileLabel =
        files.length === 1 ? `"${files[0].name}"` : `${importedCount} files`;
      showToast(
        'success',
        `Saved Document Register from ${fileLabel}: +${totalAdded} new added, ${totalUpdated} updated (${masterSynced} synced to Master Fleet List; STS fleets saved to PM Service).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse Document Register file.';
      showToast('error', `Document Register import failed: ${msg}`);
    }
  };

  const handleImportMasterList = async (files: File[]) => {
    try {
      let currentMaster = workbookRef.current.masterList;
      let currentDocs = workbookRef.current.documents;
      let totalAdded = 0;
      let totalUpdated = 0;
      let docsSynced = 0;
      let importedCount = 0;
      let lastFileName = workbookRef.current.sourceFileName;

      for (const file of files) {
        const buffer = await file.arrayBuffer();
        const items = parseMasterListItems(buffer);
        if (items.length === 0) continue;
        importedCount++;
        lastFileName = file.name;

        const mergedMaster = mergeMasterListItems(currentMaster, items);
        currentMaster = mergedMaster.records;
        totalAdded += mergedMaster.stats.added;
        totalUpdated += mergedMaster.stats.updated;

        const syncedDocs = mergeDocumentItems(
          currentDocs,
          mapMasterItemsToDocumentItems(items)
        );
        currentDocs = syncedDocs.records;
        docsSynced += syncedDocs.stats.added + syncedDocs.stats.updated;
      }

      if (importedCount === 0) {
        showToast(
          'error',
          `No recognizable Master Fleet List rows found in selected file(s).`
        );
        return;
      }

      const nextWorkbook = syncSTSFleetsToPMServices({
        ...workbookRef.current,
        masterList: currentMaster,
        documents: currentDocs,
        sourceFileName: lastFileName,
        lastImportedAt: new Date().toISOString(),
      }).workbook;
      await persistWorkbookAndSnapshot(nextWorkbook);
      const fileLabel =
        files.length === 1 ? `"${files[0].name}"` : `${importedCount} files`;
      showToast(
        'success',
        `Saved Master Fleet List from ${fileLabel}: +${totalAdded} new added, ${totalUpdated} updated (${docsSynced} synced to Document Register; STS fleets saved to PM Service).`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse Master Fleet file.';
      showToast('error', `Master Fleet import failed: ${msg}`);
    }
  };

  const handleImportPMServices = async (files: File[]) => {
    try {
      let currentPm = workbookRef.current.pmServices;
      let totalAdded = 0;
      let totalUpdated = 0;
      let importedCount = 0;
      let lastFileName = workbookRef.current.sourceFileName;

      for (const file of files) {
        const buffer = await file.arrayBuffer();
        const items = parsePMServiceItems(buffer);
        if (items.length === 0) continue;
        importedCount++;
        lastFileName = file.name;
        const merged = mergePMServiceItems(currentPm, items);
        currentPm = merged.records;
        totalAdded += merged.stats.added;
        totalUpdated += merged.stats.updated;
      }

      if (importedCount === 0) {
        showToast(
          'error',
          `No recognizable PM Service Schedule rows found in selected file(s).`
        );
        return;
      }

      const importedUnits = new Set(
        currentPm
          .map((p) => (p.unitNumber || '').trim().toUpperCase())
          .filter(Boolean)
      );
      const remainingSuppressed = (
        workbookRef.current.suppressedPmUnits || []
      ).filter((u) => !importedUnits.has(u.trim().toUpperCase()));

      const nextWorkbook = syncSTSFleetsToPMServices({
        ...workbookRef.current,
        pmServices: currentPm,
        pmSyncDisabled: false,
        suppressedPmUnits:
          remainingSuppressed.length > 0 ? remainingSuppressed : undefined,
        sourceFileName: lastFileName,
        lastImportedAt: new Date().toISOString(),
      }).workbook;
      await persistWorkbookAndSnapshot(nextWorkbook);
      const fileLabel =
        files.length === 1 ? `"${files[0].name}"` : `${importedCount} files`;
      showToast(
        'success',
        `Saved PM Service Schedule from ${fileLabel}: +${totalAdded} new added, ${totalUpdated} existing units matched & updated.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse PM Service file.';
      showToast('error', `PM Service import failed: ${msg}`);
    }
  };

  const handleExportExcel = () => {
    exportFullWorkbook(workbook);
    showToast('success', 'Exported updated workbook (.xlsx) with all sheets.');
  };

  const handleResetData = async () => {
    hasUserMutatedRef.current = true;
    try {
      const idbUploaded = await loadUploadedSnapshotFromIDB();
      if (idbUploaded) {
        const normalized = normalizeWorkbookDocuments(idbUploaded);
        workbookRef.current = normalized;
        setWorkbook(normalized);
        showToast(
          'success',
          `Reset edits back to saved uploaded data (${normalized.sourceFileName || 'Workbook'}).`
        );
        return;
      }
    } catch {
      // Check localStorage fallback
    }
    try {
      const uploadedRaw = localStorage.getItem(STORAGE_UPLOADED_KEY);
      if (uploadedRaw) {
        const uploaded = normalizeWorkbookDocuments(
          JSON.parse(uploadedRaw) as FleetWorkbookData
        );
        workbookRef.current = uploaded;
        setWorkbook(uploaded);
        showToast(
          'success',
          `Reset edits back to saved uploaded file (${uploaded.sourceFileName || 'Workbook'}).`
        );
        return;
      }
    } catch {
      // Fall through to sample reset
    }
    const resetSample = syncSTSFleetsToPMServices(INITIAL_SAMPLE_WORKBOOK).workbook;
    workbookRef.current = resetSample;
    setWorkbook(resetSample);
    showToast('success', 'Reset workbook to initial Sohar Fleets sample data.');
  };

  const handleRefreshData = async () => {
    try {
      const idbActive = await loadActiveWorkbookFromIDB();
      if (idbActive && Array.isArray(idbActive.masterList) && Array.isArray(idbActive.documents)) {
        const normalized = normalizeWorkbookDocuments(idbActive);
        workbookRef.current = normalized;
        setWorkbook(normalized);
      } else {
        const raw = localStorage.getItem(STORAGE_ACTIVE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw) as FleetWorkbookData;
          if (parsed && Array.isArray(parsed.masterList) && Array.isArray(parsed.documents)) {
            const normalized = normalizeWorkbookDocuments(parsed);
            workbookRef.current = normalized;
            setWorkbook(normalized);
          }
        } else {
          setWorkbook((prev) => ({ ...prev }));
        }
      }
    } catch {
      setWorkbook((prev) => ({ ...prev }));
    }
    setHighlightedTarget(null);
    showToast('success', 'Dashboard and all saved fleet tables refreshed.');
  };

  const handleJumpToEditUnit = (unitId: string, docType?: DocumentType) => {
    setDocAlertFilter('ALL');
    setHighlightedTarget({ unitId, docType, nonce: Date.now() });
    setActiveTab('DOCUMENTS');
  };

  const handleUpdateDocumentDate = (
    docId: string,
    docType: DocumentType,
    newValue: string
  ) => {
    applyWorkbookEdit((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d.id === docId
          ? { ...d, docs: { ...d.docs, [docType]: newValue } }
          : d
      ),
    }));
  };

  const handleUpdateDocumentRecord = (
    docId: string,
    patch: Partial<DocumentRecord>
  ) => {
    applyWorkbookEdit((prev) =>
      syncSTSFleetsToPMServices({
        ...prev,
        documents: prev.documents.map((d) =>
          d.id === docId ? { ...d, ...patch } : d
        ),
      }).workbook
    );
  };

  const handleAddDocumentUnit = (
    newUnit: Omit<DocumentRecord, 'id' | 'slNo'>
  ) => {
    applyWorkbookEdit((prev) => {
      const updatedDocs = [
        {
          ...newUnit,
          id: `doc-${Date.now()}`,
          slNo: 1,
        },
        ...prev.documents,
      ].map((d, idx) => ({ ...d, slNo: idx + 1 }));
      return syncSTSFleetsToPMServices({
        ...prev,
        documents: updatedDocs,
      }).workbook;
    });
    showToast('success', `Added ${newUnit.unitNumber !== 'NIL' ? newUnit.unitNumber : newUnit.regNo} to Document Register.`);
  };

  const handleDeleteDocumentUnits = (docIds: string[]) => {
    if (docIds.length === 0) return;
    const idSet = new Set(docIds);
    applyWorkbookEdit((prev) => ({
      ...prev,
      documents: prev.documents
        .filter((d) => !idSet.has(d.id))
        .map((d, idx) => ({ ...d, slNo: idx + 1 })),
    }));
    if (highlightedTarget && idSet.has(highlightedTarget.unitId)) {
      setHighlightedTarget(null);
    }
    showToast(
      'success',
      docIds.length === 1
        ? 'Deleted 1 unit row from Document Register.'
        : `Deleted ${docIds.length} selected unit rows from Document Register.`
    );
  };


  const handleUpdatePMService = (
    pmId: string,
    patch: Partial<PMServiceRecord>
  ) => {
    applyWorkbookEdit((prev) => {
      const targetPm = prev.pmServices.find((p) => p.id === pmId);
      const nextPmServices = prev.pmServices.map((pm) =>
        pm.id === pmId ? { ...pm, ...patch } : pm
      );
      let nextMasterList = prev.masterList;
      if (targetPm && patch.equipmentStatus !== undefined) {
        const key = targetPm.unitNumber.trim().toUpperCase();
        nextMasterList = prev.masterList.map((m) => {
          const mUnit = (m.fleetNo || m.unitNumber || '').trim().toUpperCase();
          return mUnit === key || m.unitNumber.trim().toUpperCase() === key
            ? { ...m, equipmentStatus: patch.equipmentStatus! }
            : m;
        });
      }
      return {
        ...prev,
        pmServices: nextPmServices,
        masterList: nextMasterList,
      };
    });
  };

  const handleAddPMService = (pm: Omit<PMServiceRecord, 'id' | 'slNo'>) => {
    applyWorkbookEdit((prev) => {
      const nextSl =
        prev.pmServices.reduce((max, p) => Math.max(max, p.slNo), 0) + 1;
      const unitUpper = (pm.unitNumber || '').trim().toUpperCase();
      const nextSuppressed = (prev.suppressedPmUnits || []).filter(
        (u) => u.trim().toUpperCase() !== unitUpper
      );
      return {
        ...prev,
        pmSyncDisabled: false,
        suppressedPmUnits:
          nextSuppressed.length > 0 ? nextSuppressed : undefined,
        pmServices: [
          { ...pm, id: `pm-${Date.now()}`, slNo: nextSl },
          ...prev.pmServices,
        ],
      };
    });
    showToast('success', `Added PM schedule for ${pm.unitNumber}.`);
  };

  const handleDeletePMServices = (pmIds: string[]) => {
    if (pmIds.length === 0) return;
    const idSet = new Set(pmIds);
    applyWorkbookEdit((prev) => {
      const deletedUnits = prev.pmServices
        .filter((p) => idSet.has(p.id))
        .map((p) => (p.unitNumber || '').trim().toUpperCase())
        .filter(Boolean);
      const mergedSuppressed = Array.from(
        new Set([...(prev.suppressedPmUnits || []), ...deletedUnits])
      );
      return {
        ...prev,
        suppressedPmUnits:
          mergedSuppressed.length > 0 ? mergedSuppressed : undefined,
        pmServices: prev.pmServices
          .filter((p) => !idSet.has(p.id))
          .map((p, idx) => ({ ...p, slNo: idx + 1 })),
      };
    });
    showToast(
      'success',
      pmIds.length === 1
        ? 'Deleted 1 PM Service record.'
        : `Deleted ${pmIds.length} selected PM Service records.`
    );
  };

  const handleDeleteAllPMServices = () => {
    const count = workbookRef.current.pmServices.length;
    if (count === 0) return;
    applyWorkbookEdit((prev) => ({
      ...prev,
      pmSyncDisabled: true,
      suppressedPmUnits: undefined,
      pmServices: [],
    }));
    showToast('success', `Deleted all ${count} PM Service Schedule records.`);
  };

  const handleUpdateMasterUnit = (
    unitId: string,
    patch: Partial<MasterUnit>
  ) => {
    applyWorkbookEdit((prev) =>
      syncSTSFleetsToPMServices({
        ...prev,
        masterList: prev.masterList.map((m) =>
          m.id === unitId ? { ...m, ...patch } : m
        ),
      }).workbook
    );
  };

  const handleAddMasterUnit = (unit: Omit<MasterUnit, 'id' | 'slNo'>) => {
    applyWorkbookEdit((prev) => {
      const updated = [
        { ...unit, id: `ml-${Date.now()}`, slNo: 1 },
        ...prev.masterList,
      ].map((m, idx) => ({ ...m, slNo: idx + 1 }));
      return syncSTSFleetsToPMServices({
        ...prev,
        masterList: updated,
      }).workbook;
    });
    showToast('success', `Added ${unit.unitNumber} to Master Fleet List.`);
  };

  const handleDeleteMasterUnits = (unitIds: string[]) => {
    if (unitIds.length === 0) return;
    const idSet = new Set(unitIds);
    applyWorkbookEdit((prev) => ({
      ...prev,
      masterList: prev.masterList
        .filter((m) => !idSet.has(m.id))
        .map((m, idx) => ({ ...m, slNo: idx + 1 })),
    }));
    showToast(
      'success',
      unitIds.length === 1
        ? 'Deleted 1 unit row from Master Fleet List.'
        : `Deleted ${unitIds.length} selected unit rows from Master Fleet List.`
    );
  };

  const handleAddBreakdown = (record: Omit<BreakdownRecord, 'id' | 'srNo'>) => {
    applyWorkbookEdit((prev) => {
      const nextSr =
        prev.breakdowns.reduce((max, b) => Math.max(max, b.srNo), 0) + 1;
      return {
        ...prev,
        breakdowns: [
          { ...record, id: `bd-${Date.now()}`, srNo: nextSr },
          ...prev.breakdowns,
        ],
      };
    });
    showToast('success', `Logged breakdown for ${record.fleetCode}.`);
  };

  const handleUpdateBreakdown = (
    id: string,
    patch: Partial<BreakdownRecord>
  ) => {
    applyWorkbookEdit((prev) => ({
      ...prev,
      breakdowns: prev.breakdowns.map((b) =>
        b.id === id ? { ...b, ...patch } : b
      ),
    }));
  };

  const handleDeleteBreakdowns = (bdIds: string[]) => {
    if (bdIds.length === 0) return;
    const idSet = new Set(bdIds);
    applyWorkbookEdit((prev) => ({
      ...prev,
      breakdowns: prev.breakdowns
        .filter((b) => !idSet.has(b.id))
        .map((b, idx) => ({ ...b, srNo: idx + 1 })),
    }));
    showToast(
      'success',
      bdIds.length === 1
        ? 'Deleted 1 Breakdown (BD) record.'
        : `Deleted ${bdIds.length} selected Breakdown (BD) records.`
    );
  };

  const handleDeleteAllBreakdowns = () => {
    const count = workbookRef.current.breakdowns.length;
    if (count === 0) return;
    applyWorkbookEdit((prev) => ({
      ...prev,
      breakdowns: [],
    }));
    showToast('success', `Deleted all ${count} Daily Breakdown (BD) records.`);
  };

  const handleDeleteAllBDAndPM = () => {
    const bdCount = workbookRef.current.breakdowns.length;
    const pmCount = workbookRef.current.pmServices.length;
    if (bdCount === 0 && pmCount === 0) return;
    applyWorkbookEdit((prev) => ({
      ...prev,
      breakdowns: [],
      pmServices: [],
      pmSyncDisabled: true,
      suppressedPmUnits: undefined,
    }));
    showToast(
      'success',
      `Deleted all ${bdCount} Breakdown (BD) and ${pmCount} PM Service records.`
    );
  };

  return (
    <div className="min-h-screen flex bg-[#EBF0F4] text-slate-900">
      <SidebarNav
        activeTab={activeTab}
        onTabChange={setActiveTab}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
        counts={sidebarCounts}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        <TopNavHeader
          activeTab={activeTab}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onImportExcel={handleImportExcel}
          onExportExcel={handleExportExcel}
          onRefresh={handleRefreshData}
          onResetData={handleResetData}
          hasUploadedSource={hasUploadedSource}
        />

        {activeTab === 'DOCUMENTS' ? (
          <DocumentRegisterTopBar
            documents={workbook.documents}
            searchQuery={filters.searchQuery}
            onSearchChange={(q) =>
              setFilters((prev) => ({ ...prev, searchQuery: q }))
            }
            alertFilter={docAlertFilter}
            onAlertFilterChange={setDocAlertFilter}
          />
        ) : (
          <GlobalFilterBar
            filters={filters}
            onChange={setFilters}
            onResetFilters={() => setFilters(createDefaultFilters())}
            branches={branches}
            vendors={vendors}
            equipmentTypes={equipmentTypes}
            sourceFileName={workbook.sourceFileName}
          />
        )}

      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 z-50 max-w-md no-print"
        >
          <div
            className={`flex items-start gap-2.5 px-4 py-3 rounded-lg border shadow-md text-xs font-medium ${
              toast.type === 'success'
                ? 'bg-[#FFFBEB] border-[#FFC000] text-[#78350F]'
                : 'bg-[#FEF2F2] border-red-300 text-red-900'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span className="flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={() => setToast(null)}
              className="opacity-70 hover:opacity-100 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 w-full px-3 sm:px-5 py-5">
        {activeTab === 'DASHBOARD' && (
          <ExecutiveDashboard
            data={workbook}
            filters={filters}
            onUpdateFilters={setFilters}
            onNavigateTab={setActiveTab}
            onJumpToEditUnit={handleJumpToEditUnit}
          />
        )}

        {activeTab === 'DOWN LIST' && (
          <DownListView data={workbook} filters={filters} />
        )}

        {activeTab === 'DOCUMENTS' && (
          <DocumentRegisterEditor
            data={workbook}
            filters={filters}
            alertFilter={docAlertFilter}
            highlightedTarget={highlightedTarget}
            onClearHighlight={() => setHighlightedTarget(null)}
            onUpdateDocumentDate={handleUpdateDocumentDate}
            onUpdateDocumentRecord={handleUpdateDocumentRecord}
            onAddDocumentUnit={handleAddDocumentUnit}
            onDeleteDocumentUnits={handleDeleteDocumentUnits}
            onImportDocuments={handleImportDocuments}
          />
        )}

        {activeTab === 'MASTER' && (
          <MasterFleetView
            data={workbook}
            filters={filters}
            onUpdateMasterUnit={handleUpdateMasterUnit}
            onAddMasterUnit={handleAddMasterUnit}
            onDeleteMasterUnits={handleDeleteMasterUnits}
            onImportMasterList={handleImportMasterList}
          />
        )}

        {activeTab === 'PM SERVICE' && (
          <PMServiceView
            data={workbook}
            filters={filters}
            onUpdatePMService={handleUpdatePMService}
            onAddPMService={handleAddPMService}
            onImportPMServices={handleImportPMServices}
          />
        )}

        {activeTab === 'BD' && (
          <BreakdownTrackerView
            data={workbook}
            filters={filters}
            onAddBreakdown={handleAddBreakdown}
            onUpdateBreakdown={handleUpdateBreakdown}
          />
        )}

        {activeTab === 'BD & PM DELETE' && (
          <BDPMDeleteManagerView
            data={workbook}
            filters={filters}
            onDeleteBreakdowns={handleDeleteBreakdowns}
            onDeleteAllBreakdowns={handleDeleteAllBreakdowns}
            onDeletePMServices={handleDeletePMServices}
            onDeleteAllPMServices={handleDeleteAllPMServices}
            onDeleteAllBDAndPM={handleDeleteAllBDAndPM}
          />
        )}
      </main>
      </div>
      <OfflineIndicator />
    </div>
  );
}
