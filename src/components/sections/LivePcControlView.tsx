import { Download, FolderSearch, Lock, Maximize2, Minimize2, Monitor, Terminal } from 'lucide-react';
import { useState } from 'react';
import type { DeviceTelemetry } from '../../types/aaiyra';

interface LivePcControlViewProps {
  windowsDevice?: DeviceTelemetry;
  onExecutePc: (action: string, target?: string, text?: string) => Promise<void>;
}

const WINDOWS_APPS = [
  { label: 'Chrome', key: 'chrome' },
  { label: 'YouTube', key: 'youtube' },
  { label: 'Instagram', key: 'instagram' },
  { label: 'WhatsApp', key: 'whatsapp' },
  { label: 'VS Code', key: 'vscode' },
  { label: 'Terminal', key: 'terminal' },
  { label: 'File Explorer', key: 'explorer' },
  { label: 'Settings', key: 'settings' },
  { label: 'Calculator', key: 'calculator' },
];

export function LivePcControlView({ windowsDevice, onExecutePc }: LivePcControlViewProps) {
  const [windowTarget, setWindowTarget] = useState('');
  const [typeInput, setTypeInput] = useState('');
  const [fileQuery, setFileQuery] = useState('');
  const [youtubeQuery, setYoutubeQuery] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const runAction = async (action: string, target?: string, text?: string) => {
    setBusyAction(action);
    try {
      await onExecutePc(action, target, text);
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Live Windows PC Control</h2>
          <p className="text-sm text-slate-400 mt-1">
            {windowsDevice?.connected
              ? `${windowsDevice.name} · Active Window: ${windowsDevice.activeWindow || 'Desktop'}`
              : 'Windows Desktop Agent offline — pair your PC in Aaiyra Connect to run desktop actions.'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <a
            href="/api/companion/download/windows"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-cyan-200 text-xs font-medium hover:bg-cyan-500/25 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-4 h-4" />
            Download Windows Agent (.zip)
          </a>
        </div>
      </div>

      {/* Telemetry Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0D121E] border border-white/10 rounded-xl p-4">
          <div className="text-xs text-slate-400">Connection</div>
          <div className="mt-1 text-base font-semibold text-slate-100">
            {windowsDevice?.connected ? 'Connected' : 'Disconnected'}
          </div>
        </div>
        <div className="bg-[#0D121E] border border-white/10 rounded-xl p-4">
          <div className="text-xs text-slate-400">CPU Load</div>
          <div className="mt-1 text-base font-semibold tabular-nums text-slate-100">
            {windowsDevice?.cpuPercent != null ? `${windowsDevice.cpuPercent}%` : '—'}
          </div>
        </div>
        <div className="bg-[#0D121E] border border-white/10 rounded-xl p-4">
          <div className="text-xs text-slate-400">Memory Usage</div>
          <div className="mt-1 text-base font-semibold tabular-nums text-slate-100">
            {windowsDevice?.ramPercent != null ? `${windowsDevice.ramPercent}%` : '—'}
          </div>
        </div>
        <div className="bg-[#0D121E] border border-white/10 rounded-xl p-4">
          <div className="text-xs text-slate-400">Battery</div>
          <div className="mt-1 text-base font-semibold tabular-nums text-slate-100">
            {windowsDevice?.batteryPercent != null
              ? `${windowsDevice.batteryPercent}%${windowsDevice.isCharging ? ' (Charging)' : ''}`
              : 'AC / N/A'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Authorized Application Launcher */}
        <section className="lg:col-span-7 bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h3 className="text-base font-semibold text-slate-100">Authorized Application Launcher</h3>
            <span className="text-xs text-slate-400">Allowlisted executables</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {WINDOWS_APPS.map((app) => (
              <button
                key={app.key}
                type="button"
                disabled={busyAction !== null}
                onClick={() => runAction('open_app', app.key)}
                className="flex items-center gap-2.5 px-4 py-3 rounded-xl bg-[#07090F] border border-white/10 text-sm font-medium text-slate-200 hover:border-cyan-400/50 transition-colors cursor-pointer"
              >
                <Monitor className="w-4 h-4 text-cyan-400 shrink-0" />
                <span className="truncate">{app.label}</span>
              </button>
            ))}
          </div>

          <div className="pt-3 border-t border-white/8 flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={youtubeQuery}
              onChange={(e) => setYoutubeQuery(e.target.value)}
              placeholder="Open YouTube & search (e.g. Bitcoin live analysis)"
              className="flex-1 bg-[#07090F] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/50"
            />
            <button
              type="button"
              onClick={() => {
                if (!youtubeQuery.trim()) return;
                void runAction('open_app', 'youtube', youtubeQuery.trim());
              }}
              className="px-4 py-2 rounded-lg bg-cyan-500/20 border border-cyan-400/35 text-cyan-200 text-xs font-medium hover:bg-cyan-500/30 whitespace-nowrap shrink-0 cursor-pointer"
            >
              Launch YouTube Search
            </button>
          </div>
        </section>

        {/* Window & Desktop Automation */}
        <section className="lg:col-span-5 bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-5">
          <div className="border-b border-white/8 pb-3">
            <h3 className="text-base font-semibold text-slate-100">Window & Input Automation</h3>
          </div>

          <div className="space-y-3">
            <label className="block text-xs text-slate-400">Window Title</label>
            <input
              type="text"
              value={windowTarget}
              onChange={(e) => setWindowTarget(e.target.value)}
              placeholder="e.g. Chrome, Visual Studio Code, TradingView"
              className="w-full bg-[#07090F] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/50"
            />
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => runAction('switch_window', windowTarget)}
                className="px-3 py-2 rounded-lg bg-[#07090F] border border-white/10 text-xs font-medium text-slate-200 hover:border-cyan-400/40 cursor-pointer"
              >
                Focus
              </button>
              <button
                type="button"
                onClick={() => runAction('minimize_window', windowTarget)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#07090F] border border-white/10 text-xs font-medium text-slate-200 hover:border-cyan-400/40 cursor-pointer"
              >
                <Minimize2 className="w-3.5 h-3.5" /> Minimize
              </button>
              <button
                type="button"
                onClick={() => runAction('maximize_window', windowTarget)}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#07090F] border border-white/10 text-xs font-medium text-slate-200 hover:border-cyan-400/40 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" /> Maximize
              </button>
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-white/8">
            <label className="block text-xs text-slate-400">Type into Active Window</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={typeInput}
                onChange={(e) => setTypeInput(e.target.value)}
                placeholder="Text to type on PC..."
                className="flex-1 bg-[#07090F] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/50"
              />
              <button
                type="button"
                onClick={() => runAction('type_text', '', typeInput)}
                className="px-3.5 py-2 rounded-lg bg-[#07090F] border border-white/10 text-xs font-medium text-slate-200 hover:border-cyan-400/40 cursor-pointer"
              >
                <Terminal className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="space-y-2 pt-3 border-t border-white/8">
            <label className="block text-xs text-slate-400">Search Files in Home Folder</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={fileQuery}
                onChange={(e) => setFileQuery(e.target.value)}
                placeholder="Filename keyword..."
                className="flex-1 bg-[#07090F] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/50"
              />
              <button
                type="button"
                onClick={() => runAction('search_files', fileQuery)}
                className="px-3.5 py-2 rounded-lg bg-[#07090F] border border-white/10 text-xs font-medium text-slate-200 hover:border-cyan-400/40 cursor-pointer"
              >
                <FolderSearch className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="pt-3 border-t border-white/8 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => runAction('take_screenshot')}
              className="px-3.5 py-2 rounded-lg bg-[#07090F] border border-white/10 text-xs font-medium text-slate-200 hover:border-cyan-400/40 cursor-pointer"
            >
              Capture Screen (Confirm)
            </button>
            <button
              type="button"
              onClick={() => runAction('lock_pc')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-500/15 border border-rose-500/30 text-xs font-medium text-rose-200 hover:bg-rose-500/25 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" /> Lock PC (Confirm)
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
