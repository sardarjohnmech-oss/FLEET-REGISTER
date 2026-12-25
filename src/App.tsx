import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, CloudUpload, Loader2, X } from 'lucide-react';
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
  findDuplicateDocumentUnit,
  findDuplicateMasterUnit,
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
  saveActiveWorkbookToIDB,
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
import { OfflineIndicator } from './components/PWAInstallButton';
import { AuthGateScreen } from './components/AuthGateScreen';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SecurityUnlockModal } from './components/SecurityUnlockModal';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { isQuotaExceededError } from './firebase';
import {
  ensureCloudSafeIds,
  initializeCloudWorkspaceWithData,
  initializeEmptyCloudWorkspace,
  subscribeToLiveWorkspace,
  syncWorkbookDiffToCloud,
} from './utils/fleetCloudSync';

const STORAGE_ACTIVE_KEY = 'sohar_fleets_active_workbook_v1';
const STORAGE_SECURITY_UNLOCKED_KEY = 'fleet_register_security_unlocked_v1';
const SECURITY_UNLOCK_PASSWORD = 'sohar123';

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

function FleetRegisterApp() {
  const { user, signOutUser } = useAuth();
  const uid = user?.uid || '';

  const [workbook, setWorkbook] = useState<FleetWorkbookData>(loadInitialWorkbook);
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

  const [cloudReady, setCloudReady] = useState(false);
  const [workspaceExists, setWorkspaceExists] = useState<boolean | null>(null);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudFatalError, setCloudFatalError] = useState<Error | null>(null);
  const [isUnlocked, setIsUnlocked] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem(STORAGE_SECURITY_UNLOCKED_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [showSecurityModal, setShowSecurityModal] = useState(false);

  const workbookRef = useRef<FleetWorkbookData>(workbook);
  workbookRef.current = workbook;
  const hasUserMutatedRef = useRef(false);
  const idbHydratedRef = useRef(false);

  const workspaceExistsRef = useRef(false);
  const cloudBaselineRef = useRef<FleetWorkbookData>({
    masterList: [],
    documents: [],
    pmServices: [],
    breakdowns: [],
  });
  const syncTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const syncChainRef = useRef<Promise<void>>(Promise.resolve());

  // Re-throw listener errors inside render so ErrorBoundary catches them cleanly
  if (cloudFatalError) {
    throw cloudFatalError;
  }

  const showToast = useCallback((type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 5000);
  }, []);

  const handleVerifySecurityPassword = useCallback(
    (input: string): boolean => {
      if (input === SECURITY_UNLOCK_PASSWORD) {
        setIsUnlocked(true);
        try {
          sessionStorage.setItem(STORAGE_SECURITY_UNLOCKED_KEY, 'true');
        } catch {
          // Ignore storage unavailability
        }
        showToast('success', 'Security key unlocked. Import, Edit, and Delete controls are now visible.');
        return true;
      }
      return false;
    },
    [showToast]
  );

  const handleLockSecurity = useCallback(() => {
    setIsUnlocked(false);
    try {
      sessionStorage.removeItem(STORAGE_SECURITY_UNLOCKED_KEY);
    } catch {
      // Ignore storage unavailability
    }
    showToast('success', 'Controls locked. Import, Edit, and Delete options are now hidden.');
  }, [showToast]);

  // Hydrate full active workbook from IndexedDB as fast initial local cache
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const idbActive = await loadActiveWorkbookFromIDB();
        if (cancelled) return;
        if (
          !hasUserMutatedRef.current &&
          !workspaceExistsRef.current &&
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

  // Live Firestore real-time subscription gated on verified Gmail UID
  useEffect(() => {
    if (!uid) return;
    setCloudReady(false);
    setWorkspaceExists(null);
    workspaceExistsRef.current = false;

    const parts = {
      meta: false,
      master: false,
      docs: false,
      pm: false,
      bd: false,
    };
    const latest: FleetWorkbookData = {
      masterList: [],
      documents: [],
      pmServices: [],
      breakdowns: [],
    };
    let activeMetaExists = false;

    const flushSnapshot = () => {
      if (
        !parts.meta ||
        !parts.master ||
        !parts.docs ||
        !parts.pm ||
        !parts.bd
      ) {
        return;
      }
      setCloudReady(true);
      if (!activeMetaExists) {
        workspaceExistsRef.current = false;
        setWorkspaceExists(false);
        return;
      }
      workspaceExistsRef.current = true;
      setWorkspaceExists(true);
      const snapshot: FleetWorkbookData = {
        masterList: latest.masterList,
        documents: latest.documents,
        pmServices: latest.pmServices,
        breakdowns: latest.breakdowns,
        sourceFileName: latest.sourceFileName,
        lastImportedAt: latest.lastImportedAt,
        pmSyncDisabled: latest.pmSyncDisabled,
        suppressedPmUnits: latest.suppressedPmUnits,
      };
      cloudBaselineRef.current = snapshot;
      // Avoid clobbering an in-flight local debounced edit
      if (syncTimerRef.current !== null) return;
      workbookRef.current = snapshot;
      setWorkbook(snapshot);
    };

    const handleSubError = (err: unknown) => {
      if (isQuotaExceededError(err)) {
        showToast(
          'error',
          'Daily free-tier database quota exceeded. It resets at midnight Pacific time.'
        );
        return;
      }
      setCloudFatalError(err instanceof Error ? err : new Error(String(err)));
    };

    const unsubscribe = subscribeToLiveWorkspace(uid, {
      onMetaLoaded: (exists, meta) => {
        activeMetaExists = exists;
        latest.sourceFileName = meta.sourceFileName;
        latest.lastImportedAt = meta.lastImportedAt;
        latest.pmSyncDisabled = meta.pmSyncDisabled;
        latest.suppressedPmUnits = meta.suppressedPmUnits;
        parts.meta = true;
        flushSnapshot();
      },
      onMasterUnits: (items) => {
        latest.masterList = items;
        parts.master = true;
        flushSnapshot();
      },
      onDocumentRecords: (items) => {
        latest.documents = items;
        parts.docs = true;
        flushSnapshot();
      },
      onPMServices: (items) => {
        latest.pmServices = items;
        parts.pm = true;
        flushSnapshot();
      },
      onBreakdowns: (items) => {
        latest.breakdowns = items;
        parts.bd = true;
        flushSnapshot();
      },
      onError: handleSubError,
    });

    return () => {
      if (syncTimerRef.current !== null) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
      unsubscribe();
    };
  }, [uid, showToast]);

  // Persist every workbook state change to IndexedDB + localStorage cache
  useEffect(() => {
    if (!idbHydratedRef.current && !hasUserMutatedRef.current && !workspaceExistsRef.current) {
      return;
    }
    void saveActiveWorkbookToIDB(workbook);
    try {
      localStorage.setItem(STORAGE_ACTIVE_KEY, JSON.stringify(workbook));
    } catch {
      // IndexedDB holds full data even if localStorage hits quota
    }
  }, [workbook]);

  const enqueueCloudSync = useCallback(
    (nextRaw: FleetWorkbookData) => {
      if (!uid) return;
      const safeNext = ensureCloudSafeIds(nextRaw);
      syncChainRef.current = syncChainRef.current
        .then(async () => {
          const prevBase = cloudBaselineRef.current;
          const alreadyInit = workspaceExistsRef.current;
          await syncWorkbookDiffToCloud(uid, prevBase, safeNext, alreadyInit);
          cloudBaselineRef.current = safeNext;
          if (!alreadyInit) {
            workspaceExistsRef.current = true;
            setWorkspaceExists(true);
          }
        })
        .catch((err) => {
          if (isQuotaExceededError(err)) {
            showToast(
              'error',
              'Daily free-tier database write quota reached. Resets at midnight Pacific time.'
            );
          } else {
            console.error('Cloud sync failed:', err);
            showToast(
              'error',
              'Could not save update to live cloud database. Changes remain cached locally.'
            );
          }
        });
    },
    [uid, showToast]
  );

  const scheduleCloudSync = useCallback(
    (nextRaw: FleetWorkbookData) => {
      if (syncTimerRef.current !== null) {
        clearTimeout(syncTimerRef.current);
      }
      syncTimerRef.current = setTimeout(() => {
        syncTimerRef.current = null;
        enqueueCloudSync(nextRaw);
      }, 1000);
    },
    [enqueueCloudSync]
  );

  const persistWorkbookAndSnapshot = async (nextWorkbook: FleetWorkbookData) => {
    hasUserMutatedRef.current = true;
    const safeNext = ensureCloudSafeIds(nextWorkbook);
    workbookRef.current = safeNext;
    setWorkbook(safeNext);

    await saveActiveWorkbookToIDB(safeNext);
    try {
      localStorage.setItem(STORAGE_ACTIVE_KEY, JSON.stringify(safeNext));
    } catch {
      // IndexedDB preserves full active workbook even if localStorage quota is reached
    }

    if (syncTimerRef.current !== null) {
      clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    enqueueCloudSync(safeNext);
    await syncChainRef.current;
  };

  const applyWorkbookEdit = (
    updater: (prev: FleetWorkbookData) => FleetWorkbookData
  ) => {
    hasUserMutatedRef.current = true;
    setWorkbook((prev) => {
      const next = ensureCloudSafeIds(updater(prev));
      workbookRef.current = next;
      scheduleCloudSync(next);
      return next;
    });
  };

  const handleUploadLocalToCloud = async () => {
    if (!uid || cloudBusy) return;
    setCloudBusy(true);
    try {
      const safe = await initializeCloudWorkspaceWithData(uid, workbookRef.current);
      cloudBaselineRef.current = safe;
      workspaceExistsRef.current = true;
      workbookRef.current = safe;
      setWorkbook(safe);
      setWorkspaceExists(true);
      showToast('success', 'Your fleet data is now saved to your live cloud database.');
    } catch (err) {
      if (isQuotaExceededError(err)) {
        showToast(
          'error',
          'Daily free-tier database write quota exceeded. Resets at midnight Pacific time.'
        );
      } else {
        showToast('error', 'Failed to upload local data to cloud. Please try again.');
      }
    } finally {
      setCloudBusy(false);
    }
  };

  const handleStartEmptyCloud = async () => {
    if (!uid || cloudBusy) return;
    setCloudBusy(true);
    try {
      const empty: FleetWorkbookData = {
        masterList: [],
        documents: [],
        pmServices: [],
        breakdowns: [],
        sourceFileName: '',
        pmSyncDisabled: false,
      };
      await initializeEmptyCloudWorkspace(uid);
      cloudBaselineRef.current = empty;
      workspaceExistsRef.current = true;
      workbookRef.current = empty;
      setWorkbook(empty);
      setWorkspaceExists(true);
      await saveActiveWorkbookToIDB(empty);
      showToast('success', 'Empty live cloud register created. Ready to import .xlsx.');
    } catch (err) {
      if (isQuotaExceededError(err)) {
        showToast(
          'error',
          'Daily free-tier database write quota exceeded. Resets at midnight Pacific time.'
        );
      } else {
        showToast('error', 'Could not initialize cloud register. Please try again.');
      }
    } finally {
      setCloudBusy(false);
    }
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

  const handleRefreshData = async () => {
    if (workspaceExistsRef.current) {
      if (syncTimerRef.current !== null) {
        clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
        enqueueCloudSync(workbookRef.current);
      }
      await syncChainRef.current;
      setWorkbook((prev) => ({ ...prev }));
      setHighlightedTarget(null);
      showToast('success', 'Dashboard and all live cloud fleet tables refreshed.');
      return;
    }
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
    if (patch.unitNumber !== undefined) {
      const duplicate = findDuplicateDocumentUnit(
        workbook.documents,
        patch.unitNumber,
        docId
      );
      if (duplicate) {
        showToast(
          'error',
          `Duplicate fleet number "${duplicate.unitNumber}" already exists in Document Register.`
        );
        return;
      }
    }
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
    const duplicate = findDuplicateDocumentUnit(
      workbook.documents,
      newUnit.unitNumber
    );
    if (duplicate) {
      showToast(
        'error',
        `Duplicate fleet number "${duplicate.unitNumber}" already exists in Document Register.`
      );
      return;
    }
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

  const handleUpdateMasterUnit = (
    unitId: string,
    patch: Partial<MasterUnit>
  ) => {
    if (patch.fleetNo !== undefined || patch.unitNumber !== undefined) {
      const nextKey =
        patch.fleetNo && patch.fleetNo !== 'NIL'
          ? patch.fleetNo
          : patch.unitNumber;
      const duplicate = findDuplicateMasterUnit(
        workbook.masterList,
        nextKey,
        unitId
      );
      if (duplicate) {
        const label =
          duplicate.fleetNo && duplicate.fleetNo !== 'NIL'
            ? duplicate.fleetNo
            : duplicate.unitNumber;
        showToast(
          'error',
          `Duplicate fleet number "${label}" already exists in Master Fleet List.`
        );
        return;
      }
    }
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
    const nextKey =
      unit.fleetNo && unit.fleetNo !== 'NIL' ? unit.fleetNo : unit.unitNumber;
    const duplicate = findDuplicateMasterUnit(workbook.masterList, nextKey);
    if (duplicate) {
      const label =
        duplicate.fleetNo && duplicate.fleetNo !== 'NIL'
          ? duplicate.fleetNo
          : duplicate.unitNumber;
      showToast(
        'error',
        `Duplicate fleet number "${label}" already exists in Master Fleet List.`
      );
      return;
    }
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
          isUnlocked={isUnlocked}
          onOpenSecurityUnlock={() => setShowSecurityModal(true)}
          onLockSecurity={handleLockSecurity}
          userEmail={user?.email}
          userPhotoURL={user?.photoURL}
          onSignOut={() => void signOutUser()}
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
        {cloudReady && workspaceExists === false && (
          <div className="mb-5 bg-white border-2 border-[#FFC000] rounded-lg p-4 flex flex-wrap items-center justify-between gap-4 shadow-xs no-print">
            <div className="flex items-start gap-3 min-w-0">
              <div className="w-9 h-9 rounded-md bg-[#FFFBEB] text-[#B45309] flex items-center justify-center shrink-0">
                <CloudUpload className="w-5 h-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-slate-900">
                  Set up your live cloud register ({user?.email})
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  This Gmail account does not have cloud data yet. Save the current fleet data to your live database or start empty and import your Excel workbook.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => void handleUploadLocalToCloud()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 border-b-2 border-[#B38600] rounded-md cursor-pointer disabled:opacity-60"
              >
                {cloudBusy && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Save Current Data to Cloud</span>
              </button>
              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => void handleStartEmptyCloud()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-md cursor-pointer disabled:opacity-60"
              >
                <span>Start Empty</span>
              </button>
            </div>
          </div>
        )}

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
            isUnlocked={isUnlocked}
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
            isUnlocked={isUnlocked}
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
            isUnlocked={isUnlocked}
            onUpdatePMService={handleUpdatePMService}
            onAddPMService={handleAddPMService}
            onDeletePMServices={handleDeletePMServices}
            onImportPMServices={handleImportPMServices}
          />
        )}

        {activeTab === 'BD' && (
          <BreakdownTrackerView
            data={workbook}
            filters={filters}
            isUnlocked={isUnlocked}
            onAddBreakdown={handleAddBreakdown}
            onUpdateBreakdown={handleUpdateBreakdown}
            onDeleteBreakdowns={handleDeleteBreakdowns}
          />
        )}
      </main>
      </div>
      <SecurityUnlockModal
        open={showSecurityModal}
        onClose={() => setShowSecurityModal(false)}
        onVerify={handleVerifySecurityPassword}
      />
      <OfflineIndicator />
    </div>
  );
}

function AuthenticatedApp() {
  const { user, authReady } = useAuth();

  if (!authReady) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#EBF0F4] text-slate-700">
        <Loader2 className="w-6 h-6 animate-spin text-[#B45309]" aria-hidden="true" />
        <p className="text-sm font-medium">Loading Fleet Register...</p>
      </div>
    );
  }

  if (!user || !user.emailVerified) {
    return <AuthGateScreen />;
  }

  return <FleetRegisterApp />;
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AuthenticatedApp />
      </AuthProvider>
    </ErrorBoundary>
  );
}
