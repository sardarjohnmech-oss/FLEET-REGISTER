import React, { useRef } from 'react';
import { Download, RotateCcw, Upload } from 'lucide-react';
import { ActiveTab } from '../types/fleet';

interface TopNavHeaderProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  onImportExcel: (file: File) => void;
  onExportExcel: () => void;
  onResetData: () => void;
  hasUploadedSource: boolean;
}

const NAV_TABS: { id: ActiveTab; label: string }[] = [
  { id: 'DASHBOARD', label: 'Dashboard' },
  { id: 'DOWN LIST', label: 'Down List' },
  { id: 'DOCUMENTS', label: 'Documents' },
  { id: 'MASTER & PM', label: 'Master & PM' },
  { id: 'BD', label: 'Breakdowns' },
];

export const TopNavHeader: React.FC<TopNavHeaderProps> = ({
  activeTab,
  onTabChange,
  onImportExcel,
  onExportExcel,
  onResetData,
  hasUploadedSource,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      onImportExcel(file);
      e.target.value = '';
    }
  };

  return (
    <header className="bg-[#0F5132] text-white border-b border-[#0B3D26] sticky top-0 z-40 no-print">
      <div className="max-w-[1600px] mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 lg:gap-8">
        {/* Zone 1: Brand wordmark (single line, no clutter) */}
        <button
          type="button"
          onClick={() => onTabChange('DASHBOARD')}
          className="font-display text-base sm:text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 rounded"
        >
          SOHAR FLEETS (PLS00015)
        </button>

        {/* Zone 2: Single-line navigation links */}
        <nav
          aria-label="Primary Fleet Modules"
          className="hidden md:flex items-center gap-6 text-sm font-medium overflow-x-auto"
        >
          {NAV_TABS.map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`relative py-4 whitespace-nowrap shrink-0 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300 ${
                  isActive
                    ? 'text-white font-semibold'
                    : 'text-emerald-100/80 hover:text-white'
                }`}
              >
                {tab.label}
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute bottom-0 left-0 right-0 h-[3px] bg-white rounded-t-sm"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Workbook actions */}
        <div className="flex items-center gap-2 shrink-0">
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
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#146C43] hover:bg-[#198754] text-white border border-emerald-500/40 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Import .xlsx</span>
          </button>
          <button
            type="button"
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white text-[#0F5132] hover:bg-emerald-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Export .xlsx</span>
            <span className="sm:hidden">Export</span>
          </button>
          <button
            type="button"
            onClick={onResetData}
            title={hasUploadedSource ? 'Reset to Uploaded File' : 'Reset to Sample Workbook'}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-emerald-100 hover:text-white hover:bg-white/10 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">
              {hasUploadedSource ? 'Reset to File' : 'Reset'}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile navigation strip */}
      <nav
        aria-label="Mobile Fleet Navigation"
        className="flex md:hidden items-center gap-1 px-3 pb-2 overflow-x-auto border-t border-white/10"
      >
        {NAV_TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors ${
                isActive
                  ? 'bg-white text-[#0F5132] font-semibold'
                  : 'text-emerald-100 hover:bg-white/10'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
    </header>
  );
};
