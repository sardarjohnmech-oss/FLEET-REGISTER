import React, { useMemo, useState } from 'react';
import { FileDown, FileSpreadsheet, Printer } from 'lucide-react';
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
import { exportDownListPdf } from '../utils/pdfExport';

interface DownListViewProps {
  data: FleetWorkbookData;
  filters: GlobalFilters;
}

type DisplayMode = 'MATCHING STATUS ONLY' | 'ALL DOCUMENTS';

function hasMeaningfulText(val?: string): boolean {
  const upper = (val || '').trim().toUpperCase();
  return Boolean(
    upper && upper !== '—' && upper !== '*' && upper !== '-' && upper !== 'NIL'
  );
}

export const DownListView: React.FC<DownListViewProps> = ({ data, filters }) => {
  const [displayMode, setDisplayMode] =
    useState<DisplayMode>('MATCHING STATUS ONLY');

  const metrics = useMemo(
    () => computeDashboardMetrics(data, filters),
    [data, filters]
  );

  // Only display document columns that actually have data in the active filtered list & mode
  const visibleDocTypes = useMemo(() => {
    if (metrics.downListUnits.length === 0) return [];
    return DOCUMENT_TYPES.filter((dt) => {
      if (displayMode === 'MATCHING STATUS ONLY') {
        const matchesDoc =
          filters.documentType === 'ALL' || filters.documentType === dt;
        if (!matchesDoc) return false;
        return metrics.downListUnits.some((u) => {
          const bucket = classifyExpiryDate(
            u.docRecord.docs[dt],
            filters.month,
            filters.year
          );
          return bucket !== null && bucket === filters.listStatus;
        });
      }
      return metrics.downListUnits.some((u) => {
        const raw = (u.docRecord.docs[dt] || '').trim();
        if (!raw || raw === '*') return false;
        const bucket = classifyExpiryDate(raw, filters.month, filters.year);
        return bucket !== null || raw.toUpperCase() === 'AV';
      });
    });
  }, [
    metrics.downListUnits,
    displayMode,
    filters.documentType,
    filters.month,
    filters.year,
    filters.listStatus,
  ]);

  // Also hide fixed columns (except SL# & DESCRIPTION) if every cell in filtered rows is empty/NIL
  const showBranchCol = useMemo(
    () =>
      metrics.downListUnits.length === 0 ||
      metrics.downListUnits.some((u) => hasMeaningfulText(u.resolvedBranch)),
    [metrics.downListUnits]
  );
  const showUnitCol = useMemo(
    () =>
      metrics.downListUnits.length === 0 ||
      metrics.downListUnits.some((u) =>
        hasMeaningfulText(u.docRecord.unitNumber)
      ),
    [metrics.downListUnits]
  );
  const showRegCol = useMemo(
    () =>
      metrics.downListUnits.length === 0 ||
      metrics.downListUnits.some((u) => hasMeaningfulText(u.docRecord.regNo)),
    [metrics.downListUnits]
  );
  const showVendorCol = useMemo(
    () =>
      metrics.downListUnits.length === 0 ||
      metrics.downListUnits.some((u) => hasMeaningfulText(u.resolvedVendor)),
    [metrics.downListUnits]
  );

  const totalColCount =
    2 +
    (showBranchCol ? 1 : 0) +
    (showUnitCol ? 1 : 0) +
    (showRegCol ? 1 : 0) +
    (showVendorCol ? 1 : 0) +
    visibleDocTypes.length;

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
            {visibleDocTypes.length > 0
              ? ` · Active columns: ${visibleDocTypes.length}`
              : ''}
            {filters.branch !== 'ALL' ? ` · Branch: ${filters.branch}` : ''}
            {filters.vendor !== 'ALL' ? ` · Vendor: ${filters.vendor}` : ''}
            {filters.equipmentType !== 'ALL'
              ? ` · Type: ${filters.equipmentType}`
              : ''}
            {filters.searchQuery.trim()
              ? ` · Search: "${filters.searchQuery.trim()}"`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 no-print">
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
            disabled={metrics.downListUnits.length === 0}
            onClick={() =>
              exportDownListWorkbook(
                metrics.downListUnits,
                filters,
                displayMode,
                visibleDocTypes
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-slate-300 text-slate-800 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-slate-800" aria-hidden="true" />
            <span>Export (.xlsx)</span>
          </button>

          <button
            type="button"
            disabled={metrics.downListUnits.length === 0}
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-white border border-[#0099D4] text-[#0284C7] hover:bg-[#F0F9FF] rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print</span>
          </button>

          <button
            type="button"
            disabled={metrics.downListUnits.length === 0}
            onClick={() =>
              exportDownListPdf(
                metrics.downListUnits,
                filters,
                displayMode,
                visibleDocTypes
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] border-b-2 border-[#B38600] text-slate-950 rounded-md transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            <FileDown className="w-3.5 h-3.5 text-slate-900" aria-hidden="true" />
            <span>Print PDF</span>
          </button>
        </div>
      </div>

      {/* Color Legend */}
      <div className="flex flex-wrap items-center gap-4 px-1 text-xs print:text-[9px] text-slate-600">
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

      {/* Down List Matrix Table - Active Non-Empty Columns Only, Full-Width Fit in Print */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden print:rounded-none print:border-slate-300">
        <div className="overflow-x-auto fleet-scroll max-h-[calc(100vh-225px)] overflow-y-auto print:max-h-none print:overflow-visible">
          <table className="w-max min-w-full print:w-full print:min-w-0 print:table-auto text-[11px] print:text-[9px] border-collapse">
            <thead className="sticky top-0 z-20 bg-[#808080] text-white border-b-2 border-[#595959] print:static print:table-header-group">
              <tr>
                <th className="py-2 px-2 print:py-1 print:px-1 text-center font-semibold whitespace-nowrap min-w-[44px] print:min-w-0">
                  SL#
                </th>
                {showBranchCol && (
                  <th className="py-2 px-2 print:py-1 print:px-1 text-left font-semibold whitespace-nowrap min-w-[78px] print:min-w-0">
                    BRANCH
                  </th>
                )}
                {showUnitCol && (
                  <th className="py-2 px-2 print:py-1 print:px-1 text-left font-semibold whitespace-nowrap min-w-[82px] print:min-w-0">
                    UNIT NO
                  </th>
                )}
                {showRegCol && (
                  <th className="py-2 px-2 print:py-1 print:px-1 text-left font-semibold whitespace-nowrap min-w-[84px] print:min-w-0">
                    REG NO
                  </th>
                )}
                <th className="py-2 px-2 print:py-1 print:px-1 text-left font-semibold whitespace-nowrap min-w-[190px] print:min-w-0">
                  DESCRIPTION
                </th>
                {showVendorCol && (
                  <th className="py-2 px-2 print:py-1 print:px-1 text-left font-semibold whitespace-nowrap min-w-[115px] print:min-w-0">
                    VENDOR
                  </th>
                )}
                {visibleDocTypes.map((dt) => (
                  <th
                    key={dt}
                    className="py-2 px-2 print:py-1 print:px-1 text-center font-semibold whitespace-nowrap min-w-[82px] print:min-w-0 border-l border-white/20"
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
                    colSpan={totalColCount}
                    className="py-12 text-center text-sm text-slate-500"
                  >
                    No units match the selected Down List criteria ({monthHeading} ·{' '}
                    {filters.listStatus}).
                  </td>
                </tr>
              ) : (
                metrics.downListUnits.map((u, idx) => (
                  <tr
                    key={u.docRecord.id}
                    className="hover:bg-slate-50 print:break-inside-avoid"
                  >
                    <td className="py-1.5 px-2 print:py-1 print:px-1 text-center font-mono-tabular text-slate-500 whitespace-nowrap">
                      {idx + 1}
                    </td>
                    {showBranchCol && (
                      <td className="py-1.5 px-2 print:py-1 print:px-1 font-mono-tabular text-slate-700 whitespace-nowrap">
                        {u.resolvedBranch}
                      </td>
                    )}
                    {showUnitCol && (
                      <td className="py-1.5 px-2 print:py-1 print:px-1 font-mono-tabular font-semibold text-slate-900 whitespace-nowrap">
                        {u.docRecord.unitNumber}
                      </td>
                    )}
                    {showRegCol && (
                      <td className="py-1.5 px-2 print:py-1 print:px-1 font-mono-tabular text-slate-700 whitespace-nowrap">
                        {u.docRecord.regNo}
                      </td>
                    )}
                    <td
                      className="py-1.5 px-2 print:py-1 print:px-1 text-slate-800 truncate max-w-[230px] print:whitespace-normal print:max-w-none"
                      title={u.docRecord.description}
                    >
                      {u.docRecord.description}
                    </td>
                    {showVendorCol && (
                      <td
                        className="py-1.5 px-2 print:py-1 print:px-1 text-slate-700 truncate max-w-[150px] print:whitespace-normal print:max-w-none"
                        title={u.resolvedVendor}
                      >
                        {u.resolvedVendor}
                      </td>
                    )}
                    {visibleDocTypes.map((dt) => {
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
                              className="py-1.5 px-0.5 print:py-1 print:px-1 text-center text-slate-300 border-l border-slate-100"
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
                            className={`py-1.5 px-1 print:py-1 print:px-1 text-center font-mono-tabular font-semibold whitespace-nowrap border-l border-slate-100 ${badge.bg} ${badge.text}`}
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
                            className="py-1.5 px-1 print:py-1 print:px-1 text-center text-slate-400 border-l border-slate-100"
                          >
                            {raw || '*'}
                          </td>
                        );
                      }
                      const badge = getBucketBadgeClasses(bucket);
                      return (
                        <td
                          key={dt}
                          className={`py-1.5 px-1 print:py-1 print:px-1 text-center font-mono-tabular font-medium whitespace-nowrap border-l border-slate-100 ${badge.bg} ${badge.text}`}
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
