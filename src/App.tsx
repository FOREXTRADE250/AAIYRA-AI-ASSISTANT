import {
  Brain,
  Camera,
  Laptop,
  Link2,
  MapPin,
  Menu,
  Mic,
  MicOff,
  MonitorPlay,
  PhoneCall,
  Settings,
  TrendingUp,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { AaiyraConnectView } from './components/sections/AaiyraConnectView';
import { CameraIntelligenceView } from './components/sections/CameraIntelligenceView';
import { LivePcControlView } from './components/sections/LivePcControlView';
import { LiveScreenView } from './components/sections/LiveScreenView';
import { LocationTimeView } from './components/sections/LocationTimeView';
import { MemoryView } from './components/sections/MemoryView';
import { PriceIntelligenceView } from './components/sections/PriceIntelligenceView';
import { SettingsSecurityView } from './components/sections/SettingsSecurityView';
import { SmartCallingView } from './components/sections/SmartCallingView';
import { VoiceCoreView } from './components/sections/VoiceCoreView';
import { useGeminiLive } from './hooks/useGeminiLive';
import type {
  AaiyraSettings,
  ConnectionLogEntry,
  ContactEntry,
  DeviceTelemetry,
  LiveTranscriptItem,
  MemoryEntry,
  PairingHistoryEntry,
  PendingConfirmation,
  PendingPairingApproval,
  PriceAlertEntry,
  PriceIntelResult,
} from './types/aaiyra';

type SectionKey =
  | 'voice'
  | 'pc'
  | 'connect'
  | 'screen'
  | 'camera'
  | 'location'
  | 'price'
  | 'calling'
  | 'memory'
  | 'settings';

const NAV_ITEMS: Array<{ key: SectionKey; label: string; icon: typeof Mic }> = [
  { key: 'voice', label: 'AI Voice Assistant', icon: Mic },
  { key: 'pc', label: 'Live PC Control', icon: Laptop },
  { key: 'connect', label: 'Aaiyra Connect', icon: Link2 },
  { key: 'screen', label: 'Live Screen', icon: MonitorPlay },
  { key: 'camera', label: 'Camera Intelligence', icon: Camera },
  { key: 'location', label: 'Real-Time Location', icon: MapPin },
  { key: 'price', label: 'Price Intelligence', icon: TrendingUp },
  { key: 'calling', label: 'Smart Calling', icon: PhoneCall },
  { key: 'memory', label: 'Memory & Profile', icon: Brain },
  { key: 'settings', label: 'Settings & Security', icon: Settings },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<SectionKey>('voice');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const [settings, setSettings] = useState<AaiyraSettings>({
    voiceName: 'Zephyr',
    language: 'Hinglish',
    emotion: 'Happy',
    wakeWordEnabled: false,
    proactiveMode: true,
    memoryEnabled: true,
    confirmSensitiveActions: true,
    requireNewDeviceApproval: true,
    autoRestoreSession: true,
    quickShortcut: 'Ctrl+Shift+A',
    marketCurrency: 'INR',
  });
  const [memories, setMemories] = useState<MemoryEntry[]>([]);
  const [contacts, setContacts] = useState<ContactEntry[]>([]);
  const [alerts, setAlerts] = useState<PriceAlertEntry[]>([]);
  const [connectedDevices, setConnectedDevices] = useState<DeviceTelemetry[]>([]);
  const [pendingConfirmations, setPendingConfirmations] = useState<PendingConfirmation[]>([]);
  const [pendingQrApprovals, setPendingQrApprovals] = useState<PendingPairingApproval[]>([]);
  const [pairingHistory, setPairingHistory] = useState<PairingHistoryEntry[]>([]);
  const [connectionLogs, setConnectionLogs] = useState<ConnectionLogEntry[]>([]);
  const [quickConnectMessage, setQuickConnectMessage] = useState<string | null>(null);
  const [pcScreenFrame, setPcScreenFrame] = useState<{
    dataUrl: string;
    updatedAt: string;
    ocrText?: string;
  } | null>(null);
  const [browserLocation, setBrowserLocation] = useState<DeviceTelemetry['location'] | null>(null);
  const [lastIntel, setLastIntel] = useState<PriceIntelResult | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [clock, setClock] = useState(() => new Date());

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 5000);
  }, []);

  const handleUiEvent = useCallback(
    (evt: Record<string, unknown>) => {
      if (evt.type === 'aaiyra:emotion' && typeof evt.emotion === 'string') {
        setSettings((s) => ({ ...s, emotion: evt.emotion as AaiyraSettings['emotion'] }));
      } else if (evt.type === 'aaiyra:price_intel' && evt.intel) {
        setLastIntel(evt.intel as PriceIntelResult);
      } else if (evt.type === 'aaiyra:confirmation_required') {
        showToast('Action awaits your confirmation in Aaiyra Connect.');
      }
    },
    [showToast]
  );

  const live = useGeminiLive({
    emotion: settings.emotion,
    language: settings.language,
    wakeWordEnabled: settings.wakeWordEnabled,
    onUiEvent: handleUiEvent,
  });

  const { mergeRemoteTranscripts, appendRemoteTurn, connected: liveConnected, startSession, stopSession } = live;

  const refreshState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return;
      const data = await res.json();
      if (data.settings) setSettings(data.settings);
      setMemories(data.memories || []);
      setContacts(data.contacts || []);
      setAlerts(data.alerts || []);
      setConnectedDevices(data.connectedDevices || []);
      setPendingConfirmations(data.pendingConfirmations || []);
      setPendingQrApprovals(data.pendingQrApprovals || []);
      setPairingHistory(data.pairingHistory || []);
      setConnectionLogs(data.connectionLogs || []);
      if (data.frames?.pcScreen) setPcScreenFrame(data.frames.pcScreen);
      if (data.browserLocation) setBrowserLocation(data.browserLocation);
      if (data.settings?.autoRestoreSession !== false && Array.isArray(data.conversations)) {
        mergeRemoteTranscripts(data.conversations as LiveTranscriptItem[]);
      }
    } catch {
      // ignore initial poll error
    }
  }, [mergeRemoteTranscripts]);

  useEffect(() => {
    void refreshState();
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, [refreshState]);

  // Global Keyboard Shortcut (Ctrl+Shift+A) for Instant Always-Available Voice Access
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setActiveTab('voice');
        if (liveConnected) {
          stopSession();
        } else {
          void startSession();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [liveConnected, startSession, stopSession]);

  // Real-time Aaiyra Connect Dashboard WebSocket with auto-reconnect
  useEffect(() => {
    let ws: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let closedByUser = false;

    const connectHub = () => {
      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      ws = new WebSocket(`${proto}//${window.location.host}/ws/connect?role=dashboard`);

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data) as Record<string, unknown>;
          if (msg.type === 'connect:state') {
            setConnectedDevices((msg.devices as DeviceTelemetry[]) || []);
            setPendingConfirmations((msg.pendingConfirmations as PendingConfirmation[]) || []);
            if (Array.isArray(msg.pendingQrApprovals)) {
              setPendingQrApprovals(msg.pendingQrApprovals as PendingPairingApproval[]);
            }
            const frames = msg.frames as { pcScreen?: typeof pcScreenFrame } | undefined;
            if (frames?.pcScreen) setPcScreenFrame(frames.pcScreen);
          } else if (msg.type === 'pc:screen_frame' && msg.frame) {
            setPcScreenFrame(msg.frame as typeof pcScreenFrame);
          } else if (msg.type === 'contacts:updated' && Array.isArray(msg.contacts)) {
            setContacts(msg.contacts as ContactEntry[]);
          } else if (msg.type === 'conversation:append' && msg.entry) {
            appendRemoteTurn(msg.entry as LiveTranscriptItem);
          } else if (msg.type === 'conversation:sync' && Array.isArray(msg.conversations)) {
            mergeRemoteTranscripts(msg.conversations as LiveTranscriptItem[]);
          } else if (msg.type === 'pairing:approval_required') {
            showToast(`${String(msg.deviceName)} scanned QR code — approval needed in Aaiyra Connect.`);
            void refreshState();
          } else if (msg.type === 'pairing:resolved') {
            if (msg.status === 'approved') {
              const successText = `Your ${msg.platform === 'android' ? 'Android' : 'Windows'} device (${String(msg.deviceName)}) has been connected successfully.`;
              setQuickConnectMessage(successText);
              showToast(successText);
            }
            void refreshState();
          } else if (msg.type === 'command:result') {
            showToast(`${String(msg.deviceName || 'Device')}: ${String(msg.message || 'Done')}`);
            void refreshState();
          }
        } catch {
          // ignore malformed ws frame
        }
      };

      ws.onclose = () => {
        if (!closedByUser) {
          retryTimer = setTimeout(connectHub, 3500);
        }
      };
    };

    connectHub();
    return () => {
      closedByUser = true;
      if (retryTimer) clearTimeout(retryTimer);
      ws?.close();
    };
  }, [appendRemoteTurn, mergeRemoteTranscripts, refreshState, showToast]);

  const updateSettingsPatch = async (patch: Partial<AaiyraSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    const res = await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      const data = await res.json();
      setSettings(data.settings);
    }
  };

  const windowsDevice = connectedDevices.find((d) => d.platform === 'windows' && d.connected);
  const androidDevice = connectedDevices.find((d) => d.platform === 'android' && d.connected);

  const executeDeviceCommand = async (
    targetDevice: 'windows' | 'android',
    action: string,
    target?: string,
    text?: string,
    message?: string,
    subject?: string
  ) => {
    const res = await fetch('/api/connect/command', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetDevice, action, target, text, message, subject }),
    });
    const data = await res.json();
    if (data?.result?.message) {
      showToast(data.result.message);
    }
    await refreshState();
  };

  const handleConfirmAction = async (id: string, approved: boolean) => {
    const res = await fetch(`/api/connect/confirm/${id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approved }),
    });
    const data = await res.json();
    if (data.message) showToast(data.message);
    await refreshState();
  };

  const handleApproveQrPairing = async (pairingSessionId: string, approved: boolean) => {
    const res = await fetch(`/api/connect/pair/approve/${pairingSessionId}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ approved }),
    });
    const data = await res.json();
    if (data.status === 'approved') {
      const msg = `Your ${data.platform === 'android' ? 'Android' : 'Windows'} device has been connected successfully.`;
      setQuickConnectMessage(msg);
      showToast(msg);
    }
    await refreshState();
  };

  const handleDisconnectDevice = async (deviceId: string) => {
    await fetch(`/api/connect/devices/${deviceId}/disconnect`, { method: 'POST' });
    showToast('Device session disconnected.');
    await refreshState();
  };

  const handleEmergencyDisconnect = async () => {
    live.stopSession();
    const res = await fetch('/api/connect/emergency-disconnect', { method: 'POST' });
    const data = await res.json();
    showToast(`Emergency disconnect executed (${data.disconnectedCount ?? 0} device(s) closed).`);
    await refreshState();
  };

  return (
    <div className="min-h-screen bg-[#07090F] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-white/8 bg-[#090C14]">
        <div className="px-6 py-5 border-b border-white/8">
          <div className="font-display text-lg font-bold tracking-wide text-slate-100">AAIYRA</div>
          <div className="text-xs text-slate-400 mt-0.5">Personal AI for Prince</div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto" aria-label="Aaiyra modules">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setActiveTab(item.key)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-cyan-500/15 text-cyan-200 border border-cyan-400/30'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-white/4 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/8 text-xs text-slate-500 space-y-2.5">
          <PWAInstallButton />
          <div className="space-y-1">
            <div>Windows PC: {windowsDevice ? 'Connected' : 'Disconnected'}</div>
            <div>Android Phone: {androidDevice ? 'Connected' : 'Disconnected'}</div>
            <div className="pt-1 text-slate-500">Shortcut: Ctrl+Shift+A · Made by sudhanshu</div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 lg:hidden bg-black/75 flex">
          <div className="w-72 bg-[#090C14] border-r border-white/10 p-4 flex flex-col">
            <div className="flex items-center justify-between pb-4 border-b border-white/10">
              <span className="font-display text-lg font-bold">AAIYRA</span>
              <button
                type="button"
                onClick={() => setMobileNavOpen(false)}
                aria-label="Close navigation"
                className="p-1.5 text-slate-300"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="mt-3 space-y-1 flex-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setActiveTab(item.key);
                      setMobileNavOpen(false);
                    }}
                    className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                      active ? 'bg-cyan-500/15 text-cyan-200' : 'text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <div className="pt-3 border-t border-white/10">
              <PWAInstallButton />
            </div>
          </div>
          <div className="flex-1" onClick={() => setMobileNavOpen(false)} />
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean 3-Zone Top Bar */}
        <header className="h-16 px-4 sm:px-6 border-b border-white/8 bg-[#090C14] flex items-center justify-between gap-8 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              aria-label="Open navigation"
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:bg-white/5"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="font-display text-base font-semibold text-slate-100 whitespace-nowrap shrink-0">
              {NAV_ITEMS.find((i) => i.key === activeTab)?.label}
            </span>
          </div>

          <div className="hidden md:flex items-center gap-4 text-xs text-slate-400 whitespace-nowrap shrink-0 tabular-nums">
            <span>{clock.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
            <span aria-hidden="true">·</span>
            <span>PC: {windowsDevice ? 'Connected' : 'Offline'}</span>
            <span aria-hidden="true">·</span>
            <span>Phone: {androidDevice ? 'Connected' : 'Offline'}</span>
          </div>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => (live.connected ? live.stopSession() : live.startSession())}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                live.connected
                  ? 'bg-rose-500/20 text-rose-200 border border-rose-400/40'
                  : 'bg-cyan-400 text-[#07090F] hover:bg-cyan-300'
              }`}
            >
              {live.connected ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              {live.connected ? 'Stop Voice' : 'Talk to Aaiyra'}
            </button>
          </div>
        </header>

        {/* Pending QR Device Approval Banner */}
        {pendingQrApprovals.length > 0 && activeTab !== 'connect' && (
          <div className="px-4 sm:px-6 py-3 bg-cyan-500/10 border-b border-cyan-400/35 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs sm:text-sm text-cyan-100">
              Quick Connect approval: {pendingQrApprovals[0].deviceName} wants to pair ({pendingQrApprovals[0].networkType}).
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleApproveQrPairing(pendingQrApprovals[0].pairingSessionId, true)}
                className="px-3 py-1.5 rounded-lg bg-emerald-400 text-[#07090F] text-xs font-semibold cursor-pointer"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => handleApproveQrPairing(pendingQrApprovals[0].pairingSessionId, false)}
                className="px-3 py-1.5 rounded-lg bg-[#0D121E] border border-white/15 text-xs text-slate-300 cursor-pointer"
              >
                Reject
              </button>
            </div>
          </div>
        )}

        {/* Global Pending Confirmation Banner */}
        {pendingConfirmations.length > 0 && activeTab !== 'connect' && (
          <div className="px-4 sm:px-6 py-3 bg-amber-500/10 border-b border-amber-400/30 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs sm:text-sm text-amber-100">
              Approval needed: {pendingConfirmations[0].description}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => handleConfirmAction(pendingConfirmations[0].id, true)}
                className="px-3 py-1.5 rounded-lg bg-cyan-400 text-[#07090F] text-xs font-semibold cursor-pointer"
              >
                Approve
              </button>
              <button
                type="button"
                onClick={() => handleConfirmAction(pendingConfirmations[0].id, false)}
                className="px-3 py-1.5 rounded-lg bg-[#0D121E] border border-white/15 text-xs text-slate-300 cursor-pointer"
              >
                Decline
              </button>
            </div>
          </div>
        )}

        {toast && (
          <div className="px-4 sm:px-6 py-2.5 bg-cyan-500/10 border-b border-cyan-400/25 text-xs text-cyan-100">
            {toast}
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {activeTab === 'voice' && (
            <VoiceCoreView
              orbState={live.orbState}
              connected={live.connected}
              micLevel={live.micLevel}
              outputLevel={live.outputLevel}
              statusText={live.statusText}
              error={live.error}
              emotion={settings.emotion}
              language={settings.language}
              voiceName={settings.voiceName}
              wakeWordEnabled={settings.wakeWordEnabled}
              proactiveMode={settings.proactiveMode}
              transcripts={live.transcripts}
              onStartVoice={(p) => live.startSession(p)}
              onStopVoice={live.stopSession}
              onSendCommand={(t) => live.sendTextCommand(t)}
              onChangeEmotion={(emotion) => updateSettingsPatch({ emotion })}
              onChangeLanguage={(language) => updateSettingsPatch({ language })}
              onClearTranscripts={live.clearTranscripts}
            />
          )}

          {activeTab === 'pc' && (
            <LivePcControlView
              windowsDevice={windowsDevice}
              onExecutePc={(action, target, text) =>
                executeDeviceCommand('windows', action, target, text)
              }
            />
          )}

          {activeTab === 'connect' && (
            <AaiyraConnectView
              connectedDevices={connectedDevices}
              pendingConfirmations={pendingConfirmations}
              pendingQrApprovals={pendingQrApprovals}
              pairingHistory={pairingHistory}
              connectionLogs={connectionLogs}
              quickConnectMessage={quickConnectMessage}
              onConfirmAction={handleConfirmAction}
              onApproveQrPairing={handleApproveQrPairing}
              onDisconnectDevice={handleDisconnectDevice}
              onEmergencyDisconnect={handleEmergencyDisconnect}
              onRevokeDevice={async (id) => {
                await fetch(`/api/connect/devices/${id}`, { method: 'DELETE' });
                await refreshState();
              }}
              onSendCrossCommand={(dev, act, target) => executeDeviceCommand(dev, act, target)}
            />
          )}

          {activeTab === 'screen' && (
            <LiveScreenView
              pcScreenFrame={pcScreenFrame}
              pcConnected={Boolean(windowsDevice)}
              onRequestScreenshot={() => executeDeviceCommand('windows', 'take_screenshot')}
            />
          )}

          {activeTab === 'camera' && (
            <CameraIntelligenceView
              liveConnected={live.connected}
              onStreamFrameToLive={live.sendVideoFrame}
            />
          )}

          {activeTab === 'location' && (
            <LocationTimeView
              browserLocation={browserLocation}
              androidDevice={androidDevice}
              onLocationUpdated={(loc) => setBrowserLocation(loc)}
            />
          )}

          {activeTab === 'price' && (
            <PriceIntelligenceView
              currency={settings.marketCurrency}
              alerts={alerts}
              lastIntel={lastIntel}
              onAddAlert={async (symbol, targetPrice, direction) => {
                await fetch('/api/alerts', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ symbol, targetPrice, direction, currency: 'USD' }),
                });
                await refreshState();
              }}
              onDeleteAlert={async (id) => {
                await fetch(`/api/alerts/${id}`, { method: 'DELETE' });
                await refreshState();
              }}
            />
          )}

          {activeTab === 'calling' && (
            <SmartCallingView
              contacts={contacts}
              androidDevice={androidDevice}
              onAddContact={async (c) => {
                await fetch('/api/contacts', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify(c),
                });
                await refreshState();
              }}
              onDeleteContact={async (id) => {
                await fetch(`/api/contacts/${id}`, { method: 'DELETE' });
                await refreshState();
              }}
              onDispatchPhoneAction={(action, target, message, subject) =>
                executeDeviceCommand('android', action, target, undefined, message, subject)
              }
            />
          )}

          {activeTab === 'memory' && (
            <MemoryView
              memories={memories}
              memoryEnabled={settings.memoryEnabled}
              onToggleMemoryEnabled={(memoryEnabled) => updateSettingsPatch({ memoryEnabled })}
              onAddMemory={async (category, content) => {
                await fetch('/api/memories', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ category, content }),
                });
                await refreshState();
              }}
              onUpdateMemory={async (id, content, approved) => {
                await fetch(`/api/memories/${id}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ content, approved }),
                });
                await refreshState();
              }}
              onDeleteMemory={async (id) => {
                await fetch(`/api/memories/${id}`, { method: 'DELETE' });
                await refreshState();
              }}
              onClearAll={async () => {
                await fetch('/api/memories', { method: 'DELETE' });
                await refreshState();
              }}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsSecurityView
              settings={settings}
              onUpdateSettings={updateSettingsPatch}
              onEmergencyDisconnect={handleEmergencyDisconnect}
            />
          )}
        </main>
      </div>

      <OfflineIndicator />
    </div>
  );
}
