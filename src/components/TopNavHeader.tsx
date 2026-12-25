import React, { useRef, useState } from 'react';
import { Download, Lock, LogOut, Menu, RefreshCw, Unlock, Upload } from 'lucide-react';
import { ActiveTab } from '../types/fleet';
import { PWAInstallButton } from './PWAInstallButton';

interface TopNavHeaderProps {
  activeTab: ActiveTab;
  onOpenMobileMenu: () => void;
  onImportExcel: (files: File[]) => void;
  onExportExcel: () => void;
  onRefresh: () => void;
  isUnlocked: boolean;
  onOpenSecurityUnlock: () => void;
  onLockSecurity: () => void;
  userEmail?: string | null;
  userPhotoURL?: string | null;
  onSignOut?: () => void;
}

const TAB_TITLES: Record<ActiveTab, string> = {
  DASHBOARD: 'Executive Dashboard',
  'DOWN LIST': 'Down List / Compliance Action List',
  DOCUMENTS: 'Document Register Editor',
  MASTER: 'Master Fleet List',
  'PM SERVICE': 'PM Service Schedule',
  BD: 'Daily Breakdown Tracker',
};

export const TopNavHeader: React.FC<TopNavHeaderProps> = ({
  activeTab,
  onOpenMobileMenu,
  onImportExcel,
  onExportExcel,
  onRefresh,
  isUnlocked,
  onOpenSecurityUnlock,
  onLockSecurity,
  userEmail,
  userPhotoURL,
  onSignOut,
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
          {isUnlocked && (
            <>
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
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 rounded-md shadow-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-slate-950" aria-hidden="true" />
                <span>Import .xlsx</span>
              </button>
            </>
          )}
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
            onClick={onExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-white text-slate-900 border border-[#595959] hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-slate-700" aria-hidden="true" />
            <span className="hidden sm:inline">Export .xlsx</span>
            <span className="sm:hidden">Export</span>
          </button>
          <button
            type="button"
            onClick={isUnlocked ? onLockSecurity : onOpenSecurityUnlock}
            title={
              isUnlocked
                ? 'Edit, Delete, and Import unlocked — click to lock'
                : 'Click to unlock Edit, Delete, and Import with security password'
            }
            aria-label={isUnlocked ? 'Lock admin controls' : 'Unlock admin controls'}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isUnlocked
                ? 'bg-[#16A34A] hover:bg-[#15803D] text-white border-[#15803D]'
                : 'bg-[#374151] hover:bg-[#1F2937] text-white border-[#1F2937]'
            }`}
          >
            {isUnlocked ? (
              <>
                <Unlock className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Unlocked</span>
              </>
            ) : (
              <>
                <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden md:inline">Unlock</span>
              </>
            )}
          </button>
          <PWAInstallButton />
          {onSignOut && (
            <div className="flex items-center gap-1.5 pl-1.5 ml-0.5 border-l border-white/25">
              {userPhotoURL ? (
                <img
                  src={userPhotoURL}
                  alt={userEmail || 'Signed in account'}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded-full border border-white/50 object-cover shrink-0 hidden md:block"
                />
              ) : (
                <div
                  title={userEmail || 'Signed in'}
                  className="w-7 h-7 rounded-full bg-[#FFC000] text-slate-950 font-bold text-xs hidden md:flex items-center justify-center shrink-0"
                >
                  {(userEmail || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              {userEmail && (
                <span
                  title={userEmail}
                  className="hidden xl:inline text-[11px] font-medium text-white/95 max-w-[140px] truncate"
                >
                  {userEmail}
                </span>
              )}
              <button
                type="button"
                onClick={onSignOut}
                title={userEmail ? `Sign out (${userEmail})` : 'Sign out'}
                aria-label="Sign out"
                className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-semibold text-white hover:bg-white/15 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Sign Out</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
};
