import React, { Fragment, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Edit3,
  FileDown,
  Printer,
  SquarePlus,
  Wrench,
  X,
} from 'lucide-react';
import {
  ActiveTab,
  DocumentType,
  ExpiryBucket,
  FleetCategory,
  FleetWorkbookData,
  GlobalFilters,
} from '../types/fleet';
import {
  formatCompactDate,
  formatDisplayDate,
  getMonthBoundaries,
  MONTH_NAMES,
} from '../utils/dateUtils';
import {
  computeDashboardMetrics,
  computeDescriptionBreakdown,
  getBucketBadgeClasses,
} from '../utils/fleetEngine';
import { exportMatchingRecordsPdf } from '../utils/pdfExport';

const CATEGORY_THUMBNAILS: Record<
  FleetCategory,
  { src: string; alt: string }
> = {
  'STATIC EQUIPMENT': {
    src: '/src/assets/images/cat_static_generator_1796879067192.jpg',
    alt: 'Diesel Generator Static Equipment',
  },
  'LIGHT VEHICLE': {
    src: '/src/assets/images/cat_light_pickup_1796879067400.jpg',
    alt: 'Double-Cab Pickup Light Vehicle',
  },
  'HEAVY VEHICLE': {
    src: '/src/assets/images/cat_heavy_trailer_1796879067246.jpg',
    alt: 'Prime Mover & Flatbed Trailer Heavy Vehicle',
  },
  'MOBILE EARTH MOVING EQUIPMENT': {
    src: '/src/assets/images/cat_mobile_crane_1796879067841.jpg',
    alt: 'All-Terrain Mobile Crane',
  },
  'EARTH MOVING EQUIPMENT': {
    src: '/src/assets/images/cat_earth_moving_1796879068720.jpg',
    alt: 'Backhoe Loader Earth Moving Equipment',
  },
};

interface ExecutiveDashboardProps {
  data: FleetWorkbookData;
  filters: GlobalFilters;
  onUpdateFilters: (next: GlobalFilters) => void;
  onNavigateTab: (tab: ActiveTab) => void;
  onJumpToEditUnit: (unitId: string) => void;
}

export const ExecutiveDashboard: React.FC<ExecutiveDashboardProps> = ({
  data,
  filters,
  onUpdateFilters,
  onNavigateTab,
  onJumpToEditUnit,
}) => {
  const [expandedCategory, setExpandedCategory] =
    useState<FleetCategory | null>(null);
  const [failedThumbnails, setFailedThumbnails] = useState<
    Record<string, boolean>
  >({});

  const metrics = useMemo(
    () => computeDashboardMetrics(data, filters),
    [data, filters]
  );

  const expandedBreakdown = useMemo(
    () =>
      expandedCategory
        ? computeDescriptionBreakdown(data, filters, expandedCategory)
        : null,
    [data, filters, expandedCategory]
  );

  const { nextMonthLabel } = useMemo(
    () => getMonthBoundaries(filters.month, filters.year),
    [filters.month, filters.year]
  );

  const handleMatrixCellClick = (
    docType: 'ALL' | DocumentType,
    bucket: ExpiryBucket
  ) => {
    onUpdateFilters({
      ...filters,
      documentType: docType,
      listStatus: bucket,
    });
    onNavigateTab('DOWN LIST');
  };

  const handleKpiSelectBucket = (bucket: ExpiryBucket) => {
    onUpdateFilters({
      ...filters,
      documentType: 'ALL',
      listStatus: bucket,
    });
  };

  // Live Breakdown & Pending PM Service Chart / Notification metrics
  const maintenanceStats = useMemo(() => {
    const branchFilteredBD = data.breakdowns.filter((b) => {
      if (!filters.branch || filters.branch === 'ALL') return true;
      return (
        (b.branchPlant || 'PLS00015').trim().toUpperCase() ===
        filters.branch.trim().toUpperCase()
      );
    });
    const activeBreakdowns = branchFilteredBD.filter((b) => b.status === 'UP');
    const completedBreakdowns = branchFilteredBD.filter((b) => b.status === 'WC');
    const pendingPMs = data.pmServices.filter((p) => p.status === 'PENDING');
    const completedPMs = data.pmServices.filter((p) => p.status === 'COMPLETED');

    const activeBDPeek = activeBreakdowns
      .slice(0, 2)
      .map((b) => b.fleetCode)
      .join(', ');
    const avgActiveBDDays =
      activeBreakdowns.length > 0
        ? Math.round(
            activeBreakdowns.reduce((sum, b) => sum + (b.totalBreakdownDays || 0), 0) /
              activeBreakdowns.length
          )
        : 0;

    const sortedPendingPMs = [...pendingPMs].sort((a, b) =>
      (a.nextPmDate || '9999-12-31').localeCompare(b.nextPmDate || '9999-12-31')
    );
    const nextPM = sortedPendingPMs[0];

    const maxChartVal = Math.max(
      1,
      activeBreakdowns.length,
      completedBreakdowns.length,
      pendingPMs.length,
      completedPMs.length
    );

    return {
      activeBDCount: activeBreakdowns.length,
      completedBDCount: completedBreakdowns.length,
      totalBDCount: branchFilteredBD.length,
      pendingPMCount: pendingPMs.length,
      completedPMCount: completedPMs.length,
      totalPMCount: data.pmServices.length,
      totalOpenAlerts: activeBreakdowns.length + pendingPMs.length,
      activeBDPeek,
      avgActiveBDDays,
      nextPMUnit: nextPM?.unitNumber || '',
      nextPMDate: nextPM?.nextPmDate || '',
      maxChartVal,
    };
  }, [data.breakdowns, data.pmServices, filters.branch]);

  const monthHeading = `${MONTH_NAMES[filters.month]} ${filters.year}`;
  const shortMonthHeading = `${MONTH_NAMES[filters.month].slice(0, 3)} ${filters.year}`;

  return (
    <div className="space-y-6">
      {/* Top 6 KPI Cards */}
      <section aria-label="Executive KPI Summary" className="no-print">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          {/* 1. Total Units */}
          <button
            type="button"
            onClick={() => onNavigateTab('MASTER')}
            className="text-left bg-white border border-slate-200/90 hover:border-[#EA6C00] rounded-md overflow-hidden shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-col justify-between transition-all cursor-pointer group"
          >
            <div className="px-3.5 pt-2.5 pb-4">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="font-medium truncate">Master</span>
                <span className="font-mono-tabular truncate">
                  {filters.branch === 'ALL' ? 'All Branches' : filters.branch}
                </span>
              </div>
              <div className="mt-2.5 text-center">
                <div className="text-3xl font-bold text-[#334155] font-mono-tabular leading-none">
                  {metrics.totalUnits}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">Units</div>
              </div>
            </div>
            <div className="px-3.5 py-2 bg-[#EA6C00] group-hover:bg-[#D46100] text-white flex items-center justify-between gap-2 transition-colors">
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight truncate">
                  Total Units
                </div>
                <div className="text-[11px] text-white/90 leading-tight truncate mt-0.5">
                  {filters.equipmentType === 'ALL'
                    ? 'Filtered by branch, vendor & type'
                    : `Type: ${filters.equipmentType}`}
                </div>
              </div>
              <SquarePlus className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
            </div>
          </button>

          {/* 2. Units Expiring in Month */}
          <button
            type="button"
            onClick={() => handleMatrixCellClick('ALL', 'Expiring in month')}
            className="text-left bg-white border border-slate-200/90 hover:border-[#3F78B8] rounded-md overflow-hidden shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-col justify-between transition-all cursor-pointer group"
          >
            <div className="px-3.5 pt-2.5 pb-4">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="font-medium truncate">Fleet</span>
                <span className="font-mono-tabular truncate">{shortMonthHeading}</span>
              </div>
              <div className="mt-2.5 text-center">
                <div className="text-3xl font-bold text-[#334155] font-mono-tabular leading-none">
                  {metrics.unitsWithExpiryInMonth}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">Units</div>
              </div>
            </div>
            <div className="px-3.5 py-2 bg-[#3F78B8] group-hover:bg-[#3567A0] text-white flex items-center justify-between gap-2 transition-colors">
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight truncate">
                  Units Expiring ({MONTH_NAMES[filters.month].slice(0, 3)})
                </div>
                <div className="text-[11px] text-white/90 leading-tight truncate mt-0.5">
                  &ge; 1 document due
                </div>
              </div>
              <SquarePlus className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
            </div>
          </button>

          {/* 3. Docs Expiring in Month */}
          <button
            type="button"
            onClick={() => handleKpiSelectBucket('Expiring in month')}
            className={`text-left bg-white border rounded-md overflow-hidden shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-col justify-between transition-all cursor-pointer group ${
              filters.listStatus === 'Expiring in month'
                ? 'border-[#0099D4] ring-2 ring-[#0099D4]/30'
                : 'border-slate-200/90 hover:border-[#0099D4]'
            }`}
          >
            <div className="px-3.5 pt-2.5 pb-4">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="font-medium truncate">Current</span>
                <span className="font-mono-tabular truncate">{shortMonthHeading}</span>
              </div>
              <div className="mt-2.5 text-center">
                <div className="text-3xl font-bold text-[#334155] font-mono-tabular leading-none">
                  {metrics.docsExpiringInMonth}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">Documents</div>
              </div>
            </div>
            <div className="px-3.5 py-2 bg-[#0099D4] group-hover:bg-[#0082B5] text-white flex items-center justify-between gap-2 transition-colors">
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight truncate">
                  Docs Expiring in Month
                </div>
                <div className="text-[11px] text-white/90 leading-tight truncate mt-0.5">
                  Due in {monthHeading}
                </div>
              </div>
              <SquarePlus className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
            </div>
          </button>

          {/* 4. Expired Before Month */}
          <button
            type="button"
            onClick={() => handleKpiSelectBucket('Expired before month')}
            className={`text-left bg-white border rounded-md overflow-hidden shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-col justify-between transition-all cursor-pointer group ${
              filters.listStatus === 'Expired before month'
                ? 'border-[#0E947A] ring-2 ring-[#0E947A]/30'
                : 'border-slate-200/90 hover:border-[#0E947A]'
            }`}
          >
            <div className="px-3.5 pt-2.5 pb-4">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="font-medium truncate">Overdue</span>
                <span className="font-mono-tabular truncate">
                  Before {MONTH_NAMES[filters.month].slice(0, 3)}
                </span>
              </div>
              <div className="mt-2.5 text-center">
                <div className="text-3xl font-bold text-[#334155] font-mono-tabular leading-none">
                  {metrics.expiredBeforeMonth}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">Documents</div>
              </div>
            </div>
            <div className="px-3.5 py-2 bg-[#0E947A] group-hover:bg-[#0B7D67] text-white flex items-center justify-between gap-2 transition-colors">
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight truncate">
                  Expired Before Month
                </div>
                <div className="text-[11px] text-white/90 leading-tight truncate mt-0.5">
                  Overdue prior to start
                </div>
              </div>
              <SquarePlus className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
            </div>
          </button>

          {/* 5. Expiring Next Month */}
          <button
            type="button"
            onClick={() => handleKpiSelectBucket('Expiring next month')}
            className={`text-left bg-white border rounded-md overflow-hidden shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-col justify-between transition-all cursor-pointer group ${
              filters.listStatus === 'Expiring next month'
                ? 'border-[#E58E00] ring-2 ring-[#E58E00]/30'
                : 'border-slate-200/90 hover:border-[#E58E00]'
            }`}
          >
            <div className="px-3.5 pt-2.5 pb-4">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="font-medium truncate">Upcoming</span>
                <span className="font-mono-tabular truncate">{nextMonthLabel}</span>
              </div>
              <div className="mt-2.5 text-center">
                <div className="text-3xl font-bold text-[#334155] font-mono-tabular leading-none">
                  {metrics.expiringNextMonth}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">Documents</div>
              </div>
            </div>
            <div className="px-3.5 py-2 bg-[#E58E00] group-hover:bg-[#CC7E00] text-white flex items-center justify-between gap-2 transition-colors">
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight truncate">
                  Expiring Next Month
                </div>
                <div className="text-[11px] text-white/90 leading-tight truncate mt-0.5">
                  Due in {nextMonthLabel}
                </div>
              </div>
              <SquarePlus className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
            </div>
          </button>

          {/* 6. Valid Later */}
          <button
            type="button"
            onClick={() => handleKpiSelectBucket('Valid later')}
            className={`text-left bg-white border rounded-md overflow-hidden shadow-[0_1px_2px_rgba(11,62,94,0.06)] flex flex-col justify-between transition-all cursor-pointer group ${
              filters.listStatus === 'Valid later'
                ? 'border-[#3EA33A] ring-2 ring-[#3EA33A]/30'
                : 'border-slate-200/90 hover:border-[#3EA33A]'
            }`}
          >
            <div className="px-3.5 pt-2.5 pb-4">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="font-medium truncate">Compliant</span>
                <span className="font-mono-tabular truncate">After {nextMonthLabel}</span>
              </div>
              <div className="mt-2.5 text-center">
                <div className="text-3xl font-bold text-[#334155] font-mono-tabular leading-none">
                  {metrics.validLater}
                </div>
                <div className="mt-1 text-[11px] text-slate-400">Documents</div>
              </div>
            </div>
            <div className="px-3.5 py-2 bg-[#3EA33A] group-hover:bg-[#348E31] text-white flex items-center justify-between gap-2 transition-colors">
              <div className="min-w-0">
                <div className="text-xs font-bold leading-tight truncate">
                  Valid Later
                </div>
                <div className="text-[11px] text-white/90 leading-tight truncate mt-0.5">
                  Beyond {nextMonthLabel}
                </div>
              </div>
              <SquarePlus className="w-4 h-4 shrink-0 text-white" aria-hidden="true" />
            </div>
          </button>
        </div>
      </section>

      {/* Sections A & B: Compliance Matrix + Fleet Category Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start no-print">
        {/* Section A: Document-Wise Compliance Matrix */}
        <section className="xl:col-span-7 bg-white border border-slate-200/90 rounded-lg overflow-hidden shadow-[0_1px_2px_rgba(11,62,94,0.06)]">
          <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold tracking-tight text-[#16A34A]">
                Document-Wise Compliance Matrix ({monthHeading})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click any count cell to open matching units in the Down List
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-[#0284C7] font-semibold whitespace-nowrap">
              Next: {nextMonthLabel}
            </span>
          </div>

          <div className="overflow-x-auto lg:overflow-x-visible fleet-scroll">
            <table className="w-full lg:table-fixed text-xs sm:text-sm border-collapse">
              <colgroup>
                <col className="w-[24%]" />
                <col className="w-[15%]" />
                <col className="w-[17%]" />
                <col className="w-[15%]" />
                <col className="w-[14%]" />
                <col className="w-[15%]" />
              </colgroup>
              <thead>
                <tr className="bg-[#F4F7FA] border-b border-slate-200 text-[11px] sm:text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3 text-left">Document</th>
                  <th className="py-2.5 px-2 text-right text-[#DC2626] leading-tight">
                    Expired Before
                  </th>
                  <th className="py-2.5 px-2 text-right text-[#D97706] leading-tight">
                    Expiring in Month
                  </th>
                  <th className="py-2.5 px-2 text-right text-[#2563EB] leading-tight">
                    Expiring Next
                  </th>
                  <th className="py-2.5 px-2 text-right text-[#16A34A] leading-tight">
                    Valid Later
                  </th>
                  <th className="py-2.5 px-3 text-right text-slate-800 leading-tight">
                    Total Active
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {metrics.docMatrix.map((row) => (
                  <tr
                    key={row.documentType}
                    className="hover:bg-slate-50/80 transition-colors"
                  >
                    <td
                      className="py-2 px-3 font-medium text-slate-800 truncate"
                      title={row.documentType}
                    >
                      {row.documentType}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-tabular">
                      <button
                        type="button"
                        disabled={row.expiredBeforeMonth === 0}
                        onClick={() =>
                          handleMatrixCellClick(row.documentType, 'Expired before month')
                        }
                        className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                          row.expiredBeforeMonth > 0
                            ? 'text-[#DC2626] bg-[#FEF2F2] hover:bg-red-100 cursor-pointer'
                            : 'text-slate-300 cursor-default'
                        }`}
                      >
                        {row.expiredBeforeMonth}
                      </button>
                    </td>
                    <td className="py-2 px-3 text-right font-mono-tabular">
                      <button
                        type="button"
                        disabled={row.expiringInMonth === 0}
                        onClick={() =>
                          handleMatrixCellClick(row.documentType, 'Expiring in month')
                        }
                        className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                          row.expiringInMonth > 0
                            ? 'text-[#D97706] bg-[#FFFBEB] hover:bg-amber-100 cursor-pointer'
                            : 'text-slate-300 cursor-default'
                        }`}
                      >
                        {row.expiringInMonth}
                      </button>
                    </td>
                    <td className="py-2 px-3 text-right font-mono-tabular">
                      <button
                        type="button"
                        disabled={row.expiringNextMonth === 0}
                        onClick={() =>
                          handleMatrixCellClick(row.documentType, 'Expiring next month')
                        }
                        className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                          row.expiringNextMonth > 0
                            ? 'text-[#2563EB] bg-[#EFF6FF] hover:bg-blue-100 cursor-pointer'
                            : 'text-slate-300 cursor-default'
                        }`}
                      >
                        {row.expiringNextMonth}
                      </button>
                    </td>
                    <td className="py-2 px-3 text-right font-mono-tabular">
                      <button
                        type="button"
                        disabled={row.validLater === 0}
                        onClick={() =>
                          handleMatrixCellClick(row.documentType, 'Valid later')
                        }
                        className={`px-2 py-0.5 rounded font-semibold transition-colors ${
                          row.validLater > 0
                            ? 'text-[#16A34A] bg-[#F0FDF4] hover:bg-emerald-100 cursor-pointer'
                            : 'text-slate-300 cursor-default'
                        }`}
                      >
                        {row.validLater}
                      </button>
                    </td>
                    <td className="py-2 px-3 text-right font-mono-tabular font-semibold text-slate-900">
                      {row.totalActiveDocs}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
                  <td className="py-2.5 px-3">TOTAL</td>
                  <td className="py-2.5 px-2 text-right font-mono-tabular text-[#DC2626]">
                    {metrics.docTotals.expiredBeforeMonth}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono-tabular text-[#D97706]">
                    {metrics.docTotals.expiringInMonth}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono-tabular text-[#2563EB]">
                    {metrics.docTotals.expiringNextMonth}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono-tabular text-[#16A34A]">
                    {metrics.docTotals.validLater}
                  </td>
                  <td className="py-2.5 px-3 text-right font-mono-tabular">
                    {metrics.docTotals.totalActiveDocs}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>

        {/* Section B: Fleet Count by Category & Type + Charts */}
        <section className="xl:col-span-5 space-y-6">
          <div className="bg-white border border-slate-200/90 rounded-lg overflow-hidden shadow-[0_1px_2px_rgba(11,62,94,0.06)]">
            <div className="px-4 py-3 bg-white border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-bold tracking-tight text-[#16A34A]">
                  Fleet Count by Category &amp; Type
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Click any category row to open its description-wise breakdown
                </p>
              </div>
              <span className="font-mono-tabular text-sm font-bold text-[#9A6B00]">
                {metrics.categoryTotals.total} Units
              </span>
            </div>

            <div className="overflow-x-auto lg:overflow-x-visible">
              <table className="w-full lg:table-fixed text-xs sm:text-sm border-collapse">
                <colgroup>
                  <col className="w-[35%]" />
                  <col className="w-[9%]" />
                  <col className="w-[12%]" />
                  <col className="w-[9%]" />
                  <col className="w-[9%]" />
                  <col className="w-[15%]" />
                  <col className="w-[11%]" />
                </colgroup>
                <thead>
                  <tr className="bg-[#F4F7FA] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                    <th className="py-2.5 px-3 text-left">Category</th>
                    <th className="py-2.5 px-1.5 text-right whitespace-nowrap">P&amp;E</th>
                    <th className="py-2.5 px-1.5 text-right leading-tight whitespace-nowrap">NON P&amp;E</th>
                    <th className="py-2.5 px-1.5 text-right whitespace-nowrap">HIRE</th>
                    <th className="py-2.5 px-1.5 text-right whitespace-nowrap">STS</th>
                    <th className="py-2.5 px-1.5 text-right whitespace-nowrap">SUB-CONT</th>
                    <th className="py-2.5 px-2.5 text-right whitespace-nowrap">TOTAL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {metrics.categoryMatrix.map((row) => {
                    const thumb = CATEGORY_THUMBNAILS[row.category];
                    const imgFailed = failedThumbnails[row.category];
                    const isExpanded = expandedCategory === row.category;
                    return (
                      <Fragment key={row.category}>
                        <tr
                          onClick={() =>
                            setExpandedCategory((prev) =>
                              prev === row.category ? null : row.category
                            )
                          }
                          aria-expanded={isExpanded}
                          className={`cursor-pointer transition-colors ${
                            isExpanded
                              ? 'bg-[#F0F9FF]'
                              : 'hover:bg-[#F4F7FA]'
                          }`}
                        >
                          <td className="py-2.5 px-3 font-medium text-slate-800 text-xs">
                            <div className="flex items-center gap-2">
                              <span
                                className="text-slate-400 shrink-0"
                                aria-hidden="true"
                              >
                                {isExpanded ? (
                                  <ChevronDown className="w-4 h-4 text-[#0096D1]" />
                                ) : (
                                  <ChevronRight className="w-4 h-4" />
                                )}
                              </span>
                              <div className="w-10 h-8 sm:w-12 sm:h-9 shrink-0 flex items-center justify-center overflow-hidden rounded bg-white">
                                {!imgFailed ? (
                                  <img
                                    src={thumb.src}
                                    alt={thumb.alt}
                                    referrerPolicy="no-referrer"
                                    onError={() =>
                                      setFailedThumbnails((prev) => ({
                                        ...prev,
                                        [row.category]: true,
                                      }))
                                    }
                                    className="w-full h-full object-contain mix-blend-multiply"
                                  />
                                ) : (
                                  <span className="text-[10px] font-mono-tabular font-semibold text-slate-400">
                                    {row.category.slice(0, 3)}
                                  </span>
                                )}
                              </div>
                              <span className="tracking-tight leading-snug break-words">
                                {row.category}
                              </span>
                            </div>
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono-tabular text-slate-700 align-middle">
                            {row.pe}
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono-tabular text-slate-700 align-middle">
                            {row.nonPe}
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono-tabular text-slate-700 align-middle">
                            {row.hire}
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono-tabular text-slate-700 align-middle">
                            {row.sts}
                          </td>
                          <td className="py-2.5 px-1.5 text-right font-mono-tabular text-slate-700 align-middle">
                            {row.subCont}
                          </td>
                          <td className="py-2.5 px-2.5 text-right font-mono-tabular font-bold text-[#9A6B00] align-middle">
                            {row.total}
                          </td>
                        </tr>

                        {isExpanded && expandedBreakdown && (
                          <tr>
                            <td colSpan={7} className="p-0 bg-[#F4F7FA] border-y border-[#0096D1]/35">
                              <div className="px-3 py-2.5">
                                <div className="flex items-center justify-between gap-3 pb-2 mb-2 border-b border-slate-200">
                                  <div>
                                    <h3 className="text-xs font-semibold text-slate-900">
                                      Description-Wise Breakdown · {row.category}
                                    </h3>
                                    <p className="text-[11px] text-slate-500">
                                      Exact unit counts by equipment description
                                    </p>
                                  </div>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      setExpandedCategory(null);
                                    }}
                                    aria-label={`Close ${row.category} description breakdown`}
                                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-600 hover:text-slate-900 bg-white border border-slate-200 rounded cursor-pointer shrink-0"
                                  >
                                    <X className="w-3 h-3" aria-hidden="true" />
                                    <span>Close</span>
                                  </button>
                                </div>

                                <div className="max-h-72 overflow-y-auto fleet-scroll bg-white border border-slate-200 rounded">
                                  <table className="w-full lg:table-fixed text-xs border-collapse">
                                    <colgroup>
                                      <col className="w-[36%]" />
                                      <col className="w-[9%]" />
                                      <col className="w-[12%]" />
                                      <col className="w-[9%]" />
                                      <col className="w-[9%]" />
                                      <col className="w-[14%]" />
                                      <col className="w-[11%]" />
                                    </colgroup>
                                    <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
                                      <tr className="text-[11px] font-semibold text-slate-600">
                                        <th className="py-2 px-3 text-left">
                                          Veh / Eqpt Description
                                        </th>
                                        <th className="py-2 px-1.5 text-right whitespace-nowrap">P&amp;E</th>
                                        <th className="py-2 px-1.5 text-right leading-tight whitespace-nowrap">
                                          NON P&amp;E
                                        </th>
                                        <th className="py-2 px-1.5 text-right whitespace-nowrap">HIRE</th>
                                        <th className="py-2 px-1.5 text-right whitespace-nowrap">STS</th>
                                        <th className="py-2 px-1.5 text-right whitespace-nowrap">SUB-CONT</th>
                                        <th className="py-2 px-2.5 text-right whitespace-nowrap">TOTAL</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {expandedBreakdown.rows.length === 0 ? (
                                        <tr>
                                          <td
                                            colSpan={7}
                                            className="py-6 text-center text-xs text-slate-500"
                                          >
                                            No equipment descriptions match the current filters in{' '}
                                            {row.category}.
                                          </td>
                                        </tr>
                                      ) : (
                                        expandedBreakdown.rows.map((r) => (
                                          <tr key={r.description} className="hover:bg-slate-50">
                                            <td
                                              className="py-1.5 px-3 font-medium text-slate-800 truncate"
                                              title={r.description}
                                            >
                                              {r.description}
                                            </td>
                                            <td className="py-1.5 px-1.5 text-right font-mono-tabular text-slate-600">
                                              {r.pe}
                                            </td>
                                            <td className="py-1.5 px-1.5 text-right font-mono-tabular text-slate-600">
                                              {r.nonPe}
                                            </td>
                                            <td className="py-1.5 px-1.5 text-right font-mono-tabular text-slate-600">
                                              {r.hire}
                                            </td>
                                            <td className="py-1.5 px-1.5 text-right font-mono-tabular text-slate-600">
                                              {r.sts}
                                            </td>
                                            <td className="py-1.5 px-1.5 text-right font-mono-tabular text-slate-600">
                                              {r.subCont}
                                            </td>
                                            <td className="py-1.5 px-2.5 text-right font-mono-tabular font-semibold text-slate-900">
                                              {r.total}
                                            </td>
                                          </tr>
                                        ))
                                      )}
                                    </tbody>
                                    {expandedBreakdown.rows.length > 0 && (
                                      <tfoot className="sticky bottom-0 bg-slate-100 border-t border-slate-300 font-bold text-slate-900">
                                        <tr>
                                          <td
                                            className="py-1.5 px-3 truncate"
                                            title={`TOTAL – ${row.category}`}
                                          >
                                            TOTAL – {row.category}
                                          </td>
                                          <td className="py-1.5 px-1.5 text-right font-mono-tabular">
                                            {expandedBreakdown.totals.pe}
                                          </td>
                                          <td className="py-1.5 px-1.5 text-right font-mono-tabular">
                                            {expandedBreakdown.totals.nonPe}
                                          </td>
                                          <td className="py-1.5 px-1.5 text-right font-mono-tabular">
                                            {expandedBreakdown.totals.hire}
                                          </td>
                                          <td className="py-1.5 px-1.5 text-right font-mono-tabular">
                                            {expandedBreakdown.totals.sts}
                                          </td>
                                          <td className="py-1.5 px-1.5 text-right font-mono-tabular">
                                            {expandedBreakdown.totals.subCont}
                                          </td>
                                          <td className="py-1.5 px-2.5 text-right font-mono-tabular text-[#16A34A]">
                                            {expandedBreakdown.totals.total}
                                          </td>
                                        </tr>
                                      </tfoot>
                                    )}
                                  </table>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-[#F4F7FA] border-t-2 border-slate-300 font-bold text-slate-900">
                    <td className="py-2.5 px-3 text-xs sm:text-sm">TOTAL OF FLEETS</td>
                    <td className="py-2.5 px-1.5 text-right font-mono-tabular">
                      {metrics.categoryTotals.pe}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono-tabular">
                      {metrics.categoryTotals.nonPe}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono-tabular">
                      {metrics.categoryTotals.hire}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono-tabular">
                      {metrics.categoryTotals.sts}
                    </td>
                    <td className="py-2.5 px-1.5 text-right font-mono-tabular">
                      {metrics.categoryTotals.subCont}
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono-tabular text-[#9A6B00]">
                      {metrics.categoryTotals.total}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Breakdown & Pending PM Service Chart + Notifications */}
            <div className="p-4 border-t border-slate-200 bg-slate-50/60 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h3 className="text-xs font-bold text-[#16A34A]">
                    Breakdown &amp; Pending PM Service Alerts
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Active workshop breakdowns (UP) and scheduled PM service backlog
                  </p>
                </div>
                <span
                  className={`text-xs font-mono-tabular font-bold whitespace-nowrap ${
                    maintenanceStats.totalOpenAlerts > 0
                      ? 'text-[#DC2626]'
                      : 'text-[#16A34A]'
                  }`}
                >
                  {maintenanceStats.totalOpenAlerts} Open Alerts
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
                {/* Left: Breakdown & PM Service Comparison Bar Chart */}
                <div className="sm:col-span-5 bg-white border border-slate-200/90 rounded-md p-2.5">
                  <svg
                    viewBox="0 0 210 122"
                    className="w-full h-32"
                    role="img"
                    aria-label={`Maintenance Alert Chart: ${maintenanceStats.activeBDCount} Active Breakdowns, ${maintenanceStats.completedBDCount} Closed Breakdowns, ${maintenanceStats.pendingPMCount} Pending PM Services, ${maintenanceStats.completedPMCount} Completed PM Services`}
                  >
                    {/* Subtle horizontal gridlines */}
                    <line
                      x1="10"
                      y1="26"
                      x2="200"
                      y2="26"
                      stroke="#E2E8F0"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                    <line
                      x1="10"
                      y1="61"
                      x2="200"
                      y2="61"
                      stroke="#E2E8F0"
                      strokeWidth="1"
                      strokeDasharray="2 2"
                    />
                    <line
                      x1="10"
                      y1="96"
                      x2="200"
                      y2="96"
                      stroke="#CBD5E1"
                      strokeWidth="1"
                    />

                    {[
                      {
                        label: 'BD UP',
                        value: maintenanceStats.activeBDCount,
                        color: '#DC2626',
                        x: 16,
                      },
                      {
                        label: 'BD WC',
                        value: maintenanceStats.completedBDCount,
                        color: '#94A3B8',
                        x: 64,
                      },
                      {
                        label: 'PM Due',
                        value: maintenanceStats.pendingPMCount,
                        color: '#D97706',
                        x: 112,
                      },
                      {
                        label: 'PM Done',
                        value: maintenanceStats.completedPMCount,
                        color: '#16A34A',
                        x: 160,
                      },
                    ].map((bar) => {
                      const maxBarH = 68;
                      const h =
                        bar.value > 0
                          ? Math.max(6, (bar.value / maintenanceStats.maxChartVal) * maxBarH)
                          : 2;
                      const y = 96 - h;
                      const cx = bar.x + 16;
                      return (
                        <g key={bar.label}>
                          <rect
                            x={bar.x}
                            y={y}
                            width={32}
                            height={h}
                            rx={3}
                            fill={bar.color}
                          />
                          <text
                            x={cx}
                            y={Math.max(15, y - 5)}
                            textAnchor="middle"
                            fill={bar.value > 0 ? bar.color : '#94A3B8'}
                            fontSize="11"
                            fontWeight="700"
                            style={{ fontFamily: 'var(--font-mono)' }}
                          >
                            {bar.value}
                          </text>
                          <text
                            x={cx}
                            y={112}
                            textAnchor="middle"
                            fill="#475569"
                            fontSize="9.5"
                            fontWeight="600"
                          >
                            {bar.label}
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>

                {/* Right: Interactive Breakdown & Pending PM Notification Items */}
                <div className="sm:col-span-7 space-y-2.5">
                  {/* Breakdown Notification */}
                  <button
                    type="button"
                    onClick={() => onNavigateTab('BD')}
                    className={`w-full text-left bg-white border rounded-md px-3 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer group ${
                      maintenanceStats.activeBDCount > 0
                        ? 'border-red-200 hover:border-[#DC2626] hover:bg-[#FEF2F2]/40'
                        : 'border-slate-200 hover:border-[#16A34A]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-md shrink-0 flex items-center justify-center ${
                          maintenanceStats.activeBDCount > 0
                            ? 'bg-[#FEF2F2] text-[#DC2626]'
                            : 'bg-[#F0FDF4] text-[#16A34A]'
                        }`}
                      >
                        {maintenanceStats.activeBDCount > 0 ? (
                          <Wrench className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate group-hover:text-[#9A6B00]">
                          Breakdown Alert (UP)
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {maintenanceStats.activeBDCount > 0 ? (
                            <>
                              {maintenanceStats.activeBDPeek}
                              {maintenanceStats.activeBDCount > 2
                                ? ` +${maintenanceStats.activeBDCount - 2}`
                                : ''}{' '}
                              · Avg {maintenanceStats.avgActiveBDDays}d down
                            </>
                          ) : (
                            <>All closed · {maintenanceStats.completedBDCount} WC</>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div
                          className={`text-lg font-bold font-mono-tabular leading-none ${
                            maintenanceStats.activeBDCount > 0
                              ? 'text-[#DC2626]'
                              : 'text-[#16A34A]'
                          }`}
                        >
                          {maintenanceStats.activeBDCount}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-slate-400 mt-0.5">
                          / {maintenanceStats.totalBDCount} logs
                        </div>
                      </div>
                      <ChevronRight
                        className="w-4 h-4 text-slate-400 group-hover:text-[#9A6B00] transition-colors"
                        aria-hidden="true"
                      />
                    </div>
                  </button>

                  {/* Pending PM Service Notification */}
                  <button
                    type="button"
                    onClick={() => onNavigateTab('PM SERVICE')}
                    className={`w-full text-left bg-white border rounded-md px-3 py-2.5 flex items-center justify-between gap-3 transition-colors cursor-pointer group ${
                      maintenanceStats.pendingPMCount > 0
                        ? 'border-amber-200 hover:border-[#D97706] hover:bg-[#FFFBEB]/50'
                        : 'border-slate-200 hover:border-[#16A34A]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-9 h-9 rounded-md shrink-0 flex items-center justify-center ${
                          maintenanceStats.pendingPMCount > 0
                            ? 'bg-[#FFFBEB] text-[#D97706]'
                            : 'bg-[#F0FDF4] text-[#16A34A]'
                        }`}
                      >
                        {maintenanceStats.pendingPMCount > 0 ? (
                          <Clock className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 truncate group-hover:text-[#9A6B00]">
                          Pending PM Service
                        </div>
                        <div className="text-[11px] text-slate-500 truncate mt-0.5">
                          {maintenanceStats.pendingPMCount > 0 ? (
                            <>
                              {maintenanceStats.nextPMUnit
                                ? `Next: ${maintenanceStats.nextPMUnit}${
                                    maintenanceStats.nextPMDate
                                      ? ` (${formatCompactDate(maintenanceStats.nextPMDate)})`
                                      : ''
                                  }`
                                : 'Scheduled due'}{' '}
                              · {maintenanceStats.completedPMCount} done
                            </>
                          ) : (
                            <>All PM up to date · {maintenanceStats.completedPMCount} done</>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div
                          className={`text-lg font-bold font-mono-tabular leading-none ${
                            maintenanceStats.pendingPMCount > 0
                              ? 'text-[#D97706]'
                              : 'text-[#16A34A]'
                          }`}
                        >
                          {maintenanceStats.pendingPMCount}
                        </div>
                        <div className="text-[10px] font-mono-tabular text-slate-400 mt-0.5">
                          / {maintenanceStats.totalPMCount} sched
                        </div>
                      </div>
                      <ChevronRight
                        className="w-4 h-4 text-slate-400 group-hover:text-[#9A6B00] transition-colors"
                        aria-hidden="true"
                      />
                    </div>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Vehicle List Matching Active Filters (Mirroring Dashboard Bottom Grid) */}
      <section className="bg-white border border-slate-200/90 rounded-lg overflow-hidden shadow-[0_1px_2px_rgba(11,62,94,0.06)] print:border-none print:rounded-none print:shadow-none">
        {/* Print-only corporate report header */}
        <div className="hidden print:block pb-3 mb-3 border-b-2 border-[#FFC000]">
          <div className="flex items-baseline justify-between gap-4">
            <h1 className="text-base font-bold text-slate-900">
              FLEET REGISTER — Matching Document Expiry Records
            </h1>
            <span className="text-xs font-mono-tabular text-slate-600">
              {metrics.matchingItems.length} records · {metrics.downListUnits.length} units
            </span>
          </div>
          <p className="text-xs text-slate-600 mt-1">
            Branch: {filters.branch} · Period: {monthHeading} · Status: {filters.listStatus} · Document:{' '}
            {filters.documentType} · Vendor: {filters.vendor} · Type:{' '}
            {filters.equipmentType}
            {filters.searchQuery.trim()
              ? ` · Search: "${filters.searchQuery.trim()}"`
              : ''}
          </p>
        </div>

        <div className="px-4 py-3 border-b border-slate-200 bg-white flex flex-wrap items-center justify-between gap-3 no-print">
          <div>
            <h2 className="text-sm font-bold text-[#16A34A]">
              Matching Document Expiry Records ({monthHeading} · {filters.listStatus})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {metrics.matchingItems.length} matching records across{' '}
              {metrics.downListUnits.length} units · Branch: {filters.branch} · Doc: {filters.documentType} ·
              Vendor: {filters.vendor} · Type: {filters.equipmentType}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              disabled={metrics.matchingItems.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white border border-[#0099D4] text-[#0284C7] rounded-md hover:bg-[#F0F9FF] transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Print</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportMatchingRecordsPdf(
                  metrics.matchingItems,
                  filters,
                  metrics.downListUnits.length
                )
              }
              disabled={metrics.matchingItems.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] border-b-2 border-[#B38600] text-slate-950 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <FileDown className="w-3.5 h-3.5 text-slate-900" aria-hidden="true" />
              <span>Print PDF</span>
            </button>
          </div>
        </div>

        <div className="max-h-[460px] overflow-auto lg:overflow-x-visible print:max-h-none print:overflow-visible fleet-scroll">
          <table className="w-full lg:table-fixed text-xs border-collapse">
            <colgroup>
              <col className="w-[4%]" />
              <col className="w-[9%]" />
              <col className="w-[8%]" />
              <col className="w-[8%]" />
              <col className="w-[14%]" />
              <col className="w-[21%]" />
              <col className="w-[11%]" />
              <col className="w-[9%]" />
              <col className="w-[10%]" />
              <col className="w-[6%] print:hidden" />
            </colgroup>
            <thead className="sticky top-0 bg-[#F4F7FA] border-b border-slate-200 z-10 print:static">
              <tr className="text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-2 text-left">Sl.</th>
                <th className="py-2.5 px-2 text-left">Document</th>
                <th className="py-2.5 px-2 text-left">Unit No</th>
                <th className="py-2.5 px-2 text-left">Reg No</th>
                <th className="py-2.5 px-2 text-left">Category</th>
                <th className="py-2.5 px-2 text-left">Description</th>
                <th className="py-2.5 px-2 text-left">Vendor</th>
                <th className="py-2.5 px-2 text-left leading-tight">Expiry Date</th>
                <th className="py-2.5 px-2 text-left">Status</th>
                <th className="py-2.5 px-2 text-right print:hidden">Edit</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {metrics.matchingItems.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-10 text-center text-sm text-slate-500">
                    No document expiry records match the selected filters.
                  </td>
                </tr>
              ) : (
                metrics.matchingItems.map((item, idx) => {
                  const badge = getBucketBadgeClasses(item.bucket);
                  return (
                    <tr
                      key={`${item.unit.docRecord.id}-${item.docType}`}
                      className="hover:bg-slate-50"
                    >
                      <td className="py-2 px-2 font-mono-tabular text-slate-500">
                        {idx + 1}
                      </td>
                      <td
                        className="py-2 px-2 font-semibold text-slate-900 truncate"
                        title={item.docType}
                      >
                        {item.docType}
                      </td>
                      <td
                        className="py-2 px-2 font-mono-tabular font-semibold text-slate-900 truncate"
                        title={item.unit.docRecord.unitNumber}
                      >
                        {item.unit.docRecord.unitNumber}
                      </td>
                      <td
                        className="py-2 px-2 font-mono-tabular text-slate-700 truncate"
                        title={item.unit.docRecord.regNo}
                      >
                        {item.unit.docRecord.regNo}
                      </td>
                      <td
                        className="py-2 px-2 text-[11px] text-slate-600 truncate"
                        title={item.unit.resolvedCategory}
                      >
                        {item.unit.resolvedCategory}
                      </td>
                      <td
                        className="py-2 px-2 text-slate-800 truncate"
                        title={item.unit.docRecord.description}
                      >
                        {item.unit.docRecord.description}
                      </td>
                      <td
                        className="py-2 px-2 text-slate-700 truncate"
                        title={item.unit.resolvedVendor}
                      >
                        {item.unit.resolvedVendor}
                      </td>
                      <td
                        className="py-2 px-2 font-mono-tabular font-medium text-slate-900 whitespace-nowrap"
                        title={formatDisplayDate(item.expiryDate)}
                      >
                        {formatCompactDate(item.expiryDate)}
                      </td>
                      <td className="py-2 px-2 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center px-1.5 py-0.5 text-[11px] font-semibold rounded-full border ${badge.bg} ${badge.text} ${badge.border}`}
                        >
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-2 px-2 text-right whitespace-nowrap print:hidden">
                        <button
                          type="button"
                          onClick={() => onJumpToEditUnit(item.unit.docRecord.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0284C7] hover:text-[#16A34A] cursor-pointer"
                        >
                          <Edit3 className="w-3 h-3" aria-hidden="true" />
                          <span>Edit</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
