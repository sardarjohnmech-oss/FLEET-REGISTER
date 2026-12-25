import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownAZ,
  ArrowUpZA,
  Check,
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
  findDuplicateDocumentUnit,
  getAllRegisterExpiryValues,
  getBucketBadgeClasses,
  inferMake,
  resolveEnrichedUnits,
} from '../utils/fleetEngine';
import { DocumentAlertFilter } from './DocumentRegisterTopBar';
import { HeaderPopoverPortal } from './HeaderPopoverPortal';

interface DocumentRegisterEditorProps {
  data: FleetWorkbookData;
  filters: GlobalFilters;
  alertFilter: DocumentAlertFilter;
  highlightedTarget: {
    unitId: string;
    docType?: DocumentType;
    nonce: number;
  } | null;
  isUnlocked: boolean;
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
  onDeleteDocumentUnits: (docIds: string[]) => void;
  onImportDocuments: (files: File[]) => void;
}

type EditableTextField =
  | 'branch'
  | 'unitNumber'
  | 'regNo'
  | 'hireSub'
  | 'company'
  | 'make'
  | 'description'
  | 'model'
  | 'category'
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
  { key: 'unitNumber', label: 'FLEET NO', kind: 'text', minW: 'min-w-[100px]', align: 'left', mono: true },
  { key: 'regNo', label: 'REG NO', kind: 'text', minW: 'min-w-[105px]', align: 'left', mono: true },
  { key: 'hireSub', label: 'STS/HIRE/SUB', kind: 'text', minW: 'min-w-[116px]', align: 'center' },
  { key: 'company', label: 'VENDER', kind: 'text', minW: 'min-w-[155px]', align: 'left' },
  { key: 'make', label: 'MAKE', kind: 'text', minW: 'min-w-[110px]', align: 'left' },
  {
    key: 'description',
    label: 'VEH / EQPT DESCRIPTION',
    kind: 'text',
    minW: 'min-w-[235px]',
    align: 'left',
  },
  { key: 'model', label: 'MODEL', kind: 'text', minW: 'min-w-[110px]', align: 'left', mono: true },
  { key: 'category', label: 'CATEGORY', kind: 'text', minW: 'min-w-[175px]', align: 'left' },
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
      return u.resolvedBranch || '—';
    case 'unitNumber':
      return rec.unitNumber || 'NIL';
    case 'regNo':
      return rec.regNo;
    case 'hireSub':
      return rec.hireSub || u.resolvedEquipmentType || '—';
    case 'company':
      return u.resolvedVendor || '—';
    case 'make':
      return rec.make || inferMake(rec.description);
    case 'description':
      return rec.description || '—';
    case 'model':
      return rec.model || '—';
    case 'category':
      return rec.category || u.resolvedCategory;
    case 'ivmsInstalledBy':
      return rec.ivmsInstalledBy || '*';
    case 'dfmsInstalledBy2':
      return rec.dfmsInstalledBy2 || '*';
  }
}

function getColumnFilterDisplayValue(
  u: EnrichedDocumentUnit,
  col: ColumnDef,
  autoSl?: number
): string {
  const rec = u.docRecord;
  if (col.kind === 'slNo') return String(autoSl ?? rec.slNo);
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
  col: ColumnDef,
  autoSl?: number
): string | number {
  const rec = u.docRecord;
  if (col.kind === 'slNo') return autoSl ?? rec.slNo;
  if (col.kind === 'text') return resolveTextFieldValue(u, col.key).toLowerCase();
  const raw = col.kind === 'mobDate' ? rec.mobDate || '*' : rec.docs[col.key] || '*';
  const iso = parseFleetDate(raw);
  return iso ? `0_${iso}` : `1_${raw}`;
}

export const DocumentRegisterEditor: React.FC<DocumentRegisterEditorProps> = ({
  data,
  filters,
  alertFilter,
  highlightedTarget,
  isUnlocked,
  onClearHighlight,
  onUpdateDocumentDate,
  onUpdateDocumentRecord,
  onAddDocumentUnit,
  onDeleteDocumentUnits,
  onImportDocuments,
}) => {
  const [editingCell, setEditingCell] = useState<{
    docId: string;
    colKey: string;
    mode: 'date' | 'mobDate' | 'text';
    docType?: DocumentType;
    textField?: EditableTextField;
  } | null>(null);
  const [editAnchorEl, setEditAnchorEl] = useState<HTMLElement | null>(null);
  const [editValue, setEditValue] = useState('');
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [modalMode, setModalMode] = useState<'ADD' | 'EDIT' | null>(null);
  const [editingDocId, setEditingDocId] = useState<string | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deleteConfirm, setDeleteConfirm] = useState<{
    ids: string[];
    title: string;
    message: string;
  } | null>(null);

  // Excel-style column header filtering & sorting state
  const [columnFilters, setColumnFilters] = useState<
    Record<string, ColumnFilterState>
  >({});
  const [sortState, setSortState] = useState<{
    colKey: string;
    dir: 'asc' | 'desc';
  } | null>(null);
  const [openHeaderCol, setOpenHeaderCol] = useState<string | null>(null);
  const [headerAnchorEl, setHeaderAnchorEl] = useState<HTMLElement | null>(null);
  const [headerValueSearch, setHeaderValueSearch] = useState('');

  // Add form state
  const [newBranch, setNewBranch] = useState('PLS00015');
  const [newUnitNo, setNewUnitNo] = useState('');
  const [newRegNo, setNewRegNo] = useState('');
  const [newHireSub, setNewHireSub] = useState('P&E');
  const [newCompany, setNewCompany] = useState('STS');
  const [newMake, setNewMake] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newModel, setNewModel] = useState('');
  const [newCategory, setNewCategory] = useState('LIGHT VEHICLE');
  const [newIvmsBy, setNewIvmsBy] = useState('');
  const [newDfmsBy2, setNewDfmsBy2] = useState('');
  const [newMobDate, setNewMobDate] = useState('');
  const [newDocs, setNewDocs] = useState<Record<DocumentType, string>>(
    createEmptyDocsMap()
  );

  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});
  const cellRefs = useRef<Record<string, HTMLTableCellElement | null>>({});
  const lastProcessedJumpRef = useRef<number | null>(null);
  const docImportInputRef = useRef<HTMLInputElement>(null);
  const selectAllRef = useRef<HTMLInputElement>(null);
  const highlightedUnitId = highlightedTarget?.unitId ?? null;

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

  const closeHeaderPopover = () => {
    setOpenHeaderCol(null);
    setHeaderAnchorEl(null);
  };

  const closeInlineEdit = () => {
    setEditingCell(null);
    setEditAnchorEl(null);
  };

  // Rows after search, alert cards, and all non-SL-NO column filters (used to auto-number SL NO)
  const { baseFilteredRows, autoSlMap } = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();

    const list = enriched.filter((u) => {
      const rec = u.docRecord;
      const resolvedMake = rec.make || inferMake(rec.description);
      const resolvedModel = rec.model || '';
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

      // Per-column header filters (excluding slNo which is computed from the active list)
      for (const col of REGISTER_COLUMNS) {
        if (col.kind === 'slNo') continue;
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

    const map = new Map<string, number>();
    list.forEach((u, idx) => {
      map.set(u.docRecord.id, idx + 1);
    });

    return { baseFilteredRows: list, autoSlMap: map };
  }, [enriched, filters.searchQuery, alertFilter, todayISO, monthEnd, columnFilters]);

  // Distinct values for currently opened column filter dropdown
  const openColumnOptions = useMemo(() => {
    if (!openHeaderCol) return [];
    const col = REGISTER_COLUMNS.find((c) => c.key === openHeaderCol);
    if (!col) return [];
    const set = new Set<string>();
    if (col.kind === 'slNo') {
      baseFilteredRows.forEach((u) => {
        set.add(String(autoSlMap.get(u.docRecord.id) ?? 1));
      });
    } else {
      for (const u of enriched) {
        set.add(getColumnFilterDisplayValue(u, col));
      }
    }
    return Array.from(set).sort((a, b) => {
      if (col.kind === 'slNo') return Number(a) - Number(b);
      if (a === '*' && b !== '*') return 1;
      if (b === '*' && a !== '*') return -1;
      return a.localeCompare(b);
    });
  }, [openHeaderCol, enriched, baseFilteredRows, autoSlMap]);

  const activeHeaderFilterCount = useMemo(() => {
    return Object.values(columnFilters).filter(
      (cf) =>
        cf.selectedValues !== undefined ||
        (cf.docStatus !== undefined && cf.docStatus !== 'ALL')
    ).length;
  }, [columnFilters]);

  const filteredRows = useMemo(() => {
    const slFilter = columnFilters.slNo?.selectedValues;
    const list =
      slFilter !== undefined
        ? baseFilteredRows.filter((u) =>
            slFilter.includes(String(autoSlMap.get(u.docRecord.id) ?? 1))
          )
        : baseFilteredRows;

    if (sortState) {
      const col = REGISTER_COLUMNS.find((c) => c.key === sortState.colKey);
      if (col) {
        const dirMult = sortState.dir === 'asc' ? 1 : -1;
        return [...list].sort((a, b) => {
          const va = getColumnSortValue(a, col, autoSlMap.get(a.docRecord.id));
          const vb = getColumnSortValue(b, col, autoSlMap.get(b.docRecord.id));
          if (typeof va === 'number' && typeof vb === 'number') {
            return (va - vb) * dirMult;
          }
          return String(va).localeCompare(String(vb)) * dirMult;
        });
      }
    }

    return list;
  }, [baseFilteredRows, autoSlMap, columnFilters, sortState]);

  useEffect(() => {
    if (!highlightedTarget) {
      lastProcessedJumpRef.current = null;
      return;
    }
    const { unitId, docType, nonce } = highlightedTarget;
    if (lastProcessedJumpRef.current === nonce) return;

    const targetUnit = filteredRows.find((u) => u.docRecord.id === unitId);
    if (!targetUnit) {
      if (Object.keys(columnFilters).length > 0 || sortState !== null) {
        setColumnFilters({});
        setSortState(null);
      }
      return;
    }

    lastProcessedJumpRef.current = nonce;

    if (docType) {
      const rawVal = targetUnit.docRecord.docs[docType] || '*';
      const iso = parseFleetDate(rawVal);
      setEditingCell({
        docId: unitId,
        colKey: docType,
        mode: 'date',
        docType,
      });
      setEditValue(iso || '');
    }

    requestAnimationFrame(() => {
      const cellEl = docType ? cellRefs.current[`${unitId}::${docType}`] : null;
      const targetEl = cellEl || rowRefs.current[unitId];
      targetEl?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
        inline: 'center',
      });
    });
  }, [highlightedTarget, filteredRows, columnFilters, sortState]);

  // Keep selectedIds synced with existing document IDs
  useEffect(() => {
    const validIds = new Set(data.documents.map((d) => d.id));
    setSelectedIds((prev) => {
      const next = prev.filter((id) => validIds.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [data.documents]);

  const selectedIdSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const visibleRowIds = useMemo(
    () => filteredRows.map((u) => u.docRecord.id),
    [filteredRows]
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

  const toggleSelectRow = (docId: string) => {
    setSelectedIds((prev) =>
      prev.includes(docId)
        ? prev.filter((id) => id !== docId)
        : [...prev, docId]
    );
  };

  const startDateEdit = (
    docId: string,
    colKey: string,
    currentVal: string,
    mode: 'date' | 'mobDate',
    anchor: HTMLElement,
    docType?: DocumentType
  ) => {
    if (!isUnlocked) return;
    const iso = parseFleetDate(currentVal);
    setInlineError(null);
    setEditAnchorEl(anchor);
    setEditingCell({ docId, colKey, mode, docType });
    setEditValue(iso || '');
    if (highlightedUnitId) onClearHighlight();
  };

  const startTextEdit = (
    docId: string,
    colKey: EditableTextField,
    currentVal: string,
    anchor: HTMLElement
  ) => {
    if (!isUnlocked) return;
    setInlineError(null);
    setEditAnchorEl(anchor);
    setEditingCell({
      docId,
      colKey,
      mode: 'text',
      textField: colKey,
    });
    setEditValue(currentVal === '—' ? '' : currentVal);
    if (highlightedUnitId) onClearHighlight();
  };

  const commitEdit = (_rec: DocumentRecord, overrideVal?: string) => {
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
      } else if (field === 'unitNumber') {
        const nextUnit = val.toUpperCase() || 'NIL';
        const duplicate = findDuplicateDocumentUnit(
          data.documents,
          nextUnit,
          editingCell.docId
        );
        if (duplicate) {
          setInlineError(
            `Duplicate fleet number "${duplicate.unitNumber}" already exists in Document Register (${duplicate.description || duplicate.regNo || 'existing unit'}). Duplicate was not saved.`
          );
          return;
        }
        setInlineError(null);
        onUpdateDocumentRecord(editingCell.docId, {
          unitNumber: nextUnit,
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
        const cleanModel = val === '*' || val === '—' ? '' : val.toUpperCase();
        onUpdateDocumentRecord(editingCell.docId, { model: cleanModel || undefined });
      } else if (field === 'ivmsInstalledBy') {
        onUpdateDocumentRecord(editingCell.docId, { ivmsInstalledBy: val });
      } else if (field === 'dfmsInstalledBy2') {
        onUpdateDocumentRecord(editingCell.docId, { dfmsInstalledBy2: val });
      }
    }

    closeInlineEdit();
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
    setNewUnitNo('');
    setNewRegNo('');
    setNewHireSub('P&E');
    setNewCompany('STS');
    setNewMake('');
    setNewDesc('');
    setNewModel('');
    setNewCategory('LIGHT VEHICLE');
    setNewIvmsBy('');
    setNewDfmsBy2('');
    setNewMobDate('');
    setNewDocs(createEmptyDocsMap());
    setModalError(null);
  };

  const openAddModal = () => {
    resetModalForm();
    setEditingDocId(null);
    setModalMode('ADD');
  };

  const openEditModal = (u: EnrichedDocumentUnit) => {
    const rec = u.docRecord;
    closeInlineEdit();
    setModalError(null);
    setEditingDocId(rec.id);
    setNewBranch(u.resolvedBranch || 'PLS00015');
    setNewUnitNo(rec.unitNumber === 'NIL' ? '' : rec.unitNumber || '');
    setNewRegNo(rec.regNo === 'NIL' ? '' : rec.regNo || '');
    setNewHireSub(rec.hireSub || u.resolvedEquipmentType || 'P&E');
    setNewCompany(rec.company || u.resolvedVendor || 'STS');
    setNewMake(rec.make || inferMake(rec.description) || '');
    setNewDesc(rec.description || '');
    setNewModel(rec.model || '');
    setNewCategory(rec.category || u.resolvedCategory || 'LIGHT VEHICLE');
    setNewIvmsBy(rec.ivmsInstalledBy === '*' ? '' : rec.ivmsInstalledBy || '');
    setNewDfmsBy2(rec.dfmsInstalledBy2 === '*' ? '' : rec.dfmsInstalledBy2 || '');
    setNewMobDate(parseFleetDate(rec.mobDate) || '');

    const baseDocs = createEmptyDocsMap();
    for (const dt of DOCUMENT_TYPES) {
      const raw = rec.docs[dt] || '*';
      const iso = parseFleetDate(raw);
      baseDocs[dt] = iso || raw || '*';
    }
    setNewDocs(baseDocs);
    setModalMode('EDIT');
  };

  const closeUnitModal = () => {
    setModalMode(null);
    setEditingDocId(null);
    resetModalForm();
  };

  const handleModalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitNo.trim() && !newModel.trim() && !newRegNo.trim() && !newDesc.trim()) return;

    const resolvedUnitNo = newUnitNo.trim().toUpperCase() || 'NIL';
    const duplicate = findDuplicateDocumentUnit(
      data.documents,
      resolvedUnitNo,
      modalMode === 'EDIT' ? editingDocId || undefined : undefined
    );
    if (duplicate) {
      setModalError(
        `Duplicate fleet number "${duplicate.unitNumber}" already exists in Document Register (${duplicate.description || duplicate.regNo || 'existing unit'}). Please enter a unique Fleet No.`
      );
      return;
    }

    setModalError(null);

    if (modalMode === 'EDIT' && editingDocId) {
      onUpdateDocumentRecord(editingDocId, {
        branch: newBranch.trim().toUpperCase() || 'PLS00015',
        company: newCompany.trim() || 'STS',
        unitNumber: newUnitNo.trim().toUpperCase() || 'NIL',
        regNo: newRegNo.trim().toUpperCase() || 'NIL',
        description: newDesc.trim().toUpperCase() || 'UNSPECIFIED',
        make: newMake.trim().toUpperCase() || undefined,
        hireSub: newHireSub.trim().toUpperCase() || undefined,
        category: newCategory.trim().toUpperCase() || undefined,
        model: newModel.trim().toUpperCase() || undefined,
        ivmsInstalledBy: newIvmsBy.trim() || undefined,
        dfmsInstalledBy2: newDfmsBy2.trim() || undefined,
        mobDate: newMobDate || '',
        docs: { ...newDocs },
      });
    } else {
      onAddDocumentUnit({
        branch: newBranch.trim().toUpperCase() || 'PLS00015',
        company: newCompany.trim() || 'STS',
        unitNumber: newUnitNo.trim().toUpperCase() || 'NIL',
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
    }

    closeUnitModal();
  };

  const requestDeleteSingle = (rec: DocumentRecord) => {
    const label =
      rec.unitNumber && rec.unitNumber !== 'NIL'
        ? `${rec.unitNumber}${rec.regNo && rec.regNo !== 'NIL' ? ` (${rec.regNo})` : ''}`
        : rec.regNo || `SL #${rec.slNo}`;
    setDeleteConfirm({
      ids: [rec.id],
      title: 'Delete Document Row',
      message: `Are you sure you want to delete "${label}" from the Document Register? This action cannot be undone.`,
    });
  };

  const requestDeleteSelected = () => {
    if (selectedIds.length === 0) return;
    setDeleteConfirm({
      ids: [...selectedIds],
      title: `Delete ${selectedIds.length} Selected Row${selectedIds.length === 1 ? '' : 's'}`,
      message: `Are you sure you want to delete ${selectedIds.length} selected unit row${selectedIds.length === 1 ? '' : 's'} from the Document Register?`,
    });
  };

  const confirmDelete = () => {
    if (!deleteConfirm) return;
    const deletedSet = new Set(deleteConfirm.ids);
    onDeleteDocumentUnits(deleteConfirm.ids);
    setSelectedIds((prev) => prev.filter((id) => !deletedSet.has(id)));
    setDeleteConfirm(null);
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
            <span className="font-mono-tabular font-semibold text-slate-700">{enriched.length}</span> units ·{' '}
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
                onClick={openAddModal}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 border-b-2 border-[#B38600] rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Add Unit Row</span>
              </button>
            </>
          )}
        </div>
      </div>

      {inlineError && (
        <div
          role="alert"
          className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
        >
          <div className="flex items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 shrink-0 text-red-600" aria-hidden="true" />
            <span>{inlineError}</span>
          </div>
          <button
            type="button"
            onClick={() => setInlineError(null)}
            aria-label="Dismiss error"
            className="text-red-500 hover:text-red-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto fleet-scroll min-h-[260px] max-h-[calc(100vh-220px)] overflow-y-auto">
          <table className="w-max min-w-full text-[11px] border-collapse">
            <thead className="sticky top-0 z-20 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200]">
              <tr>
                {isUnlocked && (
                  <th className="sticky top-0 left-0 z-30 bg-[#FFC000] py-2 px-2.5 w-10 text-center border-r border-slate-900/15 select-none">
                    <label className="inline-flex items-center justify-center gap-1 cursor-pointer" title="Select all visible rows">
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
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={REGISTER_COLUMNS.length + (isUnlocked ? 2 : 0)}
                    className="py-12 text-center text-sm text-slate-500"
                  >
                    No document records match your active filters.
                  </td>
                </tr>
              ) : (
                filteredRows.map((u, rowIdx) => {
                  const rec = u.docRecord;
                  const isHighlighted = highlightedUnitId === rec.id;
                  const isSelected = isUnlocked && selectedIdSet.has(rec.id);
                  const stickyCellBg = isHighlighted
                    ? 'bg-[#E0F2FE]'
                    : isSelected
                      ? 'bg-[#FFFBEB]'
                      : 'bg-white group-hover:bg-[#F4F7FA]';

                  return (
                    <tr
                      key={rec.id}
                      ref={(el) => {
                        rowRefs.current[rec.id] = el;
                      }}
                      className={`group transition-colors ${
                        isHighlighted
                          ? 'bg-[#E0F2FE]/60 ring-2 ring-inset ring-[#0096D1]'
                          : isSelected
                            ? 'bg-[#FFFBEB]/80'
                            : 'hover:bg-[#F4F7FA]'
                      }`}
                    >
                      {isUnlocked && (
                        <td
                          className={`sticky left-0 z-10 py-1.5 px-2.5 text-center border-r border-slate-100 ${stickyCellBg}`}
                        >
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelectRow(rec.id)}
                            aria-label={`Select unit ${rec.unitNumber !== 'NIL' ? rec.unitNumber : rec.regNo}`}
                            className="w-3.5 h-3.5 rounded border-slate-300 text-[#0284C7] accent-[#0284C7] cursor-pointer"
                          />
                        </td>
                      )}
                      {REGISTER_COLUMNS.map((col, colIdx) => {
                        const anchorRight = colIdx >= REGISTER_COLUMNS.length - 5;

                        if (col.kind === 'slNo') {
                          return (
                            <td
                              key={col.key}
                              className="py-1.5 px-2 text-center font-mono-tabular text-slate-500 whitespace-nowrap"
                            >
                              {rowIdx + 1}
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
                              onClick={(e) => {
                                if (!isEditing) {
                                  startTextEdit(rec.id, col.key, val, e.currentTarget);
                                }
                              }}
                              title={
                                isUnlocked
                                  ? `${col.label}: ${val} — Click to edit`
                                  : `${col.label}: ${val}`
                              }
                              className={`relative py-1.5 px-2 border-l border-slate-100 whitespace-nowrap max-w-[260px] truncate ${
                                isUnlocked
                                  ? 'cursor-pointer hover:ring-1 hover:ring-inset hover:ring-[#0096D1]'
                                  : ''
                              } ${
                                col.align === 'center' ? 'text-center' : 'text-left'
                              } ${col.mono ? 'font-mono-tabular' : ''} ${
                                isPlaceholder
                                  ? 'text-slate-400'
                                  : col.key === 'description' ||
                                      col.key === 'model' ||
                                      col.key === 'unitNumber'
                                    ? 'text-slate-900 font-medium'
                                    : 'text-slate-700'
                              }`}
                            >
                              {val}

                              {isEditing && (
                                <HeaderPopoverPortal
                                  anchorEl={editAnchorEl}
                                  onClose={closeInlineEdit}
                                  width={240}
                                  preferRight={anchorRight}
                                  className="bg-white border border-[#0096D1] rounded-md shadow-xl p-1.5"
                                >
                                  <div className="flex items-center gap-1">
                                    <input
                                      type="text"
                                      autoFocus
                                      value={editValue}
                                      onChange={(e) => {
                                        setEditValue(e.target.value);
                                        if (inlineError) setInlineError(null);
                                      }}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitEdit(rec);
                                        if (e.key === 'Escape') closeInlineEdit();
                                      }}
                                      className="flex-1 min-w-0 h-7 px-2 text-xs border border-slate-300 rounded text-slate-900 focus:outline-none focus:border-[#0096D1]"
                                    />
                                    <button
                                      type="button"
                                      onClick={() => commitEdit(rec)}
                                      title="Save"
                                      className="p-1 bg-[#16A34A] text-white rounded hover:bg-[#15803D] transition-colors cursor-pointer shrink-0"
                                    >
                                      <Check className="w-3 h-3" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => commitEdit(rec, '*')}
                                      title="Set *"
                                      className="px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded hover:bg-slate-200 cursor-pointer shrink-0"
                                    >
                                      *
                                    </button>
                                    <button
                                      type="button"
                                      onClick={closeInlineEdit}
                                      title="Cancel"
                                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                </HeaderPopoverPortal>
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
                              onClick={(e) => {
                                if (!isEditing) {
                                  startDateEdit(
                                    rec.id,
                                    'mobDate',
                                    raw,
                                    'mobDate',
                                    e.currentTarget
                                  );
                                }
                              }}
                              title={
                                isUnlocked
                                  ? hasDate
                                    ? `MOB DATE: ${formatDisplayDate(raw)} — Click to edit`
                                    : 'Click to set Mobilization Date'
                                  : hasDate
                                    ? `MOB DATE: ${formatDisplayDate(raw)}`
                                    : 'MOB DATE'
                              }
                              className={`relative py-1.5 px-2 text-center font-mono-tabular whitespace-nowrap border-l border-slate-100 transition-colors ${
                                isUnlocked
                                  ? 'cursor-pointer hover:ring-1 hover:ring-inset hover:ring-[#0096D1]'
                                  : ''
                              } ${
                                hasDate ? 'text-slate-800 font-medium' : 'text-slate-400'
                              }`}
                            >
                              {hasDate ? formatCompactDate(raw) : raw || '*'}

                              {isEditing && (
                                <HeaderPopoverPortal
                                  anchorEl={editAnchorEl}
                                  onClose={closeInlineEdit}
                                  width="auto"
                                  preferRight
                                  className="bg-white border border-[#0096D1] rounded-md shadow-xl p-1.5"
                                >
                                  <div className="flex items-center gap-1 whitespace-nowrap">
                                    <input
                                      type="date"
                                      autoFocus
                                      value={editValue}
                                      onChange={(e) => setEditValue(e.target.value)}
                                      onKeyDown={(e) => {
                                        if (e.key === 'Enter') commitEdit(rec);
                                        if (e.key === 'Escape') closeInlineEdit();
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
                                      onClick={closeInlineEdit}
                                      title="Cancel"
                                      className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  </div>
                                </HeaderPopoverPortal>
                              )}
                            </td>
                          );
                        }

                        // Compliance date cell (unified DocumentType)
                        const raw = rec.docs[col.key] || '*';
                        const isEditing =
                          editingCell?.docId === rec.id &&
                          editingCell?.colKey === col.key;
                        const isMatchedTargetCell =
                          highlightedTarget?.unitId === rec.id &&
                          highlightedTarget?.docType === col.key;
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
                            ref={(el) => {
                              cellRefs.current[`${rec.id}::${col.key}`] = el;
                            }}
                            onClick={(e) => {
                              if (!isEditing) {
                                startDateEdit(
                                  rec.id,
                                  col.key,
                                  raw,
                                  'date',
                                  e.currentTarget,
                                  col.key
                                );
                              }
                            }}
                            title={
                              isUnlocked
                                ? bucket
                                  ? `${col.label}: ${formatDisplayDate(raw)} — Click to edit`
                                  : `${col.label}: Click to edit expiry date`
                                : bucket
                                  ? `${col.label}: ${formatDisplayDate(raw)}`
                                  : col.label
                            }
                            className={`relative py-1.5 px-1.5 text-center font-mono-tabular whitespace-nowrap border-l border-slate-100 transition-colors ${
                              isUnlocked
                                ? 'cursor-pointer hover:ring-1 hover:ring-inset hover:ring-[#0096D1]'
                                : ''
                            } ${
                              isMatchedTargetCell
                                ? 'ring-2 ring-inset ring-[#FFC000] bg-[#FFFBEB] text-slate-900 font-bold'
                                : badge
                                  ? `${badge.bg} ${badge.text} font-medium`
                                  : 'text-slate-400'
                            }`}
                          >
                            {bucket ? formatCompactDate(raw) : raw || '*'}

                            {isEditing && (
                              <HeaderPopoverPortal
                                anchorEl={editAnchorEl}
                                onClose={closeInlineEdit}
                                width="auto"
                                preferRight={anchorRight}
                                className="bg-white border border-[#0096D1] rounded-md shadow-xl p-1.5"
                              >
                                <div className="flex items-center gap-1 whitespace-nowrap">
                                  <input
                                    type="date"
                                    autoFocus
                                    value={editValue}
                                    onChange={(e) => setEditValue(e.target.value)}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') commitEdit(rec);
                                      if (e.key === 'Escape') closeInlineEdit();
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
                                    onClick={closeInlineEdit}
                                    title="Cancel"
                                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                  >
                                    <X className="w-3 h-3" />
                                  </button>
                                </div>
                              </HeaderPopoverPortal>
                            )}
                          </td>
                        );
                      })}
                      {isUnlocked && (
                        <td
                          className={`sticky right-0 z-10 py-1 px-2 text-center whitespace-nowrap border-l border-slate-200 shadow-[-2px_0_4px_-2px_rgba(0,0,0,0.08)] ${stickyCellBg}`}
                        >
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              title="Edit row"
                              aria-label={`Edit ${rec.unitNumber !== 'NIL' ? rec.unitNumber : rec.regNo}`}
                              className="p-1.5 rounded text-[#0284C7] hover:bg-[#E0F2FE] hover:text-[#0369A1] transition-colors cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => requestDeleteSingle(rec)}
                              title="Delete row"
                              aria-label={`Delete ${rec.unitNumber !== 'NIL' ? rec.unitNumber : rec.regNo}`}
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

      {/* Add / Edit Unit Modal */}
      {modalMode && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-edit-doc-unit-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-3xl max-h-[90vh] overflow-y-auto">
            <div className="px-5 py-4 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200] flex items-center justify-between">
              <h2 id="add-edit-doc-unit-title" className="text-sm font-bold">
                {modalMode === 'EDIT'
                  ? 'Edit Unit in Document Register'
                  : 'Add New Unit to Document Register'}
              </h2>
              <button
                type="button"
                onClick={closeUnitModal}
                className="text-slate-800 hover:text-slate-950 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleModalSubmit} className="p-5 space-y-4">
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
                    value={newBranch}
                    onChange={(e) => setNewBranch(e.target.value)}
                    placeholder="e.g. PLS00015"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    FLEET NO
                  </label>
                  <input
                    type="text"
                    value={newUnitNo}
                    onChange={(e) => {
                      setNewUnitNo(e.target.value);
                      if (modalError) setModalError(null);
                    }}
                    placeholder="e.g. VT-842"
                    className={`w-full h-9 px-3 text-sm border rounded-md font-mono-tabular focus:outline-none focus:ring-2 ${
                      modalError
                        ? 'border-red-500 bg-red-50/40 focus:ring-red-400 focus:border-red-500'
                        : 'border-slate-300 focus:ring-[#0096D1] focus:border-[#0096D1]'
                    }`}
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
                    STS/HIRE/SUB
                  </label>
                  <input
                    type="text"
                    value={newHireSub}
                    onChange={(e) => setNewHireSub(e.target.value)}
                    placeholder="e.g. STS, HIRE, SUB-CONT, P&E"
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
                    MODEL
                  </label>
                  <input
                    type="text"
                    value={newModel}
                    onChange={(e) => setNewModel(e.target.value)}
                    placeholder="e.g. 2022"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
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
                  Compliance Expiry Dates (choose date, AV, or * for N/A)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {DOCUMENT_TYPES.map((dt) => {
                    const val = newDocs[dt] || '*';
                    const isoVal = parseFleetDate(val) || '';
                    return (
                      <div key={dt}>
                        <div className="flex items-center justify-between mb-0.5">
                          <label className="block text-[11px] font-medium text-slate-600 truncate">
                            {dt}
                          </label>
                          {val === 'AV' && (
                            <span className="text-[10px] font-bold text-[#0284C7] bg-[#E0F2FE] px-1.5 rounded">
                              AV
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1">
                          <input
                            type="date"
                            value={isoVal}
                            onChange={(e) =>
                              setNewDocs({
                                ...newDocs,
                                [dt]: e.target.value || '*',
                              })
                            }
                            className="flex-1 min-w-0 h-8 px-2 text-xs border border-slate-300 rounded font-mono-tabular focus:outline-none focus:ring-1 focus:ring-[#0096D1] focus:border-[#0096D1]"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              setNewDocs({
                                ...newDocs,
                                [dt]: 'AV',
                              })
                            }
                            title="Set AV"
                            className={`px-1.5 h-8 text-[10px] font-bold rounded border cursor-pointer ${
                              val === 'AV'
                                ? 'bg-[#0284C7] text-white border-[#0284C7]'
                                : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            AV
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setNewDocs({
                                ...newDocs,
                                [dt]: '*',
                              })
                            }
                            title="Set *"
                            className={`px-1.5 h-8 text-[10px] font-bold rounded border cursor-pointer ${
                              val === '*'
                                ? 'bg-slate-800 text-white border-slate-800'
                                : 'bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200'
                            }`}
                          >
                            *
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={closeUnitModal}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#16A34A] hover:bg-[#15803D] rounded-md transition-colors cursor-pointer"
                >
                  {modalMode === 'EDIT' ? 'Save Changes' : 'Save Unit to Register'}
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
          aria-labelledby="delete-doc-confirm-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md shadow-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-red-600 text-white flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0" aria-hidden="true" />
                <h2 id="delete-doc-confirm-title" className="text-sm font-bold">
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
