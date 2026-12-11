import React, { useMemo } from 'react';
import { AlertOctagon, CalendarClock, RotateCw, Search, X } from 'lucide-react';
import { DocumentRecord } from '../types/fleet';
import {
  formatDisplayDate,
  getMonthBoundaries,
  MONTH_NAMES,
  parseFleetDate,
  toISODate,
} from '../utils/dateUtils';
import { getAllRegisterExpiryValues } from '../utils/fleetEngine';

export type DocumentAlertFilter = 'ALL' | 'EXPIRED_NOW' | 'EXPIRING_THIS_MONTH';

interface DocumentRegisterTopBarProps {
  documents: DocumentRecord[];
  searchQuery: string;
  onSearchChange: (value: string) => void;
  alertFilter: DocumentAlertFilter;
  onAlertFilterChange: (next: DocumentAlertFilter) => void;
}

export const DocumentRegisterTopBar: React.FC<DocumentRegisterTopBarProps> = ({
  documents,
  searchQuery,
  onSearchChange,
  alertFilter,
  onAlertFilterChange,
}) => {
  const summary = useMemo(() => {
    const now = new Date();
    const todayISO = toISODate(now);
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();
    const { monthEnd } = getMonthBoundaries(currentMonth, currentYear);

    let expiredDocsCount = 0;
    let expiredUnitsCount = 0;
    let thisMonthDocsCount = 0;
    let thisMonthUnitsCount = 0;

    for (const rec of documents) {
      let unitHasExpired = false;
      let unitHasThisMonth = false;

      for (const rawVal of getAllRegisterExpiryValues(rec)) {
        const iso = parseFleetDate(rawVal);
        if (!iso) continue;
        if (iso < todayISO) {
          expiredDocsCount += 1;
          unitHasExpired = true;
        } else if (iso >= todayISO && iso <= monthEnd) {
          thisMonthDocsCount += 1;
          unitHasThisMonth = true;
        }
      }

      if (unitHasExpired) expiredUnitsCount += 1;
      if (unitHasThisMonth) thisMonthUnitsCount += 1;
    }

    return {
      todayISO,
      monthEnd,
      monthLabel: `${MONTH_NAMES[currentMonth]} ${currentYear}`,
      expiredDocsCount,
      expiredUnitsCount,
      thisMonthDocsCount,
      thisMonthUnitsCount,
    };
  }, [documents]);

  const isExpiredActive = alertFilter === 'EXPIRED_NOW';
  const isThisMonthActive = alertFilter === 'EXPIRING_THIS_MONTH';

  const expiredZero = summary.expiredDocsCount === 0;
  const thisMonthZero = summary.thisMonthDocsCount === 0;

  return (
    <section
      aria-label="Document Register Expiry Notifications and Search"
      className="bg-white border-b border-slate-200 lg:sticky lg:top-14 z-30 no-print"
    >
      <div className="w-full px-3 sm:px-5 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        {/* Two Notification Tiles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1 max-w-3xl">
          {/* Expired Documents (< Current Date) */}
          <button
            type="button"
            onClick={() =>
              onAlertFilterChange(isExpiredActive ? 'ALL' : 'EXPIRED_NOW')
            }
            aria-pressed={isExpiredActive}
            className={`text-left rounded-lg border px-3.5 py-2.5 transition-all cursor-pointer flex items-center gap-3 ${
              expiredZero
                ? isExpiredActive
                  ? 'bg-[#F0FDF4] border-[#16A34A] ring-2 ring-[#16A34A]/25'
                  : 'bg-[#F0FDF4]/60 border-emerald-200 hover:border-emerald-300'
                : isExpiredActive
                  ? 'bg-[#FEF2F2] border-[#DC2626] ring-2 ring-[#DC2626]/25'
                  : 'bg-[#FEF2F2]/75 border-red-200 hover:border-red-300'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-lg shrink-0 flex items-center justify-center ${
                expiredZero
                  ? 'bg-[#16A34A] text-white'
                  : 'bg-[#DC2626] text-white'
              }`}
            >
              <AlertOctagon className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[11px] font-bold uppercase tracking-wide ${
                    expiredZero ? 'text-[#15803D]' : 'text-[#B91C1C]'
                  }`}
                >
                  Expired Documents
                </span>
                <span className="text-[11px] font-mono-tabular text-slate-500">
                  &lt; {formatDisplayDate(summary.todayISO)}
                </span>
              </div>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span
                  className={`text-xl font-bold font-mono-tabular leading-none ${
                    expiredZero ? 'text-[#16A34A]' : 'text-[#DC2626]'
                  }`}
                >
                  {summary.expiredDocsCount}
                </span>
                <span className="text-xs text-slate-600 font-medium truncate">
                  {summary.expiredDocsCount === 1 ? 'document' : 'documents'} across{' '}
                  <span className="font-mono-tabular font-semibold text-slate-800">
                    {summary.expiredUnitsCount}
                  </span>{' '}
                  {summary.expiredUnitsCount === 1 ? 'unit' : 'units'}
                </span>
              </div>
            </div>
          </button>

          {/* This Month Expiry Documents */}
          <button
            type="button"
            onClick={() =>
              onAlertFilterChange(
                isThisMonthActive ? 'ALL' : 'EXPIRING_THIS_MONTH'
              )
            }
            aria-pressed={isThisMonthActive}
            className={`text-left rounded-lg border px-3.5 py-2.5 transition-all cursor-pointer flex items-center gap-3 ${
              thisMonthZero
                ? isThisMonthActive
                  ? 'bg-[#F0FDF4] border-[#16A34A] ring-2 ring-[#16A34A]/25'
                  : 'bg-[#F0FDF4]/60 border-emerald-200 hover:border-emerald-300'
                : isThisMonthActive
                  ? 'bg-[#FFFBEB] border-[#D97706] ring-2 ring-[#D97706]/25'
                  : 'bg-[#FFFBEB]/80 border-amber-200 hover:border-amber-300'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-lg shrink-0 flex items-center justify-center ${
                thisMonthZero
                  ? 'bg-[#16A34A] text-white'
                  : 'bg-[#D97706] text-white'
              }`}
            >
              <CalendarClock className="w-5 h-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`text-[11px] font-bold uppercase tracking-wide ${
                    thisMonthZero ? 'text-[#15803D]' : 'text-[#B45309]'
                  }`}
                >
                  This Month Expiry
                </span>
                <span className="text-[11px] font-mono-tabular text-slate-500">
                  {summary.monthLabel}
                </span>
              </div>
              <div className="flex items-baseline gap-2 mt-0.5">
                <span
                  className={`text-xl font-bold font-mono-tabular leading-none ${
                    thisMonthZero ? 'text-[#16A34A]' : 'text-[#D97706]'
                  }`}
                >
                  {summary.thisMonthDocsCount}
                </span>
                <span className="text-xs text-slate-600 font-medium truncate">
                  {summary.thisMonthDocsCount === 1 ? 'document' : 'documents'} across{' '}
                  <span className="font-mono-tabular font-semibold text-slate-800">
                    {summary.thisMonthUnitsCount}
                  </span>{' '}
                  {summary.thisMonthUnitsCount === 1 ? 'unit' : 'units'}
                </span>
              </div>
            </div>
          </button>
        </div>

        {/* Search Fleet & Active Filter Clear */}
        <div className="flex items-end gap-2.5 lg:w-[320px] xl:w-[360px] shrink-0">
          <div className="flex-1 flex flex-col gap-1">
            <label
              htmlFor="doc-filter-search"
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
                id="doc-filter-search"
                type="text"
                value={searchQuery}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="Unit, Reg#, Desc..."
                className="w-full h-9 pl-8 pr-8 text-sm bg-slate-50 border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0096D1] focus:border-[#0096D1]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => onSearchChange('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {(alertFilter !== 'ALL' || searchQuery.trim() !== '') && (
            <button
              type="button"
              onClick={() => {
                onAlertFilterChange('ALL');
                onSearchChange('');
              }}
              className="h-9 px-3 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-md whitespace-nowrap cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Show All</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
