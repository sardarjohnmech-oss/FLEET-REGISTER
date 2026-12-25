import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUpZA,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  FileDown,
  Filter,
  Pencil,
  Plus,
  Printer,
  RotateCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  FleetWorkbookData,
  GlobalFilters,
  PMServiceRecord,
  PMStatus,
} from '../types/fleet';
import {
  addMonthsISODate,
  formatDisplayDate,
  MONTH_NAMES,
  parseFleetDate,
  toISODate,
} from '../utils/dateUtils';
import {
  normalizeEquipmentStatus,
  sanitizeBranchValue,
} from '../utils/fleetEngine';
import { exportPMServicePdf } from '../utils/pdfExport';

interface PMServiceViewProps {
  data: FleetWorkbookData;
  filters: GlobalFilters;
  isUnlocked: boolean;
  onUpdatePMService: (pmId: string, patch: Partial<PMServiceRecord>) => void;
  onAddPMService: (pm: Omit<PMServiceRecord, 'id' | 'slNo'>) => void;
  onDeletePMServices: (pmIds: string[]) => void;
  onImportPMServices: (files: File[]) => void;
}

interface PMTypeOption {
  value: string;
  label: string;
  colorClass: string;
  optionBgClass: string;
}

const PM_TYPE_OPTIONS: PMTypeOption[] = [
  {
    value: 'STA REQUIRED',
    label: 'STA REQUIRED',
    colorClass: 'bg-white border-slate-200 text-slate-800',
    optionBgClass: 'bg-white hover:bg-slate-100 text-slate-800',
  },
  {
    value: 'STB REQUIRED',
    label: 'STB REQUIRED',
    colorClass: 'bg-white border-slate-200 text-slate-800',
    optionBgClass: 'bg-white hover:bg-slate-100 text-slate-800',
  },
  {
    value: 'STC REQUIRED',
    label: 'STC REQUIRED',
    colorClass: 'bg-white border-slate-200 text-slate-800',
    optionBgClass: 'bg-white hover:bg-slate-100 text-slate-800',
  },
  {
    value: 'STD REQUIRED',
    label: 'STD REQUIRED',
    colorClass: 'bg-white border-slate-200 text-slate-800',
    optionBgClass: 'bg-white hover:bg-slate-100 text-slate-800',
  },
  {
    value: 'STA REQUIRED_4TH',
    label: 'STA REQUIRED',
    colorClass: 'bg-[#F5E6A3] border-[#D4B85A] text-slate-900 font-semibold',
    optionBgClass: 'bg-[#F5E6A3] hover:bg-[#EEDC85] text-slate-900 font-semibold',
  },
  {
    value: 'STB+ REQUIRED',
    label: 'STB+ REQUIRED',
    colorClass: 'bg-[#FDE2E2] border-red-200 text-[#991B1B] font-semibold',
    optionBgClass: 'bg-[#FDE2E2] hover:bg-[#FACACA] text-[#991B1B] font-semibold',
  },
];

function resolvePMTypeMeta(value: string): PMTypeOption {
  const upper = (value || '').trim().toUpperCase();
  const exact = PM_TYPE_OPTIONS.find((opt) => opt.value === value || opt.value === upper);
  if (exact) return exact;
  return {
    value: value || 'STA REQUIRED',
    label: value || 'STA REQUIRED',
    colorClass: 'bg-white border-slate-200 text-slate-800',
    optionBgClass: 'bg-white hover:bg-slate-100 text-slate-800',
  };
}

interface PMTypeDropdownProps {
  value: string;
  onChange: (nextVal: string) => void;
  ariaLabel: string;
  size?: 'compact' | 'modal';
}

const PMTypeDropdown: React.FC<PMTypeDropdownProps> = ({
  value,
  onChange,
  ariaLabel,
  size = 'compact',
}) => {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    width: number;
  }>({ top: 0, left: 0, width: 150 });
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const selectedMeta = resolvePMTypeMeta(value);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        btnRef.current?.contains(target) ||
        menuRef.current?.contains(target)
      ) {
        return;
      }
      setOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleScroll = (e: Event) => {
      if (menuRef.current?.contains(e.target as Node)) return;
      setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [open]);

  const handleToggle = () => {
    if (!open && btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const estimatedMenuH = 196;
      const openAbove =
        window.innerHeight - rect.bottom < estimatedMenuH &&
        rect.top > estimatedMenuH;
      setCoords({
        top: openAbove ? rect.top - estimatedMenuH - 4 : rect.bottom + 4,
        left: rect.left,
        width: Math.max(rect.width, 152),
      });
    }
    setOpen((prev) => !prev);
  };

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={ariaLabel}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={handleToggle}
        className={`w-full min-w-0 flex items-center justify-between gap-1 border rounded focus:outline-none focus:border-[#0096D1] transition-colors cursor-pointer ${
          size === 'modal'
            ? 'h-9 px-2.5 text-sm'
            : 'h-7 px-1.5 text-[11px]'
        } ${selectedMeta.colorClass}`}
      >
        <span className="truncate">{selectedMeta.label}</span>
        <ChevronDown className="w-3 h-3 shrink-0 opacity-70 no-print" aria-hidden="true" />
      </button>

      {open && (
        <div
          ref={menuRef}
          role="listbox"
          aria-label={ariaLabel}
          style={{
            position: 'fixed',
            top: `${coords.top}px`,
            left: `${coords.left}px`,
            width: `${coords.width}px`,
          }}
          className="z-[100] bg-white border border-slate-300 rounded-md shadow-xl p-1 space-y-0.5"
        >
          {PM_TYPE_OPTIONS.map((opt) => {
            const isSelected = selectedMeta.value === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onChange(opt.value);
                  setOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-1.5 px-2 py-1.5 text-left rounded text-[11px] transition-colors cursor-pointer ${opt.optionBgClass} ${
                  isSelected ? 'ring-1 ring-slate-900/35' : ''
                }`}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected && (
                  <Check className="w-3 h-3 shrink-0 opacity-80" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      )}
    </>
  );
};

type PMColKey =
  | 'slNo'
  | 'branch'
  | 'unitNumber'
  | 'description'
  | 'equipmentStatus'
  | 'avLocation'
  | 'secondConfirmedBy'
  | 'lastPmDate'
  | 'nextPmDate'
  | 'nextPmType'
  | 'status'
  | 'remark';

interface PMColumnDef {
  key: PMColKey;
  label: string;
  colW: string;
  align: 'center' | 'left';
}

const PM_COLUMNS: PMColumnDef[] = [
  { key: 'slNo', label: 'Sl.', colW: 'w-[3.8%]', align: 'center' },
  { key: 'branch', label: 'BRANCH', colW: 'w-[6.2%]', align: 'center' },
  { key: 'unitNumber', label: 'Fleet No', colW: 'w-[6.8%]', align: 'left' },
  { key: 'description', label: 'Description', colW: 'w-[12.0%]', align: 'left' },
  { key: 'equipmentStatus', label: 'Status', colW: 'w-[6.8%]', align: 'center' },
  { key: 'avLocation', label: 'AV Loc', colW: 'w-[6.2%]', align: 'left' },
  { key: 'secondConfirmedBy', label: '2nd Conf.', colW: 'w-[6.8%]', align: 'left' },
  { key: 'lastPmDate', label: 'Last PM Date', colW: 'w-[9.4%]', align: 'left' },
  { key: 'nextPmDate', label: 'Next PM Date', colW: 'w-[9.2%]', align: 'left' },
  { key: 'nextPmType', label: 'PM Type', colW: 'w-[10.4%]', align: 'left' },
  { key: 'status', label: 'PM Status', colW: 'w-[8.8%]', align: 'left' },
  { key: 'remark', label: 'Remark', colW: 'w-[7.6%]', align: 'left' },
];

function getPMColumnDisplayValue(
  pm: PMServiceRecord,
  key: PMColKey,
  autoSl?: number,
  resolvedBranch?: string
): string {
  switch (key) {
    case 'slNo':
      return String(autoSl ?? pm.slNo);
    case 'branch':
      return resolvedBranch || pm.branch || '—';
    case 'unitNumber':
      return pm.unitNumber || '—';
    case 'description':
      return pm.description || '—';
    case 'equipmentStatus':
      return normalizeEquipmentStatus(pm.equipmentStatus);
    case 'avLocation':
      return pm.avLocation || '—';
    case 'secondConfirmedBy':
      return pm.secondConfirmedBy || '—';
    case 'lastPmDate':
      return pm.lastPmDate ? formatDisplayDate(pm.lastPmDate) : '—';
    case 'nextPmDate':
      return pm.nextPmDate ? formatDisplayDate(pm.nextPmDate) : '—';
    case 'nextPmType':
      return pm.nextPmType === 'STA REQUIRED_4TH'
        ? 'STA REQUIRED (Yellow)'
        : pm.nextPmType || '—';
    case 'status':
      return pm.status || 'PENDING';
    case 'remark':
      return pm.remark || '—';
  }
}

function getPMColumnSortValue(
  pm: PMServiceRecord,
  key: PMColKey,
  autoSl?: number,
  resolvedBranch?: string
): string | number {
  switch (key) {
    case 'slNo':
      return autoSl ?? pm.slNo;
    case 'lastPmDate':
      return pm.lastPmDate || '9999-99-99';
    case 'nextPmDate':
      return pm.nextPmDate || '9999-99-99';
    default:
      return getPMColumnDisplayValue(pm, key, autoSl, resolvedBranch).toLowerCase();
  }
}

export const PMServiceView: React.FC<PMServiceViewProps> = ({
  data,
  filters,
  isUnlocked,
  onUpdatePMService,
  onAddPMService,
  onDeletePMServices,
  onImportPMServices,
}) => {
  const [pmFilterStatus, setPmFilterStatus] = useState<'ALL' | PMStatus>('ALL');
  const [pmDateMode, setPmDateMode] = useState<
    'ALL' | 'UNSCHEDULED' | 'MONTH_ONLY' | 'MONTH_YEAR'
  >('ALL');
  const [showAddPM, setShowAddPM] = useState(false);
  const [editingPm, setEditingPm] = useState<PMServiceRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PMServiceRecord | null>(null);
  const pmImportInputRef = useRef<HTMLInputElement>(null);

  const prevMonthYearRef = useRef({
    month: filters.month,
    year: filters.year,
  });
  useEffect(() => {
    const prev = prevMonthYearRef.current;
    if (prev.month !== filters.month || prev.year !== filters.year) {
      if (prev.year !== filters.year && prev.month === filters.month) {
        setPmDateMode('MONTH_YEAR');
      } else {
        setPmDateMode((curr) =>
          curr === 'ALL' || curr === 'UNSCHEDULED' ? 'MONTH_ONLY' : curr
        );
      }
      prevMonthYearRef.current = { month: filters.month, year: filters.year };
    }
  }, [filters.month, filters.year]);

  // Excel-style column header filtering & sorting state
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({});
  const [sortState, setSortState] = useState<{
    colKey: PMColKey;
    dir: 'asc' | 'desc';
  } | null>(null);
  const [openHeaderCol, setOpenHeaderCol] = useState<PMColKey | null>(null);
  const [headerValueSearch, setHeaderValueSearch] = useState('');
  const headerPopoverRef = useRef<HTMLDivElement | null>(null);

  // Add PM Form
  const [pBranch, setPBranch] = useState('PLS00015');
  const [pUnitNo, setPUnitNo] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pEqStatus, setPEqStatus] = useState('AV');
  const [pAvLoc, setPAvLoc] = useState('SOHAR');
  const [pConf2, setPConf2] = useState('RENGA RAJ');
  const [pLastDate, setPLastDate] = useState(() => toISODate(new Date()));
  const [pNextDate, setPNextDate] = useState(() =>
    addMonthsISODate(toISODate(new Date()), 4)
  );
  const [pType, setPType] = useState('STA REQUIRED');

  // Edit PM Form
  const [eBranch, setEBranch] = useState('PLS00015');
  const [eUnitNo, setEUnitNo] = useState('');
  const [eDesc, setEDesc] = useState('');
  const [eEqStatus, setEEqStatus] = useState('AV');
  const [eAvLoc, setEAvLoc] = useState('');
  const [eConf2, setEConf2] = useState('');
  const [eLastDate, setELastDate] = useState('');
  const [eNextDate, setENextDate] = useState('');
  const [eType, setEType] = useState('STA REQUIRED');
  const [eStatus, setEStatus] = useState<PMStatus>('PENDING');
  const [eRemark, setERemark] = useState('');

  // Lookup branch by unit from Master Fleet & Document Register
  const unitBranchMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const d of data.documents) {
      const key = (d.unitNumber || '').trim().toUpperCase();
      const br = sanitizeBranchValue(d.branch);
      if (key && key !== 'NIL' && br) {
        map.set(key, br);
      }
    }
    for (const m of data.masterList) {
      const key1 = (m.fleetNo || '').trim().toUpperCase();
      const key2 = (m.unitNumber || '').trim().toUpperCase();
      const br = sanitizeBranchValue(m.branchPlant);
      if (!br) continue;
      if (key1 && key1 !== 'NIL') map.set(key1, br);
      if (key2 && key2 !== 'NIL') map.set(key2, br);
    }
    return map;
  }, [data.masterList, data.documents]);

  const resolvePMBranch = (pm: PMServiceRecord): string => {
    const direct = sanitizeBranchValue(pm.branch);
    if (direct) return direct;
    const key = (pm.unitNumber || '').trim().toUpperCase();
    return unitBranchMap.get(key) || '—';
  };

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

  const periodScopedPM = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();
    return data.pmServices.filter((pm) => {
      const br = resolvePMBranch(pm);
      if (
        filters.branch !== 'ALL' &&
        br.toUpperCase() !== filters.branch.toUpperCase()
      ) {
        return false;
      }
      if (pmDateMode === 'UNSCHEDULED') {
        const hasLast = Boolean(parseFleetDate(pm.lastPmDate) || pm.lastPmDate?.trim());
        const hasNext = Boolean(parseFleetDate(pm.nextPmDate) || pm.nextPmDate?.trim());
        if (hasLast || hasNext) return false;
      } else if (pmDateMode !== 'ALL') {
        const nextIso = parseFleetDate(pm.nextPmDate);
        if (!nextIso) return false;
        const [yrStr, moStr] = nextIso.split('-');
        const pmYear = Number(yrStr);
        const pmMonthZero = Number(moStr) - 1;
        if (pmMonthZero !== filters.month) return false;
        if (pmDateMode === 'MONTH_YEAR' && pmYear !== filters.year) {
          return false;
        }
      }
      if (q) {
        const hay = `${br} ${pm.unitNumber} ${pm.description} ${normalizeEquipmentStatus(pm.equipmentStatus)} ${pm.avLocation} ${pm.secondConfirmedBy} ${pm.remark}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    data.pmServices,
    pmDateMode,
    filters.month,
    filters.year,
    filters.searchQuery,
    filters.branch,
    unitBranchMap,
  ]);

  const globalFilteredPM = useMemo(() => {
    if (pmFilterStatus === 'ALL') return periodScopedPM;
    return periodScopedPM.filter((pm) => pm.status === pmFilterStatus);
  }, [periodScopedPM, pmFilterStatus]);

  // Group PENDING above COMPLETED, then compute sequential auto Sl.
  const { baseFilteredPM, autoSlMap } = useMemo(() => {
    const filtered = globalFilteredPM.filter((pm) => {
      const br = resolvePMBranch(pm);
      for (const col of PM_COLUMNS) {
        if (col.key === 'slNo') continue;
        const selectedVals = columnFilters[col.key];
        if (selectedVals !== undefined) {
          const disp = getPMColumnDisplayValue(pm, col.key, undefined, br);
          if (!selectedVals.includes(disp)) {
            return false;
          }
        }
      }
      return true;
    });

    const pendingRows: PMServiceRecord[] = [];
    const completedRows: PMServiceRecord[] = [];
    for (const pm of filtered) {
      if (pm.status === 'COMPLETED') {
        completedRows.push(pm);
      } else {
        pendingRows.push(pm);
      }
    }
    const ordered = [...pendingRows, ...completedRows];

    const map = new Map<string, number>();
    ordered.forEach((pm, idx) => {
      map.set(pm.id, idx + 1);
    });

    return { baseFilteredPM: ordered, autoSlMap: map };
  }, [globalFilteredPM, columnFilters, unitBranchMap]);

  const openColumnOptions = useMemo(() => {
    if (!openHeaderCol) return [];
    const set = new Set<string>();
    if (openHeaderCol === 'slNo') {
      baseFilteredPM.forEach((pm) => {
        set.add(String(autoSlMap.get(pm.id) ?? 1));
      });
    } else {
      for (const pm of globalFilteredPM) {
        set.add(
          getPMColumnDisplayValue(
            pm,
            openHeaderCol,
            undefined,
            resolvePMBranch(pm)
          )
        );
      }
    }
    return Array.from(set).sort((a, b) => {
      if (openHeaderCol === 'slNo') return Number(a) - Number(b);
      if (a === '—' && b !== '—') return 1;
      if (b === '—' && a !== '—') return -1;
      return a.localeCompare(b);
    });
  }, [openHeaderCol, globalFilteredPM, baseFilteredPM, autoSlMap, unitBranchMap]);

  const activeHeaderFilterCount = useMemo(
    () => Object.keys(columnFilters).length,
    [columnFilters]
  );

  const filteredPM = useMemo(() => {
    const slFilter = columnFilters.slNo;
    const list =
      slFilter !== undefined
        ? baseFilteredPM.filter((pm) =>
            slFilter.includes(String(autoSlMap.get(pm.id) ?? 1))
          )
        : baseFilteredPM;

    if (sortState) {
      const dirMult = sortState.dir === 'asc' ? 1 : -1;
      return [...list].sort((a, b) => {
        // Keep PENDING above COMPLETED unless explicitly sorting the PM Status column
        if (sortState.colKey !== 'status') {
          const rankA = a.status === 'COMPLETED' ? 1 : 0;
          const rankB = b.status === 'COMPLETED' ? 1 : 0;
          if (rankA !== rankB) return rankA - rankB;
        }
        const va = getPMColumnSortValue(
          a,
          sortState.colKey,
          autoSlMap.get(a.id),
          resolvePMBranch(a)
        );
        const vb = getPMColumnSortValue(
          b,
          sortState.colKey,
          autoSlMap.get(b.id),
          resolvePMBranch(b)
        );
        if (typeof va === 'number' && typeof vb === 'number') {
          return (va - vb) * dirMult;
        }
        return String(va).localeCompare(String(vb)) * dirMult;
      });
    }

    return list;
  }, [baseFilteredPM, autoSlMap, columnFilters, sortState, unitBranchMap]);

  const toggleHeaderValue = (
    colKey: PMColKey,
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

  const clearColumnFilter = (colKey: PMColKey) => {
    setColumnFilters((prev) => {
      const clone = { ...prev };
      delete clone[colKey];
      return clone;
    });
    if (sortState?.colKey === colKey) {
      setSortState(null);
    }
  };

  const pendingPMCount = useMemo(
    () => periodScopedPM.filter((p) => p.status === 'PENDING').length,
    [periodScopedPM]
  );

  const selectedMonthName = MONTH_NAMES[filters.month] || 'Month';
  const monthFilterLabel =
    pmDateMode === 'ALL'
      ? 'All Units (Filled & Date Not Filled)'
      : pmDateMode === 'UNSCHEDULED'
        ? 'Date Not Filled Only'
        : pmDateMode === 'MONTH_YEAR'
          ? `Next PM: ${selectedMonthName} ${filters.year}`
          : `Next PM: ${selectedMonthName} (All Years)`;

  const filteredPendingCount = useMemo(
    () => filteredPM.filter((p) => p.status !== 'COMPLETED').length,
    [filteredPM]
  );
  const filteredCompletedCount = filteredPM.length - filteredPendingCount;

  const handleExportPdf = () => {
    exportPMServicePdf(
      filteredPM.map((pm, idx) => ({
        slNo: idx + 1,
        branch: resolvePMBranch(pm),
        unitNumber: pm.unitNumber,
        description: pm.description,
        equipmentStatus: normalizeEquipmentStatus(pm.equipmentStatus),
        avLocation: pm.avLocation,
        secondConfirmedBy: pm.secondConfirmedBy,
        lastPmDate: pm.lastPmDate,
        nextPmDate: pm.nextPmDate,
        nextPmType: pm.nextPmType,
        status: pm.status,
        remark: pm.remark,
      })),
      {
        branchFilter: filters.branch,
        monthFilterLabel,
        pmFilterStatus,
        searchQuery: filters.searchQuery,
        activeHeaderFilterCount,
        pendingCount: filteredPendingCount,
        completedCount: filteredCompletedCount,
      }
    );
  };

  const handlePMSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pUnitNo.trim() || !pNextDate) return;
    onAddPMService({
      branch: pBranch.trim().toUpperCase() || 'PLS00015',
      unitNumber: pUnitNo.trim().toUpperCase(),
      description: pDesc.trim().toUpperCase() || 'FLEET UNIT',
      equipmentStatus: pEqStatus || 'AV',
      avLocation: pAvLoc.trim().toUpperCase() || 'SOHAR',
      secondConfirmedBy: pConf2.trim() || 'RENGA RAJ',
      lastPmDate: pLastDate,
      nextPmDate: pNextDate,
      nextPmType: pType,
      status: 'PENDING',
      remark: '',
    });
    const todayIso = toISODate(new Date());
    setPBranch('PLS00015');
    setPUnitNo('');
    setPDesc('');
    setPEqStatus('AV');
    setPLastDate(todayIso);
    setPNextDate(addMonthsISODate(todayIso, 4));
    setShowAddPM(false);
  };

  const openEditPMModal = (pm: PMServiceRecord) => {
    setEditingPm(pm);
    setEBranch(resolvePMBranch(pm) === '—' ? '' : resolvePMBranch(pm));
    setEUnitNo(pm.unitNumber || '');
    setEDesc(pm.description || '');
    setEEqStatus(normalizeEquipmentStatus(pm.equipmentStatus));
    setEAvLoc(pm.avLocation || '');
    setEConf2(pm.secondConfirmedBy || '');
    setELastDate(pm.lastPmDate || '');
    setENextDate(pm.nextPmDate || '');
    setEType(pm.nextPmType || 'STA REQUIRED');
    setEStatus(pm.status || 'PENDING');
    setERemark(pm.remark || '');
  };

  const handleEditPMSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPm || !eUnitNo.trim()) return;
    onUpdatePMService(editingPm.id, {
      branch: eBranch.trim().toUpperCase(),
      unitNumber: eUnitNo.trim().toUpperCase(),
      description: eDesc.trim().toUpperCase(),
      equipmentStatus: eEqStatus || 'AV',
      avLocation: eAvLoc.trim().toUpperCase(),
      secondConfirmedBy: eConf2.trim(),
      lastPmDate: eLastDate,
      nextPmDate: eNextDate,
      nextPmType: eType,
      status: eStatus,
      remark: eRemark,
    });
    setEditingPm(null);
  };

  return (
    <div className="space-y-4">
      {/* Page Header & Filter Controls */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-4 shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-wrap items-center justify-between gap-4 no-print">
        <div>
          <h1 className="text-base font-bold text-[#16A34A]">
            PM Service Schedule ({pendingPMCount} Pending)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Showing {filteredPM.length} of {data.pmServices.length} scheduled units ·{' '}
            <span className="font-semibold text-slate-700">
              {monthFilterLabel}
            </span>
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
            aria-label="Filter Next PM Month"
            value={pmDateMode}
            onChange={(e) =>
              setPmDateMode(
                e.target.value as
                  | 'ALL'
                  | 'UNSCHEDULED'
                  | 'MONTH_ONLY'
                  | 'MONTH_YEAR'
              )
            }
            className="h-9 px-2.5 text-xs font-semibold bg-[#FFFBEB] border border-[#D9A300] rounded-md text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
          >
            <option value="ALL">All Units (Filled & Date Not Filled)</option>
            <option value="UNSCHEDULED">Date Not Filled Only</option>
            <option value="MONTH_ONLY">
              Next PM: {selectedMonthName} (All Years)
            </option>
            <option value="MONTH_YEAR">
              Next PM: {selectedMonthName} {filters.year}
            </option>
          </select>

          <select
            aria-label="Filter PM Status"
            value={pmFilterStatus}
            onChange={(e) => setPmFilterStatus(e.target.value as 'ALL' | PMStatus)}
            className="h-9 px-2.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
          >
            <option value="ALL">All PM Status</option>
            <option value="PENDING">PENDING ({pendingPMCount})</option>
            <option value="COMPLETED">COMPLETED</option>
          </select>

          <button
            type="button"
            onClick={() => window.print()}
            disabled={filteredPM.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#0099D4] text-[#0284C7] rounded-md hover:bg-[#F0F9FF] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            disabled={filteredPM.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] border-b-2 border-[#B38600] text-slate-950 rounded-md transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FileDown className="w-3.5 h-3.5 text-slate-900" aria-hidden="true" />
            <span>Print PDF</span>
          </button>

          {isUnlocked && (
            <>
              <input
                ref={pmImportInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                multiple
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : [];
                  if (files.length > 0) {
                    onImportPMServices(files);
                    e.target.value = '';
                  }
                }}
                className="hidden"
                aria-label="Import PM Service Schedule Excel or CSV files"
              />
              <button
                type="button"
                onClick={() => pmImportInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
                <span>Import PM Schedule (.xlsx/.csv)</span>
              </button>

              <button
                type="button"
                onClick={() => setShowAddPM(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 border-b-2 border-[#B38600] rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add PM Schedule</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Print-only corporate report header */}
      <div className="hidden print:block pb-3 mb-3 border-b-2 border-[#FFC000]">
        <div className="flex items-baseline justify-between gap-4">
          <h1 className="text-base font-bold text-slate-900">
            FLEET REGISTER — PM Service Schedule
          </h1>
          <span className="text-xs font-mono-tabular text-slate-600">
            {filteredPM.length} records · {filteredPendingCount} Pending ·{' '}
            {filteredCompletedCount} Completed
          </span>
        </div>
        <p className="text-xs text-slate-600 mt-1">
          Branch: {filters.branch} · {monthFilterLabel} · PM Status:{' '}
          {pmFilterStatus}
          {activeHeaderFilterCount > 0
            ? ` · Header Filters: ${activeHeaderFilterCount} active`
            : ''}
          {filters.searchQuery.trim()
            ? ` · Search: "${filters.searchQuery.trim()}"`
            : ''}
        </p>
      </div>

      {/* PM SERVICE TABLE */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print:border-none print:rounded-none">
        <div className="overflow-x-auto lg:overflow-x-visible fleet-scroll max-h-[calc(100vh-250px)] overflow-y-auto print:max-h-none print:overflow-visible">
          <table className="w-full min-w-[1120px] print:min-w-0 lg:table-fixed text-[11px] border-collapse">
            <colgroup>
              {PM_COLUMNS.map((col) => (
                <col key={col.key} className={col.colW} />
              ))}
              {isUnlocked && <col className="w-[6.0%] no-print" />}
            </colgroup>
            <thead className="sticky top-0 z-20 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200]">
              <tr>
                {PM_COLUMNS.map((col, colIdx) => {
                  const isFiltered = columnFilters[col.key] !== undefined;
                  const isSorted = sortState?.colKey === col.key;
                  const isOpen = openHeaderCol === col.key;
                  const anchorRight = colIdx >= PM_COLUMNS.length - 4;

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
                            col.align === 'center' ? 'mx-auto pl-1' : ''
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
              {filteredPM.length === 0 ? (
                <tr>
                  <td
                    colSpan={PM_COLUMNS.length + (isUnlocked ? 1 : 0)}
                    className="py-12 text-center text-sm text-slate-500"
                  >
                    No PM service records match the current filters.
                  </td>
                </tr>
              ) : (
                filteredPM.map((pm, idx) => {
                  const isPending = pm.status === 'PENDING';
                  const eqStatus = normalizeEquipmentStatus(pm.equipmentStatus);
                  const branchDisplay = resolvePMBranch(pm);
                  return (
                    <tr key={pm.id} className="hover:bg-slate-50">
                      <td className="py-1.5 px-1.5 text-center font-mono-tabular text-slate-500">
                        {idx + 1}
                      </td>
                      <td className="py-1.5 px-1.5 text-center font-mono-tabular text-slate-600 truncate">
                        {branchDisplay}
                      </td>
                      <td className="py-1.5 px-1.5 font-mono-tabular font-semibold text-slate-900 truncate">
                        {pm.unitNumber}
                      </td>
                      <td
                        className="py-1.5 px-1.5 text-slate-800 truncate"
                        title={pm.description}
                      >
                        {pm.description}
                      </td>
                      <td className="py-1 px-1 text-center whitespace-nowrap">
                        {isUnlocked ? (
                          <select
                            aria-label={`Status for ${pm.unitNumber}`}
                            value={eqStatus}
                            onChange={(e) =>
                              onUpdatePMService(pm.id, {
                                equipmentStatus: e.target.value,
                              })
                            }
                            className={`w-full px-1.5 py-0.5 text-[11px] font-semibold rounded border focus:outline-none cursor-pointer print:hidden ${
                              eqStatus === 'BD'
                                ? 'bg-[#FEF2F2] text-[#DC2626] border-red-200'
                                : eqStatus === 'Stand By'
                                  ? 'bg-[#FFFBEB] text-[#D97706] border-amber-200'
                                  : 'bg-[#F0FDF4] text-[#16A34A] border-emerald-200'
                            }`}
                          >
                            <option value="AV">AV</option>
                            <option value="BD">BD</option>
                            <option value="Stand By">Stand By</option>
                          </select>
                        ) : null}
                        <span
                          className={`${isUnlocked ? 'hidden print:inline-block' : 'inline-block'} px-1.5 py-0.5 text-[10px] font-semibold rounded border ${
                            eqStatus === 'BD'
                              ? 'bg-[#FEF2F2] text-[#DC2626] border-red-200'
                              : eqStatus === 'Stand By'
                                ? 'bg-[#FFFBEB] text-[#D97706] border-amber-200'
                                : 'bg-[#F0FDF4] text-[#16A34A] border-emerald-200'
                          }`}
                        >
                          {eqStatus}
                        </span>
                      </td>
                      <td className="py-1.5 px-1.5 text-slate-700 truncate">
                        {pm.avLocation}
                      </td>
                      <td className="py-1.5 px-1.5 text-slate-700 truncate">
                        {pm.secondConfirmedBy}
                      </td>
                      <td className="py-1.5 px-1">
                        {isUnlocked ? (
                          <input
                            type="date"
                            value={pm.lastPmDate}
                            onChange={(e) => {
                              const newLast = e.target.value;
                              const autoNext = addMonthsISODate(newLast, 4);
                              onUpdatePMService(
                                pm.id,
                                newLast
                                  ? autoNext
                                    ? { lastPmDate: newLast, nextPmDate: autoNext }
                                    : { lastPmDate: newLast }
                                  : { lastPmDate: '', nextPmDate: '' }
                              );
                            }}
                            aria-label={`Last PM Date for ${pm.unitNumber}`}
                            className="w-full min-w-0 h-7 px-1 text-[11px] font-mono-tabular border border-slate-200 rounded focus:outline-none focus:border-[#0096D1] print:hidden"
                          />
                        ) : null}
                        <span
                          className={`${isUnlocked ? 'hidden print:block' : 'block'} text-center font-mono-tabular text-[11px] text-slate-800`}
                        >
                          {pm.lastPmDate ? formatDisplayDate(pm.lastPmDate) : '—'}
                        </span>
                      </td>
                      <td className="py-1.5 px-1">
                        <div
                          aria-label={`Next PM Date for ${pm.unitNumber}`}
                          title="Auto-calculated (Last PM Date + 4 months)"
                          className={`w-full min-w-0 h-7 px-2 flex items-center justify-center text-[11px] font-mono-tabular border rounded select-none truncate ${
                            isPending && pm.nextPmDate
                              ? 'bg-[#FEF2F2] border-red-200 text-[#DC2626] font-semibold'
                              : pm.nextPmDate
                                ? 'bg-slate-50 border-slate-200 text-slate-800'
                                : 'bg-slate-50/60 border-slate-200 text-slate-400'
                          }`}
                        >
                          {pm.nextPmDate
                            ? formatDisplayDate(pm.nextPmDate)
                            : '—'}
                        </div>
                      </td>
                      <td className="py-1.5 px-1">
                        {isUnlocked ? (
                          <PMTypeDropdown
                            ariaLabel={`PM Type for ${pm.unitNumber}`}
                            value={pm.nextPmType}
                            onChange={(nextVal) =>
                              onUpdatePMService(pm.id, {
                                nextPmType: nextVal,
                              })
                            }
                          />
                        ) : (
                          (() => {
                            const meta = resolvePMTypeMeta(pm.nextPmType);
                            return (
                              <div
                                className={`w-full min-w-0 h-7 px-1.5 flex items-center border rounded text-[11px] truncate ${meta.colorClass}`}
                              >
                                <span className="truncate">{meta.label}</span>
                              </div>
                            );
                          })()
                        )}
                      </td>
                      <td className="py-1.5 px-1">
                        {isUnlocked ? (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdatePMService(pm.id, {
                                status: isPending ? 'COMPLETED' : 'PENDING',
                              })
                            }
                            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-full border transition-colors cursor-pointer ${
                              isPending
                                ? 'bg-[#FEF2F2] text-[#DC2626] border-red-200 hover:bg-red-100'
                                : 'bg-[#F0FDF4] text-[#16A34A] border-emerald-200 hover:bg-emerald-100'
                            }`}
                            title="Click to toggle PENDING / COMPLETED"
                          >
                            {isPending ? (
                              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                            )}
                            <span className="truncate">{pm.status}</span>
                          </button>
                        ) : (
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-full border ${
                              isPending
                                ? 'bg-[#FEF2F2] text-[#DC2626] border-red-200'
                                : 'bg-[#F0FDF4] text-[#16A34A] border-emerald-200'
                            }`}
                          >
                            {isPending ? (
                              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                            ) : (
                              <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                            )}
                            <span className="truncate">{pm.status}</span>
                          </span>
                        )}
                      </td>
                      <td className="py-1.5 px-1">
                        {isUnlocked ? (
                          <input
                            type="text"
                            value={pm.remark}
                            placeholder="Remark..."
                            onChange={(e) =>
                              onUpdatePMService(pm.id, { remark: e.target.value })
                            }
                            aria-label={`PM Remark for ${pm.unitNumber}`}
                            className="w-full min-w-0 px-1.5 py-0.5 text-[11px] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#0096D1] rounded focus:outline-none truncate print:hidden"
                          />
                        ) : null}
                        <span
                          className={`${isUnlocked ? 'hidden print:inline' : 'block truncate'} text-[11px] text-slate-700`}
                        >
                          {pm.remark || '—'}
                        </span>
                      </td>
                      {isUnlocked && (
                        <td className="py-1.5 px-1 border-l border-slate-100 whitespace-nowrap no-print">
                          <div className="flex items-center justify-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditPMModal(pm)}
                              title={`Edit ${pm.unitNumber}`}
                              aria-label={`Edit PM service ${pm.unitNumber}`}
                              className="p-1 text-[#0284C7] hover:text-[#0369A1] hover:bg-sky-50 rounded transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(pm)}
                              title={`Delete ${pm.unitNumber}`}
                              aria-label={`Delete PM service ${pm.unitNumber}`}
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
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex justify-between no-print">
          <span>
            {isUnlocked
              ? 'Tip: Click any status badge to toggle between PENDING and COMPLETED.'
              : 'Read-only view. Unlock with the security key in the header to edit, delete, or import.'}
          </span>
          <span className="font-mono-tabular">
            Showing {filteredPM.length} records (Last PM preview:{' '}
            {filteredPM[0] ? formatDisplayDate(filteredPM[0].lastPmDate) : '—'})
          </span>
        </div>
      </div>

      {/* Add PM Modal */}
      {showAddPM && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200] flex items-center justify-between">
              <h2 className="text-sm font-bold">Add PM Service Schedule</h2>
              <button
                type="button"
                onClick={() => setShowAddPM(false)}
                className="text-slate-800 hover:text-slate-950 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handlePMSubmit} className="p-5 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    BRANCH
                  </label>
                  <input
                    type="text"
                    required
                    value={pBranch}
                    onChange={(e) => setPBranch(e.target.value)}
                    placeholder="e.g. PLS00015"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fleet No
                  </label>
                  <input
                    type="text"
                    required
                    value={pUnitNo}
                    onChange={(e) => setPUnitNo(e.target.value)}
                    placeholder="e.g. VT-698"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  required
                  value={pDesc}
                  onChange={(e) => setPDesc(e.target.value)}
                  placeholder="e.g. 10T TRUCK-HINO WITH FASSI CRANE"
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    AV Location
                  </label>
                  <input
                    type="text"
                    value={pAvLoc}
                    onChange={(e) => setPAvLoc(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    2nd Confirmed By
                  </label>
                  <input
                    type="text"
                    value={pConf2}
                    onChange={(e) => setPConf2(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Last PM Date
                  </label>
                  <input
                    type="date"
                    required
                    value={pLastDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPLastDate(val);
                      setPNextDate(val ? addMonthsISODate(val, 4) : '');
                    }}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Next PM Date (Auto +4M)
                  </label>
                  <div className="w-full h-9 px-2.5 flex items-center text-sm border border-slate-200 bg-slate-50 text-slate-700 rounded-md font-mono-tabular select-none">
                    {pNextDate ? formatDisplayDate(pNextDate) : '—'}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Status
                  </label>
                  <select
                    value={pEqStatus}
                    onChange={(e) => setPEqStatus(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="AV">AV</option>
                    <option value="BD">BD</option>
                    <option value="Stand By">Stand By</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Type of Next PM Service
                  </label>
                  <PMTypeDropdown
                    ariaLabel="Type of Next PM Service"
                    value={pType}
                    onChange={setPType}
                    size="modal"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddPM(false)}
                  className="px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white rounded-md transition-colors cursor-pointer"
                >
                  Save PM Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Edit PM Modal */}
      {editingPm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md overflow-hidden max-h-[92vh] flex flex-col">
            <div className="px-5 py-3.5 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200] flex items-center justify-between shrink-0">
              <h2 className="text-sm font-bold truncate">
                Edit PM Service – {editingPm.unitNumber}
              </h2>
              <button
                type="button"
                onClick={() => setEditingPm(null)}
                aria-label="Close edit PM dialog"
                className="text-slate-800 hover:text-slate-950 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleEditPMSubmit} className="p-5 space-y-3 overflow-y-auto">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    BRANCH
                  </label>
                  <input
                    type="text"
                    value={eBranch}
                    onChange={(e) => setEBranch(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Fleet No
                  </label>
                  <input
                    type="text"
                    required
                    value={eUnitNo}
                    onChange={(e) => setEUnitNo(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  required
                  value={eDesc}
                  onChange={(e) => setEDesc(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    AV Location
                  </label>
                  <input
                    type="text"
                    value={eAvLoc}
                    onChange={(e) => setEAvLoc(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    2nd Confirmed By
                  </label>
                  <input
                    type="text"
                    value={eConf2}
                    onChange={(e) => setEConf2(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Last PM Date
                  </label>
                  <input
                    type="date"
                    value={eLastDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setELastDate(val);
                      setENextDate(val ? addMonthsISODate(val, 4) : '');
                    }}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Next PM Date (Auto +4M)
                  </label>
                  <div className="w-full h-9 px-2.5 flex items-center text-sm border border-slate-200 bg-slate-50 text-slate-700 rounded-md font-mono-tabular select-none">
                    {eNextDate ? formatDisplayDate(eNextDate) : '—'}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Status
                  </label>
                  <select
                    value={eEqStatus}
                    onChange={(e) => setEEqStatus(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="AV">AV</option>
                    <option value="BD">BD</option>
                    <option value="Stand By">Stand By</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    PM Status
                  </label>
                  <select
                    value={eStatus}
                    onChange={(e) => setEStatus(e.target.value as PMStatus)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md bg-white"
                  >
                    <option value="PENDING">PENDING</option>
                    <option value="COMPLETED">COMPLETED</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Type of Next PM Service
                </label>
                <PMTypeDropdown
                  ariaLabel="Edit Type of Next PM Service"
                  value={eType}
                  onChange={setEType}
                  size="modal"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Remark
                </label>
                <input
                  type="text"
                  value={eRemark}
                  onChange={(e) => setERemark(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                />
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setEditingPm(null)}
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

      {/* Delete PM Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-sm overflow-hidden shadow-xl">
            <div className="px-5 py-3.5 bg-[#DC2626] text-white flex items-center justify-between">
              <h2 className="text-sm font-bold">Delete PM Service Record</h2>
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
                Are you sure you want to permanently delete this PM service schedule record?
              </p>
              <div className="bg-slate-50 border border-slate-200 rounded-md p-3 text-xs space-y-1">
                <div className="font-mono-tabular font-bold text-slate-900">
                  {deleteTarget.unitNumber}
                  <span className="ml-2 font-sans font-semibold text-slate-500">
                    ({deleteTarget.status})
                  </span>
                </div>
                <div className="text-slate-700 truncate">{deleteTarget.description}</div>
                <div className="text-slate-500 truncate">
                  Branch: {resolvePMBranch(deleteTarget)}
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
                    onDeletePMServices([deleteTarget.id]);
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
