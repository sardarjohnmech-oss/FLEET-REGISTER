import React, { useMemo, useState } from 'react';
import { CheckCircle2, Plus, Wrench, X } from 'lucide-react';
import {
  BreakdownRecord,
  BreakdownStatus,
  FleetWorkbookData,
  GlobalFilters,
  RepairType,
} from '../types/fleet';
import {
  calculateDaysInclusive,
  formatCompactDate,
  formatDisplayDate,
  toISODate,
} from '../utils/dateUtils';
import { sanitizeBranchValue } from '../utils/fleetEngine';

interface BreakdownTrackerViewProps {
  data: FleetWorkbookData;
  filters: GlobalFilters;
  onAddBreakdown: (record: Omit<BreakdownRecord, 'id' | 'srNo'>) => void;
  onUpdateBreakdown: (id: string, patch: Partial<BreakdownRecord>) => void;
}

export const BreakdownTrackerView: React.FC<BreakdownTrackerViewProps> = ({
  data,
  filters,
  onAddBreakdown,
  onUpdateBreakdown,
}) => {
  const [statusFilter, setStatusFilter] = useState<'ALL' | BreakdownStatus>('ALL');
  const [locationFilter, setLocationFilter] = useState<string>('ALL');
  const [modalMode, setModalMode] = useState<'ADD' | 'CLOSE' | null>(null);
  const [selectedBd, setSelectedBd] = useState<BreakdownRecord | null>(null);

  // Form states
  const [fleetCode, setFleetCode] = useState('');
  const [makeModel, setMakeModel] = useState('');
  const [repairType, setRepairType] = useState<RepairType>('MJR');
  const [repairDescription, setRepairDescription] = useState('');
  const [dateBD, setDateBD] = useState(toISODate(new Date()));
  const [dateIn, setDateIn] = useState('');
  const [repairLocation, setRepairLocation] = useState('SOHAR');
  const [branchPlant, setBranchPlant] = useState('PLS00015');
  const [remarks, setRemarks] = useState('UNDER PROGRESS');
  const [closedDate, setClosedDate] = useState(toISODate(new Date()));
  const [demobDays, setDemobDays] = useState(0);
  const [brNumber, setBrNumber] = useState('');

  const filteredBreakdowns = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();
    return data.breakdowns.filter((b) => {
      if (
        filters.branch &&
        filters.branch !== 'ALL' &&
        sanitizeBranchValue(b.branchPlant).toUpperCase() !==
          filters.branch.trim().toUpperCase()
      ) {
        return false;
      }
      if (statusFilter !== 'ALL' && b.status !== statusFilter) return false;
      if (
        locationFilter !== 'ALL' &&
        b.repairLocation.toUpperCase() !== locationFilter.toUpperCase()
      ) {
        return false;
      }
      if (q) {
        const hay = `${b.fleetCode} ${b.makeModel} ${b.repairDescription} ${b.repairLocation} ${b.brNumber}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data.breakdowns, filters.branch, statusFilter, locationFilter, filters.searchQuery]);

  const kpis = useMemo(() => {
    const activeUP = data.breakdowns.filter((b) => b.status === 'UP').length;
    const completedWC = data.breakdowns.filter((b) => b.status === 'WC').length;
    const totalDays = data.breakdowns.reduce(
      (sum, b) => sum + (b.totalBreakdownDays || 0),
      0
    );
    const avgDays =
      data.breakdowns.length > 0
        ? (totalDays / data.breakdowns.length).toFixed(1)
        : '0.0';
    return { activeUP, completedWC, avgDays };
  }, [data.breakdowns]);

  const uniqueLocations = useMemo(() => {
    const set = new Set<string>(['GHALA', 'SOHAR', 'SALALAH']);
    data.breakdowns.forEach((b) => {
      if (b.repairLocation.trim()) set.add(b.repairLocation.trim().toUpperCase());
    });
    return Array.from(set);
  }, [data.breakdowns]);

  const openAddModal = () => {
    setSelectedBd(null);
    setFleetCode('');
    setMakeModel('');
    setRepairType('MJR');
    setRepairDescription('');
    setDateBD(toISODate(new Date()));
    setDateIn('');
    setRepairLocation('SOHAR');
    setBranchPlant('PLS00015');
    setRemarks('UNDER PROGRESS');
    setDemobDays(0);
    setBrNumber('');
    setModalMode('ADD');
  };

  const openCloseModal = (bd: BreakdownRecord) => {
    setSelectedBd(bd);
    setClosedDate(bd.bdClosedDate || toISODate(new Date()));
    setRemarks(bd.status === 'UP' ? 'WORK COMPLETED' : bd.remarks);
    setDemobDays(bd.demobBDDays || 0);
    setBrNumber(bd.brNumber || '');
    setModalMode('CLOSE');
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
      branchPlant: branchPlant.trim().toUpperCase() || 'PLS00015',
      status: 'UP',
      remarks: remarks.trim().toUpperCase() || 'UNDER PROGRESS',
      bdClosedDate: '',
      normalBreakdownDays: normalDays,
      demobBDDays: demobDays,
      totalBreakdownDays: normalDays + demobDays,
      brNumber: brNumber.trim().toUpperCase(),
    });
    setModalMode(null);
  };

  const handleCloseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBd) return;
    const normalDays =
      calculateDaysInclusive(selectedBd.dateBD, closedDate) ||
      selectedBd.normalBreakdownDays;
    onUpdateBreakdown(selectedBd.id, {
      status: 'WC',
      bdClosedDate: closedDate,
      remarks: remarks.trim().toUpperCase() || 'WORK COMPLETED',
      demobBDDays: demobDays,
      normalBreakdownDays: normalDays,
      totalBreakdownDays: normalDays + demobDays,
      brNumber: brNumber.trim().toUpperCase(),
    });
    setModalMode(null);
  };

  return (
    <div className="space-y-5">
      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
            Mean downtime across {data.breakdowns.length} logged repairs
          </div>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-4 shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-base font-bold text-[#16A34A]">
            STS P&amp;E Daily Breakdown Tracker (BD)
          </h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Track MIN, MJR, and Accident repairs across GHALA and SOHAR workshops
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Filter Breakdown Status"
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as 'ALL' | BreakdownStatus)
            }
            className="h-9 px-2.5 text-xs font-medium bg-slate-50 border border-slate-300 rounded-md text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
          >
            <option value="ALL">All Statuses</option>
            <option value="UP">UP (Under Progress)</option>
            <option value="WC">WC (Work Completed)</option>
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
            onClick={openAddModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 border-b-2 border-[#B38600] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Log Breakdown</span>
          </button>
        </div>
      </div>

      {/* Breakdown Table - Full Screen Single View */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto lg:overflow-x-visible fleet-scroll max-h-[calc(100vh-260px)] overflow-y-auto">
          <table className="w-full lg:table-fixed text-[11px] border-collapse">
            <colgroup>
              <col className="w-[3.2%]" />
              <col className="w-[6.8%]" />
              <col className="w-[14.5%]" />
              <col className="w-[5.5%]" />
              <col className="w-[17.5%]" />
              <col className="w-[7.5%]" />
              <col className="w-[7.5%]" />
              <col className="w-[6.5%]" />
              <col className="w-[6.0%]" />
              <col className="w-[7.5%]" />
              <col className="w-[5.0%]" />
              <col className="w-[6.5%]" />
              <col className="w-[6.0%]" />
            </colgroup>
            <thead className="sticky top-0 z-20 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200]">
              <tr>
                <th className="py-2 px-1.5 text-center">Sr</th>
                <th className="py-2 px-1.5 text-left leading-tight">Fleet Code</th>
                <th className="py-2 px-1.5 text-left">Make / Model</th>
                <th className="py-2 px-1.5 text-left">Type</th>
                <th className="py-2 px-1.5 text-left">Repair Description</th>
                <th className="py-2 px-1.5 text-left leading-tight">Date B/D</th>
                <th className="py-2 px-1.5 text-left leading-tight">Date In</th>
                <th className="py-2 px-1.5 text-left leading-tight">Location</th>
                <th className="py-2 px-1.5 text-left">Status</th>
                <th className="py-2 px-1.5 text-left leading-tight">
                  Closed Date
                </th>
                <th className="py-2 px-1.5 text-right leading-tight">
                  Days
                </th>
                <th className="py-2 px-1.5 text-left leading-tight">BR No</th>
                <th className="py-2 px-1.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredBreakdowns.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-12 text-center text-sm text-slate-500">
                    No breakdown tickets match the selected filters.
                  </td>
                </tr>
              ) : (
                filteredBreakdowns.map((bd, idx) => {
                  const isUP = bd.status === 'UP';
                  return (
                    <tr key={bd.id} className="hover:bg-slate-50">
                      <td className="py-1.5 px-1.5 text-center font-mono-tabular text-slate-500">
                        {idx + 1}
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
                        {bd.totalBreakdownDays}
                      </td>
                      <td
                        className="py-1.5 px-1.5 font-mono-tabular text-slate-600 truncate"
                        title={bd.brNumber || '—'}
                      >
                        {bd.brNumber || '—'}
                      </td>
                      <td className="py-1.5 px-1.5 text-right whitespace-nowrap">
                        {isUP ? (
                          <button
                            type="button"
                            onClick={() => openCloseModal(bd)}
                            className="px-2 py-0.5 text-[10px] font-semibold bg-[#FFC000] text-slate-950 rounded hover:bg-[#E6AD00] transition-colors cursor-pointer"
                          >
                            Close
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateBreakdown(bd.id, {
                                status: 'UP',
                                bdClosedDate: '',
                                remarks: 'REOPENED',
                              })
                            }
                            className="px-2 py-0.5 text-[10px] font-medium bg-white border border-slate-300 text-slate-700 rounded hover:bg-slate-50 transition-colors cursor-pointer"
                          >
                            Reopen
                          </button>
                        )}
                      </td>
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

      {/* Close Breakdown Modal */}
      {modalMode === 'CLOSE' && selectedBd && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-md overflow-hidden">
            <div className="px-5 py-3.5 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200] flex items-center justify-between">
              <h2 className="text-sm font-bold">
                Close Breakdown Ticket – {selectedBd.fleetCode}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="text-slate-800 hover:text-slate-950 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCloseSubmit} className="p-5 space-y-3">
              <div className="text-xs text-slate-600 bg-slate-50 p-3 rounded border border-slate-200">
                <span className="font-semibold text-slate-900">
                  {selectedBd.makeModel}
                </span>{' '}
                · Date B/D: {formatDisplayDate(selectedBd.dateBD)}
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  B/D Closed Date
                </label>
                <input
                  type="date"
                  required
                  value={closedDate}
                  onChange={(e) => setClosedDate(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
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
                <div>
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
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Closing Remarks
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                />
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
                  className="px-4 py-2 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white rounded-md transition-colors cursor-pointer"
                >
                  Mark Work Completed (WC)
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
