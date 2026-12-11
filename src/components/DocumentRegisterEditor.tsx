import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Plus, X } from 'lucide-react';
import {
  DOCUMENT_TYPES,
  DocumentRecord,
  DocumentType,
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
  getBucketBadgeClasses,
  resolveEnrichedUnits,
} from '../utils/fleetEngine';
import { ExpiryBucket } from '../types/fleet';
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
  onAddDocumentUnit: (newUnit: Omit<DocumentRecord, 'id' | 'slNo'>) => void;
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

export const DocumentRegisterEditor: React.FC<DocumentRegisterEditorProps> = ({
  data,
  filters,
  alertFilter,
  highlightedUnitId,
  onClearHighlight,
  onUpdateDocumentDate,
  onAddDocumentUnit,
}) => {
  const [editingCell, setEditingCell] = useState<{
    docId: string;
    docType: DocumentType;
  } | null>(null);
  const [editValue, setEditValue] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);

  // Add form state
  const [newCompany, setNewCompany] = useState('STS');
  const [newUnitNo, setNewUnitNo] = useState('');
  const [newRegNo, setNewRegNo] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newDocs, setNewDocs] = useState<Record<DocumentType, string>>(
    createEmptyDocsMap()
  );

  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({});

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

  const filteredRows = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();

    return enriched.filter((u) => {
      if (q) {
        const hay = `${u.docRecord.unitNumber} ${u.docRecord.regNo} ${u.docRecord.description} ${u.resolvedVendor}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      if (alertFilter === 'EXPIRED_NOW') {
        return DOCUMENT_TYPES.some((dt) => {
          const iso = parseFleetDate(u.docRecord.docs[dt]);
          return iso !== null && iso < todayISO;
        });
      }

      if (alertFilter === 'EXPIRING_THIS_MONTH') {
        return DOCUMENT_TYPES.some((dt) => {
          const iso = parseFleetDate(u.docRecord.docs[dt]);
          return iso !== null && iso >= todayISO && iso <= monthEnd;
        });
      }

      return true;
    });
  }, [enriched, filters.searchQuery, alertFilter, todayISO, monthEnd]);

  useEffect(() => {
    if (highlightedUnitId && rowRefs.current[highlightedUnitId]) {
      rowRefs.current[highlightedUnitId]?.scrollIntoView({
        behavior: 'smooth',
        block: 'center',
      });
    }
  }, [highlightedUnitId]);

  const startEditing = (
    docId: string,
    docType: DocumentType,
    currentVal: string
  ) => {
    const iso = parseFleetDate(currentVal);
    setEditingCell({ docId, docType });
    setEditValue(iso || '');
    if (highlightedUnitId) onClearHighlight();
  };

  const commitEdit = (overrideVal?: string) => {
    if (!editingCell) return;
    const valToSave =
      overrideVal !== undefined ? overrideVal : editValue.trim() || '*';
    onUpdateDocumentDate(editingCell.docId, editingCell.docType, valToSave);
    setEditingCell(null);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUnitNo.trim() && !newRegNo.trim()) return;
    onAddDocumentUnit({
      company: newCompany.trim() || 'STS',
      unitNumber: newUnitNo.trim().toUpperCase() || 'NIL',
      regNo: newRegNo.trim().toUpperCase() || 'NIL',
      description: newDesc.trim().toUpperCase() || 'UNSPECIFIED',
      docs: newDocs,
    });
    setNewUnitNo('');
    setNewRegNo('');
    setNewDesc('');
    setNewDocs(createEmptyDocsMap());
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
            Click any cell across the 13 compliance columns to update an expiry
            date or mark as <span className="font-mono-tabular">*</span> /{' '}
            <span className="font-mono-tabular">AV</span>. Edits recalculate the
            Dashboard immediately.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 border-b-2 border-[#B38600] rounded-md transition-colors whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          <span>Add Unit Row</span>
        </button>
      </div>

      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto lg:overflow-x-visible fleet-scroll max-h-[calc(100vh-215px)] overflow-y-auto">
          <table className="w-full lg:table-fixed text-[10px] xl:text-[11px] border-collapse">
            <colgroup>
              <col className="w-[2.5%]" />
              <col className="w-[7.0%]" />
              <col className="w-[5.2%]" />
              <col className="w-[5.5%]" />
              <col className="w-[12.2%]" />
              {DOCUMENT_TYPES.map((dt) => (
                <col key={dt} className="w-[5.2%]" />
              ))}
            </colgroup>
            <thead className="sticky top-0 z-20 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200]">
              <tr>
                <th className="py-2 px-1 text-center font-semibold">Sl.</th>
                <th className="py-2 px-1.5 text-left font-semibold">Company</th>
                <th className="py-2 px-1.5 text-left font-semibold">Unit No</th>
                <th className="py-2 px-1.5 text-left font-semibold">REG#</th>
                <th className="py-2 px-1.5 text-left font-semibold">
                  Description
                </th>
                {DOCUMENT_TYPES.map((dt) => (
                  <th
                    key={dt}
                    className="py-2 px-0.5 text-center font-semibold leading-tight break-words text-[9px] xl:text-[10px] border-l border-slate-900/15"
                    title={dt}
                  >
                    {dt === 'SPEEDLIMIT'
                      ? 'SPEED LIMIT'
                      : dt === 'CALIBRATION'
                        ? 'CALIB.'
                        : dt === 'CALIBRATION2'
                          ? 'CALIB. 2'
                          : dt === 'CIVIL DEFENCE'
                            ? 'CIVIL DEF.'
                            : dt}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={5 + DOCUMENT_TYPES.length}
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
                      <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-500">
                        {rec.slNo}
                      </td>
                      <td
                        className="py-1.5 px-1.5 text-slate-700 truncate"
                        title={u.resolvedVendor}
                      >
                        {u.resolvedVendor}
                      </td>
                      <td className="py-1.5 px-1.5 font-mono-tabular font-semibold text-slate-900 truncate">
                        {rec.unitNumber}
                      </td>
                      <td className="py-1.5 px-1.5 font-mono-tabular text-slate-700 truncate">
                        {rec.regNo}
                      </td>
                      <td
                        className="py-1.5 px-1.5 text-slate-800 truncate"
                        title={rec.description}
                      >
                        {rec.description}
                      </td>
                      {DOCUMENT_TYPES.map((dt) => {
                        const raw = rec.docs[dt];
                        const isEditing =
                          editingCell?.docId === rec.id &&
                          editingCell?.docType === dt;
                        const bucket = classifyByCurrentDate(
                          raw,
                          todayISO,
                          monthEnd,
                          nextMonthEnd
                        );
                        const badge = bucket ? getBucketBadgeClasses(bucket) : null;

                        return (
                          <td
                            key={dt}
                            onClick={() => {
                              if (!isEditing) startEditing(rec.id, dt, raw);
                            }}
                            title={
                              bucket
                                ? `${dt}: ${formatDisplayDate(raw)} — Click to edit`
                                : 'Click to edit expiry date'
                            }
                            className={`relative py-1.5 px-0.5 text-center font-mono-tabular whitespace-nowrap border-l border-slate-100 cursor-pointer transition-colors hover:ring-1 hover:ring-inset hover:ring-[#0096D1] ${
                              badge
                                ? `${badge.bg} ${badge.text} font-medium`
                                : 'text-slate-400'
                            }`}
                          >
                            {bucket ? formatCompactDate(raw) : raw || '*'}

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
                                    if (e.key === 'Enter') commitEdit();
                                    if (e.key === 'Escape') setEditingCell(null);
                                  }}
                                  className="h-7 px-1.5 text-xs border border-slate-300 rounded font-mono-tabular text-slate-900 focus:outline-none focus:border-[#0096D1]"
                                />
                                <button
                                  type="button"
                                  onClick={() => commitEdit()}
                                  title="Save Date"
                                  className="p-1 bg-[#16A34A] text-white rounded hover:bg-[#15803D] transition-colors cursor-pointer"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => commitEdit('*')}
                                  title="Set N/A (*)"
                                  className="px-1.5 py-0.5 text-[10px] font-bold bg-slate-100 text-slate-700 rounded hover:bg-slate-200 cursor-pointer"
                                >
                                  *
                                </button>
                                <button
                                  type="button"
                                  onClick={() => commitEdit('AV')}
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
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Company / Vendor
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
                    Unit Number (or NIL)
                  </label>
                  <input
                    type="text"
                    value={newUnitNo}
                    onChange={(e) => setNewUnitNo(e.target.value)}
                    placeholder="e.g. VT-901"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    REG#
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
                    Description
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
              </div>

              <div className="border-t border-slate-200 pt-3">
                <div className="text-xs font-semibold text-slate-700 mb-2">
                  Initial Compliance Expiry Dates (leave blank for *)
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {DOCUMENT_TYPES.map((dt) => (
                    <div key={dt}>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                        {dt}
                      </label>
                      <input
                        type="date"
                        value={newDocs[dt] === '*' ? '' : newDocs[dt]}
                        onChange={(e) =>
                          setNewDocs({
                            ...newDocs,
                            [dt]: e.target.value || '*',
                          })
                        }
                        className="w-full h-8 px-2 text-xs border border-slate-300 rounded font-mono-tabular focus:outline-none focus:ring-1 focus:ring-[#0096D1] focus:border-[#0096D1]"
                      />
                    </div>
                  ))}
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
