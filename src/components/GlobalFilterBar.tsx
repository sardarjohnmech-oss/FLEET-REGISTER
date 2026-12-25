import React, { useRef } from 'react';
import { ChevronDown, RotateCw, Search, X } from 'lucide-react';
import {
  DOCUMENT_TYPES,
  EQUIPMENT_TYPES,
  EXPIRY_BUCKETS,
  EquipmentType,
  ExpiryBucket,
  GlobalFilters,
} from '../types/fleet';
import { formatDisplayDate, getMonthBoundaries, MONTH_NAMES } from '../utils/dateUtils';

interface GlobalFilterBarProps {
  filters: GlobalFilters;
  onChange: (next: GlobalFilters) => void;
  onResetFilters: () => void;
  branches: string[];
  vendors: string[];
  equipmentTypes: string[];
  sourceFileName?: string;
}

const YEARS = [2025, 2026, 2027, 2028, 2029, 2030, 2031];

const SELECT_CLASS =
  'w-full h-full pl-2.5 pr-9 text-xs bg-white text-slate-900 font-medium appearance-none focus:outline-none cursor-pointer truncate';

const SELECT_CAP_CLASS =
  'hw-filter-cap absolute right-0 top-0 bottom-0 pointer-events-none';

export const GlobalFilterBar: React.FC<GlobalFilterBarProps> = ({
  filters,
  onChange,
  onResetFilters,
  branches,
  vendors,
  equipmentTypes,
  sourceFileName,
}) => {
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { monthStart, monthEnd, nextMonthLabel } = getMonthBoundaries(
    filters.month,
    filters.year
  );

  const updateField = <K extends keyof GlobalFilters>(
    key: K,
    value: GlobalFilters[K]
  ) => {
    onChange({ ...filters, [key]: value });
  };

  return (
    <section
      aria-label="Global Fleet Filters"
      className="bg-[#EEF2F6] border-b border-slate-300/90 lg:sticky lg:top-14 z-30 no-print shadow-[inset_0_1px_0_rgba(255,255,255,0.85)]"
    >
      <div className="w-full px-3 sm:px-5 py-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 items-end">
          {/* Branch */}
          <div className="flex flex-col gap-1 min-w-0">
            <label
              htmlFor="filter-branch"
              className="text-[11px] font-semibold text-slate-700 tracking-tight pl-0.5"
            >
              Branch
            </label>
            <div className="hw-filter-shell">
              <div className="hw-filter-inner">
                <select
                  id="filter-branch"
                  value={filters.branch}
                  onChange={(e) => updateField('branch', e.target.value)}
                  className={`${SELECT_CLASS} font-mono-tabular`}
                >
                  <option value="ALL">ALL</option>
                  {branches.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <span className={SELECT_CAP_CLASS} aria-hidden="true">
                  <ChevronDown className="w-3.5 h-3.5 stroke-[2.2]" />
                </span>
              </div>
            </div>
          </div>

          {/* Month */}
          <div className="flex flex-col gap-1 min-w-0">
            <label
              htmlFor="filter-month"
              className="text-[11px] font-semibold text-slate-700 tracking-tight pl-0.5"
            >
              Month
            </label>
            <div className="hw-filter-shell">
              <div className="hw-filter-inner">
                <select
                  id="filter-month"
                  value={filters.month}
                  onChange={(e) => updateField('month', Number(e.target.value))}
                  className={SELECT_CLASS}
                >
                  {MONTH_NAMES.map((name, idx) => (
                    <option key={name} value={idx}>
                      {name}
                    </option>
                  ))}
                </select>
                <span className={SELECT_CAP_CLASS} aria-hidden="true">
                  <ChevronDown className="w-3.5 h-3.5 stroke-[2.2]" />
                </span>
              </div>
            </div>
          </div>

          {/* Year */}
          <div className="flex flex-col gap-1 min-w-0">
            <label
              htmlFor="filter-year"
              className="text-[11px] font-semibold text-slate-700 tracking-tight pl-0.5"
            >
              Year
            </label>
            <div className="hw-filter-shell">
              <div className="hw-filter-inner">
                <select
                  id="filter-year"
                  value={filters.year}
                  onChange={(e) => updateField('year', Number(e.target.value))}
                  className={`${SELECT_CLASS} font-mono-tabular`}
                >
                  {YEARS.map((yr) => (
                    <option key={yr} value={yr}>
                      {yr}
                    </option>
                  ))}
                </select>
                <span className={SELECT_CAP_CLASS} aria-hidden="true">
                  <ChevronDown className="w-3.5 h-3.5 stroke-[2.2]" />
                </span>
              </div>
            </div>
          </div>

          {/* Document Type */}
          <div className="flex flex-col gap-1 min-w-0">
            <label
              htmlFor="filter-doc"
              className="text-[11px] font-semibold text-slate-700 tracking-tight pl-0.5"
            >
              Document Type
            </label>
            <div className="hw-filter-shell">
              <div className="hw-filter-inner">
                <select
                  id="filter-doc"
                  value={filters.documentType}
                  onChange={(e) =>
                    updateField(
                      'documentType',
                      e.target.value as GlobalFilters['documentType']
                    )
                  }
                  className={SELECT_CLASS}
                >
                  <option value="ALL">ALL</option>
                  {DOCUMENT_TYPES.map((dt) => (
                    <option key={dt} value={dt}>
                      {dt}
                    </option>
                  ))}
                </select>
                <span className={SELECT_CAP_CLASS} aria-hidden="true">
                  <ChevronDown className="w-3.5 h-3.5 stroke-[2.2]" />
                </span>
              </div>
            </div>
          </div>

          {/* List Status */}
          <div className="flex flex-col gap-1 min-w-0">
            <label
              htmlFor="filter-status"
              className="text-[11px] font-semibold text-slate-700 tracking-tight pl-0.5"
            >
              List Status
            </label>
            <div className="hw-filter-shell">
              <div className="hw-filter-inner">
                <select
                  id="filter-status"
                  value={filters.listStatus}
                  onChange={(e) =>
                    updateField('listStatus', e.target.value as ExpiryBucket)
                  }
                  className={SELECT_CLASS}
                >
                  {EXPIRY_BUCKETS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <span className={SELECT_CAP_CLASS} aria-hidden="true">
                  <ChevronDown className="w-3.5 h-3.5 stroke-[2.2]" />
                </span>
              </div>
            </div>
          </div>

          {/* Vendor */}
          <div className="flex flex-col gap-1 min-w-0">
            <label
              htmlFor="filter-vendor"
              className="text-[11px] font-semibold text-slate-700 tracking-tight pl-0.5"
            >
              Vendor
            </label>
            <div className="hw-filter-shell">
              <div className="hw-filter-inner">
                <select
                  id="filter-vendor"
                  value={filters.vendor}
                  onChange={(e) => updateField('vendor', e.target.value)}
                  className={SELECT_CLASS}
                >
                  <option value="ALL">ALL</option>
                  {vendors.map((v) => (
                    <option key={v} value={v}>
                      {v}
                    </option>
                  ))}
                </select>
                <span className={SELECT_CAP_CLASS} aria-hidden="true">
                  <ChevronDown className="w-3.5 h-3.5 stroke-[2.2]" />
                </span>
              </div>
            </div>
          </div>

          {/* Equipment Type */}
          <div className="flex flex-col gap-1 min-w-0">
            <label
              htmlFor="filter-type"
              className="text-[11px] font-semibold text-slate-700 tracking-tight pl-0.5"
            >
              Equipment Type
            </label>
            <div className="hw-filter-shell">
              <div className="hw-filter-inner">
                <select
                  id="filter-type"
                  value={filters.equipmentType}
                  onChange={(e) =>
                    updateField(
                      'equipmentType',
                      e.target.value as 'ALL' | EquipmentType
                    )
                  }
                  className={SELECT_CLASS}
                >
                  <option value="ALL">ALL</option>
                  {(equipmentTypes.length > 0 ? equipmentTypes : EQUIPMENT_TYPES).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
                <span className={SELECT_CAP_CLASS} aria-hidden="true">
                  <ChevronDown className="w-3.5 h-3.5 stroke-[2.2]" />
                </span>
              </div>
            </div>
          </div>

          {/* Search Box (matches reference recessed input + right magnifying-glass cap) */}
          <div className="col-span-2 sm:col-span-4 lg:col-span-1 flex flex-col gap-1 min-w-0">
            <label
              htmlFor="filter-search"
              className="text-[11px] font-semibold text-slate-700 tracking-tight pl-0.5"
            >
              Search Fleet
            </label>
            <div className="hw-filter-shell">
              <div className="hw-filter-inner">
                <input
                  ref={searchInputRef}
                  id="filter-search"
                  type="text"
                  value={filters.searchQuery}
                  onChange={(e) => updateField('searchQuery', e.target.value)}
                  placeholder="Unit, Reg#, Desc..."
                  className="w-full min-w-0 flex-1 h-full pl-2.5 pr-1.5 text-xs bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none"
                />
                {filters.searchQuery ? (
                  <button
                    type="button"
                    onClick={() => {
                      updateField('searchQuery', '');
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Clear search"
                    className="hw-filter-cap hover:brightness-105 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5 stroke-[2.2]" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => searchInputRef.current?.focus()}
                    aria-label="Focus search input"
                    className="hw-filter-cap hover:brightness-105 cursor-pointer"
                  >
                    <Search className="w-3.5 h-3.5 stroke-[2.2]" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Metadata bar with metallic hardware Reset chip */}
        <div className="mt-2.5 pt-2 border-t border-slate-300/70 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-700">
              Period: {formatDisplayDate(monthStart)} to {formatDisplayDate(monthEnd)}
            </span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span>Branch: {filters.branch}</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span>Next Month Window: {nextMonthLabel}</span>
            <span aria-hidden="true" className="text-slate-400">·</span>
            <span>Active Status: {filters.listStatus}</span>
            {sourceFileName && (
              <>
                <span aria-hidden="true" className="text-slate-400">·</span>
                <span className="truncate max-w-[260px]" title={sourceFileName}>
                  Workbook: {sourceFileName}
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onResetFilters}
            className="hw-reset-chip whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span className="hw-reset-chip-inner">
              <RotateCw className="w-3 h-3" aria-hidden="true" />
              <span>Reset Filters</span>
            </span>
          </button>
        </div>
      </div>
    </section>
  );
};
