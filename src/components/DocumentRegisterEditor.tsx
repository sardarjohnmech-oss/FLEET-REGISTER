import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUpZA,
  Check,
  ChevronDown,
  Filter,
  Plus,
  RotateCw,
  Search,
  Upload,
  X,
} from 'lucide-react';
import {
  DOCUMENT_TYPES,
  DocumentRecord,
  DocumentType,
  EnrichedDocumentUnit,
  ExpiryBucket,
  FleetWorkbookData,
  GlobalFilters,
} from '../types/fleet';
import {
  formatCompactDate,
  formatDisplayDate,
  getMonthBoundaries,
  parseFleetDate,
  toISODate,
} from '../utils/dateUtils';
import {
  createEmptyDocsMap,
  getAllRegisterExpiryValues,
  getBucketBadgeClasses,
  inferMake,
  inferModel,
  resolveEnrichedUnits,
} from '../utils/fleetEngine';
import { DocumentAlertFilter } from './DocumentRegisterTopBar';

interface DocumentRegisterEditorProps {
  data: FleetWorkbookData;
  filters: GlobalFilters;
  alertFilter: DocumentAlertFilter;
  highlightedUnitId: string | null;
  onClearHighlight: () => void;
  onUpdateDocumentDate: (
    docId: string,
    docType: DocumentType,
    newValue: string
  ) => void;
  onUpdateDocumentRecord: (
    docId: string,
    patch: Partial<DocumentRecord>
  ) => void;
  onAddDocumentUnit: (newUnit: Omit<DocumentRecord, 'id' | 'slNo'>) => void;
  onImportDocuments: (files: File[]) => void;
}

type EditableTextField =
  | 'branch'
  | 'make'
  | 'hireSub'
  | 'company'
  | 'category'
  | 'description'
  | 'regNo'
  | 'model'
  | 'ivmsInstalledBy'
  | 'dfmsInstalledBy2';

type ColumnDef =
  | { key: 'slNo'; label: string; kind: 'slNo'; minW: string; align: 'center' | 'left' }
  | {
      key: EditableTextField;
      label: string;
      kind: 'text';
      minW: string;
      align: 'center' | 'left';
      mono?: boolean;
    }
  | {
      key: DocumentType;
      label: string;
      kind: 'doc';
      minW: string;
      align: 'center';
    }
  | {
      key: 'mobDate';
      label: string;
      kind: 'mobDate';
      minW: string;
      align: 'center';
    };

const REGISTER_COLUMNS: ColumnDef[] = [
  { key: 'slNo', label: 'SL NO', kind: 'slNo', minW: 'min-w-[68px]', align: 'center' },
  { key: 'branch', label: 'BRANCH', kind: 'text', minW: 'min-w-[96px]', align: 'center', mono: true },
  { key: 'make', label: 'MAKE', kind: 'text', minW: 'min-w-[110px]', align: 'left' },
  { key: 'hireSub', label: 'Hire/Sub', kind: 'text', minW: 'min-w-[92px]', align: 'center' },
  { key: 'company', label: 'VENDER', kind: 'text', minW: 'min-w-[155px]', align: 'left' },
  { key: 'category', label: 'CATEGORY', kind: 'text', minW: 'min-w-[175px]', align: 'left' },
  {
    key: 'description',
    label: 'VEH / EQPT DESCRIPTION',
    kind: 'text',
    minW: 'min-w-[235px]',
    align: 'left',
  },
  { key: 'regNo', label: 'REG NO', kind: 'text', minW: 'min-w-[105px]', align: 'left', mono: true },
  { key: 'model', label: 'MODEL', kind: 'text', minW: 'min-w-[110px]', align: 'left', mono: true },
  { key: 'ROP', label: 'ROP', kind: 'doc', minW: 'min-w-[96px]', align: 'center' },
  { key: 'RAS', label: 'RAS', kind: 'doc', minW: 'min-w-[96px]', align: 'center' },
  { key: 'VOC', label: 'VOC', kind: 'doc', minW: 'min-w-[96px]', align: 'center' },
  { key: 'DFMS', label: 'DFMS', kind: 'doc', minW: 'min-w-[96px]', align: 'center' },
  { key: 'TP', label: 'TP', kind: 'doc', minW: 'min-w-[96px]', align: 'center' },
  { key: 'Load Test', label: 'Load Test', kind: 'doc', minW: 'min-w-[104px]', align: 'center' },
  { key: 'WIRE ROPE', label: 'WIRE ROPE', kind: 'doc', minW: 'min-w-[106px]', align: 'center' },
  {
    key: 'HAND RAIL MPI',
    label: 'HAND RAIL MPI',
    kind: 'doc',
    minW: 'min-w-[128px]',
    align: 'center',
  },
  { key: 'MPI', label: 'MPI', kind: 'doc', minW: 'min-w-[96px]', align: 'center' },
  { key: 'IVMS', label: 'IVMS', kind: 'doc', minW: 'min-w-[96px]', align: 'center' },
  {
    key: 'Technical Specifcation',
    label: 'Technical Specifcation',
    kind: 'doc',
    minW: 'min-w-[168px]',
    align: 'center',
  },
  { key: 'Civil Defance', label: 'Civil Defance', kind: 'doc', minW: 'min-w-[120px]', align: 'center' },
  {
    key: 'Relife Value',
    label: 'Relife Value',
    kind: 'doc',
    minW: 'min-w-[112px]',
    align: 'center',
  },
  {
    key: 'ivmsInstalledBy',
    label: 'IVMS INSTALLED BY',
    kind: 'text',
    minW: 'min-w-[148px]',
    align: 'center',
  },
  {
    key: 'dfmsInstalledBy2',
    label: 'DFMS INSTALLED BY2',
    kind: 'text',
    minW: 'min-w-[158px]',
    align: 'center',
  },
  {
    key: 'SPEED LIMITER',
    label: 'SPEED LIMITER',
    kind: 'doc',
    minW: 'min-w-[124px]',
    align: 'center',
  },
  {
    key: 'Center of Gravity',
    label: 'Center of Gravity',
    kind: 'doc',
    minW: 'min-w-[140px]',
    align: 'center',
  },
  { key: 'mobDate', label: 'MOB DATE', kind: 'mobDate', minW: 'min-w-[104px]', align: 'center' },
];

type DocQuickStatus = 'ALL' | 'EXPIRED' | 'THIS_MONTH' | 'VALID' | 'NON_DATE';

interface ColumnFilterState {
  selectedValues?: string[];
  docStatus?: DocQuickStatus;
}

function classifyByCurrentDate(
  rawDate: string | undefined | null,
  todayISO: string,
  monthEnd: string,
  nextMonthEnd: string
): ExpiryBucket | null {
  const iso = parseFleetDate(rawDate);
  if (!iso) return null;
  if (iso < todayISO) return 'Expired before month';
  if (iso >= todayISO && iso <= monthEnd) return 'Expiring in month';
  if (iso > monthEnd && iso <= nextMonthEnd) return 'Expiring next month';
  return 'Valid later';
}

function resolveTextFieldValue(
  u: EnrichedDocumentUnit,
  field: EditableTextField
): string {
  const rec = u.docRecord;
  switch (field) {
    case 'branch':
      return u.resolvedBranch;
    case 'make':
      return rec.make || inferMake(rec.description);
    case 'hireSub':
      return rec.hireSub || u.resolvedEquipmentType;
    case 'company':
      return u.resolvedVendor;
    case 'category':
      return rec.category || u.resolvedCategory;
    case 'description':
      return rec.description;
    case 'regNo':
      return rec.regNo;
    case 'model':
      return rec.model || inferModel(rec.description, rec.unitNumber);
    case 'ivmsInstalledBy':
      return rec.ivmsInstalledBy || '*';
    case 'dfmsInstalledBy2':
      return rec.dfmsInstalledBy2 || '*';
  }
}

function getColumnFilterDisplayValue(
  u: EnrichedDocumentUnit,
  col: ColumnDef
): string {
  const rec = u.docRecord;
  if (col.kind === 'slNo') return String(rec.slNo);
  if (col.kind === 'text') return resolveTextFieldValue(u, col.key);
  if (col.kind === 'mobDate') {
    const raw = rec.mobDate || '*';
    return parseFleetDate(raw) ? formatCompactDate(raw) : raw || '*';
  }
  const raw = rec.docs[col.key] || '*';
  return parseFleetDate(raw) ? formatCompactDate(raw) : raw || '*';
}

function getColumnSortValue(
  u: EnrichedDocumentUnit,
  col: ColumnDef
): string | number {
  const rec = u.docRecord;
  if (col.kind === 'slNo') return rec.slNo;
  if (col.kind === 'text') return resolveTextFieldValue(u, col.key).toLowerCase();
  const raw = col.kind === 'mobDate' ? rec.mobDate || '*' : rec.docs[col.key] || '*';
  const iso = parseFleetDate(raw);
  return iso ? `0_${iso}` : `1_${raw}`;
}

export const DocumentRegisterEditor: React.FC<DocumentRegisterEditorProps> = ({
  data,
  filters,
  alertFilter,
  highlightedUnitId,
  onClearHighlight,
  onUpdateDocumentDate,
  onUpdateDocumentRecord,
  onAddDocumentUnit,
  onImportDocuments,
}) => {
  const [editingCell, setEditingCell] = useState<{
    docId: string;
    colKey: string;
    mode: 'date' | 'mobDate' | 'text';
    docType?: DocumentType;
    textField?: EditableTextField;
  } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  // Excel-style column header filtering & sorting state
  const [columnFilters, setColumnFilters] = useState<
    Record<string, ColumnFilterState>
  >({});
  const [sortState, setSortState] = useState<{
    colKey: string;
    dir: 'asc' | 'desc';
  } | null>(null);
  const [openHeaderCol, setOpenHeaderCol] = useState<string | null>(null);
  const [headerValueSearch, setHeaderValueSearch] = useState('');

  // Add form state
  const [newBranch, setNewBranch] = useState('PLS00015');
  const [newMake, setNewMake] = useState('');
  const [newHireSub, setNewHireSub] = useState('P&E');
  const [newCompany, setNewCompany] = useState('STS');
  const [newCategory, setNewCategory] = useState('LIGHT VEHICLE');
  const [newDesc, setNewDesc] = useState('');
  const [newRegNo, setNewRegNo] = useState('');
  const [newModel, setNewModel] = useState('');
  const [newIvmsBy, setNewIvmsBy] = useState('');
  const [newDfmsBy2, setNewDfmsBy2] = useState('');
  const [newMobDate, setNewMobDate] = useState('');
  const [newDocs, setNewDocs] = useState<Record<DocumentType, string>>(
    createEmptyDocsMap()
  );

  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const headerPopoverRef = useRef<HTMLDivElement | null>(null);
  const docImportInputRef = useRef<HTMLInputElement>(null);

  const { todayISO, monthEnd, nextMonthEnd } = useMemo(() => {
    const now = new Date();
    const boundaries = getMonthBoundaries(now.getMonth(), now.getFullYear());
    return {
      todayISO: toISODate(now),
      monthEnd: boundaries.monthEnd,
      nextMonthEnd: boundaries.nextMonthEnd,
    };
  }, []);

  const enriched = useMemo(() => resolveEnrichedUnits(data), [data]);

  // Close open header dropdown on outside click or Escape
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

  // Distinct values for currently opened column filter dropdown
  const openColumnOptions = useMemo(() => {
    if (!openHeaderCol) return [];
    const col = REGISTER_COLUMNS.find((c) => c.key === openHeaderCol);
    if (!col) return [];
    const set = new Set<string>();
    for (const u of enriched) {
      set.add(getColumnFilterDisplayValue(u, col));
    }
    return Array.from(set).sort((a, b) => {
      if (col.kind === 'slNo') return Number(a) - Number(b);
      if (a === '*' && b !== '*') return 1;
      if (b === '*' && a !== '*') return -1;
      return a.localeCompare(b);
    });
  }, [openHeaderCol, enriched]);

  const activeHeaderFilterCount = useMemo(() => {
    return Object.values(columnFilters).filter(
      (cf) =>
        cf.selectedValues !== undefined ||
        (cf.docStatus !== undefined && cf.docStatus !== 'ALL')
    ).length;
  }, [columnFilters]);

  const filteredRows = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();

    const list = enriched.filter((u) => {
      const rec = u.docRecord;
      const resolvedMake = rec.make || inferMake(rec.description);
      const resolvedModel = rec.model || inferModel(rec.description, rec.unitNumber);
      const resolvedHire = rec.hireSub || u.resolvedEquipmentType;
      const resolvedCat = rec.category || u.resolvedCategory;

      if (q) {
        const hay = `${u.resolvedBranch} ${rec.unitNumber} ${rec.regNo} ${rec.description} ${u.resolvedVendor} ${resolvedMake} ${resolvedModel} ${resolvedCat} ${resolvedHire}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (alertFilter === 'EXPIRED_NOW') {
        const hasExpired = getAllRegisterExpiryValues(rec).some((raw) => {
          const iso = parseFleetDate(raw);
          return iso !== null && iso < todayISO;
        });
        if (!hasExpired) return false;
      }

      if (alertFilter === 'EXPIRING_THIS_MONTH') {
        const hasThisMonth = getAllRegisterExpiryValues(rec).some((raw) => {
          const iso = parseFleetDate(raw);
          return iso !== null && iso >= todayISO && iso <= monthEnd;
        });
        if (!hasThisMonth) return false;
      }

      // Per-column header filters
      for (const col of REGISTER_COLUMNS) {
        const cf = columnFilters[col.key];
        if (!cf) continue;

        if (cf.docStatus && cf.docStatus !== 'ALL' && col.kind === 'doc') {
          const raw = rec.docs[col.key] || '*';
          const iso = parseFleetDate(raw);
          if (cf.docStatus === 'EXPIRED' && !(iso && iso < todayISO)) {
            return false;
          }
          if (
            cf.docStatus === 'THIS_MONTH' &&
            !(iso && iso >= todayISO && iso <= monthEnd)
          ) {
            return false;
          }
          if (cf.docStatus === 'VALID' && !(iso && iso > monthEnd)) {
            return false;
          }
          if (cf.docStatus === 'NON_DATE' && iso !== null) {
            return false;
          }
        }

        if (cf.selectedValues !== undefined) {
          const disp = getColumnFilterDisplayValue(u, col);
          if (!cf.selectedValues.includes(disp)) {
            return false;
          }
        }
      }

      return true;
    });

    if (sortState) {
      const col = REGISTER_COLUMNS.find((c) => c.key === sortState.colKey);
      if (col) {
        const dirMult = sortState.dir === 'asc' ? 1 : -1;
        return [...list].sort((a, b) => {
          const va = getColumnSortValue(a, col);
          const vb = getColumnSortValue(b, col);
          if (typeof va === 'number' && typeof vb === 'number') {
            return (va - vb) * dirMult;
          }
          return String(va).localeCompare(String(vb)) * dirMult;
        });
      }
    }

    return list;
  }, [
    enriched,
    filters.searchQuery,
    alertFilter,
    todayISO,
    monthEnd,
    columnFilters,
    sortState,
  ]);

  useEffect(() => {
    if (highlightedUnitId && rowRefs.current[highlightedUnitId]) {
      rowRefs.current[highlightedUnitId]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [highlightedUnitId]);

  const startDateEdit = (
    docId: string,
    colKey: string,
    currentVal: string,
    mode: 'date' | 'mobDate',
    docType?: DocumentType
  ) => {
    const iso = parseFleetDate(currentVal);
    setEditingCell({ docId, colKey, mode, docType });
    setEditValue(iso || '');
    if (highlightedUnitId) onClearHighlight();
  };

  const startTextEdit = (
    docId: string,
    colKey: EditableTextField,
    currentVal: string
  ) => {
    setEditingCell({
      docId,
      colKey,
      mode: 'text',
      textField: colKey,
    });
    setEditValue(currentVal === '—' ? '' : currentVal);
    if (highlightedUnitId) onClearHighlight();
  };

  const commitEdit = (rec: DocumentRecord, overrideVal?: string) => {
    if (!editingCell) return;
    const rawSaved =
      overrideVal !== undefined ? overrideVal : editValue.trim() || '*';

    if (editingCell.mode === 'date' && editingCell.docType) {
      onUpdateDocumentDate(editingCell.docId, editingCell.docType, rawSaved);
    } else if (editingCell.mode === 'mobDate') {
      onUpdateDocumentRecord(editingCell.docId, {
        mobDate: rawSaved === '*' ? '' : rawSaved,
      });
    } else if (editingCell.mode === 'text' && editingCell.textField) {
      const val = overrideVal !== undefined ? overrideVal : editValue.trim();
      const field = editingCell.textField;
      if (field === 'branch') {
        onUpdateDocumentRecord(editingCell.docId, {
          branch: val.toUpperCase() || 'PLS00015',
        });
      } else if (field === 'regNo') {
        onUpdateDocumentRecord(editingCell.docId, {
          regNo: val.toUpperCase() || 'NIL',
        });
      } else if (field === 'company') {
        onUpdateDocumentRecord(editingCell.docId, {
          company: val || 'STS',
        });
      } else if (field === 'description') {
        onUpdateDocumentRecord(editingCell.docId, {
          description: val.toUpperCase() || 'UNSPECIFIED',
        });
      } else if (field === 'make') {
        onUpdateDocumentRecord(editingCell.docId, { make: val.toUpperCase() });
      } else if (field === 'hireSub') {
        onUpdateDocumentRecord(editingCell.docId, { hireSub: val.toUpperCase() });
      } else if (field === 'category') {
        onUpdateDocumentRecord(editingCell.docId, { category: val.toUpperCase() });
      } else if (field === 'model') {
        onUpdateDocumentRecord(editingCell.docId, { model: val.toUpperCase() });
      } else if (field === 'ivmsInstalledBy') {
        onUpdateDocumentRecord(editingCell.docId, { ivmsInstalledBy: val });
      } else if (field === 'dfmsInstalledBy2') {
        onUpdateDocumentRecord(editingCell.docId, { dfmsInstalledBy2: val });
      }
    }

    setEditingCell(null);
  };

  const toggleHeaderValue = (colKey: string, val: string, allOptions: string[]) => {
    setColumnFilters((prev) => {
      const current = prev[colKey]?.selectedValues ?? allOptions;
      const exists = current.includes(val);
      const next = exists
        ? current.filter((v) => v !== val)
        : [...current, val];
      const nextState: ColumnFilterState = {
        ...(prev[colKey] || {}),
        selectedValues: next.length === allOptions.length ? undefined : next,
      };
      if (
        nextState.selectedValues === undefined &&
        (!nextState.docStatus || nextState.docStatus === 'ALL')
      ) {
        const clone = { ...prev };
        delete clone[colKey];
        return clone;
      }
      return { ...prev, [colKey]: nextState };
    });
  };

  const setColumnDocStatus = (colKey: string, status: DocQuickStatus) => {
    setColumnFilters((prev) => {
      const nextState: ColumnFilterState = {
        ...(prev[colKey] || {}),
        docStatus: status === 'ALL' ? undefined : status,
      };
      if (
        nextState.selectedValues === undefined &&
        (!nextState.docStatus || nextState.docStatus === 'ALL')
      ) {
        const clone = { ...prev };
        delete clone[colKey];
        return clone;
      }
      return { ...prev, [colKey]: nextState };
    });
  };

  const clearColumnFilter = (colKey: string) => {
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
    setNewBranch('PLS00015');
    setNewMake('');
    setNewHireSub('P&E');
    setNewCompany('STS');
    setNewCategory('LIGHT VEHICLE');
    setNewDesc('');
    setNewRegNo('');
    setNewModel('');
    setNewIvmsBy('');
    setNewDfmsBy2('');
    setNewMobDate('');
    setNewDocs(createEmptyDocsMap());
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newModel.trim() && !newRegNo.trim() && !newDesc.trim()) return;

    onAddDocumentUnit({
      branch: newBranch.trim().toUpperCase() || 'PLS00015',
      company: newCompany.trim() || 'STS',
      unitNumber: newModel.trim().toUpperCase() || 'NIL',
      regNo: newRegNo.trim().toUpperCase() || 'NIL',
      description: newDesc.trim().toUpperCase() || 'UNSPECIFIED',
      make: newMake.trim().toUpperCase() || undefined,
      hireSub: newHireSub.trim().toUpperCase() || undefined,
      category: newCategory.trim().toUpperCase() || undefined,
      model: newModel.trim().toUpperCase() || undefined,
      ivmsInstalledBy: newIvmsBy.trim() || undefined,
      dfmsInstalledBy2: newDfmsBy2.trim() || undefined,
      mobDate: newMobDate || undefined,
      docs: newDocs,
    });

    resetModalForm();
    setShowAddModal(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200/90 rounded-lg p-4 shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-[#16A34A]">
            Document Register Editor (DOCUMENTS)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Showing <span className="font-mono-tabular font-semibold text-slate-700">{filteredRows.length}</span> of{' '}
            <span className="font-mono-tabular font-semibold text-slate-700">{enriched.length}</span> units · Use column header filter arrows to sort/filter, or click any cell to edit.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
          <input
            ref={docImportInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            multiple
            onChange={(e) => {
              const files = e.target.files ? Array.from(e.target.files) : [];
              if (files.length > 0) {
                onImportDocuments(files);
                e.target.value = '';
              }
            }}
            className="hidden"
            aria-label="Import Document Register Excel or CSV files"
          />
          <button
            type="button"
            onClick={() => docImportInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
            <span>Import Documents (.xlsx/.csv)</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 border-b-2 border-[#B38600] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Unit Row</span>
          </button>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto fleet-scroll max-h-[calc(100vh-220px)] overflow-y-auto">
          <table className="w-max min-w-full text-[11px] border-collapse">
            <thead className="sticky top-0 z-20 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200]">
              <tr>
                {REGISTER_COLUMNS.map((col, colIdx) => {
                  const cf = columnFilters[col.key];
                  const isFiltered = Boolean(
                    cf &&
                      (cf.selectedValues !== undefined ||
                        (cf.docStatus && cf.docStatus !== 'ALL'))
                  );
                  const isSorted = sortState?.colKey === col.key;
                  const isOpen = openHeaderCol === col.key;
                  const anchorRight = colIdx >= REGISTER_COLUMNS.length - 5;

                  const filteredOptions = isOpen
                    ? openColumnOptions.filter((v) =>
                        headerValueSearch.trim()
                          ? v.toLowerCase().includes(headerValueSearch.trim().toLowerCase())
                          : true
                      )
                    : [];
                  const currentSelection =
                    columnFilters[col.key]?.selectedValues ?? openColumnOptions;

                  return (
                    <th
                      key={col.key}
                      className={`relative py-2 px-2 font-semibold whitespace-nowrap select-none ${col.minW} ${
                        colIdx > 0 ? 'border-l border-slate-900/15' : ''
                      }`}
                    >
                      <div
                        className={`flex items-center gap-1.5 ${
                          col.align === 'center' ? 'justify-between' : 'justify-between'
                        }`}
                      >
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
                              setOpenHeaderCol(null);
                            } else {
                              setHeaderValueSearch('');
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
                                sortState?.colKey === col.key && sortState.dir === 'asc'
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
                                sortState?.colKey === col.key && sortState.dir === 'desc'
                                  ? 'bg-[#FFC000] border-[#B38600] text-slate-950'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              <ArrowUpZA className="w-3.5 h-3.5" />
                              <span>Sort Z-A</span>
                            </button>
                          </div>

                          {/* Expiry quick filters for compliance date columns */}
                          {col.kind === 'doc' && (
                            <div className="py-2 border-b border-slate-200 space-y-1">
                              <div className="text-[10px] font-semibold text-slate-500 uppercase tracking-wide">
                                Expiry Status
                              </div>
                              <div className="grid grid-cols-2 gap-1">
                                {(
                                  [
                                    ['ALL', 'All'],
                                    ['EXPIRED', 'Expired (< Today)'],
                                    ['THIS_MONTH', 'This Month'],
                                    ['VALID', 'Valid Later'],
                                  ] as Array<[DocQuickStatus, string]>
                                ).map(([statusKey, label]) => {
                                  const activeStatus =
                                    (columnFilters[col.key]?.docStatus || 'ALL') ===
                                    statusKey;
                                  return (
                                    <button
                                      key={statusKey}
                                      type="button"
                                      onClick={() =>
                                        setColumnDocStatus(col.key, statusKey)
                                      }
                                      className={`py-1 px-1.5 text-[10px] font-semibold rounded border text-left truncate cursor-pointer ${
                                        activeStatus
                                          ? 'bg-slate-900 text-[#FFC000] border-slate-900'
                                          : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                                      }`}
                                    >
                                      {label}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          )}

                          {/* Search + Distinct Value Checkboxes */}
                          <div className="pt-2 space-y-1.5">
                            <div className="relative">
                              <Search className="w-3 h-3 text-slate-400 absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
                              <input
                                type="text"
                                value={headerValueSearch}
                                onChange={(e) => setHeaderValueSearch(e.target.value)}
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
                                    [col.key]: {
                                      ...(prev[col.key] || {}),
                                      selectedValues: [],
                                    },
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
                                  const checked = currentSelection.includes(val);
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
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={REGISTER_COLUMNS.length}
                    className="py-12 text-center text-sm text-slate-500"
                  >
                    No document records match your active filters.
                  </td>
                </tr>
              ) : (
                filteredRows.map((u) => {
                  const rec = u.docRecord;
                  const isHighlighted = highlightedUnitId === rec.id;

                  return (
                    <tr
                      key={rec.id}
                      ref={(el) => {
                        rowRefs.current[rec.id] = el;
                      }}
                      className={`transition-colors ${
                        isHighlighted
                          ? 'bg-[#E0F2FE]/60 ring-2 ring-inset ring-[#0096D1]'
                          : 'hover:bg-[#F4F7FA]'
                      }`}
                    >
                      {REGISTER_COLUMNS.map((col, colIdx) => {
                        const anchorRight = colIdx >= REGISTER_COLUMNS.length - 5;

                        if (col.kind === 'slNo') {
                          return (
                            <td
                              key={col.key}
                              className="py-1.5 px-2 text-center font-mono-tabular text-slate-500 whitespace-nowrap"
                            >
                              {rec.slNo}
                            </td>
                          );
                        }

                        if (col.kind === 'text') {
                          const val = resolveTextFieldValue(u, col.key);
                          const isEditing =
                            editingCell?.docId === rec.id &&
                            editingCell?.colKey === col.key;
                          const isPlaceholder = val === '*' || val === '—';

                          return (
                            <td
                              key={col.key}
                              onClick={() => {
                                if (!isEditing) startTextEdit(rec.id, col.key, val);
                              }}
                              title={`${col.label}: ${val} — Click to edit`}
                              className={`relative py-1.5 px-2 border-l border-slate-100 cursor-pointer whitespace-nowrap max-w-[260px] truncate hover:ring-1 hover:ring-inset hover:ring-[#0096D1] ${
                                col.align === 'center' ? 'text-center' : 'text-left'
                              } ${col.mono ? 'font-mono-tabular' : ''} ${
                                isPlaceholder
                                  ? 'text-slate-400'
                                  : col.key === 'description' || col.key === 'model'
                                    ? 'text-slate-900 font-medium'
                                    : 'text-slate-700'
                              }`}
                            >
                              {val}

                              {isEditing && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className={`absolute ${
                                    anchorRight ? 'right-0' : 'left-0'
                                  } top-full mt-1 z-40 bg-white border border-[#0096D1] rounded-md shadow-lg p-1.5 flex items-center gap-1 min-w-[220px]`}
                                >
                                  <input
                                    type="text"
                                    autoFocus
                                    value={editValue}
                                    onChange={(e) => setEditValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') commitEdit(rec);
                                      if (e.key === 'Escape') setEditingCell(null);
                                    }}
                                    className="flex-1 h-7 px-2 text-xs border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-[#0096D1]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => commitEdit(rec)}
                                    title="Save"
                                    className="p-1 bg-[#16A34A] text-white rounded hover:bg-[#15803D] transition-colors cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => commitEdit(rec, '*')}
                                    title="Set *"
                                    className="px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded hover:bg-slate-200 cursor-pointer"
                                  >
                                    *
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingCell(null)}
                                    title="Cancel"
                                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                            </td>
                          );
                        }

                        if (col.kind === 'mobDate') {
                          const raw = rec.mobDate || '*';
                          const hasDate = Boolean(parseFleetDate(raw));
                          const isEditing =
                            editingCell?.docId === rec.id &&
                            editingCell?.colKey === 'mobDate';

                          return (
                            <td
                              key={col.key}
                              onClick={() => {
                                if (!isEditing) {
                                  startDateEdit(rec.id, 'mobDate', raw, 'mobDate');
                                }
                              }}
                              title={
                                hasDate
                                  ? `MOB DATE: ${formatDisplayDate(raw)} — Click to edit`
                                  : 'Click to set Mobilization Date'
                              }
                              className={`relative py-1.5 px-2 text-center font-mono-tabular whitespace-nowrap border-l border-slate-100 cursor-pointer transition-colors hover:ring-1 hover:ring-inset hover:ring-[#0096D1] ${
                                hasDate ? 'text-slate-800 font-medium' : 'text-slate-400'
                              }`}
                            >
                              {hasDate ? formatCompactDate(raw) : raw || '*'}

                              {isEditing && (
                                <div
                                  onClick={(e) => e.stopPropagation()}
                                  className="absolute right-0 top-full mt-1 z-40 bg-white border border-[#0096D1] rounded-md shadow-lg p-1.5 flex items-center gap-1 min-w-[205px]"
                                >
                                  <input
                                    type="date"
                                    autoFocus
                                    value={editValue}
                                    onChange={(e) => setEditValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') commitEdit(rec);
                                      if (e.key === 'Escape') setEditingCell(null);
                                    }}
                                    className="h-7 px-1.5 text-xs border border-slate-300 rounded font-mono-tabular text-slate-900 focus:outline-none focus:border-[#0096D1]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => commitEdit(rec)}
                                    title="Save Date"
                                    className="p-1 bg-[#16A34A] text-white rounded hover:bg-[#15803D] transition-colors cursor-pointer"
                                  >
                                    <Check className="w-3 h-3" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => commitEdit(rec, '*')}
                                    title="Clear (*)"
                                    className="px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded hover:bg-slate-200 cursor-pointer"
                                  >
                                    *
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingCell(null)}
                                    title="Cancel"
                                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              )}
                            </td>
                          );
                        }

                        // Compliance date cell (unified DocumentType)
                        const raw = rec.docs[col.key] || '*';
                        const isEditing =
                          editingCell?.docId === rec.id &&
                          editingCell?.colKey === col.key;
                        const bucket = classifyByCurrentDate(
                          raw,
                          todayISO,
                          monthEnd,
                          nextMonthEnd
                        );
                        const badge = bucket ? getBucketBadgeClasses(bucket) : null;

                        return (
                          <td
                            key={col.key}
                            onClick={() => {
                              if (!isEditing) {
                                startDateEdit(rec.id, col.key, raw, 'date', col.key);
                              }
                            }}
                            title={
                              bucket
                                ? `${col.label}: ${formatDisplayDate(raw)} — Click to edit`
                                : `${col.label}: Click to edit expiry date`
                            }
                            className={`relative py-1.5 px-1.5 text-center font-mono-tabular whitespace-nowrap border-l border-slate-100 cursor-pointer transition-colors hover:ring-1 hover:ring-inset hover:ring-[#0096D1] ${
                              badge
                                ? `${badge.bg} ${badge.text} font-medium`
                                : 'text-slate-400'
                            }`}
                          >
                            {bucket ? formatCompactDate(raw) : raw || '*'}

                            {isEditing && (
                              <div
                                onClick={(e) => e.stopPropagation()}
                                className={`absolute ${
                                  anchorRight ? 'right-0' : 'left-0'
                                } top-full mt-1 z-40 bg-white border border-[#0096D1] rounded-md shadow-lg p-1.5 flex items-center gap-1 min-w-[205px]`}
                              >
                                <input
                                  type="date"
                                  autoFocus
                                  value={editValue}
                                  onChange={(e) => setEditValue(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') commitEdit(rec);
                                    if (e.key === 'Escape') setEditingCell(null);
                                  }}
                                  className="h-7 px-1.5 text-xs border border-slate-300 rounded font-mono-tabular text-slate-900 focus:outline-none focus:border-[#0096D1]"
                                />
                                <button
                                  type="button"
                                  onClick={() => commitEdit(rec)}
                                  title="Save Date"
                                  className="p-1 bg-[#16A34A] text-white rounded hover:bg-[#15803D] transition-colors cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => commitEdit(rec, '*')}
                                  title="Set N/A (*)"
                                  className="px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded hover:bg-slate-200 cursor-pointer"
                                >
                                  *
                                </button>
                                <button
                                  type="button"
                                  onClick={() => commitEdit(rec, 'AV')}
                                  title="Set AV"
                                  className="px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded hover:bg-slate-200 cursor-pointer"
                                >
                                  AV
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCell(null)}
                                  title="Cancel"
                                  className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            )}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add New Unit Modal */}
      {showAddModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-doc-unit-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200] flex items-center justify-between">
              <h2 id="add-doc-unit-title" className="text-sm font-bold">
                Add New Unit to Document Register
              </h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-800 hover:text-slate-950 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddSubmit} className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    BRANCH
                  </label>
                  <input
                    type="text"
                    value={newBranch}
                    onChange={(e) => setNewBranch(e.target.value)}
                    placeholder="e.g. PLS00015"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    MAKE
                  </label>
                  <input
                    type="text"
                    value={newMake}
                    onChange={(e) => setNewMake(e.target.value)}
                    placeholder="e.g. TOYOTA"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Hire/Sub
                  </label>
                  <input
                    type="text"
                    value={newHireSub}
                    onChange={(e) => setNewHireSub(e.target.value)}
                    placeholder="e.g. P&E or HIRE"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    VENDER
                  </label>
                  <input
                    type="text"
                    value={newCompany}
                    onChange={(e) => setNewCompany(e.target.value)}
                    required
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    CATEGORY
                  </label>
                  <input
                    type="text"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    placeholder="e.g. LIGHT VEHICLE"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    REG NO
                  </label>
                  <input
                    type="text"
                    value={newRegNo}
                    onChange={(e) => setNewRegNo(e.target.value)}
                    placeholder="e.g. 4412/M.R"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    MODEL
                  </label>
                  <input
                    type="text"
                    value={newModel}
                    onChange={(e) => setNewModel(e.target.value)}
                    placeholder="e.g. HILUX / VT-901"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    VEH / EQPT DESCRIPTION
                  </label>
                  <input
                    type="text"
                    value={newDesc}
                    onChange={(e) => setNewDesc(e.target.value)}
                    placeholder="e.g. PICKUP D/C TOYOTA HILUX"
                    required
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    IVMS INSTALLED BY
                  </label>
                  <input
                    type="text"
                    value={newIvmsBy}
                    onChange={(e) => setNewIvmsBy(e.target.value)}
                    placeholder="e.g. STS"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    DFMS INSTALLED BY2
                  </label>
                  <input
                    type="text"
                    value={newDfmsBy2}
                    onChange={(e) => setNewDfmsBy2(e.target.value)}
                    placeholder="e.g. STS"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    MOB DATE
                  </label>
                  <input
                    type="date"
                    value={newMobDate}
                    onChange={(e) => setNewMobDate(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
                  />
                </div>
              </div>

              <div className="border-t border-slate-200 pt-3">
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  Initial Compliance Expiry Dates (leave blank for *)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {DOCUMENT_TYPES.map((dt) => {
                    const val = newDocs[dt] || '*';
                    return (
                      <div key={dt}>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5 truncate">
                          {dt}
                        </label>
                        <input
                          type="date"
                          value={val === '*' ? '' : val}
                          onChange={(e) =>
                            setNewDocs({
                              ...newDocs,
                              [dt]: e.target.value || '*',
                            })
                          }
                          className="w-full h-8 px-2 text-xs border border-slate-300 rounded font-mono-tabular focus:outline-none focus:ring-1 focus:ring-[#0096D1] focus:border-[#0096D1]"
                        />
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-md transition-colors cursor-pointer"
                >
                  Save Unit to Register
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
