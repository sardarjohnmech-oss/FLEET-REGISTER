import React from 'react';
import { RotateCw, Search } from 'lucide-react';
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

export const GlobalFilterBar: React.FC<GlobalFilterBarProps> = ({
  filters,
  onChange,
  onResetFilters,
  branches,
  vendors,
  equipmentTypes,
  sourceFileName,
}) => {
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
      className="bg-white border-b border-slate-200 lg:sticky lg:top-14 z-30 no-print"
    >
      <div className="w-full px-3 sm:px-5 py-3">
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2.5 items-end">
          {/* Branch */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="filter-branch"
              className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide"
            >
              Branch
            </label>
            <select
              id="filter-branch"
              value={filters.branch}
              onChange={(e) => updateField('branch', e.target.value)}
              className="h-9 px-2.5 text-sm bg-slate-50 border border-slate-300 rounded-md text-slate-900 font-medium font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
            >
              <option value="ALL">ALL</option>
              {branches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          {/* Month */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="filter-month"
              className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide"
            >
              Month
            </label>
            <select
              id="filter-month"
              value={filters.month}
              onChange={(e) => updateField('month', Number(e.target.value))}
              className="h-9 px-2.5 text-sm bg-slate-50 border border-slate-300 rounded-md text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
            >
              {MONTH_NAMES.map((name, idx) => (
                <option key={name} value={idx}>
                  {name}
                </option>
              ))}
            </select>
          </div>

          {/* Year */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="filter-year"
              className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide"
            >
              Year
            </label>
            <select
              id="filter-year"
              value={filters.year}
              onChange={(e) => updateField('year', Number(e.target.value))}
              className="h-9 px-2.5 text-sm bg-slate-50 border border-slate-300 rounded-md text-slate-900 font-medium font-mono-tabular focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
            >
              {YEARS.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          {/* Document Type */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="filter-doc"
              className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide"
            >
              Document Type
            </label>
            <select
              id="filter-doc"
              value={filters.documentType}
              onChange={(e) =>
                updateField(
                  'documentType',
                  e.target.value as GlobalFilters['documentType']
                )
              }
              className="h-9 px-2.5 text-sm bg-slate-50 border border-slate-300 rounded-md text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
            >
              <option value="ALL">ALL</option>
              {DOCUMENT_TYPES.map((dt) => (
                <option key={dt} value={dt}>
                  {dt}
                </option>
              ))}
            </select>
          </div>

          {/* List Status */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="filter-status"
              className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide"
            >
              List Status
            </label>
            <select
              id="filter-status"
              value={filters.listStatus}
              onChange={(e) =>
                updateField('listStatus', e.target.value as ExpiryBucket)
              }
              className="h-9 px-2.5 text-sm bg-slate-50 border border-slate-300 rounded-md text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
            >
              {EXPIRY_BUCKETS.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          {/* Vendor */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="filter-vendor"
              className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide"
            >
              Vendor
            </label>
            <select
              id="filter-vendor"
              value={filters.vendor}
              onChange={(e) => updateField('vendor', e.target.value)}
              className="h-9 px-2.5 text-sm bg-slate-50 border border-slate-300 rounded-md text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
            >
              <option value="ALL">ALL</option>
              {vendors.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </div>

          {/* Equipment Type */}
          <div className="flex flex-col gap-1">
            <label
              htmlFor="filter-type"
              className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide"
            >
              Equipment Type
            </label>
            <select
              id="filter-type"
              value={filters.equipmentType}
              onChange={(e) =>
                updateField(
                  'equipmentType',
                  e.target.value as 'ALL' | EquipmentType
                )
              }
              className="h-9 px-2.5 text-sm bg-slate-50 border border-slate-300 rounded-md text-slate-900 font-medium focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
            >
              <option value="ALL">ALL</option>
              {(equipmentTypes.length > 0 ? equipmentTypes : EQUIPMENT_TYPES).map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>

          {/* Search Box */}
          <div className="col-span-2 sm:col-span-4 lg:col-span-1 flex flex-col gap-1">
            <label
              htmlFor="filter-search"
              className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide"
            >
              Search Fleet
            </label>
            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="filter-search"
                type="text"
                value={filters.searchQuery}
                onChange={(e) => updateField('searchQuery', e.target.value)}
                placeholder="Unit, Reg#, Desc..."
                className="w-full h-9 pl-8 pr-2.5 text-sm bg-slate-50 border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
              />
            </div>
          </div>
        </div>

        {/* Quiet metadata bar */}
        <div className="mt-2.5 pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium text-slate-700">
              Period: {formatDisplayDate(monthStart)} to {formatDisplayDate(monthEnd)}
            </span>
            <span aria-hidden="true">·</span>
            <span>Branch: {filters.branch}</span>
            <span aria-hidden="true">·</span>
            <span>Next Month Window: {nextMonthLabel}</span>
            <span aria-hidden="true">·</span>
            <span>Active Status: {filters.listStatus}</span>
            {sourceFileName && (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate max-w-[260px]" title={sourceFileName}>
                  Workbook: {sourceFileName}
                </span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onResetFilters}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#0284C7] hover:text-[#16A34A] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCw className="w-3 h-3" aria-hidden="true" />
            <span>Reset Filters</span>
          </button>
        </div>
      </div>
    </section>
  );
};
