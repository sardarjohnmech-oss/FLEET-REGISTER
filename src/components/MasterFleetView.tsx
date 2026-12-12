import React, { useMemo, useRef, useState } from 'react';
import { Plus, Upload, X } from 'lucide-react';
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
  matchesVendorTypeSearch,
  normalizeEquipmentType,
  resolveMasterEquipmentType,
} from '../utils/fleetEngine';

interface MasterFleetViewProps {
  data: FleetWorkbookData;
  filters: GlobalFilters;
  onUpdateMasterUnit: (unitId: string, patch: Partial<MasterUnit>) => void;
  onAddMasterUnit: (unit: Omit<MasterUnit, 'id' | 'slNo'>) => void;
  onImportMasterList: (files: File[]) => void;
}

export const MasterFleetView: React.FC<MasterFleetViewProps> = ({
  data,
  filters,
  onUpdateMasterUnit,
  onAddMasterUnit,
  onImportMasterList,
}) => {
  const [showAddMaster, setShowAddMaster] = useState(false);
  const masterImportInputRef = useRef<HTMLInputElement>(null);

  // Add Master Unit Form
  const [mCompany, setMCompany] = useState('STS');
  const [mUnitNo, setMUnitNo] = useState('');
  const [mRegNo, setMRegNo] = useState('');
  const [mSerial, setMSerial] = useState('');
  const [mDesc, setMDesc] = useState('');
  const [mCategory, setMCategory] = useState<FleetCategory>('LIGHT VEHICLE');
  const [mType, setMType] = useState<EquipmentType>('P&E');
  const [mProject, setMProject] = useState('EPCC');
  const [mAvLoc, setMAvLoc] = useState('SOHAR');
  const [mConf1, setMConf1] = useState('Khajal-Admin');
  const [mConf2, setMConf2] = useState('RENGA RAJ');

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

  const filteredMaster = useMemo(() => {
    return data.masterList
      .map((m) => ({
        master: m,
        resolvedType: resolveMasterEquipmentType(m, docHireLookup),
      }))
      .filter(({ master: m, resolvedType }) =>
        matchesVendorTypeSearch(
          m.company,
          resolvedType,
          m.unitNumber,
          m.regNo,
          m.description,
          filters,
          m.branchPlant
        )
      );
  }, [data.masterList, docHireLookup, filters]);

  const handleMasterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onAddMasterUnit({
      company: mCompany.trim() || 'STS',
      unitNumber: mUnitNo.trim().toUpperCase() || 'NIL',
      regNo: mRegNo.trim().toUpperCase() || 'NIL',
      serialNumber: mSerial.trim().toUpperCase(),
      description: mDesc.trim().toUpperCase(),
      category: mCategory,
      equipmentType: mType,
      equipmentStatus: 'AV',
      branchPlant: 'PLS00015',
      businessUnit: 'SOHAR OPS',
      location: mAvLoc.trim().toUpperCase() || 'SOHAR',
      project: mProject.trim().toUpperCase() || 'EPCC',
      avLocation: mAvLoc.trim().toUpperCase() || 'SOHAR',
      firstConfirmedBy: mConf1.trim(),
      secondConfirmedBy: mConf2.trim(),
      remark: '',
    });
    setMUnitNo('');
    setMRegNo('');
    setMSerial('');
    setMDesc('');
    setShowAddMaster(false);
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
            Active PLS00015 fleet asset register · Inline editable status, project, location, confirmation, and remarks
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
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
            onClick={() => setShowAddMaster(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 border-b-2 border-[#B38600] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Master Unit</span>
          </button>
        </div>
      </div>

      {/* MASTER LIST TABLE */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto lg:overflow-x-visible fleet-scroll max-h-[calc(100vh-225px)] overflow-y-auto">
          <table className="w-full lg:table-fixed text-[11px] border-collapse">
            <colgroup>
              <col className="w-[3.2%]" />
              <col className="w-[8.5%]" />
              <col className="w-[6.0%]" />
              <col className="w-[6.0%]" />
              <col className="w-[13.5%]" />
              <col className="w-[10.5%]" />
              <col className="w-[5.0%]" />
              <col className="w-[5.3%]" />
              <col className="w-[5.8%]" />
              <col className="w-[7.5%]" />
              <col className="w-[6.5%]" />
              <col className="w-[7.5%]" />
              <col className="w-[7.2%]" />
              <col className="w-[7.5%]" />
            </colgroup>
            <thead className="sticky top-0 z-20 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200]">
              <tr>
                <th className="py-2 px-1.5 text-center">Sl.</th>
                <th className="py-2 px-1.5 text-left">Company</th>
                <th className="py-2 px-1.5 text-left">Unit No</th>
                <th className="py-2 px-1.5 text-left">REG#</th>
                <th className="py-2 px-1.5 text-left">Description</th>
                <th className="py-2 px-1.5 text-left">Category</th>
                <th className="py-2 px-1.5 text-left leading-tight">Type</th>
                <th className="py-2 px-1.5 text-left">Status</th>
                <th className="py-2 px-1.5 text-left leading-tight">Branch</th>
                <th className="py-2 px-1.5 text-left">Project</th>
                <th className="py-2 px-1.5 text-left leading-tight">AV Loc</th>
                <th className="py-2 px-1.5 text-left leading-tight">1st Conf.</th>
                <th className="py-2 px-1.5 text-left leading-tight">2nd Conf.</th>
                <th className="py-2 px-1.5 text-left">Remark</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredMaster.length === 0 ? (
                <tr>
                  <td colSpan={14} className="py-12 text-center text-sm text-slate-500">
                    No master fleet assets match the current filters.
                  </td>
                </tr>
              ) : (
                filteredMaster.map(({ master: m, resolvedType }, idx) => (
                  <tr key={m.id} className="hover:bg-slate-50">
                    <td className="py-1.5 px-1.5 text-center font-mono-tabular text-slate-500">
                      {idx + 1}
                    </td>
                    <td className="py-1.5 px-1.5 text-slate-700 truncate" title={m.company}>
                      {m.company}
                    </td>
                    <td className="py-1.5 px-1.5 font-mono-tabular font-semibold text-slate-900 truncate">
                      {m.unitNumber}
                    </td>
                    <td className="py-1.5 px-1.5 font-mono-tabular text-slate-700 truncate">
                      {m.regNo}
                    </td>
                    <td
                      className="py-1.5 px-1.5 text-slate-800 truncate"
                      title={m.description}
                    >
                      {m.description}
                    </td>
                    <td className="py-1.5 px-1.5 text-slate-700 truncate" title={m.category}>
                      {m.category}
                    </td>
                    <td className="py-1.5 px-1.5 font-medium text-slate-700 truncate">
                      {resolvedType}
                    </td>
                    <td className="py-1.5 px-1">
                      <select
                        aria-label={`Equipment Status for ${m.unitNumber}`}
                        value={m.equipmentStatus}
                        onChange={(e) =>
                          onUpdateMasterUnit(m.id, {
                            equipmentStatus: e.target.value,
                          })
                        }
                        className={`w-full px-1 py-0.5 text-[11px] font-semibold rounded border focus:outline-none ${
                          m.equipmentStatus === 'BD'
                            ? 'bg-[#FEF2F2] text-[#DC2626] border-red-200'
                            : m.equipmentStatus === 'DS'
                              ? 'bg-[#FFFBEB] text-[#D97706] border-amber-200'
                              : 'bg-[#F0FDF4] text-[#16A34A] border-emerald-200'
                        }`}
                      >
                        <option value="AV">AV</option>
                        <option value="BD">BD</option>
                        <option value="DS">DS</option>
                      </select>
                    </td>
                    <td className="py-1.5 px-1.5 font-mono-tabular text-slate-600 truncate">
                      {m.branchPlant}
                    </td>
                    <td className="py-1.5 px-1">
                      <input
                        type="text"
                        value={m.project}
                        onChange={(e) =>
                          onUpdateMasterUnit(m.id, { project: e.target.value })
                        }
                        aria-label={`Project for ${m.unitNumber}`}
                        className="w-full min-w-0 px-1 py-0.5 text-[11px] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#0096D1] rounded focus:outline-none truncate"
                      />
                    </td>
                    <td className="py-1.5 px-1">
                      <input
                        type="text"
                        value={m.avLocation}
                        onChange={(e) =>
                          onUpdateMasterUnit(m.id, { avLocation: e.target.value })
                        }
                        aria-label={`AV Location for ${m.unitNumber}`}
                        className="w-full min-w-0 px-1 py-0.5 text-[11px] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#0096D1] rounded focus:outline-none truncate"
                      />
                    </td>
                    <td className="py-1.5 px-1">
                      <input
                        type="text"
                        value={m.firstConfirmedBy}
                        onChange={(e) =>
                          onUpdateMasterUnit(m.id, {
                            firstConfirmedBy: e.target.value,
                          })
                        }
                        aria-label={`1st Confirmed By for ${m.unitNumber}`}
                        className="w-full min-w-0 px-1 py-0.5 text-[11px] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#0096D1] rounded focus:outline-none truncate"
                      />
                    </td>
                    <td className="py-1.5 px-1">
                      <input
                        type="text"
                        value={m.secondConfirmedBy}
                        onChange={(e) =>
                          onUpdateMasterUnit(m.id, {
                            secondConfirmedBy: e.target.value,
                          })
                        }
                        aria-label={`2nd Confirmed By for ${m.unitNumber}`}
                        className="w-full min-w-0 px-1 py-0.5 text-[11px] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#0096D1] rounded focus:outline-none truncate"
                      />
                    </td>
                    <td className="py-1.5 px-1">
                      <input
                        type="text"
                        value={m.remark}
                        placeholder="Remark..."
                        onChange={(e) =>
                          onUpdateMasterUnit(m.id, { remark: e.target.value })
                        }
                        aria-label={`Remark for ${m.unitNumber}`}
                        className="w-full min-w-0 px-1 py-0.5 text-[11px] bg-transparent hover:bg-white focus:bg-white border border-transparent focus:border-[#0096D1] rounded focus:outline-none truncate"
                      />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Master Unit Modal */}
      {showAddMaster && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-lg w-full max-w-xl overflow-hidden">
            <div className="px-5 py-3.5 bg-[#FFC000] text-slate-950 border-b-2 border-[#C79200] flex items-center justify-between">
              <h2 className="text-sm font-bold">Add Unit to Master Fleet List</h2>
              <button
                type="button"
                onClick={() => setShowAddMaster(false)}
                className="text-slate-800 hover:text-slate-950 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleMasterSubmit} className="p-5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Company / Vendor
                  </label>
                  <input
                    type="text"
                    required
                    value={mCompany}
                    onChange={(e) => setMCompany(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Unit Number
                  </label>
                  <input
                    type="text"
                    required
                    value={mUnitNo}
                    onChange={(e) => setMUnitNo(e.target.value)}
                    placeholder="e.g. VT-905"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    REG#
                  </label>
                  <input
                    type="text"
                    value={mRegNo}
                    onChange={(e) => setMRegNo(e.target.value)}
                    placeholder="e.g. 5421/H.A"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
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
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md font-mono-tabular"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    required
                    value={mDesc}
                    onChange={(e) => setMDesc(e.target.value)}
                    placeholder="e.g. PICKUP D/C TOYOTA HILUX"
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Category
                  </label>
                  <select
                    value={mCategory}
                    onChange={(e) => setMCategory(e.target.value as FleetCategory)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md"
                  >
                    {FLEET_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Equipment Type
                  </label>
                  <select
                    value={mType}
                    onChange={(e) => setMType(e.target.value as EquipmentType)}
                    className="w-full h-9 px-2.5 text-sm border border-slate-300 rounded-md"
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
                    Project
                  </label>
                  <input
                    type="text"
                    value={mProject}
                    onChange={(e) => setMProject(e.target.value)}
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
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
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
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
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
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
                    className="w-full h-9 px-3 text-sm border border-slate-300 rounded-md"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setShowAddMaster(false)}
                  className="px-4 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-md cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white rounded-md transition-colors cursor-pointer"
                >
                  Add Master Unit
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
