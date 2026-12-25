import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUpZA,
  CheckCircle2,
  ChevronDown,
  FileDown,
  FileSpreadsheet,
  Filter,
  Pencil,
  Plus,
  RotateCw,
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
  RepairType,
} from '../types/fleet';
import {
  calculateDaysInclusive,
  computeBreakdownDays,
  formatCompactDate,
  formatDisplayDate,
  MONTH_NAMES,
  parseFleetDate,
  toISODate,
} from '../utils/dateUtils';
import { exportBreakdownWorkbook } from '../utils/excelSync';
import {
  buildUnitBranchMap,
  resolveBreakdownBranch,
} from '../utils/fleetEngine';
import { exportBreakdownPdf } from '../utils/pdfExport';

interface BreakdownTrackerViewProps {
  data: FleetWorkbookData;
  filters: GlobalFilters;
  isUnlocked: boolean;
  onAddBreakdown: (record: Omit<BreakdownRecord, 'id' | 'srNo'>) => void;
  onUpdateBreakdown: (id: string, patch: Partial<BreakdownRecord>) => void;
  onDeleteBreakdowns: (ids: string[]) => void;
}

type BDColKey =
  | 'srNo'
  | 'fleetCode'
  | 'makeModel'
  | 'repairType'
  | 'repairDescription'
  | 'dateBD'
  | 'dateIn'
  | 'repairLocation'
  | 'byVendorWs'
  | 'status'
  | 'bdClosedDate'
  | 'days'
  | 'brNumber';

const BD_COLUMNS: {
  key: BDColKey;
  label: string;
  colW: string;
  align?: 'center' | 'right';
}[] = [
  { key: 'srNo', label: 'Sr', colW: 'w-[3.6%]', align: 'center' },
  { key: 'fleetCode', label: 'Fleet Code', colW: 'w-[6.8%]' },
  { key: 'makeModel', label: 'Make / Model', colW: 'w-[12.0%]' },
  { key: 'repairType', label: 'Type', colW: 'w-[5.3%]' },
  { key: 'repairDescription', label: 'Repair Description', colW: 'w-[14.5%]' },
  { key: 'dateBD', label: 'Date B/D', colW: 'w-[6.9%]' },
  { key: 'dateIn', label: 'Date In', colW: 'w-[6.9%]' },
  { key: 'repairLocation', label: 'Location', colW: 'w-[6.4%]' },
  { key: 'byVendorWs', label: 'By Vendor WS', colW: 'w-[7.5%]' },
  { key: 'status', label: 'Status', colW: 'w-[5.8%]' },
  { key: 'bdClosedDate', label: 'Closed Date', colW: 'w-[6.9%]' },
  { key: 'days', label: 'Days', colW: 'w-[4.5%]', align: 'right' },
  { key: 'brNumber', label: 'BR No', colW: 'w-[6.9%]' },
];

function getBDColumnDisplayValue(
  bd: BreakdownRecord,
  key: BDColKey,
  autoSr: number | undefined,
  liveDays: number
): string {
  switch (key) {
    case 'srNo':
      return String(autoSr ?? bd.srNo ?? '');
    case 'fleetCode':
      return bd.fleetCode?.trim() || '—';
    case 'makeModel':
      return bd.makeModel?.trim() || '—';
    case 'repairType':
      return bd.repairType?.trim() || '—';
    case 'repairDescription':
      return bd.repairDescription?.trim() || '—';
    case 'dateBD':
      return bd.dateBD ? formatCompactDate(bd.dateBD) : '—';
    case 'dateIn':
      return bd.dateIn ? formatCompactDate(bd.dateIn) : '—';
    case 'repairLocation':
      return bd.repairLocation?.trim() || '—';
    case 'byVendorWs':
      return bd.byVendorWs?.trim() || '—';
    case 'status':
      return bd.status;
    case 'bdClosedDate':
      return bd.bdClosedDate ? formatCompactDate(bd.bdClosedDate) : '—';
    case 'days':
      return String(liveDays);
    case 'brNumber':
      return bd.brNumber?.trim() || '—';
  }
}

function getBDColumnSortValue(
  bd: BreakdownRecord,
  key: BDColKey,
  autoSr: number | undefined,
  liveDays: number
): string | number {
  switch (key) {
    case 'srNo':
      return autoSr ?? bd.srNo ?? 0;
    case 'days':
      return liveDays;
    case 'dateBD':
      return parseFleetDate(bd.dateBD) || '9999-99-99';
    case 'dateIn':
      return parseFleetDate(bd.dateIn) || '9999-99-99';
    case 'bdClosedDate':
      return parseFleetDate(bd.bdClosedDate) || '9999-99-99';
    default:
      return getBDColumnDisplayValue(bd, key, autoSr, liveDays).toLowerCase();
  }
}

export const BreakdownTrackerView: React.FC<BreakdownTrackerViewProps> = ({
  data,
  filters,
  isUnlocked,
  onAddBreakdown,
  onUpdateBreakdown,
  onDeleteBreakdowns,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | BreakdownStatus>('UP');
  const [locationFilter, setLocationFilter] = useState<string>('ALL');
  const [monthFilter, setMonthFilter] = useState<'ALL' | string>('ALL');
  const [modalMode, setModalMode] = useState<'ADD' | 'EDIT' | null>(null);
  const [selectedBd, setSelectedBd] = useState<BreakdownRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<BreakdownRecord | null>(null);

  // Excel-style column header filtering & sorting state
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({});
  const [sortState, setSortState] = useState<{
    colKey: BDColKey;
    dir: 'asc' | 'desc';
  } | null>(null);
  const [openHeaderCol, setOpenHeaderCol] = useState<BDColKey | null>(null);
  const [headerValueSearch, setHeaderValueSearch] = useState('');
  const headerPopoverRef = useRef<HTMLDivElement | null>(null);

  // Form states
  const [fleetCode, setFleetCode] = useState('');
  const [makeModel, setMakeModel] = useState('');
  const [repairType, setRepairType] = useState<RepairType>('MJR');
  const [repairDescription, setRepairDescription] = useState('');
  const [dateBD, setDateBD] = useState(toISODate(new Date()));
  const [dateIn, setDateIn] = useState('');
  const [repairLocation, setRepairLocation] = useState('SOHAR');
  const [byVendorWs, setByVendorWs] = useState('');
  const [branchPlant, setBranchPlant] = useState('PLS00015');
  const [remarks, setRemarks] = useState('UNDER PROGRESS');
  const [closedDate, setClosedDate] = useState(toISODate(new Date()));
  const [editStatus, setEditStatus] = useState<BreakdownStatus>('UP');
  const [demobDays, setDemobDays] = useState(0);
  const [brNumber, setBrNumber] = useState('');

  // Close header filter popover on outside click or Escape
  useEffect(() => {
    if (!openHeaderCol) return;
    const handleMouseDown = (e: MouseEvent) => {
      if (
        headerPopoverRef.current &&
        !headerPopoverRef.current.contains(e.target as Node)
      ) {
        setOpenHeaderCol(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenHeaderCol(null);
    };
    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [openHeaderCol]);

  const todayISO = toISODate(new Date());

  const daysById = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of data.breakdowns) {
      map.set(
        b.id,
        computeBreakdownDays(b.dateBD, b.bdClosedDate, b.totalBreakdownDays, todayISO)
      );
    }
    return map;
  }, [data.breakdowns, todayISO]);

  const unitBranchMap = useMemo(() => buildUnitBranchMap(data), [data]);

  const branchScopedBreakdowns = useMemo(() => {
    if (!filters.branch || filters.branch === 'ALL') return data.breakdowns;
    const selectedBranch = filters.branch.trim().toUpperCase();
    return data.breakdowns.filter(
      (b) => resolveBreakdownBranch(b, unitBranchMap).toUpperCase() === selectedBranch
    );
  }, [data.breakdowns, filters.branch, unitBranchMap]);

  const globalFilteredBreakdowns = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();
    return branchScopedBreakdowns.filter((b) => {
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (
        locationFilter !== 'ALL' &&
        b.repairLocation.toUpperCase() !== locationFilter.toUpperCase()
      ) {
        return false;
      }
      if (monthFilter !== 'ALL') {
        const targetMonthIdx = Number(monthFilter);
        const refDate =
          b.status === 'WC' && b.bdClosedDate ? b.bdClosedDate : b.dateBD;
        const iso = parseFleetDate(refDate);
        if (!iso) return false;
        const rowMonthZero = Number(iso.split('-')[1]) - 1;
        if (rowMonthZero !== targetMonthIdx) return false;
      }
      if (q) {
        const hay = `${b.fleetCode} ${b.makeModel} ${b.repairDescription} ${b.repairLocation} ${b.byVendorWs || ''} ${b.brNumber}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    branchScopedBreakdowns,
    statusFilter,
    locationFilter,
    monthFilter,
    filters.searchQuery,
  ]);

  const { baseFilteredBreakdowns, autoSrMap } = useMemo(() => {
    const list = globalFilteredBreakdowns.filter((b) => {
      const liveDays = daysById.get(b.id) ?? 0;
      for (const col of BD_COLUMNS) {
        if (col.key === 'srNo') continue;
        const selectedVals = columnFilters[col.key];
        if (selectedVals !== undefined) {
          const disp = getBDColumnDisplayValue(b, col.key, undefined, liveDays);
          if (!selectedVals.includes(disp)) {
            return false;
          }
        }
      }
      return true;
    });

    const map = new Map<string, number>();
    list.forEach((b, idx) => {
      map.set(b.id, idx + 1);
    });

    return { baseFilteredBreakdowns: list, autoSrMap: map };
  }, [globalFilteredBreakdowns, columnFilters, daysById]);

  const openColumnOptions = useMemo(() => {
    if (!openHeaderCol) return [];
    const set = new Set<string>();
    if (openHeaderCol === 'srNo') {
      baseFilteredBreakdowns.forEach((b) => {
        set.add(String(autoSrMap.get(b.id) ?? 1));
      });
    } else {
      for (const b of globalFilteredBreakdowns) {
        const liveDays = daysById.get(b.id) ?? 0;
        set.add(getBDColumnDisplayValue(b, openHeaderCol, undefined, liveDays));
      }
    }
    return Array.from(set).sort((a, b) => {
      if (openHeaderCol === 'srNo' || openHeaderCol === 'days') {
        return Number(a) - Number(b);
      }
      if (a === '—' && b !== '—') return 1;
      if (b === '—' && a !== '—') return -1;
      return a.localeCompare(b);
    });
  }, [
    openHeaderCol,
    globalFilteredBreakdowns,
    baseFilteredBreakdowns,
    autoSrMap,
    daysById,
  ]);

  const activeHeaderFilterCount = useMemo(
    () => Object.keys(columnFilters).length,
    [columnFilters]
  );

  const filteredBreakdowns = useMemo(() => {
    const srFilter = columnFilters.srNo;
    const list =
      srFilter !== undefined
        ? baseFilteredBreakdowns.filter((b) =>
            srFilter.includes(String(autoSrMap.get(b.id) ?? 1))
          )
        : baseFilteredBreakdowns;

    if (sortState) {
      const dirMult = sortState.dir === 'asc' ? 1 : -1;
      return [...list].sort((a, b) => {
        const va = getBDColumnSortValue(
          a,
          sortState.colKey,
          autoSrMap.get(a.id),
          daysById.get(a.id) ?? 0
        );
        const vb = getBDColumnSortValue(
          b,
          sortState.colKey,
          autoSrMap.get(b.id),
          daysById.get(b.id) ?? 0
        );
        if (typeof va === 'number' && typeof vb === 'number') {
          return (va - vb) * dirMult;
        }
        return String(va).localeCompare(String(vb)) * dirMult;
      });
    }

    return list;
  }, [baseFilteredBreakdowns, autoSrMap, columnFilters, sortState, daysById]);

  const toggleHeaderValue = (
    colKey: BDColKey,
    val: string,
    allOptions: string[]
  ) => {
    setColumnFilters((prev) => {
      const current = prev[colKey] ?? allOptions;
      const exists = current.includes(val);
      const next = exists
        ? current.filter((v) => v !== val)
        : [...current, val];
      if (next.length === allOptions.length) {
        const clone = { ...prev };
        delete clone[colKey];
        return clone;
      }
      return { ...prev, [colKey]: next };
    });
  };

  const clearColumnFilter = (colKey: BDColKey) => {
    setColumnFilters((prev) => {
      const clone = { ...prev };
      delete clone[colKey];
      return clone;
    });
    if (sortState?.colKey === colKey) {
      setSortState(null);
    }
  };

  const kpis = useMemo(() => {
    const activeUP = branchScopedBreakdowns.filter((b) => b.status === 'UP').length;
    const completedWC = branchScopedBreakdowns.filter((b) => b.status === 'WC').length;
    const totalDays = branchScopedBreakdowns.reduce(
      (sum, b) => sum + (daysById.get(b.id) ?? 0),
      0
    );
    const avgDays =
      branchScopedBreakdowns.length > 0
        ? (totalDays / branchScopedBreakdowns.length).toFixed(1)
        : '0.0';
    return { activeUP, completedWC, avgDays };
  }, [branchScopedBreakdowns, daysById]);

  const uniqueLocations = useMemo(() => {
    const set = new Set<string>(['GHALA', 'SOHAR', 'SALALAH']);
    branchScopedBreakdowns.forEach((b) => {
      if (b.repairLocation.trim()) set.add(b.repairLocation.trim().toUpperCase());
    });
    return Array.from(set);
  }, [branchScopedBreakdowns]);

  const openAddModal = () => {
    setSelectedBd(null);
    setFleetCode('');
    setMakeModel('');
    setRepairType('MJR');
    setRepairDescription('');
    setDateBD(toISODate(new Date()));
    setDateIn('');
    setRepairLocation('SOHAR');
    setByVendorWs('');
    setBranchPlant(filters.branch !== 'ALL' ? filters.branch : 'PLS00015');
    setRemarks('UNDER PROGRESS');
    setDemobDays(0);
    setBrNumber('');
    setModalMode('ADD');
  };

  const openEditModal = (bd: BreakdownRecord) => {
    setSelectedBd(bd);
    setFleetCode(bd.fleetCode || '');
    setMakeModel(bd.makeModel || '');
    setRepairType(bd.repairType || 'MJR');
    setRepairDescription(bd.repairDescription || '');
    setDateBD(bd.dateBD || toISODate(new Date()));
    setDateIn(bd.dateIn || '');
    setRepairLocation(bd.repairLocation || 'SOHAR');
    setByVendorWs(bd.byVendorWs || '');
    setBranchPlant(bd.branchPlant || 'PLS00015');
    setRemarks(bd.remarks || '');
    setClosedDate(bd.bdClosedDate || '');
    setEditStatus(bd.status);
    setDemobDays(bd.demobBDDays || 0);
    setBrNumber(bd.brNumber || '');
    setModalMode('EDIT');
  };

  const handleFleetCodeLookup = (code: string) => {
    setFleetCode(code);
    const match = data.masterList.find(
      (m) => m.unitNumber.toUpperCase() === code.trim().toUpperCase()
    );
    if (match) {
      setMakeModel(match.description);
      if (match.branchPlant) setBranchPlant(match.branchPlant);
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fleetCode.trim() || !repairDescription.trim() || !dateBD) return;
    const normalDays = calculateDaysInclusive(dateBD, toISODate(new Date())) || 1;
    onAddBreakdown({
      fleetCode: fleetCode.trim().toUpperCase(),
      makeModel: makeModel.trim().toUpperCase() || 'FLEET UNIT',
      repairType,
      repairDescription: repairDescription.trim().toUpperCase(),
      dateBD,
      dateIn,
      repairLocation: repairLocation.trim().toUpperCase(),
      byVendorWs: byVendorWs.trim().toUpperCase(),
      branchPlant: branchPlant.trim().toUpperCase() || 'PLS00015',
      status: 'UP',
      remarks: remarks.trim().toUpperCase() || 'UNDER PROGRESS',
      bdClosedDate: '',
      normalBreakdownDays: normalDays,
      demobBDDays: demobDays,
      totalBreakdownDays: normalDays,
      brNumber: brNumber.trim().toUpperCase(),
    });
    setModalMode(null);
  };

  const handleEditSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBd || !fleetCode.trim() || !repairDescription.trim() || !dateBD) {
      return;
    }
    const isClosed = editStatus === 'WC';
    const effectiveClosed = isClosed
      ? closedDate || selectedBd.bdClosedDate || todayISO
      : '';
    const refEnd = isClosed ? effectiveClosed : todayISO;
    const normalDays =
      calculateDaysInclusive(dateBD, refEnd) ||
      computeBreakdownDays(dateBD, effectiveClosed, selectedBd.normalBreakdownDays, todayISO);
    onUpdateBreakdown(selectedBd.id, {
      fleetCode: fleetCode.trim().toUpperCase(),
      makeModel: makeModel.trim().toUpperCase() || 'FLEET UNIT',
      repairType,
      repairDescription: repairDescription.trim().toUpperCase(),
      dateBD,
      dateIn,
      repairLocation: repairLocation.trim().toUpperCase(),
      byVendorWs: byVendorWs.trim().toUpperCase(),
      branchPlant: branchPlant.trim().toUpperCase() || 'PLS00015',
      status: isClosed ? 'WC' : 'UP',
      remarks:
        remarks.trim().toUpperCase() ||
        (isClosed ? 'WORK COMPLETED' : 'UNDER PROGRESS'),
      bdClosedDate: effectiveClosed,
      normalBreakdownDays: normalDays,
      demobBDDays: demobDays,
      totalBreakdownDays: normalDays,
      brNumber: brNumber.trim().toUpperCase(),
    });
    setModalMode(null);
  };

  const monthLabel =
    monthFilter === 'ALL' ? 'All Months' : MONTH_NAMES[Number(monthFilter)];

  const filteredUpCount = useMemo(
    () => filteredBreakdowns.filter((b) => b.status === 'UP').length,
    [filteredBreakdowns]
  );
  const filteredWcCount = filteredBreakdowns.length - filteredUpCount;

  const handleExportPdf = () => {
    exportBreakdownPdf(
      filteredBreakdowns.map((bd, idx) => ({
        srNo: autoSrMap.get(bd.id) ?? idx + 1,
        fleetCode: bd.fleetCode,
        makeModel: bd.makeModel,
        repairType: bd.repairType,
        repairDescription: bd.repairDescription,
        dateBD: bd.dateBD,
        dateIn: bd.dateIn,
        repairLocation: bd.repairLocation,
        byVendorWs: bd.byVendorWs || '',
        status: bd.status,
        bdClosedDate: bd.bdClosedDate,
        days: daysById.get(bd.id) ?? 0,
        brNumber: bd.brNumber,
      })),
      {
        branchFilter: filters.branch,
        monthLabel,
        statusFilter,
        locationFilter,
        searchQuery: filters.searchQuery,
        activeHeaderFilterCount,
        upCount: filteredUpCount,
        wcCount: filteredWcCount,
      }
    );
  };

  const handleExportExcel = () => {
    exportBreakdownWorkbook(
      filteredBreakdowns.map((bd, idx) => ({
        record: bd,
        srNo: autoSrMap.get(bd.id) ?? idx + 1,
        liveDays: daysById.get(bd.id) ?? 0,
      })),
      {
        monthLabel,
        statusFilter,
      }
    );
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 no-print">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-semibold text-[#DC2626] uppercase tracking-wide">
            Active Breakdowns (UP)
          </div>
          <div className="mt-2 text-3xl font-bold text-[#DC2626] font-mono-tabular">
            {kpis.activeUP}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Units currently under progress in workshops
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs font-semibold text-[#16A34A] uppercase tracking-wide">
            Work Completed (WC)
          </div>
          <div className="mt-2 text-3xl font-bold text-[#16A34A] font-mono-tabular">
            {kpis.completedWC}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Closed breakdown tickets
          </div>
        </div>

        <div className="bg-white border border-slate-200/90 rounded-lg p-4 shadow-[0_1px_2px_rgba(11,62,94,0.06)]">
          <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
            Average Breakdown Days
          </div>
          <div className="mt-2 text-3xl font-bold text-[#9A6B00] font-mono-tabular">
            {kpis.avgDays}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Mean downtime across {branchScopedBreakdowns.length} logged repairs
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-4 shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-base font-bold text-[#16A34A]">
            STS P&amp;E Daily Breakdown Tracker (BD)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Showing {filteredBreakdowns.length} of {branchScopedBreakdowns.length} breakdown tickets ·{' '}
            {monthLabel} · Track MIN, MJR, and Accident repairs across GHALA and SOHAR workshops
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {(activeHeaderFilterCount > 0 || sortState !== null) && (
            <button
              type="button"
              onClick={() => {
                setColumnFilters({});
                setSortState(null);
                setOpenHeaderCol(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#EFF6FF] hover:bg-blue-100 text-[#0284C7] border border-blue-200 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Clear Header Filters
                {activeHeaderFilterCount > 0 ? ` (${activeHeaderFilterCount})` : ''}
              </span>
            </button>
          )}

          <select
            aria-label="Filter Breakdown Month"
            value={monthFilter}
            onChange={(e) => setMonthFilter(e.target.value)}
            className="h-9 px-2.5 text-xs font-semibold bg-[#FFFBEB] border border-[#D9A300] rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
          >
            <option value="ALL">All Months</option>
            {MONTH_NAMES.map((name, idx) => (
              <option key={name} value={String(idx)}>
                {name}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter Breakdown Status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | BreakdownStatus)
            }
            className="h-9 px-2.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
          >
            <option value="UP">UP (Under Progress)</option>
            <option value="WC">WC (Work Completed)</option>
            <option value="ALL">All Statuses</option>
          </select>

          <select
            aria-label="Filter Repair Location"
            value={locationFilter}
            onChange={(e) => setLocationFilter(e.target.value)}
            className="h-9 px-2.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
          >
            <option value="ALL">All Workshops</option>
            {uniqueLocations.map((loc) => (
              <option key={loc} value={loc}>
                {loc}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredBreakdowns.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#0099D4] text-[#0284C7] hover:bg-[#F0F9FF] rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Export (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={filteredBreakdowns.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FileDown className="w-3.5 h-3.5 text-slate-800" aria-hidden="true" />
            <span>Print PDF</span>
          </button>

          {isUnlocked && (
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 border-b-2 border-[#B38600] rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Log Breakdown</span>
            </button>
          )}
        </div>
      </div>

      {/* Print-only corporate report header */}
      <div className="hidden print:block pb-3 mb-3 border-b-2 border-[#FFC000]">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-base font-bold text-slate-900">
            FLEET REGISTER — STS P&amp;E Daily Breakdown Tracker (BD)
          </h1>
          <span className="text-xs font-mono-tabular text-slate-600">
            {filteredBreakdowns.length} records · {filteredUpCount} UP ·{' '}
            {filteredWcCount} WC
          </span>
        </div>
        <p className="text-xs text-slate-600 mt-1">
          Branch: {filters.branch} · Month: {monthLabel} · Status: {statusFilter} · Workshop:{' '}
          {locationFilter}
          {activeHeaderFilterCount > 0
            ? ` · Header Filters: ${activeHeaderFilterCount} active`
            : ''}
          {filters.searchQuery.trim()
            ? ` · Search: "${filters.searchQuery.trim()}"`
            : ''}
        </p>
      </div>

      {/* Breakdown Table - Full Screen Single View */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print:border-none print:rounded-none">
        <div className="overflow-x-auto lg:overflow-x-visible fleet-scroll min-h-[360px] max-h-[calc(100vh-260px)] overflow-y-auto print:min-h-0 print:max-h-none print:overflow-visible">
          <table className="w-full min-w-[1100px] print:min-w-0 lg:table-fixed text-[11px] border-collapse">
            <colgroup>
              {BD_COLUMNS.map((col) => (
                <col key={col.key} className={col.colW} />
              ))}
              {isUnlocked && <col className="w-[6.0%] no-print" />}
            </colgroup>
            <thead className="sticky top-0 z-20 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200]">
              <tr>
                {BD_COLUMNS.map((col, colIdx) => {
                  const isFiltered = columnFilters[col.key] !== undefined;
                  const isSorted = sortState?.colKey === col.key;
                  const isOpen = openHeaderCol === col.key;
                  const anchorRight = colIdx >= BD_COLUMNS.length - 4;

                  const filteredOptions = isOpen
                    ? openColumnOptions.filter((v) =>
                        headerValueSearch.trim()
                          ? v
                              .toLowerCase()
                              .includes(headerValueSearch.trim().toLowerCase())
                          : true
                      )
                    : [];
                  const currentSelection =
                    columnFilters[col.key] ?? openColumnOptions;

                  return (
                    <th
                      key={col.key}
                      className={`relative py-2 px-1.5 font-semibold whitespace-nowrap select-none ${
                        colIdx > 0 ? 'border-l border-slate-900/15' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`truncate ${
                            col.align === 'center'
                              ? 'mx-auto pl-1'
                              : col.align === 'right'
                                ? 'ml-auto'
                                : ''
                          }`}
                          title={col.label}
                        >
                          {col.label}
                        </span>
                        <button
                          type="button"
                          aria-label={`Filter or sort ${col.label}`}
                          aria-expanded={isOpen}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isOpen) {
                              setOpenHeaderCol(null);
                            } else {
                              setHeaderValueSearch('');
                              setOpenHeaderCol(col.key);
                            }
                          }}
                          className={`w-4 h-4 rounded-xs shrink-0 inline-flex items-center justify-center border transition-colors cursor-pointer no-print ${
                            isFiltered || isSorted
                              ? 'bg-slate-900 text-[#FFC000] border-slate-900'
                              : 'bg-white/75 hover:bg-white text-slate-800 border-slate-900/20'
                          }`}
                        >
                          {isFiltered ? (
                            <Filter className="w-2.5 h-2.5" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="w-3 h-3" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      {isOpen && (
                        <div
                          ref={headerPopoverRef}
                          onClick={(e) => e.stopPropagation()}
                          className={`absolute ${
                            anchorRight ? 'right-0' : 'left-0'
                          } top-full mt-1 z-50 w-64 bg-white border border-slate-300 rounded-lg shadow-xl p-2.5 text-left text-slate-800 font-normal`}
                        >
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                            <span className="text-[11px] font-bold text-slate-900 truncate">
                              {col.label}
                            </span>
                            <button
                              type="button"
                              onClick={() => setOpenHeaderCol(null)}
                              className="text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Sort Actions */}
                          <div className="grid grid-cols-2 gap-1.5 py-2 border-b border-slate-200">
                            <button
                              type="button"
                              onClick={() =>
                                setSortState({ colKey: col.key, dir: 'asc' })
                              }
                              className={`inline-flex items-center justify-center gap-1 py-1 px-2 text-[11px] font-semibold rounded border cursor-pointer ${
                                sortState?.colKey === col.key &&
                                sortState.dir === 'asc'
                                  ? 'bg-[#FFC000] border-[#B38600] text-slate-950'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <ArrowDownAZ className="w-3.5 h-3.5" />
                              <span>Sort A-Z</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setSortState({ colKey: col.key, dir: 'desc' })
                              }
                              className={`inline-flex items-center justify-center gap-1 py-1 px-2 text-[11px] font-semibold rounded border cursor-pointer ${
                                sortState?.colKey === col.key &&
                                sortState.dir === 'desc'
                                  ? 'bg-[#FFC000] border-[#B38600] text-slate-950'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <ArrowUpZA className="w-3.5 h-3.5" />
                              <span>Sort Z-A</span>
                            </button>
                          </div>

                          {/* Search + Distinct Value Checkboxes */}
                          <div className="pt-2 space-y-1.5">
                            <div className="relative">
                              <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={headerValueSearch}
                                onChange={(e) =>
                                  setHeaderValueSearch(e.target.value)
                                }
                                placeholder="Search values..."
                                className="w-full h-7 pl-6 pr-2 text-[11px] bg-slate-50 border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-[#0096D1]"
                              />
                            </div>

                            <div className="flex items-center justify-between text-[10px] font-semibold text-[#0284C7]">
                              <button
                                type="button"
                                onClick={() => clearColumnFilter(col.key)}
                                className="hover:underline cursor-pointer"
                              >
                                Select All ({openColumnOptions.length})
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setColumnFilters((prev) => ({
                                    ...prev,
                                    [col.key]: [],
                                  }))
                                }
                                className="text-slate-500 hover:text-slate-800 hover:underline cursor-pointer"
                              >
                                Clear Checks
                              </button>
                            </div>

                            <div className="max-h-40 overflow-y-auto border border-slate-200 rounded bg-slate-50/50 divide-y divide-slate-100">
                              {filteredOptions.length === 0 ? (
                                <div className="py-3 text-center text-[11px] text-slate-400">
                                  No matching values
                                </div>
                              ) : (
                                filteredOptions.map((val) => {
                                  const checked =
                                    currentSelection.includes(val);
                                  return (
                                    <label
                                      key={val}
                                      className="flex items-center gap-2 px-2 py-1 text-[11px] hover:bg-slate-100 cursor-pointer"
                                    >
                                      <input
                                        type="checkbox"
                                        checked={checked}
                                        onChange={() =>
                                          toggleHeaderValue(
                                            col.key,
                                            val,
                                            openColumnOptions
                                          )
                                        }
                                        className="rounded border-slate-300 text-[#0284C7] focus:ring-0"
                                      />
                                      <span className="truncate font-mono-tabular">
                                        {val}
                                      </span>
                                    </label>
                                  );
                                })
                              )}
                            </div>
                          </div>

                          <div className="mt-2 pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                clearColumnFilter(col.key);
                                setOpenHeaderCol(null);
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              Reset
                            </button>
                            <button
                              type="button"
                              onClick={() => setOpenHeaderCol(null)}
                              className="px-3 py-1 text-[11px] font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 rounded cursor-pointer"
                            >
                              Done
                            </button>
                          </div>
                        </div>
                      )}
                    </th>
                  );
                })}
                {isUnlocked && (
                  <th className="py-2 px-1.5 text-center border-l border-slate-900/15 whitespace-nowrap no-print">
                    ACTION
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredBreakdowns.length === 0 ? (
                <tr>
                  <td
                    colSpan={isUnlocked ? 14 : 13}
                    className="py-12 text-center text-sm text-slate-500"
                  >
                    No breakdown tickets match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredBreakdowns.map((bd, idx) => {
                  const isUP = bd.status === 'UP';
                  const liveDays = daysById.get(bd.id) ?? 0;
                  return (
                    <tr
                      key={bd.id}
                      className={
                        !isUP
                          ? 'bg-[#EFFFF6] hover:bg-[#E3FAEE]'
                          : 'hover:bg-slate-50'
                      }
                    >
                      <td className="py-1.5 px-1.5 text-center font-mono-tabular text-slate-500">
                        {autoSrMap.get(bd.id) ?? idx + 1}
                      </td>
                      <td className="py-1.5 px-1.5 font-mono-tabular font-semibold text-slate-900 truncate">
                        {bd.fleetCode}
                      </td>
                      <td
                        className="py-1.5 px-1.5 text-slate-800 truncate"
                        title={bd.makeModel}
                      >
                        {bd.makeModel}
                      </td>
                      <td className="py-1.5 px-1.5 font-medium text-slate-700 truncate">
                        {bd.repairType}
                      </td>
                      <td
                        className="py-1.5 px-1.5 text-slate-800 truncate"
                        title={bd.repairDescription}
                      >
                        {bd.repairDescription}
                      </td>
                      <td
                        className="py-1.5 px-1.5 font-mono-tabular whitespace-nowrap text-slate-700"
                        title={formatDisplayDate(bd.dateBD)}
                      >
                        {formatCompactDate(bd.dateBD)}
                      </td>
                      <td
                        className="py-1.5 px-1.5 font-mono-tabular whitespace-nowrap text-slate-600"
                        title={bd.dateIn ? formatDisplayDate(bd.dateIn) : '—'}
                      >
                        {bd.dateIn ? formatCompactDate(bd.dateIn) : '—'}
                      </td>
                      <td className="py-1.5 px-1.5 font-medium text-slate-700 truncate">
                        {bd.repairLocation}
                      </td>
                      <td
                        className="py-1.5 px-1.5 font-medium text-slate-700 truncate"
                        title={bd.byVendorWs || '—'}
                      >
                        {bd.byVendorWs || '—'}
                      </td>
                      <td className="py-1.5 px-1">
                        {isUP ? (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-[#FEF2F2] text-[#DC2626] border border-red-200">
                            <Wrench className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                            UP
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-[#F0FDF4] text-[#16A34A] border border-emerald-200">
                            <CheckCircle2 className="w-2.5 h-2.5 shrink-0" aria-hidden="true" />
                            WC
                          </span>
                        )}
                      </td>
                      <td
                        className="py-1.5 px-1.5 font-mono-tabular whitespace-nowrap text-slate-700"
                        title={bd.bdClosedDate ? formatDisplayDate(bd.bdClosedDate) : '—'}
                      >
                        {bd.bdClosedDate ? formatCompactDate(bd.bdClosedDate) : '—'}
                      </td>
                      <td className="py-1.5 px-1.5 text-right font-mono-tabular font-bold text-slate-900">
                        {liveDays}
                      </td>
                      <td
                        className="py-1.5 px-1.5 font-mono-tabular text-slate-600 truncate"
                        title={bd.brNumber || '—'}
                      >
                        {bd.brNumber || '—'}
                      </td>
                      {isUnlocked && (
                        <td className="py-1.5 px-1.5 border-l border-slate-100 whitespace-nowrap no-print">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(bd)}
                              title={`Edit ${bd.fleetCode}`}
                              aria-label={`Edit breakdown ${bd.fleetCode}`}
                              className="p-1 text-[#0284C7] hover:text-[#0369A1] hover:bg-sky-50 rounded transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(bd)}
                              title={`Delete ${bd.fleetCode}`}
                              aria-label={`Delete breakdown ${bd.fleetCode}`}
                              className="p-1 text-[#DC2626] hover:text-[#B91C1C] hover:bg-red-50 rounded transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Breakdown Modal */}
      {modalMode === 'ADD' && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg overflow-hidden">
            <div className="px-5 py-3.5 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200] flex items-center justify-between">
              <h2 className="text-sm font-bold">Log New Daily Breakdown</h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="text-slate-800 hover:text-slate-950 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddSubmit} className="p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fleet Code
                  </label>
                  <input
                    type="text"
                    required
                    value={fleetCode}
                    onChange={(e) => handleFleetCodeLookup(e.target.value)}
                    placeholder="e.g. VR-187"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Repair Type
                  </label>
                  <select
                    value={repairType}
                    onChange={(e) => setRepairType(e.target.value as RepairType)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md"
                  >
                    <option value="MIN">MIN</option>
                    <option value="MJR">MJR</option>
                    <option value="Accident">Accident</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Make / Model
                  </label>
                  <input
                    type="text"
                    required
                    value={makeModel}
                    onChange={(e) => setMakeModel(e.target.value)}
                    placeholder="Auto-fills if Fleet Code is in Master List"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Repair Description
                  </label>
                  <input
                    type="text"
                    required
                    value={repairDescription}
                    onChange={(e) => setRepairDescription(e.target.value)}
                    placeholder="e.g. HYDRAULIC PUMP LEAKAGE"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Date B/D
                  </label>
                  <input
                    type="date"
                    required
                    value={dateBD}
                    onChange={(e) => setDateBD(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Date In (Workshop)
                  </label>
                  <input
                    type="date"
                    value={dateIn}
                    onChange={(e) => setDateIn(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Repair Location
                  </label>
                  <select
                    value={repairLocation}
                    onChange={(e) => setRepairLocation(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md"
                  >
                    <option value="SOHAR">SOHAR</option>
                    <option value="GHALA">GHALA</option>
                    <option value="SALALAH">SALALAH</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    By Vendor WS
                  </label>
                  <input
                    type="text"
                    value={byVendorWs}
                    onChange={(e) => setByVendorWs(e.target.value)}
                    placeholder="e.g. Vendor workshop name"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    BR Number
                  </label>
                  <input
                    type="text"
                    value={brNumber}
                    onChange={(e) => setBrNumber(e.target.value)}
                    placeholder="e.g. BR-2612-001"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 border-b-2 border-[#B38600] rounded-md transition-colors cursor-pointer"
                >
                  Log Breakdown (UP)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Breakdown Modal */}
      {modalMode === 'EDIT' && selectedBd && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-lg overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-3.5 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <h2 className="text-sm font-bold truncate">
                  Edit Breakdown – {selectedBd.fleetCode}
                </h2>
                <span
                  className={`inline-flex items-center px-1.5 py-0.5 text-[10px] font-bold rounded-full border shrink-0 ${
                    editStatus === 'UP'
                      ? 'bg-[#FEF2F2] text-[#DC2626] border-red-200'
                      : 'bg-[#F0FDF4] text-[#16A34A] border-emerald-200'
                  }`}
                >
                  {editStatus}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                aria-label="Close edit dialog"
                className="text-slate-800 hover:text-slate-950 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleEditSubmit} className="p-5 space-y-3 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fleet Code
                  </label>
                  <input
                    type="text"
                    required
                    value={fleetCode}
                    onChange={(e) => handleFleetCodeLookup(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Repair Type
                  </label>
                  <select
                    value={repairType}
                    onChange={(e) => setRepairType(e.target.value as RepairType)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="MIN">MIN</option>
                    <option value="MJR">MJR</option>
                    <option value="Accident">Accident</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Make / Model
                  </label>
                  <input
                    type="text"
                    required
                    value={makeModel}
                    onChange={(e) => setMakeModel(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Repair Description
                  </label>
                  <input
                    type="text"
                    required
                    value={repairDescription}
                    onChange={(e) => setRepairDescription(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Date B/D
                  </label>
                  <input
                    type="date"
                    required
                    value={dateBD}
                    onChange={(e) => setDateBD(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Date In (Workshop)
                  </label>
                  <input
                    type="date"
                    value={dateIn}
                    onChange={(e) => setDateIn(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Repair Location
                  </label>
                  <input
                    type="text"
                    list="bd-edit-locations"
                    value={repairLocation}
                    onChange={(e) => setRepairLocation(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                  <datalist id="bd-edit-locations">
                    {uniqueLocations.map((loc) => (
                      <option key={loc} value={loc} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    By Vendor WS
                  </label>
                  <input
                    type="text"
                    value={byVendorWs}
                    onChange={(e) => setByVendorWs(e.target.value)}
                    placeholder="Vendor workshop name"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Branch
                  </label>
                  <input
                    type="text"
                    value={branchPlant}
                    onChange={(e) => setBranchPlant(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Status
                  </label>
                  <select
                    value={editStatus}
                    onChange={(e) => {
                      const next = e.target.value as BreakdownStatus;
                      setEditStatus(next);
                      if (next === 'WC') {
                        setRemarks('WORK COMPLETED');
                        if (!closedDate) {
                          setClosedDate(toISODate(new Date()));
                        }
                      } else {
                        setRemarks('UNDER PROGRESS');
                        setClosedDate('');
                      }
                    }}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="UP">UP (Under Progress)</option>
                    <option value="WC">WC (Work Completed)</option>
                  </select>
                </div>
                {editStatus === 'WC' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 mb-1">
                      B/D Closed Date
                    </label>
                    <input
                      type="date"
                      required
                      value={closedDate}
                      onChange={(e) => setClosedDate(e.target.value)}
                      className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md font-mono-tabular"
                    />
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Demob B/D Days
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={demobDays}
                    onChange={(e) => setDemobDays(Number(e.target.value) || 0)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div className={editStatus === 'WC' ? 'sm:col-span-2' : ''}>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    BR Number
                  </label>
                  <input
                    type="text"
                    value={brNumber}
                    onChange={(e) => setBrNumber(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Remarks
                  </label>
                  <input
                    type="text"
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-[#0284C7] hover:bg-[#0369A1] text-white rounded-md transition-colors cursor-pointer"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Breakdown Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-sm overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 bg-[#DC2626] text-white flex items-center justify-between">
              <h2 className="text-sm font-bold">Delete Breakdown Record</h2>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Close delete confirmation"
                className="text-white/80 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <p className="text-xs text-slate-700 leading-relaxed">
                Are you sure you want to permanently delete this breakdown entry?
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs space-y-1">
                <div className="font-mono-tabular font-bold text-slate-900">
                  {deleteTarget.fleetCode}
                  <span className="ml-2 font-sans font-semibold text-slate-500">
                    ({deleteTarget.status})
                  </span>
                </div>
                <div className="text-slate-700 truncate">{deleteTarget.makeModel}</div>
                <div className="text-slate-500 truncate">
                  {deleteTarget.repairDescription}
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteBreakdowns([deleteTarget.id]);
                    setDeleteTarget(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold bg-[#DC2626] hover:bg-[#B91C1C] text-white rounded-md transition-colors cursor-pointer"
                >
                  Delete
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
