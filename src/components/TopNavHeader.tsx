import React, { useRef, useState } from 'react';
import { Download, Menu, RefreshCw, RotateCcw, Upload } from 'lucide-react';
import { ActiveTab } from '../types/fleet';
import { PWAInstallButton } from './PWAInstallButton';

interface TopNavHeaderProps {
  activeTab: ActiveTab;
  onOpenMobileMenu: () => void;
  onImportExcel: (files: File[]) => void;
  onExportExcel: () => void;
  onRefresh: () => void;
  onResetData: () => void;
  hasUploadedSource: boolean;
}

const TAB_TITLES: Record<ActiveTab, string> = {
  DASHBOARD: 'Executive Dashboard',
  'DOWN LIST': 'Down List / Compliance Action List',
  DOCUMENTS: 'Document Register Editor',
  MASTER: 'Master Fleet List',
  'PM SERVICE': 'PM Service Schedule',
  BD: 'Daily Breakdown Tracker',
  'BD & PM DELETE': 'BD & PM Data Delete Manager',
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
    const files = e.target.files ? Array.from(e.target.files) : [];
    if (files.length > 0) {
      onImportExcel(files);
      e.target.value = '';
    }
  };

  const handleRefreshClick = () => {
    setIsSpinning(true);
    onRefresh();
    setTimeout(() => setIsSpinning(false), 500);
  };

  return (
    <header className="bg-[#808080] text-white border-b-2 border-[#595959] sticky top-0 z-30 no-print">
      <div className="w-full px-3 sm:px-5 h-14 flex items-center justify-between gap-3">
        {/* Left: Mobile Menu Button + Breadcrumb / Current Section */}
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-1.5 text-white hover:bg-white/15 rounded-md cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 text-sm min-w-0">
            <span className="font-display font-bold text-white whitespace-nowrap lg:hidden">
              FLEET <span className="text-[#FFC000]">REGISTER</span>
            </span>
            <span className="text-white/75 font-bold lg:hidden" aria-hidden="true">
              /
            </span>
            <span className="hidden lg:inline font-display font-bold text-white whitespace-nowrap">
              FLEET <span className="text-[#FFC000]">REGISTER</span>
            </span>
            <span className="hidden lg:inline text-white/75 font-bold" aria-hidden="true">
              /
            </span>
            <h1 className="font-display font-semibold text-white truncate whitespace-nowrap">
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
            multiple
            onChange={handleFileChange}
            className="hidden"
            aria-label="Import Excel or CSV files"
          />
          <button
            type="button"
            onClick={handleRefreshClick}
            title="Refresh dashboard, tables, and recalculated metrics"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-white text-slate-900 border border-[#595959] hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 text-slate-700 transition-transform duration-500 ${
                isSpinning ? 'rotate-360' : ''
              }`}
              aria-hidden="true"
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 rounded-md shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5 text-slate-950" aria-hidden="true" />
            <span>Import .xlsx</span>
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white text-slate-900 border border-[#595959] hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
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
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-white/15 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
