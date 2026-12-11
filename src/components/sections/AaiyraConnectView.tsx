import {
  BellRing,
  Camera,
  Download,
  Laptop,
  LocateFixed,
  Monitor,
  PowerOff,
  QrCode,
  ShieldAlert,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  ConnectionLogEntry,
  DeviceConnectionState,
  DeviceTelemetry,
  PairingHistoryEntry,
  PendingConfirmation,
  PendingPairingApproval,
} from '../../types/aaiyra';

interface AaiyraConnectViewProps {
  connectedDevices: DeviceTelemetry[];
  pendingConfirmations: PendingConfirmation[];
  pendingQrApprovals: PendingPairingApproval[];
  pairingHistory: PairingHistoryEntry[];
  connectionLogs: ConnectionLogEntry[];
  quickConnectMessage: string | null;
  onConfirmAction: (id: string, approved: boolean) => Promise<void>;
  onApproveQrPairing: (pairingSessionId: string, approved: boolean) => Promise<void>;
  onDisconnectDevice: (deviceId: string) => Promise<void>;
  onEmergencyDisconnect: () => Promise<void>;
  onRevokeDevice: (deviceId: string) => Promise<void>;
  onSendCrossCommand: (
    targetDevice: 'windows' | 'android',
    action: string,
    target?: string
  ) => Promise<void>;
}

function StatusIndicator({ state }: { state: DeviceConnectionState }) {
  const styles: Record<DeviceConnectionState, { dot: string; text: string; label: string }> = {
    connected: { dot: 'bg-emerald-400', text: 'text-emerald-300', label: 'Connected' },
    reconnecting: { dot: 'bg-amber-400', text: 'text-amber-300', label: 'Reconnecting' },
    disconnected: { dot: 'bg-slate-500', text: 'text-slate-400', label: 'Disconnected' },
  };
  const cfg = styles[state];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${cfg.text}`}>
      <span className={`w-2 h-2 rounded-full ${cfg.dot}`} aria-hidden="true" />
      <span>{cfg.label}</span>
    </span>
  );
}

export function AaiyraConnectView({
  connectedDevices,
  pendingConfirmations,
  pendingQrApprovals,
  pairingHistory,
  connectionLogs,
  quickConnectMessage,
  onConfirmAction,
  onApproveQrPairing,
  onDisconnectDevice,
  onEmergencyDisconnect,
  onRevokeDevice,
  onSendCrossCommand,
}: AaiyraConnectViewProps) {
  const [pairingData, setPairingData] = useState<{
    pairingSessionId: string;
    code: string;
    expiresAt: number;
    serverUrl: string;
    qrDataUrl: string;
  } | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [generating, setGenerating] = useState(false);

  useEffect(() => {
    if (!pairingData) {
      setSecondsLeft(0);
      return;
    }
    const updateTimer = () => {
      const diff = Math.max(0, Math.floor((pairingData.expiresAt - Date.now()) / 1000));
      setSecondsLeft(diff);
    };
    updateTimer();
    const t = setInterval(updateTimer, 1000);
    return () => clearInterval(t);
  }, [pairingData]);

  const generatePairCode = async () => {
    setGenerating(true);
    try {
      const res = await fetch('/api/connect/pair/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ initiator: 'dashboard' }),
      });
      const data = await res.json();
      setPairingData(data);
    } finally {
      setGenerating(false);
    }
  };

  const windowsDevices = connectedDevices.filter((d) => d.platform === 'windows');
  const androidDevices = connectedDevices.filter((d) => d.platform === 'android');

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-6">
      {/* Top Action Header */}
      <div className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Aaiyra Quick Connect & Devices</h2>
          <p className="text-sm text-slate-400 mt-1">
            Instant QR pairing and synchronized control across Prince’s Windows PC and Android Phone.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={generatePairCode}
            disabled={generating}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-cyan-400 text-[#07090F] text-xs font-semibold hover:bg-cyan-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <QrCode className="w-4 h-4" />
            {generating ? 'Generating QR...' : 'Connect Phone / PC (QR)'}
          </button>
          <button
            type="button"
            onClick={onEmergencyDisconnect}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-200 text-xs font-medium hover:bg-rose-500/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShieldAlert className="w-4 h-4" />
            Emergency Disconnect
          </button>
        </div>
      </div>

      {/* Live Quick Connect Status Banner */}
      {quickConnectMessage && (
        <div className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-400/35 text-sm text-emerald-200">
          {quickConnectMessage}
        </div>
      )}

      {/* Pending QR New Device Approvals */}
      {pendingQrApprovals.length > 0 && (
        <section className="bg-[#0D121E] border border-cyan-400/45 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-cyan-200">
            New Device Verification Required ({pendingQrApprovals.length})
          </h3>
          {pendingQrApprovals.map((req) => (
            <div
              key={req.pairingSessionId}
              className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-[#07090F] border border-white/10"
            >
              <div>
                <div className="text-sm font-medium text-slate-100">
                  {req.deviceName} ({req.platform === 'android' ? 'Android Phone' : 'Windows PC'})
                </div>
                <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                  Network: {req.networkType} · Requested {new Date(req.requestedAt).toLocaleTimeString()}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onApproveQrPairing(req.pairingSessionId, true)}
                  className="px-4 py-1.5 rounded-lg bg-emerald-400 text-[#07090F] text-xs font-semibold cursor-pointer"
                >
                  Approve Device
                </button>
                <button
                  type="button"
                  onClick={() => onApproveQrPairing(req.pairingSessionId, false)}
                  className="px-4 py-1.5 rounded-lg bg-[#0D121E] border border-white/15 text-xs text-slate-300 cursor-pointer"
                >
                  Reject
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Pending Action Confirmations */}
      {pendingConfirmations.length > 0 && (
        <section className="bg-[#0D121E] border border-amber-400/40 rounded-2xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-amber-200">
            Pending Action Approvals ({pendingConfirmations.length})
          </h3>
          {pendingConfirmations.map((c) => (
            <div
              key={c.id}
              className="flex flex-wrap items-center justify-between gap-4 p-3 rounded-xl bg-[#07090F] border border-white/10"
            >
              <div>
                <div className="text-sm font-medium text-slate-100">{c.description}</div>
                <div className="text-xs text-slate-400 mt-0.5 tabular-nums">
                  Requested from {c.source} · {new Date(c.createdAt).toLocaleTimeString()}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onConfirmAction(c.id, true)}
                  className="px-3.5 py-1.5 rounded-lg bg-cyan-400 text-[#07090F] text-xs font-semibold cursor-pointer"
                >
                  Approve
                </button>
                <button
                  type="button"
                  onClick={() => onConfirmAction(c.id, false)}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0D121E] border border-white/15 text-xs text-slate-300 cursor-pointer"
                >
                  Decline
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {/* Connected Devices Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <DeviceSummaryPanel
          title="Windows PC"
          icon={<Laptop className="w-4 h-4 text-cyan-400" />}
          devices={windowsDevices}
          emptyLabel="No Windows PC paired yet. Download the Windows Tray App below and connect."
          onDisconnect={onDisconnectDevice}
          onRevoke={onRevokeDevice}
          quickActions={[
            { label: 'Open Chrome', icon: <Monitor className="w-3.5 h-3.5" />, onClick: () => onSendCrossCommand('windows', 'open_app', 'chrome') },
            { label: 'Screen Preview', icon: <Camera className="w-3.5 h-3.5" />, onClick: () => onSendCrossCommand('windows', 'take_screenshot') },
          ]}
        />

        <DeviceSummaryPanel
          title="Android Phone"
          icon={<Smartphone className="w-4 h-4 text-violet-400" />}
          devices={androidDevices}
          emptyLabel="No Android phone paired yet. Scan the Quick Connect QR from Aaiyra Android."
          onDisconnect={onDisconnectDevice}
          onRevoke={onRevokeDevice}
          quickActions={[
            { label: 'Find Phone', icon: <BellRing className="w-3.5 h-3.5" />, onClick: () => onSendCrossCommand('android', 'find_phone') },
            { label: 'Get Location', icon: <LocateFixed className="w-3.5 h-3.5" />, onClick: () => onSendCrossCommand('android', 'request_location') },
            { label: 'Camera (Approve)', icon: <Camera className="w-3.5 h-3.5" />, onClick: () => onSendCrossCommand('android', 'request_camera') },
          ]}
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* QR Pairing Window + Companion Downloads */}
        <section className="lg:col-span-5 bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-white/8 pb-3">
            <h3 className="text-base font-semibold text-slate-100">Quick Connect QR</h3>
            {pairingData && (
              <span className="text-xs font-mono tabular-nums text-cyan-300">
                {secondsLeft > 0 ? `Expires in ${formatTimer(secondsLeft)}` : 'Expired'}
              </span>
            )}
          </div>

          {pairingData ? (
            <div className="flex flex-col items-center p-4 rounded-xl bg-[#07090F] border border-white/10 text-center space-y-3">
              <img
                src={pairingData.qrDataUrl}
                alt="Aaiyra Quick Connect QR Code"
                referrerPolicy="no-referrer"
                className={`w-48 h-48 rounded-lg border border-white/10 ${secondsLeft === 0 ? 'opacity-30' : ''}`}
              />
              <p className="text-xs text-cyan-200">
                {secondsLeft > 0
                  ? 'Waiting for your phone to connect...'
                  : 'QR code expired. Click Connect Phone / PC (QR) to generate a new one.'}
              </p>
              <div>
                <div className="text-xs text-slate-400">One-Time Fallback Code</div>
                <div className="text-xl font-bold font-mono tracking-widest text-slate-100 mt-0.5">
                  {pairingData.code}
                </div>
              </div>
              <div className="w-full text-left bg-[#0D121E] border border-white/8 rounded-lg p-3 text-xs font-mono text-slate-300 break-all">
                python aaiyra_windows_agent.py --server {pairingData.serverUrl} --pair {pairingData.code} --stream-screen
              </div>
            </div>
          ) : (
            <div className="p-6 rounded-xl bg-[#07090F] border border-white/8 text-center space-y-2">
              <p className="text-sm text-slate-300">Instant Cryptographic QR Pairing</p>
              <p className="text-xs text-slate-500">
                Click Connect Phone / PC (QR) to generate a temporary, single-use QR session without exposing any permanent credentials.
              </p>
            </div>
          )}

          <div className="space-y-2.5 pt-2">
            <a
              href="/api/companion/download/windows"
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#07090F] border border-white/10 hover:border-cyan-400/40 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Laptop className="w-4 h-4 text-cyan-400" />
                <div>
                  <div className="text-sm font-medium text-slate-100">Windows System Tray App</div>
                  <div className="text-xs text-slate-400">Tray icon, QR window, Ctrl+Shift+A & Auto-Start</div>
                </div>
              </div>
              <Download className="w-4 h-4 text-slate-400" />
            </a>

            <a
              href="/api/companion/download/android"
              className="w-full flex items-center justify-between px-4 py-3 rounded-xl bg-[#07090F] border border-white/10 hover:border-cyan-400/40 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Smartphone className="w-4 h-4 text-violet-400" />
                <div>
                  <div className="text-sm font-medium text-slate-100">Android Companion Project</div>
                  <div className="text-xs text-slate-400">CameraX QR scanner, Quick Tile & Home Shortcut</div>
                </div>
              </div>
              <Download className="w-4 h-4 text-slate-400" />
            </a>
          </div>
        </section>

        {/* Pairing History & Connection Logs */}
        <section className="lg:col-span-7 bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-6">
          <div>
            <h3 className="text-base font-semibold text-slate-100 border-b border-white/8 pb-3 mb-3">
              Pairing History
            </h3>
            {pairingHistory.length === 0 ? (
              <p className="text-sm text-slate-500">No pairing history recorded yet.</p>
            ) : (
              <div className="max-h-48 overflow-y-auto divide-y divide-white/6">
                {pairingHistory.slice(0, 15).map((item) => (
                  <div key={item.id} className="py-2.5 text-xs flex items-center justify-between gap-4">
                    <div>
                      <span className="text-slate-100 font-medium">{item.deviceName}</span>
                      <span className="text-slate-500 mx-1.5">·</span>
                      <span className="text-cyan-300">{item.status}</span>
                      <span className="text-slate-500 mx-1.5">·</span>
                      <span className="text-slate-400">{item.connectionType}</span>
                      <p className="text-slate-500 mt-0.5">{item.detail}</p>
                    </div>
                    <span className="text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                      {new Date(item.timestamp).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div>
            <h3 className="text-base font-semibold text-slate-100 border-b border-white/8 pb-3 mb-3">
              Connection & Security Logs
            </h3>
            {connectionLogs.length === 0 ? (
              <p className="text-sm text-slate-500">No events logged yet.</p>
            ) : (
              <div className="max-h-56 overflow-y-auto divide-y divide-white/6">
                {connectionLogs.slice(0, 20).map((log) => (
                  <div key={log.id} className="py-2.5 text-xs flex items-start justify-between gap-4">
                    <div>
                      <span className="text-cyan-300 font-medium">{log.source}</span>
                      <span className="text-slate-500 mx-1.5">·</span>
                      <span className="text-slate-200 font-medium">{log.event}</span>
                      <p className="text-slate-400 mt-0.5">{log.detail}</p>
                    </div>
                    <span className="text-slate-500 tabular-nums whitespace-nowrap shrink-0">
                      {new Date(log.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

function DeviceSummaryPanel({
  title,
  icon,
  devices,
  emptyLabel,
  onDisconnect,
  onRevoke,
  quickActions,
}: {
  title: string;
  icon: React.ReactNode;
  devices: DeviceTelemetry[];
  emptyLabel: string;
  onDisconnect: (deviceId: string) => Promise<void>;
  onRevoke: (deviceId: string) => Promise<void>;
  quickActions: Array<{ label: string; icon: React.ReactNode; onClick: () => void }>;
}) {
  return (
    <section className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 space-y-4">
      <div className="flex items-center justify-between border-b border-white/8 pb-3">
        <div className="flex items-center gap-2.5 text-base font-semibold text-slate-100">
          {icon}
          <span>{title}</span>
        </div>
        <span className="text-xs text-slate-400 tabular-nums">
          {devices.filter((d) => d.connected).length} online / {devices.length} paired
        </span>
      </div>

      {devices.length === 0 ? (
        <p className="text-sm text-slate-400 py-3">{emptyLabel}</p>
      ) : (
        <div className="space-y-3">
          {devices.map((dev) => (
            <div
              key={dev.deviceId}
              className="p-4 rounded-xl bg-[#07090F] border border-white/10 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-slate-100">{dev.name}</div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                    <StatusIndicator state={dev.connectionState} />
                    <span>·</span>
                    <span>{dev.connectionType}</span>
                    {dev.batteryPercent != null && (
                      <>
                        <span>·</span>
                        <span>
                          Battery {dev.batteryPercent}%{dev.isCharging ? ' (Charging)' : ''}
                        </span>
                      </>
                    )}
                  </div>
                  <div className="text-xs text-slate-500 mt-1 tabular-nums">
                    Last Sync: {new Date(dev.lastSyncAt || dev.lastSeen).toLocaleString()}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {dev.connected && (
                    <button
                      type="button"
                      onClick={() => onDisconnect(dev.deviceId)}
                      title="Disconnect session"
                      className="p-2 rounded-lg text-slate-400 hover:text-amber-300 hover:bg-amber-500/10 cursor-pointer"
                    >
                      <PowerOff className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onRevoke(dev.deviceId)}
                    title="Revoke paired device"
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-300 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {dev.connected && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-white/8">
                  {quickActions.map((act) => (
                    <button
                      key={act.label}
                      type="button"
                      onClick={act.onClick}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0D121E] border border-white/10 text-xs text-slate-200 hover:border-cyan-400/40 cursor-pointer"
                    >
                      {act.icon}
                      <span>{act.label}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
