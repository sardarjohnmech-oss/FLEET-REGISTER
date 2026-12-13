import React, { useState } from 'react';
import { MonitorSmartphone, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="Install Fleet Register as a desktop or mobile app icon"
        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold bg-white text-slate-900 border border-[#595959] hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <MonitorSmartphone className="w-3.5 h-3.5" aria-hidden="true" />
        <span className="hidden sm:inline">
          {isIOS ? 'Install on iOS' : 'Install App'}
        </span>
      </button>

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 no-print"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-install-guide-title"
        >
          <div className="w-full max-w-md bg-white border border-slate-200 rounded-lg overflow-hidden shadow-lg">
            <div className="px-5 py-3.5 bg-[#FFC000] border-b-2 border-[#C79200] text-slate-950 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <img
                  src="/pwa-192x192.png"
                  alt="Fleet Register App Icon"
                  className="w-7 h-7 rounded"
                />
                <h2 id="pwa-install-guide-title" className="text-sm font-bold">
                  Install Fleet Register as App Icon
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="text-slate-800 hover:text-slate-950 cursor-pointer"
                aria-label="Close install instructions"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs sm:text-sm text-slate-700">
              <div className="space-y-1.5">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <MonitorSmartphone className="w-4 h-4 text-[#0284C7]" />
                  <span>Windows / Mac (Chrome or Edge)</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-600 pl-1">
                  <li>Open the app directly in its own browser tab (not embedded preview).</li>
                  <li>
                    Click the <strong>Install</strong> icon on the right side of
                    the address bar, or open the browser menu and select{' '}
                    <strong>Install Fleet Register</strong> (or{' '}
                    <strong>Cast, save, and share → Install page as app</strong>).
                  </li>
                  <li>
                    It creates a standalone desktop / Start Menu / Dock icon.
                  </li>
                </ol>
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-1.5">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-[#0284C7]" />
                  <span>Android (Chrome)</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-600 pl-1">
                  <li>Open the app URL in Chrome on your Android phone or tablet.</li>
                  <li>
                    Tap the <strong>⋮</strong> menu and choose{' '}
                    <strong>Add to Home screen → Install</strong>.
                  </li>
                </ol>
              </div>

              <div className="border-t border-slate-100 pt-3 space-y-1.5">
                <div className="font-semibold text-slate-900 flex items-center gap-1.5">
                  <Smartphone className="w-4 h-4 text-[#0284C7]" />
                  <span>iPhone / iPad (Safari)</span>
                </div>
                <ol className="list-decimal list-inside space-y-1 text-slate-600 pl-1">
                  <li>Open the app URL in Safari.</li>
                  <li>
                    Tap the <strong>Share</strong> icon in the toolbar, scroll
                    down, and tap <strong>Add to Home Screen</strong>.
                  </li>
                </ol>
              </div>
            </div>

            <div className="px-5 py-3 bg-slate-50 border-t border-slate-200 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="px-4 py-2 text-xs font-semibold bg-[#FFC000] hover:bg-[#E6AD00] text-slate-950 border-b-2 border-[#B38600] rounded-md cursor-pointer"
              >
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-md bg-amber-600 px-3 py-2 text-xs font-semibold text-white shadow-md no-print"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
      <span>Offline Mode — Cached fleet data active</span>
    </div>
  );
};
