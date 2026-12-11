import { Download, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        <Download className="w-3.5 h-3.5" />
        Install Aaiyra Shortcut
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#0D121E] border border-white/15 text-xs font-medium text-slate-200 hover:border-cyan-400/40 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          Add to Home Screen
        </button>

        {showIOSGuide && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
            <div className="w-full max-w-sm rounded-2xl bg-[#0D121E] border border-white/15 p-6 space-y-3">
              <h3 className="text-base font-semibold text-slate-100">Add Aaiyra to Home Screen</h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                1. Tap the Share icon in Safari.
                <br />
                2. Scroll down and select <span className="text-cyan-300 font-medium">Add to Home Screen</span> for one-tap access.
              </p>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="w-full py-2 rounded-xl bg-cyan-400 text-[#07090F] text-xs font-semibold cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div className="fixed bottom-4 left-4 z-50 flex items-center gap-2 rounded-xl bg-amber-500/20 border border-amber-400/40 px-3.5 py-2 text-xs font-medium text-amber-100">
      <WifiOff className="w-3.5 h-3.5 text-amber-300" />
      <span>Offline Mode — Reconnecting automatically when network returns</span>
    </div>
  );
}
