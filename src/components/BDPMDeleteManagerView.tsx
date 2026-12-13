import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Search,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import {
  BreakdownRecord,
  BreakdownStatus,
  FleetWorkbookData,
  GlobalFilters,
  PMServiceRecord,
  PMStatus,
} from '../types/fleet';
import {
  computeBreakdownDays,
  formatCompactDate,
  toISODate,
} from '../utils/dateUtils';
import {
  buildUnitBranchMap,
  normalizeEquipmentStatus,
  resolveBreakdownBranch,
  sanitizeBranchValue,
} from '../utils/fleetEngine';

interface BDPMDeleteManagerViewProps {
  data: FleetWorkbookData;
  filters: GlobalFilters;
  onDeleteBreakdowns: (ids: string[]) => void;
  onDeleteAllBreakdowns: () => void;
  onDeletePMServices: (ids: string[]) => void;
  onDeleteAllPMServices: () => void;
  onDeleteAllBDAndPM: () => void;
}

type DatasetTab = 'BD' | 'PM SERVICE';

type DeleteConfirmState =
  | {
      scope: 'BD_SELECTED' | 'BD_ALL';
      ids?: string[];
      title: string;
      message: string;
    }
  | {
      scope: 'PM_SELECTED' | 'PM_ALL';
      ids?: string[];
      title: string;
      message: string;
    }
  | {
      scope: 'BOTH_ALL';
      title: string;
      message: string;
    };

export const BDPMDeleteManagerView: React.FC<BDPMDeleteManagerViewProps> = ({
  data,
  filters,
  onDeleteBreakdowns,
  onDeleteAllBreakdowns,
  onDeletePMServices,
  onDeleteAllPMServices,
  onDeleteAllBDAndPM,
}) => {
  const [datasetTab, setDatasetTab] = useState<DatasetTab>('BD');
  const [bdStatusFilter, setBdStatusFilter] = useState<'ALL' | BreakdownStatus>('ALL');
  const [pmStatusFilter, setPmStatusFilter] = useState<'ALL' | PMStatus>('ALL');
  const [localSearch, setLocalSearch] = useState('');
  const [selectedBdIds, setSelectedBdIds] = useState<string[]>([]);
  const [selectedPmIds, setSelectedPmIds] = useState<string[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<DeleteConfirmState | null>(null);

  const bdSelectAllRef = useRef<HTMLInputElement>(null);
  const pmSelectAllRef = useRef<HTMLInputElement>(null);
  const todayISO = toISODate(new Date());

  // Keep selections valid as records are deleted
  useEffect(() => {
    const valid = new Set(data.breakdowns.map((b) => b.id));
    setSelectedBdIds((prev) => {
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [data.breakdowns]);

  useEffect(() => {
    const valid = new Set(data.pmServices.map((p) => p.id));
    setSelectedPmIds((prev) => {
      const next = prev.filter((id) => valid.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [data.pmServices]);

  // Lookup branch for PM & BD units from Master & Document Register
  const unitBranchMap = useMemo(() => buildUnitBranchMap(data), [data]);

  const resolvePMBranch = (pm: PMServiceRecord): string => {
    const direct = sanitizeBranchValue(pm.branch);
    if (direct) return direct;
    return unitBranchMap.get((pm.unitNumber || '').trim().toUpperCase()) || '—';
  };

  const combinedSearch = (localSearch || filters.searchQuery).trim().toLowerCase();

  const filteredBreakdowns = useMemo(() => {
    return data.breakdowns.filter((b) => {
      const resolvedBranch = resolveBreakdownBranch(b, unitBranchMap);
      if (
        filters.branch !== 'ALL' &&
        resolvedBranch.toUpperCase() !== filters.branch.toUpperCase()
      ) {
        return false;
      }
      if (bdStatusFilter !== 'ALL' && b.status !== bdStatusFilter) {
        return false;
      }
      if (combinedSearch) {
        const hay = `${b.fleetCode} ${b.makeModel} ${b.repairType} ${b.repairDescription} ${b.repairLocation} ${resolvedBranch} ${b.brNumber} ${b.remarks}`.toLowerCase();
        if (!hay.includes(combinedSearch)) return false;
      }
      return true;
    });
  }, [data.breakdowns, filters.branch, bdStatusFilter, combinedSearch, unitBranchMap]);

  const filteredPMServices = useMemo(() => {
    return data.pmServices.filter((pm) => {
      const br = resolvePMBranch(pm);
      if (
        filters.branch !== 'ALL' &&
        br.toUpperCase() !== filters.branch.toUpperCase()
      ) {
        return false;
      }
      if (pmStatusFilter !== 'ALL' && pm.status !== pmStatusFilter) {
        return false;
      }
      if (combinedSearch) {
        const hay = `${br} ${pm.unitNumber} ${pm.description} ${normalizeEquipmentStatus(pm.equipmentStatus)} ${pm.avLocation} ${pm.secondConfirmedBy} ${pm.nextPmType} ${pm.remark}`.toLowerCase();
        if (!hay.includes(combinedSearch)) return false;
      }
      return true;
    });
  }, [data.pmServices, filters.branch, pmStatusFilter, combinedSearch, unitBranchMap]);

  // Selection helpers for BD
  const bdSelectedSet = useMemo(() => new Set(selectedBdIds), [selectedBdIds]);
  const visibleBdIds = useMemo(
    () => filteredBreakdowns.map((b) => b.id),
    [filteredBreakdowns]
  );
  const selectedBdVisibleCount = useMemo(
    () => visibleBdIds.filter((id) => bdSelectedSet.has(id)).length,
    [visibleBdIds, bdSelectedSet]
  );
  const allBdVisibleSelected =
    visibleBdIds.length > 0 && selectedBdVisibleCount === visibleBdIds.length;
  const someBdVisibleSelected =
    selectedBdVisibleCount > 0 && !allBdVisibleSelected;

  useEffect(() => {
    if (bdSelectAllRef.current) {
      bdSelectAllRef.current.indeterminate = someBdVisibleSelected;
    }
  }, [someBdVisibleSelected]);

  // Selection helpers for PM Service
  const pmSelectedSet = useMemo(() => new Set(selectedPmIds), [selectedPmIds]);
  const visiblePmIds = useMemo(
    () => filteredPMServices.map((p) => p.id),
    [filteredPMServices]
  );
  const selectedPmVisibleCount = useMemo(
    () => visiblePmIds.filter((id) => pmSelectedSet.has(id)).length,
    [visiblePmIds, pmSelectedSet]
  );
  const allPmVisibleSelected =
    visiblePmIds.length > 0 && selectedPmVisibleCount === visiblePmIds.length;
  const somePmVisibleSelected =
    selectedPmVisibleCount > 0 && !allPmVisibleSelected;

  useEffect(() => {
    if (pmSelectAllRef.current) {
      pmSelectAllRef.current.indeterminate = somePmVisibleSelected;
    }
  }, [somePmVisibleSelected]);

  const toggleBdSelectAll = () => {
    if (visibleBdIds.length === 0) return;
    if (allBdVisibleSelected) {
      const visibleSet = new Set(visibleBdIds);
      setSelectedBdIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedBdIds((prev) => Array.from(new Set([...prev, ...visibleBdIds])));
    }
  };

  const togglePmSelectAll = () => {
    if (visiblePmIds.length === 0) return;
    if (allPmVisibleSelected) {
      const visibleSet = new Set(visiblePmIds);
      setSelectedPmIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedPmIds((prev) => Array.from(new Set([...prev, ...visiblePmIds])));
    }
  };

  const toggleBdRow = (id: string) => {
    setSelectedBdIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const togglePmRow = (id: string) => {
    setSelectedPmIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const confirmDelete = () => {
    if (!deleteConfirm) return;
    if (deleteConfirm.scope === 'BD_SELECTED' && deleteConfirm.ids) {
      onDeleteBreakdowns(deleteConfirm.ids);
      setSelectedBdIds((prev) =>
        prev.filter((id) => !deleteConfirm.ids!.includes(id))
      );
    } else if (deleteConfirm.scope === 'BD_ALL') {
      onDeleteAllBreakdowns();
      setSelectedBdIds([]);
    } else if (deleteConfirm.scope === 'PM_SELECTED' && deleteConfirm.ids) {
      onDeletePMServices(deleteConfirm.ids);
      setSelectedPmIds((prev) =>
        prev.filter((id) => !deleteConfirm.ids!.includes(id))
      );
    } else if (deleteConfirm.scope === 'PM_ALL') {
      onDeleteAllPMServices();
      setSelectedPmIds([]);
    } else if (deleteConfirm.scope === 'BOTH_ALL') {
      onDeleteAllBDAndPM();
      setSelectedBdIds([]);
      setSelectedPmIds([]);
    }
    setDeleteConfirm(null);
  };

  const requestDeleteSingleBd = (bd: BreakdownRecord) => {
    setDeleteConfirm({
      scope: 'BD_SELECTED',
      ids: [bd.id],
      title: 'Delete Breakdown Record',
      message: `Are you sure you want to delete breakdown ticket "${bd.fleetCode}" (${bd.repairDescription || bd.repairType}) from the Daily Breakdown Tracker?`,
    });
  };

  const requestDeleteSinglePm = (pm: PMServiceRecord) => {
    setDeleteConfirm({
      scope: 'PM_SELECTED',
      ids: [pm.id],
      title: 'Delete PM Service Record',
      message: `Are you sure you want to delete PM service record "${pm.unitNumber}" (${pm.description || 'Fleet Unit'}) from the PM Service Schedule?`,
    });
  };

  const totalCombined = data.breakdowns.length + data.pmServices.length;

  return (
    <div className="space-y-4">
      {/* Header & Global Delete-All Action Bar */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-4 shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-[#DC2626] flex items-center gap-2">
            <Trash2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>BD &amp; PM Service Data Delete Manager</span>
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Select individual rows or delete all records from Daily Breakdowns (BD) and PM Service Schedule without affecting Master Fleet or Document Register.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={data.breakdowns.length === 0}
            onClick={() =>
              setDeleteConfirm({
                scope: 'BD_ALL',
                title: 'Delete All Breakdown (BD) Data',
                message: `This will permanently delete all ${data.breakdowns.length} breakdown record(s) from the Daily Breakdown Tracker. Master Fleet and Documents will not be affected.`,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-red-50 text-red-700 border border-red-300 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Delete All BD ({data.breakdowns.length})</span>
          </button>

          <button
            type="button"
            disabled={data.pmServices.length === 0}
            onClick={() =>
              setDeleteConfirm({
                scope: 'PM_ALL',
                title: 'Delete All PM Service Data',
                message: `This will permanently delete all ${data.pmServices.length} record(s) from the PM Service Schedule. Master Fleet and Documents will not be affected.`,
              })
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-red-50 text-red-700 border border-red-300 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Delete All PM Service ({data.pmServices.length})</span>
          </button>

          <button
            type="button"
            disabled={totalCombined === 0}
            onClick={() =>
              setDeleteConfirm({
                scope: 'BOTH_ALL',
                title: 'Delete All BD & PM Service Data',
                message: `This will permanently delete ALL ${data.breakdowns.length} Breakdown (BD) record(s) AND ALL ${data.pmServices.length} PM Service record(s). Master Fleet List and Document Register will remain untouched.`,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded-md shadow-xs transition-colors whitespace-nowrap cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Delete All BD &amp; PM ({totalCombined})</span>
          </button>
        </div>
      </div>

      {/* Dataset Switcher + Local Filter & Selected Delete Bar */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-3.5 shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center p-1 bg-slate-100 rounded-md border border-slate-200"
          role="tablist"
          aria-label="Select BD or PM Service dataset to manage"
        >
          <button
            type="button"
            role="tab"
            aria-selected={datasetTab === 'BD'}
            onClick={() => setDatasetTab('BD')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
              datasetTab === 'BD'
                ? 'bg-[#FFC000] text-slate-950 border-b-2 border-[#B38600]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Daily Breakdowns (BD)</span>
            <span className="font-mono-tabular px-1.5 py-0.5 text-[10px] rounded bg-white/80 text-slate-900">
              {data.breakdowns.length}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={datasetTab === 'PM SERVICE'}
            onClick={() => setDatasetTab('PM SERVICE')}
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold rounded transition-colors cursor-pointer ${
              datasetTab === 'PM SERVICE'
                ? 'bg-[#FFC000] text-slate-950 border-b-2 border-[#B38600]'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            <span>PM Service Schedule</span>
            <span className="font-mono-tabular px-1.5 py-0.5 text-[10px] rounded bg-white/80 text-slate-900">
              {data.pmServices.length}
            </span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {datasetTab === 'BD' && selectedBdIds.length > 0 && (
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#FFFBEB] border border-[#FFC000]">
              <span className="text-xs font-bold text-slate-900 font-mono-tabular">
                {selectedBdIds.length} selected
              </span>
              <button
                type="button"
                onClick={() =>
                  setDeleteConfirm({
                    scope: 'BD_SELECTED',
                    ids: [...selectedBdIds],
                    title: `Delete ${selectedBdIds.length} Selected Breakdown${selectedBdIds.length === 1 ? '' : 's'}`,
                    message: `Are you sure you want to delete ${selectedBdIds.length} selected breakdown record${selectedBdIds.length === 1 ? '' : 's'}?`,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete Selected</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedBdIds([])}
                className="px-2 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}

          {datasetTab === 'PM SERVICE' && selectedPmIds.length > 0 && (
            <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-md bg-[#FFFBEB] border border-[#FFC000]">
              <span className="text-xs font-bold text-slate-900 font-mono-tabular">
                {selectedPmIds.length} selected
              </span>
              <button
                type="button"
                onClick={() =>
                  setDeleteConfirm({
                    scope: 'PM_SELECTED',
                    ids: [...selectedPmIds],
                    title: `Delete ${selectedPmIds.length} Selected PM Record${selectedPmIds.length === 1 ? '' : 's'}`,
                    message: `Are you sure you want to delete ${selectedPmIds.length} selected PM Service record${selectedPmIds.length === 1 ? '' : 's'}?`,
                  })
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete Selected</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedPmIds([])}
                className="px-2 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}

          {datasetTab === 'BD' ? (
            <select
              aria-label="Filter BD Status"
              value={bdStatusFilter}
              onChange={(e) =>
                setBdStatusFilter(e.target.value as 'ALL' | BreakdownStatus)
              }
              className="h-9 px-2.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
            >
              <option value="ALL">All BD Statuses</option>
              <option value="UP">UP (Under Progress)</option>
              <option value="WC">WC (Work Completed)</option>
            </select>
          ) : (
            <select
              aria-label="Filter PM Status"
              value={pmStatusFilter}
              onChange={(e) =>
                setPmStatusFilter(e.target.value as 'ALL' | PMStatus)
              }
              className="h-9 px-2.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
            >
              <option value="ALL">All PM Statuses</option>
              <option value="PENDING">PENDING</option>
              <option value="COMPLETED">COMPLETED</option>
            </select>
          )}

          <div className="relative">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => setLocalSearch(e.target.value)}
              placeholder={
                datasetTab === 'BD'
                  ? 'Search fleet, defect, location...'
                  : 'Search fleet no, description, loc...'
              }
              className="h-9 w-56 pl-8 pr-7 text-xs bg-slate-50 border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => setLocalSearch('')}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Table Section */}
      {datasetTab === 'BD' ? (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto fleet-scroll max-h-[calc(100vh-280px)] overflow-y-auto">
            <table className="w-full min-w-[980px] text-[11px] border-collapse">
              <thead className="sticky top-0 z-20 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200]">
                <tr>
                  <th className="sticky left-0 z-30 bg-[#FFC000] py-2 px-2.5 w-10 text-center border-r border-slate-900/15">
                    <input
                      ref={bdSelectAllRef}
                      type="checkbox"
                      checked={allBdVisibleSelected}
                      onChange={toggleBdSelectAll}
                      aria-label="Select all visible BD records"
                      className="w-3.5 h-3.5 rounded border-slate-700 accent-slate-950 cursor-pointer"
                    />
                  </th>
                  <th className="py-2 px-2 text-center w-10">Sr</th>
                  <th className="py-2 px-2 text-center border-l border-slate-900/15">
                    Branch
                  </th>
                  <th className="py-2 px-2 text-left border-l border-slate-900/15">
                    Fleet Code
                  </th>
                  <th className="py-2 px-2 text-left border-l border-slate-900/15">
                    Make / Model
                  </th>
                  <th className="py-2 px-2 text-center border-l border-slate-900/15">
                    Type
                  </th>
                  <th className="py-2 px-2 text-left border-l border-slate-900/15">
                    Repair Description
                  </th>
                  <th className="py-2 px-2 text-center border-l border-slate-900/15">
                    Date B/D
                  </th>
                  <th className="py-2 px-2 text-left border-l border-slate-900/15">
                    Location
                  </th>
                  <th className="py-2 px-2 text-center border-l border-slate-900/15">
                    Status
                  </th>
                  <th className="py-2 px-2 text-center border-l border-slate-900/15">
                    Closed Date
                  </th>
                  <th className="py-2 px-2 text-right border-l border-slate-900/15">
                    Days
                  </th>
                  <th className="sticky right-0 z-30 bg-[#FFC000] py-2 px-2.5 text-center border-l border-slate-900/15">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredBreakdowns.length === 0 ? (
                  <tr>
                    <td
                      colSpan={13}
                      className="py-12 text-center text-sm text-slate-500"
                    >
                      No Breakdown (BD) records found.
                    </td>
                  </tr>
                ) : (
                  filteredBreakdowns.map((bd, idx) => {
                    const isSelected = bdSelectedSet.has(bd.id);
                    const isUP = bd.status === 'UP';
                    const liveDays = computeBreakdownDays(
                      bd.dateBD,
                      bd.bdClosedDate,
                      bd.totalBreakdownDays,
                      todayISO
                    );
                    const stickyBg = isSelected
                      ? 'bg-[#FFFBEB]'
                      : !isUP
                        ? 'bg-[#EFFFF6]'
                        : 'bg-white group-hover:bg-slate-50';

                    return (
                      <tr
                        key={bd.id}
                        className={`group ${
                          isSelected
                            ? 'bg-[#FFFBEB]/90'
                            : !isUP
                              ? 'bg-[#EFFFF6] hover:bg-[#E3FAEE]'
                              : 'hover:bg-slate-50'
                        }`}
                      >
                        <td
                          className={`sticky left-0 z-10 py-1.5 px-2.5 text-center border-r border-slate-100 ${stickyBg}`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleBdRow(bd.id)}
                            aria-label={`Select BD ${bd.fleetCode}`}
                            className="w-3.5 h-3.5 rounded border-slate-300 accent-[#0284C7] cursor-pointer"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono-tabular text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono-tabular text-slate-600 whitespace-nowrap">
                          {bd.branchPlant || '—'}
                        </td>
                        <td className="py-1.5 px-2 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                          {bd.fleetCode}
                        </td>
                        <td
                          className="py-1.5 px-2 text-slate-800 max-w-[200px] truncate"
                          title={bd.makeModel}
                        >
                          {bd.makeModel}
                        </td>
                        <td className="py-1.5 px-2 text-center font-medium text-slate-700">
                          {bd.repairType}
                        </td>
                        <td
                          className="py-1.5 px-2 text-slate-800 max-w-[240px] truncate"
                          title={bd.repairDescription}
                        >
                          {bd.repairDescription}
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono-tabular whitespace-nowrap text-slate-700">
                          {bd.dateBD ? formatCompactDate(bd.dateBD) : '—'}
                        </td>
                        <td className="py-1.5 px-2 text-slate-700 whitespace-nowrap">
                          {bd.repairLocation || '—'}
                        </td>
                        <td className="py-1.5 px-2 text-center whitespace-nowrap">
                          {isUP ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-[#FEF2F2] text-[#DC2626] border border-red-200">
                              <Wrench className="w-2.5 h-2.5" aria-hidden="true" />
                              UP
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-[#F0FDF4] text-[#16A34A] border border-emerald-200">
                              <CheckCircle2 className="w-2.5 h-2.5" aria-hidden="true" />
                              WC
                            </span>
                          )}
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono-tabular whitespace-nowrap text-slate-700">
                          {bd.bdClosedDate ? formatCompactDate(bd.bdClosedDate) : '—'}
                        </td>
                        <td className="py-1.5 px-2 text-right font-mono-tabular font-bold text-slate-900">
                          {liveDays}
                        </td>
                        <td
                          className={`sticky right-0 z-10 py-1 px-2 text-center whitespace-nowrap border-l border-slate-200 ${stickyBg}`}
                        >
                          <button
                            type="button"
                            onClick={() => requestDeleteSingleBd(bd)}
                            title={`Delete ${bd.fleetCode}`}
                            aria-label={`Delete breakdown ${bd.fleetCode}`}
                            className="p-1.5 rounded text-red-600 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto fleet-scroll max-h-[calc(100vh-280px)] overflow-y-auto">
            <table className="w-full min-w-[980px] text-[11px] border-collapse">
              <thead className="sticky top-0 z-20 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200]">
                <tr>
                  <th className="sticky left-0 z-30 bg-[#FFC000] py-2 px-2.5 w-10 text-center border-r border-slate-900/15">
                    <input
                      ref={pmSelectAllRef}
                      type="checkbox"
                      checked={allPmVisibleSelected}
                      onChange={togglePmSelectAll}
                      aria-label="Select all visible PM Service records"
                      className="w-3.5 h-3.5 rounded border-slate-700 accent-slate-950 cursor-pointer"
                    />
                  </th>
                  <th className="py-2 px-2 text-center w-10">Sl.</th>
                  <th className="py-2 px-2 text-center border-l border-slate-900/15">
                    Branch
                  </th>
                  <th className="py-2 px-2 text-left border-l border-slate-900/15">
                    Fleet No
                  </th>
                  <th className="py-2 px-2 text-left border-l border-slate-900/15">
                    Description
                  </th>
                  <th className="py-2 px-2 text-center border-l border-slate-900/15">
                    Eqpt Status
                  </th>
                  <th className="py-2 px-2 text-left border-l border-slate-900/15">
                    AV Loc
                  </th>
                  <th className="py-2 px-2 text-center border-l border-slate-900/15">
                    Last PM Date
                  </th>
                  <th className="py-2 px-2 text-center border-l border-slate-900/15">
                    Next PM Date
                  </th>
                  <th className="py-2 px-2 text-left border-l border-slate-900/15">
                    PM Type
                  </th>
                  <th className="py-2 px-2 text-center border-l border-slate-900/15">
                    PM Status
                  </th>
                  <th className="sticky right-0 z-30 bg-[#FFC000] py-2 px-2.5 text-center border-l border-slate-900/15">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filteredPMServices.length === 0 ? (
                  <tr>
                    <td
                      colSpan={12}
                      className="py-12 text-center text-sm text-slate-500"
                    >
                      No PM Service records found.
                    </td>
                  </tr>
                ) : (
                  filteredPMServices.map((pm, idx) => {
                    const isSelected = pmSelectedSet.has(pm.id);
                    const eqStatus = normalizeEquipmentStatus(pm.equipmentStatus);
                    const br = resolvePMBranch(pm);
                    const stickyBg = isSelected
                      ? 'bg-[#FFFBEB]'
                      : 'bg-white group-hover:bg-slate-50';

                    return (
                      <tr
                        key={pm.id}
                        className={`group ${
                          isSelected ? 'bg-[#FFFBEB]/90' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td
                          className={`sticky left-0 z-10 py-1.5 px-2.5 text-center border-r border-slate-100 ${stickyBg}`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => togglePmRow(pm.id)}
                            aria-label={`Select PM ${pm.unitNumber}`}
                            className="w-3.5 h-3.5 rounded border-slate-300 accent-[#0284C7] cursor-pointer"
                          />
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono-tabular text-slate-500">
                          {idx + 1}
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono-tabular text-slate-600 whitespace-nowrap">
                          {br}
                        </td>
                        <td className="py-1.5 px-2 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                          {pm.unitNumber}
                        </td>
                        <td
                          className="py-1.5 px-2 text-slate-800 max-w-[240px] truncate"
                          title={pm.description}
                        >
                          {pm.description || '—'}
                        </td>
                        <td className="py-1.5 px-2 text-center font-semibold text-slate-700">
                          {eqStatus}
                        </td>
                        <td className="py-1.5 px-2 text-slate-700 whitespace-nowrap">
                          {pm.avLocation || '—'}
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono-tabular whitespace-nowrap text-slate-700">
                          {pm.lastPmDate ? formatCompactDate(pm.lastPmDate) : '—'}
                        </td>
                        <td className="py-1.5 px-2 text-center font-mono-tabular whitespace-nowrap text-slate-700">
                          {pm.nextPmDate ? formatCompactDate(pm.nextPmDate) : '—'}
                        </td>
                        <td className="py-1.5 px-2 text-slate-700 whitespace-nowrap">
                          {pm.nextPmType === 'STA REQUIRED_4TH'
                            ? 'STA REQUIRED'
                            : pm.nextPmType || '—'}
                        </td>
                        <td className="py-1.5 px-2 text-center whitespace-nowrap">
                          {pm.status === 'COMPLETED' ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-[#F0FDF4] text-[#16A34A] border border-emerald-200">
                              <CheckCircle2 className="w-2.5 h-2.5" aria-hidden="true" />
                              COMPLETED
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-[#FEF2F2] text-[#DC2626] border border-red-200">
                              <Clock className="w-2.5 h-2.5" aria-hidden="true" />
                              PENDING
                            </span>
                          )}
                        </td>
                        <td
                          className={`sticky right-0 z-10 py-1 px-2 text-center whitespace-nowrap border-l border-slate-200 ${stickyBg}`}
                        >
                          <button
                            type="button"
                            onClick={() => requestDeleteSinglePm(pm)}
                            title={`Delete ${pm.unitNumber}`}
                            aria-label={`Delete PM record ${pm.unitNumber}`}
                            className="p-1.5 rounded text-red-600 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* In-App Delete Confirmation Modal */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="bd-pm-delete-confirm-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-red-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <h2 id="bd-pm-delete-confirm-title" className="text-sm font-bold">
                  {deleteConfirm.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDeleteConfirm(null)}
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-700 leading-relaxed">
                {deleteConfirm.message}
              </p>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setDeleteConfirm(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={confirmDelete}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Delete</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
