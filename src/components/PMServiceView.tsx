import React, { useMemo, useRef, useState } from 'react';
import { CheckCircle2, Clock, Plus, Upload, X } from 'lucide-react';
import {
  FleetWorkbookData,
  GlobalFilters,
  PMServiceRecord,
  PMStatus,
} from '../types/fleet';
import { formatDisplayDate, toISODate } from '../utils/dateUtils';

interface PMServiceViewProps {
  data: FleetWorkbookData;
  filters: GlobalFilters;
  onUpdatePMService: (pmId: string, patch: Partial<PMServiceRecord>) => void;
  onAddPMService: (pm: Omit<PMServiceRecord, 'id' | 'slNo'>) => void;
  onImportPMServices: (files: File[]) => void;
}

const PM_TYPES = [
  'STA REQUIRED',
  'STB REQUIRED',
  'STB+ REQUIRED',
  'STC REQUIRED',
  'STD REQUIRED',
];

export const PMServiceView: React.FC<PMServiceViewProps> = ({
  data,
  filters,
  onUpdatePMService,
  onAddPMService,
  onImportPMServices,
}) => {
  const [pmFilterStatus, setPmFilterStatus] = useState<'ALL' | PMStatus>('ALL');
  const [showAddPM, setShowAddPM] = useState(false);
  const pmImportInputRef = useRef<HTMLInputElement>(null);

  // Add PM Form
  const [pUnitNo, setPUnitNo] = useState('');
  const [pDesc, setPDesc] = useState('');
  const [pAvLoc, setPAvLoc] = useState('SOHAR');
  const [pConf2, setPConf2] = useState('RENGA RAJ');
  const [pLastDate, setPLastDate] = useState(toISODate(new Date()));
  const [pNextDate, setPNextDate] = useState('');
  const [pType, setPType] = useState('STA REQUIRED');

  const filteredPM = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();
    return data.pmServices.filter((pm) => {
      if (pmFilterStatus !== 'ALL' && pm.status !== pmFilterStatus) return false;
      if (q) {
        const hay = `${pm.unitNumber} ${pm.description} ${pm.avLocation} ${pm.secondConfirmedBy}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.pmServices, pmFilterStatus, filters.searchQuery]);

  const pendingPMCount = useMemo(
    () => data.pmServices.filter((p) => p.status === 'PENDING').length,
    [data.pmServices]
  );

  const handlePMSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pUnitNo.trim() || !pNextDate) return;
    onAddPMService({
      unitNumber: pUnitNo.trim().toUpperCase(),
      description: pDesc.trim().toUpperCase() || 'FLEET UNIT',
      equipmentStatus: 'AV',
      avLocation: pAvLoc.trim().toUpperCase() || 'SOHAR',
      secondConfirmedBy: pConf2.trim() || 'RENGA RAJ',
      lastPmDate: pLastDate,
      nextPmDate: pNextDate,
      nextPmType: pType,
      status: 'PENDING',
      remark: '',
    });
    setPUnitNo('');
    setPDesc('');
    setPNextDate('');
    setShowAddPM(false);
  };

  return (
    <div className="space-y-4">
      {/* Page Header & Filter Controls */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-4 shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-[#16A34A]">
            PM Service Schedule ({pendingPMCount} Pending)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track preventive maintenance dates, service types (STA–STD), and completion status across {data.pmServices.length} scheduled units
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
        </div>
      </div>

      {/* PM SERVICE TABLE */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto lg:overflow-x-visible fleet-scroll max-h-[calc(100vh-250px)] overflow-y-auto">
          <table className="w-full lg:table-fixed text-[11px] border-collapse">
            <colgroup>
              <col className="w-[3.5%]" />
              <col className="w-[7.0%]" />
              <col className="w-[16.5%]" />
              <col className="w-[4.5%]" />
              <col className="w-[6.5%]" />
              <col className="w-[8.0%]" />
              <col className="w-[10.5%]" />
              <col className="w-[10.5%]" />
              <col className="w-[11.5%]" />
              <col className="w-[9.5%]" />
              <col className="w-[12.0%]" />
            </colgroup>
            <thead className="sticky top-0 z-20 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200]">
              <tr>
                <th className="py-2 px-1.5 text-center">Sl.</th>
                <th className="py-2 px-1.5 text-left">Unit No</th>
                <th className="py-2 px-1.5 text-left">Description</th>
                <th className="py-2 px-1.5 text-left leading-tight">Eqpt</th>
                <th className="py-2 px-1.5 text-left leading-tight">AV Loc</th>
                <th className="py-2 px-1.5 text-left leading-tight">2nd Conf.</th>
                <th className="py-2 px-1.5 text-left leading-tight">
                  Last PM Date
                </th>
                <th className="py-2 px-1.5 text-left leading-tight">
                  Next PM Date
                </th>
                <th className="py-2 px-1.5 text-left leading-tight">
                  PM Type
                </th>
                <th className="py-2 px-1.5 text-left">Status</th>
                <th className="py-2 px-1.5 text-left">Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredPM.length === 0 ? (
                <tr>
                  <td colSpan={11} className="py-12 text-center text-sm text-slate-500">
                    No PM service records match the current filters.
                  </td>
                </tr>
              ) : (
                filteredPM.map((pm, idx) => {
                  const isPending = pm.status === 'PENDING';
                  return (
                    <tr key={pm.id} className="hover:bg-slate-50">
                      <td className="py-1.5 px-1.5 text-center font-mono-tabular text-slate-500">
                        {idx + 1}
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
                      <td className="py-1.5 px-1.5 text-slate-700 truncate">
                        {pm.equipmentStatus}
                      </td>
                      <td className="py-1.5 px-1.5 text-slate-700 truncate">
                        {pm.avLocation}
                      </td>
                      <td className="py-1.5 px-1.5 text-slate-700 truncate">
                        {pm.secondConfirmedBy}
                      </td>
                      <td className="py-1.5 px-1">
                        <input
                          type="date"
                          value={pm.lastPmDate}
                          onChange={(e) =>
                            onUpdatePMService(pm.id, {
                              lastPmDate: e.target.value,
                            })
                          }
                          aria-label={`Last PM Date for ${pm.unitNumber}`}
                          className="w-full min-w-0 h-7 px-1 text-[11px] font-mono-tabular border border-slate-200 rounded focus:outline-none focus:border-[#0096D1]"
                        />
                      </td>
                      <td className="py-1.5 px-1">
                        <input
                          type="date"
                          value={pm.nextPmDate}
                          onChange={(e) =>
                            onUpdatePMService(pm.id, {
                              nextPmDate: e.target.value,
                            })
                          }
                          aria-label={`Next PM Date for ${pm.unitNumber}`}
                          className={`w-full min-w-0 h-7 px-1 text-[11px] font-mono-tabular border rounded focus:outline-none focus:border-[#0096D1] ${
                            isPending
                              ? 'bg-[#FEF2F2] border-red-200 text-[#DC2626] font-semibold'
                              : 'border-slate-200 text-slate-800'
                          }`}
                        />
                      </td>
                      <td className="py-1.5 px-1">
                        <select
                          aria-label={`PM Type for ${pm.unitNumber}`}
                          value={pm.nextPmType}
                          onChange={(e) =>
                            onUpdatePMService(pm.id, {
                              nextPmType: e.target.value,
                            })
                          }
                          className="w-full min-w-0 h-7 px-1 text-[11px] border border-slate-200 rounded bg-white focus:outline-none focus:border-[#0096D1]"
                        >
                          {PM_TYPES.map((t) => (
                            <option key={t} value={t}>
                              {t}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1.5 px-1">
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
                      </td>
                      <td className="py-1.5 px-1">
                        <input
                          type="text"
                          value={pm.remark}
                          placeholder="Remark..."
                          onChange={(e) =>
                            onUpdatePMService(pm.id, { remark: e.target.value })
                          }
                          aria-label={`PM Remark for ${pm.unitNumber}`}
                          className="w-full min-w-0 px-1.5 py-0.5 text-[11px] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#0096D1] rounded focus:outline-none truncate"
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-xs text-slate-500 flex justify-between">
          <span>
            Tip: Click any status badge to toggle between PENDING and COMPLETED.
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
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Unit Number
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
                    value={pLastDate}
                    onChange={(e) => setPLastDate(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Next PM Date
                  </label>
                  <input
                    type="date"
                    required
                    value={pNextDate}
                    onChange={(e) => setPNextDate(e.target.value)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Type of Next PM Service
                </label>
                <select
                  value={pType}
                  onChange={(e) => setPType(e.target.value)}
                  className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md"
                >
                  {PM_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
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
    </div>
  );
};
