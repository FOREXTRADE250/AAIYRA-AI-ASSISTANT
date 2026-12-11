import { ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AaiyraSettings, VoiceOption } from '../../types/aaiyra';
import { PWAInstallButton } from '../PWAInstallButton';

interface SettingsSecurityViewProps {
  settings: AaiyraSettings;
  onUpdateSettings: (patch: Partial<AaiyraSettings>) => Promise<void>;
  onEmergencyDisconnect: () => Promise<void>;
}

export function SettingsSecurityView({
  settings,
  onUpdateSettings,
  onEmergencyDisconnect,
}: SettingsSecurityViewProps) {
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [permStatus, setPermStatus] = useState<{ mic: string; cam: string; geo: string }>({
    mic: 'prompt',
    cam: 'prompt',
    geo: 'prompt',
  });

  useEffect(() => {
    fetch('/api/voices')
      .then((r) => r.json())
      .then((d) => setVoices(d.voices || []))
      .catch(() => {});

    if (navigator.permissions) {
      Promise.allSettled([
        navigator.permissions.query({ name: 'microphone' as PermissionName }),
        navigator.permissions.query({ name: 'camera' as PermissionName }),
        navigator.permissions.query({ name: 'geolocation' as PermissionName }),
      ]).then(([m, c, g]) => {
        setPermStatus({
          mic: m.status === 'fulfilled' ? m.value.state : 'unknown',
          cam: c.status === 'fulfilled' ? c.value.state : 'unknown',
          geo: g.status === 'fulfilled' ? g.value.state : 'unknown',
        });
      });
    }
  }, []);

  return (
    <div className="space-y-6">
      <div className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Settings, Always-Available Access & Security</h2>
          <p className="text-sm text-slate-400 mt-1">
            Configure voice persona, session continuity, QR pairing approval, and shortcuts.
          </p>
        </div>
        <div className="w-full sm:w-auto">
          <PWAInstallButton />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-5">
          <h3 className="text-base font-semibold text-slate-100 border-b border-white/8 pb-3">
            Voice, Shortcuts & Session Continuity
          </h3>

          <div className="space-y-2">
            <label className="block text-xs text-slate-400">Aaiyra Voice Persona</label>
            <select
              value={settings.voiceName}
              onChange={(e) => onUpdateSettings({ voiceName: e.target.value })}
              className="w-full bg-[#07090F] border border-white/10 rounded-lg px-3 py-2.5 text-sm text-slate-100"
            >
              {voices.length === 0 && <option value={settings.voiceName}>{settings.voiceName}</option>}
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.displayName} {v.description ? `— ${v.description}` : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-2">
            <label className="block text-xs text-slate-400">Market Display Currency</label>
            <div className="flex gap-2">
              {(['INR', 'USD'] as const).map((curr) => (
                <button
                  key={curr}
                  type="button"
                  onClick={() => onUpdateSettings({ marketCurrency: curr })}
                  className={`flex-1 py-2 rounded-lg text-xs font-medium border cursor-pointer ${
                    settings.marketCurrency === curr
                      ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-200'
                      : 'bg-[#07090F] border-white/10 text-slate-400'
                  }`}
                >
                  {curr}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-4 pt-2 border-t border-white/8">
            <ToggleRow
              title='Wake Word ("Aaiyra")'
              subtitle="Listen for wake phrase when voice session is idle"
              checked={settings.wakeWordEnabled}
              onChange={(v) => onUpdateSettings({ wakeWordEnabled: v })}
            />
            <ToggleRow
              title="Proactive Conversation Mode"
              subtitle="Allow scheduled greetings and context-aware check-ins"
              checked={settings.proactiveMode}
              onChange={(v) => onUpdateSettings({ proactiveMode: v })}
            />
            <ToggleRow
              title="Auto-Restore Session & Conversations"
              subtitle="Preserve conversation continuity across reloads and devices with no artificial app cap"
              checked={settings.autoRestoreSession}
              onChange={(v) => onUpdateSettings({ autoRestoreSession: v })}
            />
            <ToggleRow
              title="Require Approval for New QR Devices"
              subtitle="Ask Prince to verify newly scanned phones or PCs before granting access"
              checked={settings.requireNewDeviceApproval}
              onChange={(v) => onUpdateSettings({ requireNewDeviceApproval: v })}
            />
            <ToggleRow
              title="Confirm Sensitive Operations"
              subtitle="Require confirmation for calls, WhatsApp/emails, screenshots, and locking PC"
              checked={settings.confirmSensitiveActions}
              onChange={(v) => onUpdateSettings({ confirmSensitiveActions: v })}
            />
          </div>
        </section>

        <section className="space-y-6">
          <div className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-4">
            <div className="flex items-center gap-2 text-base font-semibold text-slate-100 border-b border-white/8 pb-3">
              <ShieldCheck className="w-4 h-4 text-cyan-400" />
              Always-Available Access & Permissions
            </div>
            <div className="p-3.5 rounded-xl bg-[#07090F] border border-white/8 text-xs text-slate-300 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Quick Voice Shortcut</span>
                <span className="font-mono text-cyan-300">{settings.quickShortcut || 'Ctrl+Shift+A'}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">App Session Limits</span>
                <span className="text-slate-200">No artificial daily cap or timeout</span>
              </div>
              <p className="text-slate-500 pt-1">
                API requests remain subject to your Google Gemini API key quotas and OS background policies.
              </p>
            </div>
            <div className="grid grid-cols-3 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-[#07090F] border border-white/8">
                <div className="text-slate-400">Microphone</div>
                <div className="mt-1 font-medium text-slate-100 capitalize">{permStatus.mic}</div>
              </div>
              <div className="p-3 rounded-xl bg-[#07090F] border border-white/8">
                <div className="text-slate-400">Camera</div>
                <div className="mt-1 font-medium text-slate-100 capitalize">{permStatus.cam}</div>
              </div>
              <div className="p-3 rounded-xl bg-[#07090F] border border-white/8">
                <div className="text-slate-400">Location</div>
                <div className="mt-1 font-medium text-slate-100 capitalize">{permStatus.geo}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onEmergencyDisconnect}
              className="w-full py-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs font-medium text-rose-200 hover:bg-rose-500/25 cursor-pointer"
            >
              Emergency Disconnect All Paired Devices
            </button>
          </div>

          <div className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-2">
            <h3 className="text-base font-semibold text-slate-100">About Aaiyra AI</h3>
            <p className="text-sm text-cyan-300">Personal AI Assistant for Prince</p>
            <p className="text-xs text-slate-400">Made by sudhanshu</p>
            <p className="text-xs text-slate-500 pt-2">
              All Gemini API keys remain strictly server-side. QR pairing tokens are single-use, time-limited, and never embed API keys or permanent passwords.
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

function ToggleRow({
  title,
  subtitle,
  checked,
  onChange,
}: {
  title: string;
  subtitle: string;
  checked: boolean;
  onChange: (val: boolean) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div>
        <div className="text-sm font-medium text-slate-100">{title}</div>
        <div className="text-xs text-slate-400">{subtitle}</div>
      </div>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
          checked ? 'bg-cyan-400' : 'bg-slate-700'
        }`}
      >
        <span
          className={`block w-5 h-5 rounded-full bg-[#07090F] transition-transform ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </div>
  );
}
