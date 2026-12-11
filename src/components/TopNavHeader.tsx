import React, { useRef, useState } from 'react';
import { Download, Menu, RefreshCw, RotateCcw, Upload } from 'lucide-react';
import { ActiveTab } from '../types/fleet';
import { PWAInstallButton } from './PWAInstallButton';

interface TopNavHeaderProps {
  activeTab: ActiveTab;
  onOpenMobileMenu: () => void;
  onImportExcel: (file: File) => void;
  onExportExcel: () => void;
  onRefresh: () => void;
  onResetData: () => void;
  hasUploadedSource: boolean;
}

const TAB_TITLES: Record<ActiveTab, string> = {
  DASHBOARD: 'Executive Dashboard',
  'DOWN LIST': 'Down List / Compliance Action List',
  DOCUMENTS: 'Document Register Editor',
  'MASTER & PM': 'Master Fleet & PM Service',
  BD: 'Daily Breakdown Tracker',
};

export const TopNavHeader: React.FC<TopNavHeaderProps> = ({
  activeTab,
  onOpenMobileMenu,
  onImportExcel,
  onExportExcel,
  onRefresh,
  onResetData,
  hasUploadedSource,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isSpinning, setIsSpinning] = useState(false);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportExcel(file);
      e.target.value = '';
    }
  };

  const handleRefreshClick = () => {
    setIsSpinning(true);
    onRefresh();
    setTimeout(() => setIsSpinning(false), 500);
  };

  return (
    <header className="bg-[#0B3E5E] text-white border-b-2 border-[#22C55E] sticky top-0 z-30 no-print">
      <div className="w-full px-3 sm:px-5 h-14 flex items-center justify-between gap-3">
        {/* Left: Mobile Menu Button + Breadcrumb / Current Section */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-1.5 text-sky-100 hover:text-white hover:bg-[#144F74] rounded-md cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="font-display font-bold text-white whitespace-nowrap lg:hidden">
              FLEET <span className="text-[#00B8EE]">REGISTER</span>
            </span>
            <span className="text-[#22C55E] font-bold lg:hidden" aria-hidden="true">
              /
            </span>
            <span className="hidden lg:inline font-display font-bold text-white whitespace-nowrap">
              FLEET <span className="text-[#00B8EE]">REGISTER</span>
            </span>
            <span className="hidden lg:inline text-[#22C55E] font-bold" aria-hidden="true">
              /
            </span>
            <h1 className="font-display font-medium text-sky-100 truncate whitespace-nowrap">
              {TAB_TITLES[activeTab]}
            </h1>
          </div>
        </div>

        {/* Right: Refresh + Workbook Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Import Excel or CSV file"
          />
          <button
            type="button"
            onClick={handleRefreshClick}
            title="Refresh dashboard, tables, and recalculated metrics"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-[#124D72] text-white border border-[#1D6794] hover:bg-[#175D88] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-[#00B8EE] transition-transform duration-500 ${
                isSpinning ? 'rotate-360' : ''
              }`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#16A34A] hover:bg-[#15803D] text-white rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-white" aria-hidden="true" />
            <span>Import .xlsx</span>
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#124D72] text-white border border-[#00B8EE]/55 hover:bg-[#175D88] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#00B8EE]" aria-hidden="true" />
            <span className="hidden sm:inline">Export .xlsx</span>
            <span className="sm:hidden">Export</span>
          </button>
          <PWAInstallButton />
          <button
            type="button"
            onClick={onResetData}
            title={
              hasUploadedSource
                ? 'Reset to Uploaded File'
                : 'Reset to Sample Workbook'
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-sky-100 hover:text-white hover:bg-[#144F74] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">
              {hasUploadedSource ? 'Reset to File' : 'Reset'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
};
