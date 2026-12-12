import React, { useMemo, useState } from 'react';
import { FileSpreadsheet, Printer } from 'lucide-react';
import {
  DOCUMENT_TYPES,
  FleetWorkbookData,
  GlobalFilters,
} from '../types/fleet';
import {
  classifyExpiryDate,
  formatCompactDate,
  formatDisplayDate,
  MONTH_NAMES,
} from '../utils/dateUtils';
import { exportDownListWorkbook } from '../utils/excelSync';
import {
  computeDashboardMetrics,
  getBucketBadgeClasses,
} from '../utils/fleetEngine';

interface DownListViewProps {
  data: FleetWorkbookData;
  filters: GlobalFilters;
}

type DisplayMode = 'MATCHING STATUS ONLY' | 'ALL DOCUMENTS';

export const DownListView: React.FC<DownListViewProps> = ({ data, filters }) => {
  const [displayMode, setDisplayMode] =
    useState<DisplayMode>('MATCHING STATUS ONLY');

  const metrics = useMemo(
    () => computeDashboardMetrics(data, filters),
    [data, filters]
  );

  const monthHeading = `${MONTH_NAMES[filters.month]} ${filters.year}`;

  return (
    <div className="space-y-4">
      {/* Action & Toggle Bar (Title & filter summary remain visible in print) */}
      <div className="bg-white border border-slate-200/90 rounded-lg p-4 shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-wrap items-center justify-between gap-4 print:border-0 print:border-b-2 print:border-[#FFC000] print:rounded-none print:px-0 print:py-2 print:shadow-none">
        <div>
          <h1 className="text-base font-bold text-[#16A34A] print:text-slate-900">
            Down List / Compliance Action List ({monthHeading})
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 print:text-slate-700">
            {metrics.downListUnits.length} units matching{' '}
            <span className="font-semibold text-slate-700 print:text-slate-900">
              {filters.listStatus}
            </span>{' '}
            · Document filter:{' '}
            <span className="font-semibold text-slate-700 print:text-slate-900">
              {filters.documentType}
            </span>
            {filters.branch !== 'ALL' ? ` · Branch: ${filters.branch}` : ''}
            {filters.vendor !== 'ALL' ? ` · Vendor: ${filters.vendor}` : ''}
            {filters.equipmentType !== 'ALL' ? ` · Type: ${filters.equipmentType}` : ''}
            {filters.searchQuery.trim() ? ` · Search: "${filters.searchQuery.trim()}"` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 no-print">
          {/* Date Display Segmented Control */}
          <div
            className="inline-flex items-center p-1 bg-slate-100 rounded-md border border-slate-200"
            role="group"
            aria-label="Date Display Mode"
          >
            <button
              type="button"
              onClick={() => setDisplayMode('MATCHING STATUS ONLY')}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                displayMode === 'MATCHING STATUS ONLY'
                  ? 'bg-[#FFC000] text-slate-950 border-b-2 border-[#B38600]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Matching Status Only
            </button>
            <button
              type="button"
              onClick={() => setDisplayMode('ALL DOCUMENTS')}
              className={`px-3 py-1.5 text-xs font-semibold rounded transition-colors whitespace-nowrap cursor-pointer ${
                displayMode === 'ALL DOCUMENTS'
                  ? 'bg-[#FFC000] text-slate-950 border-b-2 border-[#B38600]'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Documents
            </button>
          </div>

          <button
            type="button"
            onClick={() =>
              exportDownListWorkbook(metrics.downListUnits, filters, displayMode)
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] border-b-2 border-[#B38600] text-slate-950 rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-slate-900" aria-hidden="true" />
            <span>Export Down List (.xlsx)</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#0099D4] text-[#0284C7] hover:bg-[#F0F9FF] rounded-md transition-colors whitespace-nowrap cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {/* Color Legend */}
      <div className="flex flex-wrap items-center gap-4 px-1 text-xs text-slate-600">
        <span className="font-semibold text-slate-700">Status Legend:</span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-[#FEF2F2] border border-red-300" />
          Expired Before Month
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-[#FFFBEB] border border-amber-300" />
          Expiring in Month
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-[#EFF6FF] border border-blue-300" />
          Expiring Next Month
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-xs bg-[#F0FDF4] border border-emerald-300" />
          Valid Later
        </span>
      </div>

      {/* Down List Matrix Table - Full Screen Single View */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print:rounded-none print:border-slate-300">
        <div className="overflow-x-auto fleet-scroll max-h-[calc(100vh-225px)] overflow-y-auto print:max-h-none print:overflow-visible">
          <table className="w-max min-w-full text-[11px] border-collapse">
            <thead className="sticky top-0 z-20 bg-[#808080] text-white border-b-2 border-[#595959] print:static">
              <tr>
                <th className="py-2 px-2 text-center font-semibold whitespace-nowrap min-w-[46px]">SL#</th>
                <th className="py-2 px-2 text-left font-semibold whitespace-nowrap min-w-[82px]">BRANCH</th>
                <th className="py-2 px-2 text-left font-semibold whitespace-nowrap min-w-[84px]">UNIT NO</th>
                <th className="py-2 px-2 text-left font-semibold whitespace-nowrap min-w-[88px]">REG NO</th>
                <th className="py-2 px-2 text-left font-semibold whitespace-nowrap min-w-[140px]">CATEGORY</th>
                <th className="py-2 px-2 text-left font-semibold whitespace-nowrap min-w-[200px]">
                  DESCRIPTION
                </th>
                <th className="py-2 px-2 text-left font-semibold whitespace-nowrap min-w-[120px]">VENDOR</th>
                {DOCUMENT_TYPES.map((dt) => (
                  <th
                    key={dt}
                    className="py-2 px-2 text-center font-semibold whitespace-nowrap min-w-[86px] border-l border-white/20"
                    title={dt}
                  >
                    {dt}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {metrics.downListUnits.length === 0 ? (
                <tr>
                  <td
                    colSpan={7 + DOCUMENT_TYPES.length}
                    className="py-12 text-center text-sm text-slate-500"
                  >
                    No units match the selected Down List criteria ({monthHeading} ·{' '}
                    {filters.listStatus}).
                  </td>
                </tr>
              ) : (
                metrics.downListUnits.map((u, idx) => (
                  <tr key={u.docRecord.id} className="hover:bg-slate-50">
                    <td className="py-1.5 px-2 text-center font-mono-tabular text-slate-500 whitespace-nowrap">
                      {idx + 1}
                    </td>
                    <td className="py-1.5 px-2 font-mono-tabular text-slate-700 whitespace-nowrap">
                      {u.resolvedBranch}
                    </td>
                    <td className="py-1.5 px-2 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                      {u.docRecord.unitNumber}
                    </td>
                    <td className="py-1.5 px-2 font-mono-tabular text-slate-700 whitespace-nowrap">
                      {u.docRecord.regNo}
                    </td>
                    <td
                      className="py-1.5 px-2 text-slate-600 truncate max-w-[170px]"
                      title={u.resolvedCategory}
                    >
                      {u.resolvedCategory}
                    </td>
                    <td
                      className="py-1.5 px-2 text-slate-800 truncate max-w-[230px]"
                      title={u.docRecord.description}
                    >
                      {u.docRecord.description}
                    </td>
                    <td
                      className="py-1.5 px-2 text-slate-700 truncate max-w-[150px]"
                      title={u.resolvedVendor}
                    >
                      {u.resolvedVendor}
                    </td>
                    {DOCUMENT_TYPES.map((dt) => {
                      const raw = u.docRecord.docs[dt];
                      const bucket = classifyExpiryDate(
                        raw,
                        filters.month,
                        filters.year
                      );

                      if (displayMode === 'MATCHING STATUS ONLY') {
                        const matchesDoc =
                          filters.documentType === 'ALL' ||
                          filters.documentType === dt;
                        const isMatch =
                          bucket !== null &&
                          matchesDoc &&
                          bucket === filters.listStatus;
                        if (!isMatch) {
                          return (
                            <td
                              key={dt}
                              className="py-1.5 px-0.5 text-center text-slate-300 border-l border-slate-100"
                            >
                              *
                            </td>
                          );
                        }
                        const badge = getBucketBadgeClasses(bucket);
                        return (
                          <td
                            key={dt}
                            title={`${dt}: ${formatDisplayDate(raw)} (${bucket})`}
                            className={`py-1.5 px-0.5 text-center font-mono-tabular font-semibold whitespace-nowrap border-l border-slate-100 ${badge.bg} ${badge.text}`}
                          >
                            {formatCompactDate(raw)}
                          </td>
                        );
                      }

                      // ALL DOCUMENTS mode
                      if (!bucket) {
                        return (
                          <td
                            key={dt}
                            className="py-1.5 px-0.5 text-center text-slate-400 border-l border-slate-100"
                          >
                            {raw || '*'}
                          </td>
                        );
                      }
                      const badge = getBucketBadgeClasses(bucket);
                      return (
                        <td
                          key={dt}
                          className={`py-1.5 px-0.5 text-center font-mono-tabular font-medium whitespace-nowrap border-l border-slate-100 ${badge.bg} ${badge.text}`}
                          title={`${dt}: ${formatDisplayDate(raw)} (${bucket})`}
                        >
                          {formatCompactDate(raw)}
                        </td>
                      );
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
