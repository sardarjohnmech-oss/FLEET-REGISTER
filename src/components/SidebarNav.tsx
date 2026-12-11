import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  LayoutDashboard,
  Truck,
  Wrench,
  X,
} from 'lucide-react';
import { ActiveTab } from '../types/fleet';

interface SidebarNavProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  counts: {
    downListUnits: number;
    documents: number;
    masterUnits: number;
    pendingPM: number;
    activeBD: number;
  };
}

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  icon: React.FC<{ className?: string }>;
  countKey?: keyof SidebarNavProps['counts'];
}[] = [
  { id: 'DASHBOARD', label: 'Dashboard', icon: LayoutDashboard },
  {
    id: 'DOWN LIST',
    label: 'Down List',
    icon: ClipboardList,
    countKey: 'downListUnits',
  },
  {
    id: 'DOCUMENTS',
    label: 'Documents',
    icon: FileText,
    countKey: 'documents',
  },
  {
    id: 'MASTER',
    label: 'Master Fleet',
    icon: Truck,
    countKey: 'masterUnits',
  },
  {
    id: 'PM SERVICE',
    label: 'PM Service',
    icon: Clock,
    countKey: 'pendingPM',
  },
  { id: 'BD', label: 'Breakdowns', icon: Wrench, countKey: 'activeBD' },
];

export const SidebarNav: React.FC<SidebarNavProps> = ({
  activeTab,
  onTabChange,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
  counts,
}) => {
  const handleSelect = (tab: ActiveTab) => {
    onTabChange(tab);
    onCloseMobile();
    if (!collapsed) {
      onToggleCollapse();
    }
  };

  const renderNavContent = (isMobile: boolean) => {
    const isCollapsed = !isMobile && collapsed;

    return (
      <div className="flex flex-col h-full bg-[#FFC000] text-slate-950 select-none">
        {/* Brand Header */}
        <div
          className={`h-14 flex items-center border-b border-slate-900/15 shrink-0 ${
            isCollapsed ? 'px-2 justify-center' : 'px-4 justify-between gap-2'
          }`}
        >
          {!isCollapsed && (
            <button
              type="button"
              onClick={() => handleSelect('DASHBOARD')}
              className="text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 rounded cursor-pointer"
            >
              <div className="font-display text-sm font-bold tracking-tight text-slate-950 whitespace-nowrap">
                FLEET REGISTER
              </div>
              <div className="font-mono-tabular text-[11px] font-semibold text-[#78350F] whitespace-nowrap">
                PLS00015
              </div>
            </button>
          )}

          {isMobile ? (
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-1.5 text-slate-900 hover:text-slate-950 hover:bg-slate-900/10 rounded-md cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={isCollapsed ? 'Open side menu' : 'Close side menu'}
              aria-label={isCollapsed ? 'Open side menu' : 'Close side menu'}
              aria-expanded={!isCollapsed}
              className={`text-slate-950 hover:bg-slate-900/10 rounded-md transition-colors cursor-pointer flex items-center justify-center ${
                isCollapsed ? 'w-10 h-10' : 'p-1.5'
              }`}
            >
              {isCollapsed ? (
                <ChevronRight className="w-4 h-4" />
              ) : (
                <ChevronLeft className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Navigation Links */}
        <nav
          aria-label="Primary Fleet Modules"
          className="flex-1 px-2.5 py-4 space-y-1 overflow-y-auto"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            const countVal = item.countKey ? counts[item.countKey] : undefined;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelect(item.id)}
                title={isCollapsed ? item.label : undefined}
                className={`w-full flex items-center rounded-md text-sm transition-colors duration-150 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-950 ${
                  isCollapsed
                    ? 'justify-center px-2 py-2.5'
                    : 'justify-between px-3 py-2.5'
                } ${
                  isActive
                    ? 'bg-white text-slate-950 shadow-xs font-semibold'
                    : 'text-slate-900 hover:bg-white/45 hover:text-slate-950 font-medium'
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? 'text-[#B45309]' : 'text-[#78350F]'
                    }`}
                  />
                  {!isCollapsed && (
                    <span className="whitespace-nowrap truncate">
                      {item.label}
                    </span>
                  )}
                </span>
                {!isCollapsed && countVal !== undefined && (
                  <span
                    className={`text-xs font-mono-tabular shrink-0 ml-2 font-semibold ${
                      isActive ? 'text-[#92400E]' : 'text-[#78350F]'
                    }`}
                  >
                    {countVal}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Quiet Footer Summary */}
        {!isCollapsed && (
          <div className="px-4 py-3 border-t border-slate-900/15 text-[11px] text-slate-900 space-y-1">
            <div className="flex justify-between">
              <span className="font-medium">Pending PMs</span>
              <span className="font-mono-tabular text-[#991B1B] font-bold">
                {counts.pendingPM}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="font-medium">Active Breakdowns</span>
              <span className="font-mono-tabular text-slate-950 font-bold">
                {counts.activeBD}
              </span>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sticky Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 sticky top-0 h-screen z-40 border-r border-[#D9A300] transition-[width] duration-150 no-print ${
          collapsed ? 'w-16' : 'w-52'
        }`}
      >
        {renderNavContent(false)}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex no-print"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation Menu"
        >
          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={onCloseMobile}
          />
          <aside className="relative w-64 max-w-[80vw] h-full z-10 shadow-xl">
            {renderNavContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
