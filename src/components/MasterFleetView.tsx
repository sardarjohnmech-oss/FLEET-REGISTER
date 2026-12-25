import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownAZ,
  ArrowUpZA,
  ChevronDown,
  Filter,
  Pencil,
  Plus,
  RotateCw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  EQUIPMENT_TYPES,
  EquipmentType,
  FLEET_CATEGORIES,
  FleetCategory,
  FleetWorkbookData,
  GlobalFilters,
  MasterUnit,
} from '../types/fleet';
import {
  findDuplicateMasterUnit,
  matchesVendorTypeSearch,
  normalizeEquipmentStatus,
  normalizeEquipmentType,
  resolveMasterEquipmentType,
} from '../utils/fleetEngine';
import { HeaderPopoverPortal } from './HeaderPopoverPortal';

interface MasterFleetViewProps {
  data: FleetWorkbookData;
  filters: GlobalFilters;
  isUnlocked: boolean;
  onUpdateMasterUnit: (unitId: string, patch: Partial<MasterUnit>) => void;
  onAddMasterUnit: (unit: Omit<MasterUnit, 'id' | 'slNo'>) => void;
  onDeleteMasterUnits: (unitIds: string[]) => void;
  onImportMasterList: (files: File[]) => void;
}

type MasterColKey =
  | 'slNo'
  | 'branchPlant'
  | 'fleetNo'
  | 'regNo'
  | 'equipmentType'
  | 'company'
  | 'description'
  | 'category'
  | 'equipmentStatus'
  | 'project'
  | 'avLocation'
  | 'firstConfirmedBy'
  | 'secondConfirmedBy'
  | 'remark';

interface MasterColumnDef {
  key: MasterColKey;
  label: string;
  minW: string;
  align: 'center' | 'left';
}

const MASTER_COLUMNS: MasterColumnDef[] = [
  { key: 'slNo', label: 'SL NO', minW: 'min-w-[68px]', align: 'center' },
  { key: 'branchPlant', label: 'BRANCH', minW: 'min-w-[96px]', align: 'center' },
  { key: 'fleetNo', label: 'FLEET NO', minW: 'min-w-[105px]', align: 'left' },
  { key: 'regNo', label: 'REG NO', minW: 'min-w-[105px]', align: 'left' },
  { key: 'equipmentType', label: 'STS/HIRE/SUB', minW: 'min-w-[116px]', align: 'center' },
  { key: 'company', label: 'VENDER', minW: 'min-w-[155px]', align: 'left' },
  { key: 'description', label: 'VEH / EQPT DESCRIPTION', minW: 'min-w-[235px]', align: 'left' },
  { key: 'category', label: 'CATEGORY', minW: 'min-w-[175px]', align: 'left' },
  { key: 'equipmentStatus', label: 'Status', minW: 'min-w-[106px]', align: 'center' },
  { key: 'project', label: 'Project', minW: 'min-w-[130px]', align: 'left' },
  { key: 'avLocation', label: 'AV Loc', minW: 'min-w-[110px]', align: 'left' },
  { key: 'firstConfirmedBy', label: '1st Conf.', minW: 'min-w-[130px]', align: 'left' },
  { key: 'secondConfirmedBy', label: '2nd Conf.', minW: 'min-w-[130px]', align: 'left' },
  { key: 'remark', label: 'Remark', minW: 'min-w-[135px]', align: 'left' },
];

interface ResolvedMasterRow {
  master: MasterUnit;
  resolvedType: EquipmentType;
  fleetDisplay: string;
}

function getColumnFilterDisplayValue(
  row: ResolvedMasterRow,
  key: MasterColKey,
  autoSl?: number
): string {
  const m = row.master;
  switch (key) {
    case 'slNo':
      return String(autoSl ?? m.slNo);
    case 'branchPlant':
      return m.branchPlant || '—';
    case 'fleetNo':
      return row.fleetDisplay || 'NIL';
    case 'regNo':
      return m.regNo || 'NIL';
    case 'equipmentType':
      return row.resolvedType || '—';
    case 'company':
      return m.company || '—';
    case 'description':
      return m.description || '—';
    case 'category':
      return m.category || '—';
    case 'equipmentStatus':
      return normalizeEquipmentStatus(m.equipmentStatus);
    case 'project':
      return m.project || '—';
    case 'avLocation':
      return m.avLocation || '—';
    case 'firstConfirmedBy':
      return m.firstConfirmedBy || '—';
    case 'secondConfirmedBy':
      return m.secondConfirmedBy || '—';
    case 'remark':
      return m.remark || '—';
  }
}

function getColumnSortValue(
  row: ResolvedMasterRow,
  key: MasterColKey,
  autoSl?: number
): string | number {
  if (key === 'slNo') return autoSl ?? row.master.slNo;
  return getColumnFilterDisplayValue(row, key, autoSl).toLowerCase();
}

export const MasterFleetView: React.FC<MasterFleetViewProps> = ({
  data,
  filters,
  isUnlocked,
  onUpdateMasterUnit,
  onAddMasterUnit,
  onDeleteMasterUnits,
  onImportMasterList,
}) => {
  const [modalMode, setModalMode] = useState<'ADD' | 'EDIT' | null>(null);
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    ids: string[];
    title: string;
    message: string;
  } | null>(null);

  // Excel-style column header filtering & sorting state
  const [columnFilters, setColumnFilters] = useState<Record<string, string[]>>({});
  const [sortState, setSortState] = useState<{
    colKey: MasterColKey;
    dir: 'asc' | 'desc';
  } | null>(null);
  const [openHeaderCol, setOpenHeaderCol] = useState<MasterColKey | null>(null);
  const [headerAnchorEl, setHeaderAnchorEl] = useState<HTMLElement | null>(null);
  const [headerValueSearch, setHeaderValueSearch] = useState('');
  const [modalError, setModalError] = useState<string | null>(null);

  const masterImportInputRef = useRef<HTMLInputElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);

  // Add / Edit Master Unit Form
  const [mBranch, setMBranch] = useState('PLS00015');
  const [mCompany, setMCompany] = useState('STS');
  const [mFleetNo, setMFleetNo] = useState('');
  const [mRegNo, setMRegNo] = useState('');
  const [mSerial, setMSerial] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mCategory, setMCategory] = useState<FleetCategory>('LIGHT VEHICLE');
  const [mType, setMType] = useState<EquipmentType>('P&E');
  const [mStatus, setMStatus] = useState('AV');
  const [mProject, setMProject] = useState('EPCC');
  const [mAvLoc, setMAvLoc] = useState('SOHAR');
  const [mConf1, setMConf1] = useState('Khajal-Admin');
  const [mConf2, setMConf2] = useState('RENGA RAJ');
  const [mRemark, setMRemark] = useState('');

  const closeHeaderPopover = () => {
    setOpenHeaderCol(null);
    setHeaderAnchorEl(null);
  };

  // Keep selectedIds synced with existing masterList IDs
  useEffect(() => {
    const validIds = new Set(data.masterList.map((m) => m.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [data.masterList]);

  const docHireLookup = useMemo(() => {
    const byUnit = new Map<string, EquipmentType>();
    const byReg = new Map<string, EquipmentType>();
    for (const d of data.documents) {
      if (!d.hireSub?.trim()) continue;
      const normType = normalizeEquipmentType(d.hireSub, d.company);
      const uKey = d.unitNumber.trim().toUpperCase();
      if (uKey && uKey !== 'NIL') byUnit.set(uKey, normType);
      const rKey = d.regNo.trim().toUpperCase();
      if (rKey && rKey !== 'NIL') byReg.set(rKey, normType);
    }
    return { byUnit, byReg };
  }, [data.documents]);

  const enrichedRows = useMemo<ResolvedMasterRow[]>(() => {
    return data.masterList.map((m) => {
      const resolvedType = resolveMasterEquipmentType(m, docHireLookup);
      const fleetDisplay =
        m.fleetNo && m.fleetNo !== 'NIL' ? m.fleetNo : m.unitNumber;
      return {
        master: m,
        resolvedType,
        fleetDisplay,
      };
    });
  }, [data.masterList, docHireLookup]);

  const globalFilteredRows = useMemo(() => {
    return enrichedRows.filter(({ master: m, resolvedType }) =>
      matchesVendorTypeSearch(
        m.company,
        resolvedType,
        `${m.unitNumber} ${m.fleetNo || ''}`,
        m.regNo,
        m.description,
        filters,
        m.branchPlant
      )
    );
  }, [enrichedRows, filters]);

  const { baseFilteredRows, autoSlMap } = useMemo(() => {
    const list = globalFilteredRows.filter((row) => {
      for (const col of MASTER_COLUMNS) {
        if (col.key === 'slNo') continue;
        const selectedVals = columnFilters[col.key];
        if (selectedVals !== undefined) {
          const disp = getColumnFilterDisplayValue(row, col.key);
          if (!selectedVals.includes(disp)) {
            return false;
          }
        }
      }
      return true;
    });

    const map = new Map<string, number>();
    list.forEach((row, idx) => {
      map.set(row.master.id, idx + 1);
    });

    return { baseFilteredRows: list, autoSlMap: map };
  }, [globalFilteredRows, columnFilters]);

  const openColumnOptions = useMemo(() => {
    if (!openHeaderCol) return [];
    const set = new Set<string>();
    if (openHeaderCol === 'slNo') {
      baseFilteredRows.forEach((row) => {
        set.add(String(autoSlMap.get(row.master.id) ?? 1));
      });
    } else {
      for (const row of globalFilteredRows) {
        set.add(getColumnFilterDisplayValue(row, openHeaderCol));
      }
    }
    return Array.from(set).sort((a, b) => {
      if (openHeaderCol === 'slNo') return Number(a) - Number(b);
      if (a === '—' && b !== '—') return 1;
      if (b === '—' && a !== '—') return -1;
      return a.localeCompare(b);
    });
  }, [openHeaderCol, globalFilteredRows, baseFilteredRows, autoSlMap]);

  const activeHeaderFilterCount = useMemo(
    () => Object.keys(columnFilters).length,
    [columnFilters]
  );

  const filteredMaster = useMemo(() => {
    const slFilter = columnFilters.slNo;
    const list =
      slFilter !== undefined
        ? baseFilteredRows.filter((row) =>
            slFilter.includes(String(autoSlMap.get(row.master.id) ?? 1))
          )
        : baseFilteredRows;

    if (sortState) {
      const dirMult = sortState.dir === 'asc' ? 1 : -1;
      return [...list].sort((a, b) => {
        const va = getColumnSortValue(
          a,
          sortState.colKey,
          autoSlMap.get(a.master.id)
        );
        const vb = getColumnSortValue(
          b,
          sortState.colKey,
          autoSlMap.get(b.master.id)
        );
        if (typeof va === 'number' && typeof vb === 'number') {
          return (va - vb) * dirMult;
        }
        return String(va).localeCompare(String(vb)) * dirMult;
      });
    }

    return list;
  }, [baseFilteredRows, autoSlMap, columnFilters, sortState]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const visibleRowIds = useMemo(
    () => filteredMaster.map((r) => r.master.id),
    [filteredMaster]
  );
  const selectedVisibleCount = useMemo(
    () => visibleRowIds.filter((id) => selectedIdSet.has(id)).length,
    [visibleRowIds, selectedIdSet]
  );
  const allVisibleSelected =
    visibleRowIds.length > 0 && selectedVisibleCount === visibleRowIds.length;
  const someVisibleSelected =
    selectedVisibleCount > 0 && !allVisibleSelected;

  useEffect(() => {
    if (selectAllRef.current) {
      selectAllRef.current.indeterminate = someVisibleSelected;
    }
  }, [someVisibleSelected]);

  const toggleSelectAllVisible = () => {
    if (visibleRowIds.length === 0) return;
    if (allVisibleSelected) {
      const visibleSet = new Set(visibleRowIds);
      setSelectedIds((prev) => prev.filter((id) => !visibleSet.has(id)));
    } else {
      setSelectedIds((prev) => {
        const merged = new Set(prev);
        for (const id of visibleRowIds) {
          merged.add(id);
        }
        return Array.from(merged);
      });
    }
  };

  const toggleSelectRow = (unitId: string) => {
    setSelectedIds((prev) =>
      prev.includes(unitId)
        ? prev.filter((id) => id !== unitId)
        : [...prev, unitId]
    );
  };

  const toggleHeaderValue = (
    colKey: MasterColKey,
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

  const clearColumnFilter = (colKey: MasterColKey) => {
    setColumnFilters((prev) => {
      const clone = { ...prev };
      delete clone[colKey];
      return clone;
    });
    if (sortState?.colKey === colKey) {
      setSortState(null);
    }
  };

  const resetModalForm = () => {
    setMBranch('PLS00015');
    setMCompany('STS');
    setMFleetNo('');
    setMRegNo('');
    setMSerial('');
    setMDesc('');
    setMCategory('LIGHT VEHICLE');
    setMType('P&E');
    setMStatus('AV');
    setMProject('EPCC');
    setMAvLoc('SOHAR');
    setMConf1('Khajal-Admin');
    setMConf2('RENGA RAJ');
    setMRemark('');
    setModalError(null);
  };

  const openAddModal = () => {
    resetModalForm();
    setEditingUnitId(null);
    setModalMode('ADD');
  };

  const openEditModal = (row: ResolvedMasterRow) => {
    const m = row.master;
    setEditingUnitId(m.id);
    setMBranch(m.branchPlant || 'PLS00015');
    setMCompany(m.company || 'STS');
    setMFleetNo(row.fleetDisplay === 'NIL' ? '' : row.fleetDisplay);
    setMRegNo(m.regNo === 'NIL' ? '' : m.regNo || '');
    setMSerial(m.serialNumber || '');
    setMDesc(m.description || '');
    setMCategory(m.category || 'LIGHT VEHICLE');
    setMType(row.resolvedType || m.equipmentType || 'P&E');
    setMStatus(normalizeEquipmentStatus(m.equipmentStatus));
    setMProject(m.project || '');
    setMAvLoc(m.avLocation || '');
    setMConf1(m.firstConfirmedBy || '');
    setMConf2(m.secondConfirmedBy || '');
    setMRemark(m.remark || '');
    setModalError(null);
    setModalMode('EDIT');
  };

  const closeUnitModal = () => {
    setModalMode(null);
    setEditingUnitId(null);
    resetModalForm();
  };

  const handleMasterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedFleet = mFleetNo.trim().toUpperCase() || 'NIL';
    const duplicate = findDuplicateMasterUnit(
      data.masterList,
      resolvedFleet,
      modalMode === 'EDIT' ? editingUnitId || undefined : undefined
    );
    if (duplicate) {
      const existingLabel =
        duplicate.fleetNo && duplicate.fleetNo !== 'NIL'
          ? duplicate.fleetNo
          : duplicate.unitNumber;
      setModalError(
        `Duplicate fleet number "${existingLabel}" already exists in Master Fleet List (${duplicate.description || duplicate.regNo || 'existing unit'}). Please enter a unique Fleet No.`
      );
      return;
    }

    setModalError(null);

    if (modalMode === 'EDIT' && editingUnitId) {
      onUpdateMasterUnit(editingUnitId, {
        branchPlant: mBranch.trim().toUpperCase() || 'PLS00015',
        company: mCompany.trim() || 'STS',
        fleetNo: mFleetNo.trim().toUpperCase() || undefined,
        unitNumber: resolvedFleet,
        regNo: mRegNo.trim().toUpperCase() || 'NIL',
        serialNumber: mSerial.trim().toUpperCase(),
        description: mDesc.trim().toUpperCase(),
        category: mCategory,
        equipmentType: mType,
        equipmentStatus: mStatus || 'AV',
        location: mAvLoc.trim().toUpperCase() || 'SOHAR',
        project: mProject.trim().toUpperCase(),
        avLocation: mAvLoc.trim().toUpperCase(),
        firstConfirmedBy: mConf1.trim(),
        secondConfirmedBy: mConf2.trim(),
        remark: mRemark.trim(),
      });
    } else {
      onAddMasterUnit({
        company: mCompany.trim() || 'STS',
        fleetNo: mFleetNo.trim().toUpperCase() || undefined,
        unitNumber: resolvedFleet,
        regNo: mRegNo.trim().toUpperCase() || 'NIL',
        serialNumber: mSerial.trim().toUpperCase(),
        description: mDesc.trim().toUpperCase(),
        category: mCategory,
        equipmentType: mType,
        equipmentStatus: mStatus || 'AV',
        branchPlant: mBranch.trim().toUpperCase() || 'PLS00015',
        businessUnit: 'SOHAR OPS',
        location: mAvLoc.trim().toUpperCase() || 'SOHAR',
        project: mProject.trim().toUpperCase() || 'EPCC',
        avLocation: mAvLoc.trim().toUpperCase() || 'SOHAR',
        firstConfirmedBy: mConf1.trim(),
        secondConfirmedBy: mConf2.trim(),
        remark: mRemark.trim(),
      });
    }

    closeUnitModal();
  };

  const requestDeleteSingle = (row: ResolvedMasterRow) => {
    const m = row.master;
    const label =
      row.fleetDisplay && row.fleetDisplay !== 'NIL'
        ? `${row.fleetDisplay}${m.regNo && m.regNo !== 'NIL' ? ` (${m.regNo})` : ''}`
        : m.regNo || m.description || `SL #${m.slNo}`;
    setDeleteConfirm({
      ids: [m.id],
      title: 'Delete Master Unit Row',
      message: `Are you sure you want to delete "${label}" from the Master Fleet List? This action cannot be undone.`,
    });
  };

  const requestDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    setDeleteConfirm({
      ids: [...selectedIds],
      title: `Delete ${selectedIds.length} Selected Row${selectedIds.length === 1 ? '' : 's'}`,
      message: `Are you sure you want to delete ${selectedIds.length} selected unit row${selectedIds.length === 1 ? '' : 's'} from the Master Fleet List?`,
    });
  };

  const confirmDelete = () => {
    if (!deleteConfirm) return;
    const deletedSet = new Set(deleteConfirm.ids);
    onDeleteMasterUnits(deleteConfirm.ids);
    setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
    setDeleteConfirm(null);
  };

  return (
    <div className="space-y-4">
      {/* Page Header & Action Bar */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-4 shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-[#16A34A]">
            Master Fleet List ({filteredMaster.length} Units)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Showing <span className="font-mono-tabular font-semibold text-slate-700">{filteredMaster.length}</span> of{' '}
            <span className="font-mono-tabular font-semibold text-slate-700">{globalFilteredRows.length}</span> units ·{' '}
            {isUnlocked
              ? 'Use column header filter arrows to sort/filter, or use Edit / Delete actions on any row.'
              : 'Use column header filter arrows to sort/filter.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isUnlocked && selectedIds.length > 0 && (
            <div className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#FFFBEB] border border-[#FFC000]">
              <span className="text-xs font-bold text-slate-900 font-mono-tabular">
                {selectedIds.length} selected
              </span>
              <button
                type="button"
                onClick={requestDeleteSelected}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-red-600 hover:bg-red-700 text-white rounded transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Delete Selected</span>
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                className="px-2 py-1 text-xs font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
              >
                Clear
              </button>
            </div>
          )}

          {(activeHeaderFilterCount > 0 || sortState !== null) && (
            <button
              type="button"
              onClick={() => {
                setColumnFilters({});
                setSortState(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Clear Header Filters
                {activeHeaderFilterCount > 0 ? ` (${activeHeaderFilterCount})` : ''}
              </span>
            </button>
          )}

          {isUnlocked && (
            <>
              <input
                ref={masterImportInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                multiple
                onChange={(e) => {
                  const files = e.target.files ? Array.from(e.target.files) : [];
                  if (files.length > 0) {
                    onImportMasterList(files);
                    e.target.value = '';
                  }
                }}
                className="hidden"
                aria-label="Import Master Fleet List Excel or CSV files"
              />
              <button
                type="button"
                onClick={() => masterImportInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
                <span>Import Master List (.xlsx/.csv)</span>
              </button>
              <button
                type="button"
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 border-b-2 border-[#B38600] rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add Master Unit</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* MASTER LIST TABLE */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto fleet-scroll min-h-[140px] max-h-[calc(100vh-225px)] overflow-y-auto">
          <table className="w-max min-w-full text-[11px] border-collapse">
            <thead className="sticky top-0 z-20 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200]">
              <tr>
                {isUnlocked && (
                  <th className="sticky top-0 left-0 z-30 bg-[#FFC000] py-2 px-2.5 w-10 text-center border-r border-slate-900/15 select-none">
                    <label
                      className="inline-flex items-center justify-center cursor-pointer"
                      title="Select all visible rows"
                    >
                      <input
                        ref={selectAllRef}
                        type="checkbox"
                        checked={allVisibleSelected}
                        onChange={toggleSelectAllVisible}
                        aria-label="Select all visible rows"
                        className="w-3.5 h-3.5 rounded border-slate-700 text-slate-950 accent-slate-950 cursor-pointer"
                      />
                    </label>
                  </th>
                )}

                {MASTER_COLUMNS.map((col, colIdx) => {
                  const isFiltered = columnFilters[col.key] !== undefined;
                  const isSorted = sortState?.colKey === col.key;
                  const isOpen = openHeaderCol === col.key;
                  const anchorRight = colIdx >= MASTER_COLUMNS.length - 4;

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
                      className={`relative py-2 px-2 font-semibold whitespace-nowrap select-none ${col.minW} ${
                        colIdx > 0 ? 'border-l border-slate-900/15' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1.5">
                        <span
                          className={
                            col.align === 'center' ? 'mx-auto pl-2' : ''
                          }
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
                              closeHeaderPopover();
                            } else {
                              setHeaderValueSearch('');
                              setHeaderAnchorEl(e.currentTarget);
                              setOpenHeaderCol(col.key);
                            }
                          }}
                          className={`w-4 h-4 rounded-xs shrink-0 inline-flex items-center justify-center border transition-colors cursor-pointer ${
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
                        <HeaderPopoverPortal
                          anchorEl={headerAnchorEl}
                          onClose={closeHeaderPopover}
                          width={256}
                          preferRight={anchorRight}
                          className="bg-white border border-slate-300 rounded-lg shadow-xl p-2.5 text-left text-slate-800 font-normal"
                        >
                          <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200">
                            <span className="text-[11px] font-bold text-slate-900 truncate">
                              {col.label}
                            </span>
                            <button
                              type="button"
                              onClick={closeHeaderPopover}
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
                                closeHeaderPopover();
                              }}
                              className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                            >
                              Reset
                            </button>
                            <button
                              type="button"
                              onClick={closeHeaderPopover}
                              className="px-3 py-1 text-[11px] font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 rounded cursor-pointer"
                            >
                              Done
                            </button>
                          </div>
                        </HeaderPopoverPortal>
                      )}
                    </th>
                  );
                })}

                {isUnlocked && (
                  <th className="sticky top-0 right-0 z-30 bg-[#FFC000] py-2 px-2.5 min-w-[84px] text-center font-semibold whitespace-nowrap border-l border-slate-900/15 shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.12)] select-none">
                    ACTION
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredMaster.length === 0 ? (
                <tr>
                  <td
                    colSpan={MASTER_COLUMNS.length + (isUnlocked ? 2 : 0)}
                    className="py-12 text-center text-sm text-slate-500"
                  >
                    No master fleet assets match the current filters.
                  </td>
                </tr>
              ) : (
                filteredMaster.map((row, idx) => {
                  const { master: m, resolvedType, fleetDisplay } = row;
                  const isSelected = isUnlocked && selectedIdSet.has(m.id);
                  const stickyCellBg = isSelected
                    ? 'bg-[#FFFBEB]'
                    : 'bg-white group-hover:bg-[#F4F7FA]';

                  return (
                    <tr
                      key={m.id}
                      className={`group transition-colors ${
                        isSelected ? 'bg-[#FFFBEB]/80' : 'hover:bg-[#F4F7FA]'
                      }`}
                    >
                      {isUnlocked && (
                        <td
                          className={`sticky left-0 z-10 py-1.5 px-2.5 text-center border-r border-slate-100 ${stickyCellBg}`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectRow(m.id)}
                            aria-label={`Select unit ${fleetDisplay !== 'NIL' ? fleetDisplay : m.regNo}`}
                            className="w-3.5 h-3.5 rounded border-slate-300 text-[#0284C7] accent-[#0284C7] cursor-pointer"
                          />
                        </td>
                      )}
                      <td className="py-1.5 px-2 text-center font-mono-tabular text-slate-500 whitespace-nowrap">
                        {idx + 1}
                      </td>
                      <td className="py-1.5 px-2 text-center font-mono-tabular text-slate-600 border-l border-slate-100 whitespace-nowrap">
                        {m.branchPlant || '—'}
                      </td>
                      <td className="py-1.5 px-2 font-mono-tabular font-semibold text-slate-900 border-l border-slate-100 whitespace-nowrap">
                        {fleetDisplay}
                      </td>
                      <td className="py-1.5 px-2 font-mono-tabular text-slate-700 border-l border-slate-100 whitespace-nowrap">
                        {m.regNo}
                      </td>
                      <td className="py-1.5 px-2 text-center font-medium text-slate-700 border-l border-slate-100 whitespace-nowrap">
                        {resolvedType}
                      </td>
                      <td
                        className="py-1.5 px-2 text-slate-700 border-l border-slate-100 whitespace-nowrap max-w-[200px] truncate"
                        title={m.company}
                      >
                        {m.company}
                      </td>
                      <td
                        className="py-1.5 px-2 text-slate-800 border-l border-slate-100 whitespace-nowrap max-w-[260px] truncate"
                        title={m.description}
                      >
                        {m.description}
                      </td>
                      <td
                        className="py-1.5 px-2 text-slate-700 border-l border-slate-100 whitespace-nowrap max-w-[200px] truncate"
                        title={m.category}
                      >
                        {m.category}
                      </td>
                      <td className="py-1 px-1.5 border-l border-slate-100 text-center whitespace-nowrap">
                        {(() => {
                          const normalizedStatus = normalizeEquipmentStatus(
                            m.equipmentStatus
                          );
                          const badgeCls =
                            normalizedStatus === 'BD'
                              ? 'bg-[#FEF2F2] text-[#DC2626] border-red-200'
                              : normalizedStatus === 'Stand By'
                                ? 'bg-[#FFFBEB] text-[#D97706] border-amber-200'
                                : 'bg-[#F0FDF4] text-[#16A34A] border-emerald-200';
                          if (!isUnlocked) {
                            return (
                              <span
                                className={`inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded border ${badgeCls}`}
                              >
                                {normalizedStatus}
                              </span>
                            );
                          }
                          return (
                            <select
                              aria-label={`Equipment Status for ${fleetDisplay}`}
                              value={normalizedStatus}
                              onChange={(e) =>
                                onUpdateMasterUnit(m.id, {
                                  equipmentStatus: e.target.value,
                                })
                              }
                              className={`w-full px-1.5 py-0.5 text-[11px] font-semibold rounded border focus:outline-none cursor-pointer ${badgeCls}`}
                            >
                              <option value="AV">AV</option>
                              <option value="BD">BD</option>
                              <option value="Stand By">Stand By</option>
                            </select>
                          );
                        })()}
                      </td>
                      <td className="py-1 px-1.5 border-l border-slate-100">
                        {isUnlocked ? (
                          <input
                            type="text"
                            value={m.project}
                            onChange={(e) =>
                              onUpdateMasterUnit(m.id, {
                                project: e.target.value,
                              })
                            }
                            aria-label={`Project for ${fleetDisplay}`}
                            className="w-full min-w-0 px-1 py-0.5 text-[11px] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#0096D1] rounded focus:outline-none truncate"
                          />
                        ) : (
                          <span className="block px-1 py-0.5 text-[11px] text-slate-700 truncate">
                            {m.project || '—'}
                          </span>
                        )}
                      </td>
                      <td className="py-1 px-1.5 border-l border-slate-100">
                        {isUnlocked ? (
                          <input
                            type="text"
                            value={m.avLocation}
                            onChange={(e) =>
                              onUpdateMasterUnit(m.id, {
                                avLocation: e.target.value,
                              })
                            }
                            aria-label={`AV Location for ${fleetDisplay}`}
                            className="w-full min-w-0 px-1 py-0.5 text-[11px] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#0096D1] rounded focus:outline-none truncate"
                          />
                        ) : (
                          <span className="block px-1 py-0.5 text-[11px] text-slate-700 truncate">
                            {m.avLocation || '—'}
                          </span>
                        )}
                      </td>
                      <td className="py-1 px-1.5 border-l border-slate-100">
                        {isUnlocked ? (
                          <input
                            type="text"
                            value={m.firstConfirmedBy}
                            onChange={(e) =>
                              onUpdateMasterUnit(m.id, {
                                firstConfirmedBy: e.target.value,
                              })
                            }
                            aria-label={`1st Confirmed By for ${fleetDisplay}`}
                            className="w-full min-w-0 px-1 py-0.5 text-[11px] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#0096D1] rounded focus:outline-none truncate"
                          />
                        ) : (
                          <span className="block px-1 py-0.5 text-[11px] text-slate-700 truncate">
                            {m.firstConfirmedBy || '—'}
                          </span>
                        )}
                      </td>
                      <td className="py-1 px-1.5 border-l border-slate-100">
                        {isUnlocked ? (
                          <input
                            type="text"
                            value={m.secondConfirmedBy}
                            onChange={(e) =>
                              onUpdateMasterUnit(m.id, {
                                secondConfirmedBy: e.target.value,
                              })
                            }
                            aria-label={`2nd Confirmed By for ${fleetDisplay}`}
                            className="w-full min-w-0 px-1 py-0.5 text-[11px] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#0096D1] rounded focus:outline-none truncate"
                          />
                        ) : (
                          <span className="block px-1 py-0.5 text-[11px] text-slate-700 truncate">
                            {m.secondConfirmedBy || '—'}
                          </span>
                        )}
                      </td>
                      <td className="py-1 px-1.5 border-l border-slate-100">
                        {isUnlocked ? (
                          <input
                            type="text"
                            value={m.remark}
                            placeholder="Remark..."
                            onChange={(e) =>
                              onUpdateMasterUnit(m.id, {
                                remark: e.target.value,
                              })
                            }
                            aria-label={`Remark for ${fleetDisplay}`}
                            className="w-full min-w-0 px-1 py-0.5 text-[11px] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#0096D1] rounded focus:outline-none truncate"
                          />
                        ) : (
                          <span className="block px-1 py-0.5 text-[11px] text-slate-700 truncate">
                            {m.remark || '—'}
                          </span>
                        )}
                      </td>
                      {isUnlocked && (
                        <td
                          className={`sticky right-0 z-10 py-1 px-2 text-center whitespace-nowrap border-l border-slate-200 shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.08)] ${stickyCellBg}`}
                        >
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(row)}
                              title="Edit row"
                              aria-label={`Edit ${fleetDisplay !== 'NIL' ? fleetDisplay : m.regNo}`}
                              className="p-1.5 rounded text-[#0284C7] hover:bg-[#E0F2FE] hover:text-[#0369A1] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDeleteSingle(row)}
                              title="Delete row"
                              aria-label={`Delete ${fleetDisplay !== 'NIL' ? fleetDisplay : m.regNo}`}
                              className="p-1.5 rounded text-red-600 hover:bg-red-50 hover:text-red-700 transition-colors cursor-pointer"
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

      {/* Add / Edit Master Unit Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="master-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-3.5 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200] flex items-center justify-between">
              <h2 id="master-modal-title" className="text-sm font-bold">
                {modalMode === 'EDIT'
                  ? 'Edit Unit in Master Fleet List'
                  : 'Add Unit to Master Fleet List'}
              </h2>
              <button
                type="button"
                onClick={closeUnitModal}
                className="text-slate-800 hover:text-slate-950 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleMasterSubmit} className="p-5 space-y-3">
              {modalError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 p-2.5 rounded-md bg-red-50 border border-red-200 text-xs text-red-700"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" aria-hidden="true" />
                  <span>{modalError}</span>
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    BRANCH
                  </label>
                  <input
                    type="text"
                    value={mBranch}
                    onChange={(e) => setMBranch(e.target.value)}
                    placeholder="e.g. PLS00015"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    FLEET NO
                  </label>
                  <input
                    type="text"
                    required
                    value={mFleetNo}
                    onChange={(e) => {
                      setMFleetNo(e.target.value);
                      if (modalError) setModalError(null);
                    }}
                    placeholder="e.g. VT-905"
                    className={`w-full h-9 px-3 text-sm border rounded-md font-mono-tabular focus:outline-none focus:ring-2 ${
                      modalError
                        ? 'border-red-500 bg-red-50/40 focus:ring-red-400'
                        : 'border-slate-300 focus:ring-[#0096D1]'
                    }`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    REG NO
                  </label>
                  <input
                    type="text"
                    value={mRegNo}
                    onChange={(e) => setMRegNo(e.target.value)}
                    placeholder="e.g. 5421/H.A"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    STS/HIRE/SUB
                  </label>
                  <select
                    value={mType}
                    onChange={(e) => setMType(e.target.value as EquipmentType)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
                  >
                    {EQUIPMENT_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    VENDER
                  </label>
                  <input
                    type="text"
                    required
                    value={mCompany}
                    onChange={(e) => setMCompany(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    CATEGORY
                  </label>
                  <select
                    value={mCategory}
                    onChange={(e) =>
                      setMCategory(e.target.value as FleetCategory)
                    }
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
                  >
                    {FLEET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    VEH / EQPT DESCRIPTION
                  </label>
                  <input
                    type="text"
                    required
                    value={mDesc}
                    onChange={(e) => setMDesc(e.target.value)}
                    placeholder="e.g. PICKUP D/C TOYOTA HILUX"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Status
                  </label>
                  <select
                    value={mStatus}
                    onChange={(e) => setMStatus(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
                  >
                    <option value="AV">AV</option>
                    <option value="BD">BD</option>
                    <option value="Stand By">Stand By</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Project
                  </label>
                  <input
                    type="text"
                    value={mProject}
                    onChange={(e) => setMProject(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    AV Location
                  </label>
                  <input
                    type="text"
                    value={mAvLoc}
                    onChange={(e) => setMAvLoc(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Serial Number
                  </label>
                  <input
                    type="text"
                    value={mSerial}
                    onChange={(e) => setMSerial(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    1st Confirmed By
                  </label>
                  <input
                    type="text"
                    value={mConf1}
                    onChange={(e) => setMConf1(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    2nd Confirmed By
                  </label>
                  <input
                    type="text"
                    value={mConf2}
                    onChange={(e) => setMConf2(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Remark
                  </label>
                  <input
                    type="text"
                    value={mRemark}
                    onChange={(e) => setMRemark(e.target.value)}
                    placeholder="Optional remark"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1]"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={closeUnitModal}
                  className="px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white rounded-md transition-colors cursor-pointer"
                >
                  {modalMode === 'EDIT' ? 'Save Changes' : 'Add Master Unit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* In-App Delete Confirmation Modal */}
      {deleteConfirm && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-master-confirm-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-red-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <h2 id="delete-master-confirm-title" className="text-sm font-bold">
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
