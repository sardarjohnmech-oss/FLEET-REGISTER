import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  Edit3,
} from 'lucide-react';
import {
  ActiveTab,
  DocumentType,
  ExpiryBucket,
  FLEET_CATEGORIES,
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
  onTogglePMStatus: (pmId: string) => void;
}

export const ExecutiveDashboard: React.FC<ExecutiveDashboardProps> = ({
  data,
  filters,
  onUpdateFilters,
  onNavigateTab,
  onJumpToEditUnit,
  onTogglePMStatus,
}) => {
  const [selectedCategory, setSelectedCategory] =
    useState<FleetCategory>('STATIC EQUIPMENT');
  const [failedThumbnails, setFailedThumbnails] = useState<
    Record<string, boolean>
  >({});

  const metrics = useMemo(
    () => computeDashboardMetrics(data, filters),
    [data, filters]
  );

  const descBreakdown = useMemo(
    () => computeDescriptionBreakdown(data, filters, selectedCategory),
    [data, filters, selectedCategory]
  );

  const { monthEnd, nextMonthLabel } = useMemo(
    () => getMonthBoundaries(filters.month, filters.year),
    [filters.month, filters.year]
  );

  const duePMServices = useMemo(() => {
    const q = filters.searchQuery.trim().toLowerCase();
    return data.pmServices
      .filter((pm) => {
        if (q) {
          const hay = `${pm.unitNumber} ${pm.description} ${pm.avLocation}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return pm.status === 'PENDING' || (pm.nextPmDate && pm.nextPmDate <= monthEnd);
      })
      .sort((a, b) => {
        if (a.status !== b.status) return a.status === 'PENDING' ? -1 : 1;
        return (a.nextPmDate || '').localeCompare(b.nextPmDate || '');
      });
  }, [data.pmServices, monthEnd, filters.searchQuery]);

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

  // Donut chart percentages for Fleet Equipment Type
  const totalFleets = metrics.categoryTotals.total || 1;
  const pePct = (metrics.categoryTotals.pe / totalFleets) * 100;
  const nonPePct = (metrics.categoryTotals.nonPe / totalFleets) * 100;
  const hirePct = (metrics.categoryTotals.hire / totalFleets) * 100;
  const donutRadius = 42;
  const donutCirc = 2 * Math.PI * donutRadius;
  const peStroke = (pePct / 100) * donutCirc;
  const nonPeStroke = (nonPePct / 100) * donutCirc;
  const hireStroke = (hirePct / 100) * donutCirc;

  const monthHeading = `${MONTH_NAMES[filters.month]} ${filters.year}`;

  return (
    <div className="space-y-6">
      {/* Top 6 KPI Cards */}
      <section aria-label="Executive KPI Summary">
        <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-6 gap-3">
          {/* 1. Total Units */}
          <button
            type="button"
            onClick={() => onNavigateTab('MASTER & PM')}
            className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-lg p-4 transition-colors cursor-pointer"
          >
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide truncate">
              Total Units
            </div>
            <div className="mt-2 text-3xl font-bold text-[#0F5132] font-mono-tabular">
              {metrics.totalUnits}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 truncate">
              Filtered by vendor &amp; type
            </div>
          </button>

          {/* 2. Units with Expiry in Month */}
          <button
            type="button"
            onClick={() => handleMatrixCellClick('ALL', 'Expiring in month')}
            className="text-left bg-white border border-slate-200 hover:border-amber-300 rounded-lg p-4 transition-colors cursor-pointer"
          >
            <div className="text-xs font-semibold text-slate-500 uppercase tracking-wide truncate">
              Units Expiring ({MONTH_NAMES[filters.month].slice(0, 3)})
            </div>
            <div className="mt-2 text-3xl font-bold text-slate-900 font-mono-tabular">
              {metrics.unitsWithExpiryInMonth}
            </div>
            <div className="mt-1.5 text-xs text-slate-500 truncate">
              &ge; 1 document due in month
            </div>
          </button>

          {/* 3. Docs Expiring in Month */}
          <button
            type="button"
            onClick={() => handleKpiSelectBucket('Expiring in month')}
            className={`text-left rounded-lg p-4 border transition-colors cursor-pointer ${
              filters.listStatus === 'Expiring in month'
                ? 'bg-[#FFFBEB] border-amber-300'
                : 'bg-white border-slate-200 hover:border-amber-300'
            }`}
          >
            <div className="text-xs font-semibold text-[#D97706] uppercase tracking-wide truncate">
              Docs Expiring in Month
            </div>
            <div className="mt-2 text-3xl font-bold text-[#D97706] font-mono-tabular">
              {metrics.docsExpiringInMonth}
            </div>
            <div className="mt-1.5 text-xs text-amber-800/80 truncate">
              Due in {monthHeading}
            </div>
          </button>

          {/* 4. Expired Before Month */}
          <button
            type="button"
            onClick={() => handleKpiSelectBucket('Expired before month')}
            className={`text-left rounded-lg p-4 border transition-colors cursor-pointer ${
              filters.listStatus === 'Expired before month'
                ? 'bg-[#FEF2F2] border-red-300'
                : 'bg-white border-slate-200 hover:border-red-300'
            }`}
          >
            <div className="text-xs font-semibold text-[#DC2626] uppercase tracking-wide truncate">
              Expired Before Month
            </div>
            <div className="mt-2 text-3xl font-bold text-[#DC2626] font-mono-tabular">
              {metrics.expiredBeforeMonth}
            </div>
            <div className="mt-1.5 text-xs text-red-800/80 truncate">
              Overdue prior to month start
            </div>
          </button>

          {/* 5. Expiring Next Month */}
          <button
            type="button"
            onClick={() => handleKpiSelectBucket('Expiring next month')}
            className={`text-left rounded-lg p-4 border transition-colors cursor-pointer ${
              filters.listStatus === 'Expiring next month'
                ? 'bg-[#EFF6FF] border-blue-300'
                : 'bg-white border-slate-200 hover:border-blue-300'
            }`}
          >
            <div className="text-xs font-semibold text-[#2563EB] uppercase tracking-wide truncate">
              Expiring Next Month
            </div>
            <div className="mt-2 text-3xl font-bold text-[#2563EB] font-mono-tabular">
              {metrics.expiringNextMonth}
            </div>
            <div className="mt-1.5 text-xs text-blue-800/80 truncate">
              Due in {nextMonthLabel}
            </div>
          </button>

          {/* 6. Valid Later */}
          <button
            type="button"
            onClick={() => handleKpiSelectBucket('Valid later')}
            className={`text-left rounded-lg p-4 border transition-colors cursor-pointer ${
              filters.listStatus === 'Valid later'
                ? 'bg-[#F0FDF4] border-emerald-300'
                : 'bg-white border-slate-200 hover:border-emerald-300'
            }`}
          >
            <div className="text-xs font-semibold text-[#16A34A] uppercase tracking-wide truncate">
              Valid Later
            </div>
            <div className="mt-2 text-3xl font-bold text-[#16A34A] font-mono-tabular">
              {metrics.validLater}
            </div>
            <div className="mt-1.5 text-xs text-emerald-800/80 truncate">
              Compliant beyond {nextMonthLabel}
            </div>
          </button>
        </div>
      </section>

      {/* Sections A & B: Compliance Matrix + Fleet Category Distribution */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Section A: Document-Wise Compliance Matrix */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 bg-[#0F5132] text-white flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold tracking-tight">
                Document-Wise Compliance Matrix ({monthHeading})
              </h2>
              <p className="text-xs text-emerald-100/80 mt-0.5">
                Click any count cell to open matching units in the Down List
              </p>
            </div>
            <span className="text-xs font-mono-tabular text-emerald-100 whitespace-nowrap">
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
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] sm:text-xs font-semibold text-slate-600">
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
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-4 py-3 bg-[#146C43] text-white flex items-center justify-between gap-4">
              <div>
                <h2 className="text-sm font-semibold tracking-tight">
                  Fleet Count by Category &amp; Type
                </h2>
                <p className="text-xs text-emerald-100/80 mt-0.5">
                  Active Master Fleet breakdown (Vendor &amp; Type filters applied)
                </p>
              </div>
              <span className="font-mono-tabular text-sm font-bold">
                {metrics.categoryTotals.total} Units
              </span>
            </div>

            <div className="overflow-x-auto lg:overflow-x-visible">
              <table className="w-full lg:table-fixed text-xs sm:text-sm border-collapse">
                <colgroup>
                  <col className="w-[50%]" />
                  <col className="w-[12%]" />
                  <col className="w-[14%]" />
                  <col className="w-[11%]" />
                  <col className="w-[13%]" />
                </colgroup>
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] sm:text-xs font-semibold text-slate-600">
                    <th className="py-2.5 px-3 text-left">Category</th>
                    <th className="py-2.5 px-2 text-right">P&amp;E</th>
                    <th className="py-2.5 px-2 text-right leading-tight">NON P&amp;E</th>
                    <th className="py-2.5 px-2 text-right">HIRE</th>
                    <th className="py-2.5 px-3 text-right">TOTAL</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {metrics.categoryMatrix.map((row) => {
                    const thumb = CATEGORY_THUMBNAILS[row.category];
                    const imgFailed = failedThumbnails[row.category];
                    return (
                      <tr
                        key={row.category}
                        onClick={() => setSelectedCategory(row.category)}
                        className={`cursor-pointer transition-colors ${
                          selectedCategory === row.category
                            ? 'bg-emerald-50/70'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-2.5 px-3 font-medium text-slate-800 text-xs">
                          <div className="flex items-center gap-2.5">
                            <div className="w-12 h-9 sm:w-14 sm:h-10 shrink-0 flex items-center justify-center overflow-hidden rounded bg-white">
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
                        <td className="py-2.5 px-2 text-right font-mono-tabular text-slate-700 align-middle">
                          {row.pe}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono-tabular text-slate-700 align-middle">
                          {row.nonPe}
                        </td>
                        <td className="py-2.5 px-2 text-right font-mono-tabular text-slate-700 align-middle">
                          {row.hire}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-[#0F5132] align-middle">
                          {row.total}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                <tfoot>
                  <tr className="bg-slate-100 border-t-2 border-slate-300 font-bold text-slate-900">
                    <td className="py-2.5 px-3 text-xs sm:text-sm">TOTAL OF FLEETS</td>
                    <td className="py-2.5 px-2 text-right font-mono-tabular">
                      {metrics.categoryTotals.pe}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-tabular">
                      {metrics.categoryTotals.nonPe}
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono-tabular">
                      {metrics.categoryTotals.hire}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono-tabular text-[#0F5132]">
                      {metrics.categoryTotals.total}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Visual Stacked Bar & Donut Chart */}
            <div className="p-4 border-t border-slate-200 bg-slate-50/50 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center">
              {/* Horizontal Stacked Bars per Category */}
              <div className="sm:col-span-7 space-y-2.5">
                <div className="text-xs font-semibold text-slate-600">
                  Category Distribution
                </div>
                {metrics.categoryMatrix.map((row) => {
                  const maxTotal = Math.max(
                    1,
                    ...metrics.categoryMatrix.map((c) => c.total)
                  );
                  const wPe = (row.pe / maxTotal) * 100;
                  const wNon = (row.nonPe / maxTotal) * 100;
                  const wHire = (row.hire / maxTotal) * 100;
                  const shortLabel =
                    row.category === 'MOBILE EARTH MOVING EQUIPMENT'
                      ? 'MOBILE EARTH MOVING'
                      : row.category;
                  return (
                    <div key={row.category} className="space-y-1">
                      <div className="flex justify-between text-[11px] text-slate-600">
                        <span className="truncate font-medium">{shortLabel}</span>
                        <span className="font-mono-tabular font-semibold text-slate-800">
                          {row.total}
                        </span>
                      </div>
                      <div className="h-2.5 w-full bg-slate-200 rounded-sm overflow-hidden flex">
                        {wPe > 0 && (
                          <div
                            style={{ width: `${wPe}%` }}
                            className="bg-[#0F5132] h-full"
                            title={`P&E: ${row.pe}`}
                          />
                        )}
                        {wNon > 0 && (
                          <div
                            style={{ width: `${wNon}%` }}
                            className="bg-[#D97706] h-full"
                            title={`NON P&E: ${row.nonPe}`}
                          />
                        )}
                        {wHire > 0 && (
                          <div
                            style={{ width: `${wHire}%` }}
                            className="bg-[#2563EB] h-full"
                            title={`HIRE: ${row.hire}`}
                          />
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Donut Chart for Equipment Type */}
              <div className="sm:col-span-5 flex flex-col items-center justify-center">
                <svg
                  viewBox="0 0 110 110"
                  className="w-28 h-28"
                  role="img"
                  aria-label="Equipment Type Breakdown Donut Chart"
                >
                  <circle
                    cx="55"
                    cy="55"
                    r={donutRadius}
                    fill="none"
                    stroke="#E2E8F0"
                    strokeWidth="14"
                  />
                  {peStroke > 0 && (
                    <circle
                      cx="55"
                      cy="55"
                      r={donutRadius}
                      fill="none"
                      stroke="#0F5132"
                      strokeWidth="14"
                      strokeDasharray={`${peStroke} ${donutCirc}`}
                      strokeDashoffset={0}
                      transform="rotate(-90 55 55)"
                    />
                  )}
                  {nonPeStroke > 0 && (
                    <circle
                      cx="55"
                      cy="55"
                      r={donutRadius}
                      fill="none"
                      stroke="#D97706"
                      strokeWidth="14"
                      strokeDasharray={`${nonPeStroke} ${donutCirc}`}
                      strokeDashoffset={-peStroke}
                      transform="rotate(-90 55 55)"
                    />
                  )}
                  {hireStroke > 0 && (
                    <circle
                      cx="55"
                      cy="55"
                      r={donutRadius}
                      fill="none"
                      stroke="#2563EB"
                      strokeWidth="14"
                      strokeDasharray={`${hireStroke} ${donutCirc}`}
                      strokeDashoffset={-(peStroke + nonPeStroke)}
                      transform="rotate(-90 55 55)"
                    />
                  )}
                  <text
                    x="55"
                    y="53"
                    textAnchor="middle"
                    className="fill-slate-900 font-bold text-sm"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {metrics.categoryTotals.total}
                  </text>
                  <text
                    x="55"
                    y="66"
                    textAnchor="middle"
                    className="fill-slate-500 text-[9px]"
                  >
                    UNITS
                  </text>
                </svg>
                <div className="mt-2 flex flex-wrap justify-center gap-x-3 gap-y-1 text-[11px] text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-xs bg-[#0F5132]" />
                    P&amp;E ({Math.round(pePct)}%)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-xs bg-[#D97706]" />
                    NON P&amp;E ({Math.round(nonPePct)}%)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="w-2 h-2 rounded-xs bg-[#2563EB]" />
                    HIRE ({Math.round(hirePct)}%)
                  </span>
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Sections C & D: Description-Wise Breakdown + PM Service Status Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Section C: Description-Wise Breakdown */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Description-Wise Breakdown
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Exact unit counts by equipment description
              </p>
            </div>
            <select
              aria-label="Select Category for Description Breakdown"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value as FleetCategory)}
              className="h-8 px-2.5 text-xs font-semibold bg-white border border-slate-300 rounded-md text-[#0F5132] focus:outline-none focus:ring-2 focus:ring-[#146C43]"
            >
              {FLEET_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="max-h-[460px] overflow-x-auto overflow-y-auto lg:overflow-x-visible fleet-scroll">
            <table className="w-full lg:table-fixed text-xs sm:text-sm border-collapse">
              <colgroup>
                <col className="w-[52%]" />
                <col className="w-[11%]" />
                <col className="w-[14%]" />
                <col className="w-[10%]" />
                <col className="w-[13%]" />
              </colgroup>
              <thead className="sticky top-0 bg-white border-b border-slate-200 z-10">
                <tr className="text-[11px] sm:text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-3 text-left">Veh / Eqpt Description</th>
                  <th className="py-2.5 px-2 text-right">P&amp;E</th>
                  <th className="py-2.5 px-2 text-right leading-tight">NON P&amp;E</th>
                  <th className="py-2.5 px-2 text-right">HIRE</th>
                  <th className="py-2.5 px-3 text-right">TOTAL</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {descBreakdown.rows.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-sm text-slate-500">
                      No equipment descriptions match the current filters in{' '}
                      {selectedCategory}.
                    </td>
                  </tr>
                ) : (
                  descBreakdown.rows.map((r) => (
                    <tr key={r.description} className="hover:bg-slate-50">
                      <td
                        className="py-2 px-3 font-medium text-slate-800 truncate"
                        title={r.description}
                      >
                        {r.description}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-tabular text-slate-600">
                        {r.pe}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-tabular text-slate-600">
                        {r.nonPe}
                      </td>
                      <td className="py-2 px-2 text-right font-mono-tabular text-slate-600">
                        {r.hire}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-semibold text-slate-900">
                        {r.total}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {descBreakdown.rows.length > 0 && (
                <tfoot className="sticky bottom-0 bg-slate-100 border-t border-slate-300 font-bold text-slate-900">
                  <tr>
                    <td
                      className="py-2 px-3 truncate"
                      title={`TOTAL – ${selectedCategory}`}
                    >
                      TOTAL – {selectedCategory}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-tabular">
                      {descBreakdown.totals.pe}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-tabular">
                      {descBreakdown.totals.nonPe}
                    </td>
                    <td className="py-2 px-2 text-right font-mono-tabular">
                      {descBreakdown.totals.hire}
                    </td>
                    <td className="py-2 px-3 text-right font-mono-tabular text-[#0F5132]">
                      {descBreakdown.totals.total}
                    </td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </section>

        {/* Section D: PM Service Status Panel */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                PM Service Status Panel
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Units due on or before {formatDisplayDate(monthEnd)} or currently PENDING (
                {duePMServices.filter((p) => p.status === 'PENDING').length} pending)
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('MASTER & PM')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#146C43] hover:text-[#0F5132] cursor-pointer"
            >
              <span>Open Full PM Schedule</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="max-h-[460px] overflow-auto lg:overflow-x-visible fleet-scroll">
            <table className="w-full lg:table-fixed text-xs border-collapse">
              <colgroup>
                <col className="w-[6%]" />
                <col className="w-[11%]" />
                <col className="w-[26%]" />
                <col className="w-[13%]" />
                <col className="w-[15%]" />
                <col className="w-[15%]" />
                <col className="w-[14%]" />
              </colgroup>
              <thead className="sticky top-0 bg-white border-b border-slate-200 z-10">
                <tr className="text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-2 text-left">Sl.</th>
                  <th className="py-2.5 px-2 text-left">Unit No</th>
                  <th className="py-2.5 px-2 text-left">Description</th>
                  <th className="py-2.5 px-2 text-left leading-tight">Next PM</th>
                  <th className="py-2.5 px-2 text-left">PM Type</th>
                  <th className="py-2.5 px-2 text-left">Status</th>
                  <th className="py-2.5 px-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {duePMServices.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-8 text-center text-sm text-slate-500">
                      No PM services due on or before {formatDisplayDate(monthEnd)}.
                    </td>
                  </tr>
                ) : (
                  duePMServices.map((pm) => {
                    const isPending = pm.status === 'PENDING';
                    return (
                      <tr key={pm.id} className="hover:bg-slate-50">
                        <td className="py-2 px-2 font-mono-tabular text-slate-500">
                          {pm.slNo}
                        </td>
                        <td
                          className="py-2 px-2 font-mono-tabular font-semibold text-slate-900 truncate"
                          title={pm.unitNumber}
                        >
                          {pm.unitNumber}
                        </td>
                        <td
                          className="py-2 px-2 text-slate-700 truncate"
                          title={pm.description}
                        >
                          {pm.description}
                        </td>
                        <td
                          className="py-2 px-2 font-mono-tabular whitespace-nowrap text-slate-800"
                          title={formatDisplayDate(pm.nextPmDate)}
                        >
                          {formatCompactDate(pm.nextPmDate)}
                        </td>
                        <td
                          className="py-2 px-2 text-[11px] font-medium text-slate-700 truncate"
                          title={pm.nextPmType}
                        >
                          {pm.nextPmType}
                        </td>
                        <td className="py-2 px-2 whitespace-nowrap">
                          {isPending ? (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-semibold rounded-full bg-[#FEF2F2] text-[#DC2626] border border-red-200">
                              <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                              PENDING
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-semibold rounded-full bg-[#F0FDF4] text-[#16A34A] border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 shrink-0" aria-hidden="true" />
                              DONE
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onTogglePMStatus(pm.id)}
                            className={`px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                              isPending
                                ? 'bg-[#0F5132] text-white border-[#0F5132] hover:bg-[#146C43]'
                                : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                            }`}
                          >
                            {isPending ? 'Mark Done' : 'Reopen'}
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

      {/* Vehicle List Matching Active Filters (Mirroring Dashboard Bottom Grid) */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Matching Document Expiry Records ({monthHeading} · {filters.listStatus})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Showing {metrics.matchingItems.length} matching records across{' '}
              {metrics.downListUnits.length} units
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('DOWN LIST')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#0F5132] text-white rounded-md hover:bg-[#146C43] transition-colors cursor-pointer"
          >
            <span>View Full Down List Matrix</span>
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-[460px] overflow-auto lg:overflow-x-visible fleet-scroll">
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
              <col className="w-[6%]" />
            </colgroup>
            <thead className="sticky top-0 bg-white border-b border-slate-200 z-10">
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
                <th className="py-2.5 px-2 text-right">Edit</th>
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
                      <td className="py-2 px-2 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => onJumpToEditUnit(item.unit.docRecord.id)}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#146C43] hover:text-[#0F5132] cursor-pointer"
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
