import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';
import { INITIAL_SAMPLE_WORKBOOK } from './data/sampleData';
import {
  ActiveTab,
  BreakdownRecord,
  DocumentRecord,
  DocumentType,
  FleetWorkbookData,
  GlobalFilters,
  MasterUnit,
  PMServiceRecord,
} from './types/fleet';
import { exportFullWorkbook, parseExcelWorkbook } from './utils/excelSync';
import { getUniqueVendors, computeDashboardMetrics } from './utils/fleetEngine';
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

const STORAGE_ACTIVE_KEY = 'sohar_fleets_active_workbook_v1';
const STORAGE_UPLOADED_KEY = 'sohar_fleets_uploaded_snapshot_v1';

function createDefaultFilters(): GlobalFilters {
  const now = new Date();
  const yr = now.getFullYear();
  return {
    month: now.getMonth(),
    year: yr >= 2025 && yr <= 2031 ? yr : 2026,
    documentType: 'ALL',
    listStatus: 'Expiring in month',
    vendor: 'ALL',
    equipmentType: 'ALL',
    searchQuery: '',
  };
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
        return parsed;
      }
    }
  } catch {
    // Fallback to sample workbook
  }
  return INITIAL_SAMPLE_WORKBOOK;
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
  const [highlightedUnitId, setHighlightedUnitId] = useState<string | null>(
    null
  );
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_ACTIVE_KEY, JSON.stringify(workbook));
    } catch {
      // Ignore quota errors cleanly
    }
  }, [workbook]);

  const showToast = (type: 'success' | 'error', message: string) => {
    setToast({ type, message });
    setTimeout(() => {
      setToast((prev) => (prev?.message === message ? null : prev));
    }, 4500);
  };

  const vendors = useMemo(() => getUniqueVendors(workbook), [workbook]);

  const sidebarCounts = useMemo(() => {
    const computed = computeDashboardMetrics(workbook, filters);
    return {
      downListUnits: computed.downListUnits.length,
      documents: workbook.documents.length,
      masterUnits: workbook.masterList.length,
      pendingPM: workbook.pmServices.filter((p) => p.status === 'PENDING').length,
      activeBD: workbook.breakdowns.filter((b) => b.status === 'UP').length,
    };
  }, [workbook, filters]);

  const handleImportExcel = async (file: File) => {
    try {
      const buffer = await file.arrayBuffer();
      const parsed = parseExcelWorkbook(buffer, file.name);
      if (
        parsed.masterList.length === 0 &&
        parsed.documents.length === 0 &&
        parsed.pmServices.length === 0 &&
        parsed.breakdowns.length === 0
      ) {
        showToast(
          'error',
          `No recognizable sheets (MASTER LIST, DOCUMENTS, PM SERVICE, BD) found in "${file.name}".`
        );
        return;
      }

      setWorkbook(parsed);
      try {
        localStorage.setItem(STORAGE_UPLOADED_KEY, JSON.stringify(parsed));
        setHasUploadedSource(true);
      } catch {
        // Ignore storage limits
      }
      showToast(
        'success',
        `Imported "${file.name}": ${parsed.masterList.length} master units, ${parsed.documents.length} doc rows, ${parsed.pmServices.length} PM records, ${parsed.breakdowns.length} BD logs.`
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to parse Excel file.';
      showToast('error', `Import failed: ${msg}`);
    }
  };

  const handleExportExcel = () => {
    exportFullWorkbook(workbook);
    showToast('success', 'Exported updated workbook (.xlsx) with all sheets.');
  };

  const handleResetData = () => {
    try {
      const uploadedRaw = localStorage.getItem(STORAGE_UPLOADED_KEY);
      if (uploadedRaw) {
        const uploaded = JSON.parse(uploadedRaw) as FleetWorkbookData;
        setWorkbook(uploaded);
        showToast(
          'success',
          `Reset edits back to uploaded file (${uploaded.sourceFileName || 'Workbook'}).`
        );
        return;
      }
    } catch {
      // Fall through to sample reset
    }
    setWorkbook(INITIAL_SAMPLE_WORKBOOK);
    showToast('success', 'Reset workbook to initial Sohar Fleets sample data.');
  };

  const handleRefreshData = () => {
    try {
      const raw = localStorage.getItem(STORAGE_ACTIVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as FleetWorkbookData;
        if (parsed && Array.isArray(parsed.masterList) && Array.isArray(parsed.documents)) {
          setWorkbook({ ...parsed });
        }
      } else {
        setWorkbook((prev) => ({ ...prev }));
      }
    } catch {
      setWorkbook((prev) => ({ ...prev }));
    }
    setHighlightedUnitId(null);
    showToast('success', 'Dashboard and all fleet tables refreshed.');
  };

  const handleJumpToEditUnit = (unitId: string) => {
    setDocAlertFilter('ALL');
    setHighlightedUnitId(unitId);
    setActiveTab('DOCUMENTS');
  };

  const handleUpdateDocumentDate = (
    docId: string,
    docType: DocumentType,
    newValue: string
  ) => {
    setWorkbook((prev) => ({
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
    setWorkbook((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d.id === docId ? { ...d, ...patch } : d
      ),
    }));
  };

  const handleAddDocumentUnit = (
    newUnit: Omit<DocumentRecord, 'id' | 'slNo'>
  ) => {
    setWorkbook((prev) => {
      const nextSl =
        prev.documents.reduce((max, d) => Math.max(max, d.slNo), 0) + 1;
      return {
        ...prev,
        documents: [
          {
            ...newUnit,
            id: `doc-${Date.now()}`,
            slNo: nextSl,
          },
          ...prev.documents,
        ],
      };
    });
    showToast('success', `Added ${newUnit.unitNumber !== 'NIL' ? newUnit.unitNumber : newUnit.regNo} to Document Register.`);
  };


  const handleUpdatePMService = (
    pmId: string,
    patch: Partial<PMServiceRecord>
  ) => {
    setWorkbook((prev) => ({
      ...prev,
      pmServices: prev.pmServices.map((pm) =>
        pm.id === pmId ? { ...pm, ...patch } : pm
      ),
    }));
  };

  const handleAddPMService = (pm: Omit<PMServiceRecord, 'id' | 'slNo'>) => {
    setWorkbook((prev) => {
      const nextSl =
        prev.pmServices.reduce((max, p) => Math.max(max, p.slNo), 0) + 1;
      return {
        ...prev,
        pmServices: [
          { ...pm, id: `pm-${Date.now()}`, slNo: nextSl },
          ...prev.pmServices,
        ],
      };
    });
    showToast('success', `Added PM schedule for ${pm.unitNumber}.`);
  };

  const handleUpdateMasterUnit = (
    unitId: string,
    patch: Partial<MasterUnit>
  ) => {
    setWorkbook((prev) => ({
      ...prev,
      masterList: prev.masterList.map((m) =>
        m.id === unitId ? { ...m, ...patch } : m
      ),
    }));
  };

  const handleAddMasterUnit = (unit: Omit<MasterUnit, 'id' | 'slNo'>) => {
    setWorkbook((prev) => {
      const nextSl =
        prev.masterList.reduce((max, m) => Math.max(max, m.slNo), 0) + 1;
      return {
        ...prev,
        masterList: [
          { ...unit, id: `ml-${Date.now()}`, slNo: nextSl },
          ...prev.masterList,
        ],
      };
    });
    showToast('success', `Added ${unit.unitNumber} to Master Fleet List.`);
  };

  const handleAddBreakdown = (record: Omit<BreakdownRecord, 'id' | 'srNo'>) => {
    setWorkbook((prev) => {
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
    setWorkbook((prev) => ({
      ...prev,
      breakdowns: prev.breakdowns.map((b) =>
        b.id === id ? { ...b, ...patch } : b
      ),
    }));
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
            vendors={vendors}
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
            highlightedUnitId={highlightedUnitId}
            onClearHighlight={() => setHighlightedUnitId(null)}
            onUpdateDocumentDate={handleUpdateDocumentDate}
            onUpdateDocumentRecord={handleUpdateDocumentRecord}
            onAddDocumentUnit={handleAddDocumentUnit}
          />
        )}

        {activeTab === 'MASTER' && (
          <MasterFleetView
            data={workbook}
            filters={filters}
            onUpdateMasterUnit={handleUpdateMasterUnit}
            onAddMasterUnit={handleAddMasterUnit}
          />
        )}

        {activeTab === 'PM SERVICE' && (
          <PMServiceView
            data={workbook}
            filters={filters}
            onUpdatePMService={handleUpdatePMService}
            onAddPMService={handleAddPMService}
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
      </main>
      </div>
      <OfflineIndicator />
    </div>
  );
}
