import crypto from 'node:crypto';
import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import { type LiveServerMessage, Modality } from '@google/genai';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  DeviceTelemetry,
  EmotionMode,
  MemoryEntry,
  PendingConfirmation,
} from '../src/types/aaiyra.ts';
import {
  aaiyraToolDeclarations,
  analyzeImageWithGemini,
  buildAaiyraSystemInstruction,
  liveAi,
} from './gemini.ts';
import { fetchLiveCryptoMarket, searchUniversalProductPrice } from './market.ts';
import {
  addConnectionLog,
  addMemory,
  appendConversationTurn,
  getContacts,
  getConversations,
  getMemories,
  getPairedDevices,
  getPendingQrApprovals,
  getSettings,
  syncPhoneContacts,
  updateSettings,
  verifyDeviceToken,
} from './store.ts';

interface ConnectedDeviceSocket {
  ws: WebSocket;
  telemetry: DeviceTelemetry;
}

const dashboardSockets = new Set<WebSocket>();
const deviceSockets = new Map<string, ConnectedDeviceSocket>();
const recentlyDisconnected = new Map<string, number>();
const pendingConfirmations = new Map<string, PendingConfirmation>();

let latestPcScreenFrame: { dataUrl: string; updatedAt: string; ocrText?: string } | null = null;
let latestCameraFrame: { dataUrl: string; source: string; updatedAt: string } | null = null;
let latestBrowserLocation: DeviceTelemetry['location'] | null = null;

export function setBrowserLocation(loc: NonNullable<DeviceTelemetry['location']>) {
  latestBrowserLocation = loc;
}

export function getBrowserLocation() {
  return latestBrowserLocation;
}

export function setLatestCameraFrame(dataUrl: string, source = 'browser') {
  latestCameraFrame = { dataUrl, source, updatedAt: new Date().toISOString() };
}

export function getLatestFrames() {
  return {
    pcScreen: latestPcScreenFrame,
    camera: latestCameraFrame,
  };
}

export function getConnectedDeviceTelemetry(): DeviceTelemetry[] {
  const paired = getPairedDevices();
  const now = Date.now();
  const result: DeviceTelemetry[] = [];

  for (const dev of paired) {
    const live = deviceSockets.get(dev.deviceId);
    if (live && live.ws.readyState === WebSocket.OPEN) {
      result.push(live.telemetry);
    } else {
      const droppedAt = recentlyDisconnected.get(dev.deviceId);
      const isReconnecting = Boolean(droppedAt && now - droppedAt < 30_000);
      result.push({
        deviceId: dev.deviceId,
        name: dev.name,
        platform: dev.platform,
        connected: false,
        connectionState: isReconnecting ? 'reconnecting' : 'disconnected',
        connectionType: dev.connectionType || 'Remote Bridge',
        lastSeen: dev.lastSeen,
        lastSyncAt: dev.lastSeen,
      });
    }
  }
  return result;
}

export function getPendingConfirmationsList(): PendingConfirmation[] {
  return Array.from(pendingConfirmations.values());
}

export function broadcastToDashboards(payload: Record<string, unknown>) {
  const encoded = JSON.stringify(payload);
  for (const ws of dashboardSockets) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(encoded);
    }
  }
}

export function broadcastToAllClients(payload: Record<string, unknown>) {
  const encoded = JSON.stringify(payload);
  for (const ws of dashboardSockets) {
    if (ws.readyState === WebSocket.OPEN) ws.send(encoded);
  }
  for (const entry of deviceSockets.values()) {
    if (entry.ws.readyState === WebSocket.OPEN) entry.ws.send(encoded);
  }
}

export function broadcastDeviceState() {
  broadcastToDashboards({
    type: 'connect:state',
    devices: getConnectedDeviceTelemetry(),
    pendingConfirmations: getPendingConfirmationsList(),
    pendingQrApprovals: getPendingQrApprovals(),
  });
}

const SENSITIVE_PC_ACTIONS = new Set(['close_app', 'lock_pc', 'take_screenshot']);
const SENSITIVE_PHONE_ACTIONS = new Set([
  'call_contact',
  'send_whatsapp',
  'compose_email',
  'request_camera',
]);

export function dispatchToDevicePlatform(
  platform: 'windows' | 'android',
  action: string,
  payload: Record<string, unknown>
): { delivered: boolean; deviceName?: string; reason?: string } {
  const target = Array.from(deviceSockets.values()).find(
    (d) => d.telemetry.platform === platform && d.ws.readyState === WebSocket.OPEN
  );
  if (!target) {
    return {
      delivered: false,
      reason: `No ${platform === 'windows' ? 'Windows PC' : 'Android Phone'} agent is currently connected to Aaiyra Connect.`,
    };
  }
  target.ws.send(
    JSON.stringify({
      type: 'command:execute',
      commandId: `cmd-${crypto.randomUUID().slice(0, 8)}`,
      action,
      payload,
      timestamp: new Date().toISOString(),
    })
  );
  addConnectionLog(
    platform === 'windows' ? 'Windows PC' : 'Android Phone',
    `Executed: ${action}`,
    JSON.stringify(payload)
  );
  return { delivered: true, deviceName: target.telemetry.name };
}

export function disconnectSingleDevice(deviceId: string): boolean {
  const entry = deviceSockets.get(deviceId);
  if (!entry) return false;
  try {
    entry.ws.send(JSON.stringify({ type: 'security:disconnect' }));
    entry.ws.close(4002, 'Disconnected by Prince');
  } catch {
    // ignore
  }
  deviceSockets.delete(deviceId);
  recentlyDisconnected.delete(deviceId);
  addConnectionLog(
    entry.telemetry.platform === 'windows' ? 'Windows PC' : 'Android Phone',
    'Disconnected',
    `${entry.telemetry.name} was disconnected manually.`
  );
  broadcastDeviceState();
  return true;
}

export function approveOrRejectConfirmation(
  id: string,
  approved: boolean
): { ok: boolean; result?: unknown; message: string } {
  const item = pendingConfirmations.get(id);
  if (!item) {
    return { ok: false, message: 'Confirmation request expired or already handled.' };
  }
  pendingConfirmations.delete(id);

  if (!approved) {
    addConnectionLog('Security', 'Action Cancelled', `Prince declined ${item.action}: ${item.description}`);
    broadcastDeviceState();
    return { ok: true, message: `Cancelled ${item.action}.` };
  }

  const dispatch = dispatchToDevicePlatform(item.targetDevice, item.action, item.payload);
  addConnectionLog(
    'Security',
    'Action Authorized',
    `Prince approved ${item.action} on ${item.targetDevice}.`
  );
  broadcastDeviceState();

  return {
    ok: true,
    result: dispatch,
    message: dispatch.delivered
      ? `Dispatched ${item.action} to ${dispatch.deviceName}.`
      : dispatch.reason || 'Device offline; action logged.',
  };
}

export function emergencyDisconnectAll(): number {
  let count = 0;
  for (const [id, entry] of deviceSockets.entries()) {
    try {
      entry.ws.send(JSON.stringify({ type: 'security:emergency_disconnect' }));
      entry.ws.close(4000, 'Emergency disconnect by Prince');
    } catch {
      // ignore close errors
    }
    deviceSockets.delete(id);
    count++;
  }
  recentlyDisconnected.clear();
  pendingConfirmations.clear();
  addConnectionLog(
    'Security',
    'Emergency Disconnect',
    `Severed ${count} connected device session(s) immediately.`
  );
  broadcastDeviceState();
  return count;
}

export async function executeAaiyraTool(
  name: string,
  args: Record<string, unknown>,
  source: PendingConfirmation['source'] = 'voice'
): Promise<{
  result: Record<string, unknown>;
  uiEvent?: Record<string, unknown>;
}> {
  const settings = getSettings();

  switch (name) {
    case 'setEmotionMode': {
      const valid: EmotionMode[] = [
        'Happy',
        'Excited',
        'Calm',
        'Serious',
        'Caring',
        'Funny',
        'Professional',
      ];
      const requested = String(args.emotion || 'Happy');
      const matched = valid.find((e) => e.toLowerCase() === requested.toLowerCase()) ?? 'Happy';
      updateSettings({ emotion: matched });
      return {
        result: { status: 'updated', emotion: matched },
        uiEvent: { type: 'aaiyra:emotion', emotion: matched },
      };
    }

    case 'getCurrentTime': {
      const tz =
        typeof args.timezone === 'string' && args.timezone.trim()
          ? args.timezone.trim()
          : Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
      const now = new Date();
      let formattedTime = now.toLocaleTimeString('en-IN', { timeZone: tz, hour12: true });
      let formattedDate = now.toLocaleDateString('en-IN', {
        timeZone: tz,
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
      try {
        formattedTime = now.toLocaleTimeString('en-IN', { timeZone: tz, hour12: true });
        formattedDate = now.toLocaleDateString('en-IN', {
          timeZone: tz,
          weekday: 'long',
          year: 'numeric',
          month: 'long',
          day: 'numeric',
        });
      } catch {
        // fallback to server local
      }
      return {
        result: {
          iso: now.toISOString(),
          time: formattedTime,
          date: formattedDate,
          timezone: tz,
        },
      };
    }

    case 'getDeviceLocation': {
      const phone = Array.from(deviceSockets.values()).find(
        (d) => d.telemetry.platform === 'android' && d.telemetry.location
      );
      const loc = phone?.telemetry.location ?? latestBrowserLocation;
      if (!loc) {
        return {
          result: {
            available: false,
            message:
              'Location permission has not been granted yet on the browser or connected Android phone. Ask Prince to enable Location Access in the Location tab.',
          },
        };
      }
      return {
        result: {
          available: true,
          source: phone ? phone.telemetry.name : 'Browser GPS',
          ...loc,
        },
      };
    }

    case 'getMarketData': {
      const symbol = String(args.symbol || 'BTC').toUpperCase();
      const market = await fetchLiveCryptoMarket();
      const coin =
        market.coins.find(
          (c) => c.symbol === symbol || c.name.toUpperCase() === symbol || c.id.toUpperCase() === symbol
        ) ?? market.coins[0];
      if (!coin) {
        return {
          result: {
            available: false,
            error: market.error || 'Market feed unavailable right now.',
          },
        };
      }
      return {
        result: {
          available: true,
          disclaimer: 'Informational market telemetry only; not financial advice.',
          coin,
        },
        uiEvent: { type: 'aaiyra:market_focus', symbol: coin.symbol },
      };
    }

    case 'searchProductPrice': {
      const query = String(args.query || '');
      const region = String(args.region || 'India');
      if (!query.trim()) {
        return { result: { error: 'Product query is required.' } };
      }
      try {
        const intel = await searchUniversalProductPrice(query, region);
        return {
          result: intel as unknown as Record<string, unknown>,
          uiEvent: { type: 'aaiyra:price_intel', intel },
        };
      } catch (err) {
        return {
          result: {
            error:
              err instanceof Error
                ? `Price intelligence search failed: ${err.message}`
                : 'Price intelligence search failed.',
          },
        };
      }
    }

    case 'executePcAction': {
      const action = String(args.action || 'system_status');
      const target = typeof args.target === 'string' ? args.target : '';
      const text = typeof args.text === 'string' ? args.text : '';
      const payload = { target, text };

      if (settings.confirmSensitiveActions && SENSITIVE_PC_ACTIONS.has(action)) {
        const confirmId = `conf-${crypto.randomUUID().slice(0, 8)}`;
        const entry: PendingConfirmation = {
          id: confirmId,
          source,
          targetDevice: 'windows',
          action,
          description: `Windows PC: ${action.replace(/_/g, ' ')}${target ? ` (${target})` : ''}`,
          payload,
          createdAt: new Date().toISOString(),
        };
        pendingConfirmations.set(confirmId, entry);
        broadcastDeviceState();
        return {
          result: {
            status: 'confirmation_required',
            confirmId,
            message: `Confirmation requested from Prince before executing ${action} on Windows PC.`,
          },
          uiEvent: { type: 'aaiyra:confirmation_required', confirmation: entry },
        };
      }

      const dispatched = dispatchToDevicePlatform('windows', action, payload);
      return {
        result: dispatched.delivered
          ? { status: 'executed', device: dispatched.deviceName, action, target }
          : { status: 'device_offline', message: dispatched.reason },
      };
    }

    case 'executePhoneAction': {
      const action = String(args.action || 'phone_status');
      const target = typeof args.target === 'string' ? args.target : '';
      const message = typeof args.message === 'string' ? args.message : '';
      const subject = typeof args.subject === 'string' ? args.subject : '';

      if (action === 'search_contact') {
        const contacts = getContacts();
        const q = target.toLowerCase();
        const matches = contacts.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.phone.includes(q) ||
            (c.email && c.email.toLowerCase().includes(q))
        );
        return {
          result: {
            matches,
            count: matches.length,
            note:
              matches.length === 0
                ? `No contact matching "${target}" found in synced directory.`
                : `Found ${matches.length} contact(s). Confirm exact contact before calling or messaging.`,
          },
        };
      }

      const payload = { target, message, subject };
      if (settings.confirmSensitiveActions && SENSITIVE_PHONE_ACTIONS.has(action)) {
        const contacts = getContacts();
        const matches = contacts.filter((c) => c.name.toLowerCase().includes(target.toLowerCase()));
        const matchedContact = matches.length === 1 ? matches[0] : null;
        const confirmId = `conf-${crypto.randomUUID().slice(0, 8)}`;
        const entry: PendingConfirmation = {
          id: confirmId,
          source,
          targetDevice: 'android',
          action,
          description: `Android Phone: ${action.replace(/_/g, ' ')} -> ${
            matchedContact ? `${matchedContact.name} (${matchedContact.phone})` : target
          }${message ? ` | "${message}"` : ''}`,
          payload: {
            ...payload,
            resolvedPhone: matchedContact?.phone,
            resolvedEmail: matchedContact?.email,
          },
          createdAt: new Date().toISOString(),
        };
        pendingConfirmations.set(confirmId, entry);
        broadcastDeviceState();
        return {
          result: {
            status: 'confirmation_required',
            confirmId,
            matchedContact,
            message: `Please confirm with Prince in the dashboard before placing ${action.replace(/_/g, ' ')} to ${target}.`,
          },
          uiEvent: { type: 'aaiyra:confirmation_required', confirmation: entry },
        };
      }

      const dispatched = dispatchToDevicePlatform('android', action, payload);
      return {
        result: dispatched.delivered
          ? { status: 'executed', device: dispatched.deviceName, action, target }
          : { status: 'device_offline', message: dispatched.reason },
      };
    }

    case 'analyzeVisualContext': {
      const visualSource = String(args.source || 'camera');
      const question = String(args.question || 'Describe what you see clearly.');
      const frame = visualSource === 'pc_screen' ? latestPcScreenFrame : latestCameraFrame;

      if (!frame) {
        return {
          result: {
            available: false,
            message:
              visualSource === 'pc_screen'
                ? 'No live Windows PC screen frame received yet. Ask Prince to start Live Screen share from the Windows PC Agent.'
                : 'No live camera frame captured yet. Ask Prince to enable Camera Intelligence.',
          },
        };
      }

      const analysis = await analyzeImageWithGemini(frame.dataUrl, 'image/jpeg', question, settings.emotion);
      return {
        result: {
          available: true,
          source: visualSource,
          capturedAt: frame.updatedAt,
          analysis,
        },
      };
    }

    case 'manageMemory': {
      if (!settings.memoryEnabled) {
        return { result: { memoryEnabled: false, message: 'Smart Memory is currently disabled by Prince.' } };
      }
      const op = String(args.operation || 'recall');
      if (op === 'save' && typeof args.content === 'string' && args.content.trim()) {
        const allowedCats: MemoryEntry['category'][] = [
          'Preference',
          'Project',
          'Reminder',
          'App',
          'Personal',
          'Conversation',
        ];
        const cat =
          allowedCats.find((c) => c.toLowerCase() === String(args.category || '').toLowerCase()) ??
          'Preference';
        const saved = addMemory(cat, args.content.trim(), true);
        return {
          result: { status: 'saved', entry: saved },
          uiEvent: { type: 'aaiyra:memory_updated' },
        };
      }
      return {
        result: {
          memories: getMemories().filter((m) => m.approved).slice(0, 15),
        },
      };
    }

    default:
      return { result: { error: `Unknown tool: ${name}` } };
  }
}

export function setupWebSocketServers(httpServer: import('node:http').Server) {
  const liveWss = new WebSocketServer({ noServer: true });
  const connectWss = new WebSocketServer({ noServer: true });

  httpServer.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer) => {
    const pathname = new URL(req.url || '/', 'http://localhost').pathname;
    if (pathname === '/ws/live') {
      liveWss.handleUpgrade(req, socket, head, (ws) => {
        liveWss.emit('connection', ws, req);
      });
    } else if (pathname === '/ws/connect') {
      connectWss.handleUpgrade(req, socket, head, (ws) => {
        connectWss.emit('connection', ws, req);
      });
    } else {
      socket.destroy();
    }
  });

  // 1. AAIYRA CONNECT DEVICE HUB (/ws/connect)
  connectWss.on('connection', (ws: WebSocket, req: IncomingMessage) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const role = url.searchParams.get('role') || 'dashboard';

    if (role === 'dashboard') {
      dashboardSockets.add(ws);
      ws.send(
        JSON.stringify({
          type: 'connect:state',
          devices: getConnectedDeviceTelemetry(),
          pendingConfirmations: getPendingConfirmationsList(),
          pendingQrApprovals: getPendingQrApprovals(),
          frames: getLatestFrames(),
          conversations: getConversations().slice(-50),
        })
      );

      ws.on('close', () => {
        dashboardSockets.delete(ws);
      });
      return;
    }

    // Companion device authentication (windows or android)
    const deviceId = url.searchParams.get('deviceId') || '';
    const token = url.searchParams.get('token') || '';
    const verified = verifyDeviceToken(deviceId, token);

    if (!verified) {
      addConnectionLog('Security', 'Auth Rejected', `Rejected unauthenticated ${role} socket attempt.`);
      ws.close(4001, 'Invalid or missing device pairing token');
      return;
    }

    recentlyDisconnected.delete(verified.deviceId);
    const nowIso = new Date().toISOString();
    const telemetry: DeviceTelemetry = {
      deviceId: verified.deviceId,
      name: verified.name,
      platform: verified.platform,
      connected: true,
      connectionState: 'connected',
      connectionType: verified.connectionType || 'Remote Bridge',
      lastSeen: nowIso,
      lastSyncAt: nowIso,
    };
    deviceSockets.set(verified.deviceId, { ws, telemetry });
    addConnectionLog(
      verified.platform === 'windows' ? 'Windows PC' : 'Android Phone',
      'Connected',
      `${verified.name} joined Aaiyra Connect (${telemetry.connectionType}).`
    );
    broadcastDeviceState();

    // Send initial conversation continuity snapshot to connecting device
    ws.send(
      JSON.stringify({
        type: 'conversation:sync',
        conversations: getConversations().slice(-30),
      })
    );

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw.toString()) as Record<string, unknown>;
        const entry = deviceSockets.get(verified.deviceId);
        if (!entry) return;
        const ts = new Date().toISOString();
        entry.telemetry.lastSeen = ts;
        entry.telemetry.lastSyncAt = ts;

        if (msg.type === 'telemetry') {
          Object.assign(entry.telemetry, {
            batteryPercent: msg.batteryPercent ?? entry.telemetry.batteryPercent,
            isCharging: msg.isCharging ?? entry.telemetry.isCharging,
            cpuPercent: msg.cpuPercent ?? entry.telemetry.cpuPercent,
            ramPercent: msg.ramPercent ?? entry.telemetry.ramPercent,
            activeWindow: msg.activeWindow ?? entry.telemetry.activeWindow,
            localTime: msg.localTime ?? entry.telemetry.localTime,
            networkType: msg.networkType ?? entry.telemetry.networkType,
            connectionType:
              msg.networkType === 'Local Wi-Fi'
                ? 'Local Wi-Fi'
                : entry.telemetry.connectionType,
            location: msg.location ?? entry.telemetry.location,
          });
          broadcastDeviceState();
        } else if (msg.type === 'pc:screen_frame' && typeof msg.dataUrl === 'string') {
          latestPcScreenFrame = {
            dataUrl: msg.dataUrl,
            ocrText: typeof msg.ocrText === 'string' ? msg.ocrText : undefined,
            updatedAt: ts,
          };
          broadcastToDashboards({
            type: 'pc:screen_frame',
            frame: latestPcScreenFrame,
          });
        } else if (msg.type === 'device:camera_frame' && typeof msg.dataUrl === 'string') {
          latestCameraFrame = {
            dataUrl: msg.dataUrl,
            source: verified.name,
            updatedAt: ts,
          };
          broadcastToDashboards({
            type: 'device:camera_frame',
            frame: latestCameraFrame,
          });
        } else if (msg.type === 'contacts:sync' && Array.isArray(msg.contacts)) {
          const synced = syncPhoneContacts(msg.contacts);
          broadcastToDashboards({ type: 'contacts:updated', contacts: synced });
        } else if (msg.type === 'command:relay') {
          const targetPlatform = msg.targetPlatform === 'android' ? 'android' : 'windows';
          const action = String(msg.action || '');
          const payload = (msg.payload || {}) as Record<string, unknown>;
          void executeAaiyraTool(
            targetPlatform === 'windows' ? 'executePcAction' : 'executePhoneAction',
            { action, ...payload },
            verified.platform === 'windows' ? 'pc' : 'phone'
          );
        } else if (msg.type === 'command:result') {
          addConnectionLog(
            verified.platform === 'windows' ? 'Windows PC' : 'Android Phone',
            `Result: ${String(msg.action || 'command')}`,
            String(msg.message || 'Completed')
          );
          broadcastToAllClients({
            type: 'command:result',
            deviceName: verified.name,
            action: msg.action,
            ok: msg.ok,
            message: msg.message,
            ocrText: msg.ocrText,
          });
        } else if (msg.type === 'notification') {
          addConnectionLog(
            verified.platform === 'windows' ? 'Windows PC' : 'Android Phone',
            String(msg.title || 'Notification'),
            String(msg.body || '')
          );
          broadcastToAllClients({
            type: 'device:notification',
            deviceName: verified.name,
            title: msg.title,
            body: msg.body,
            timestamp: ts,
          });
        }
      } catch (err) {
        console.error('[AaiyraConnect] Invalid device message:', err);
      }
    });

    ws.on('close', () => {
      deviceSockets.delete(verified.deviceId);
      recentlyDisconnected.set(verified.deviceId, Date.now());
      addConnectionLog(
        verified.platform === 'windows' ? 'Windows PC' : 'Android Phone',
        'Disconnected',
        `${verified.name} closed connection (auto-reconnect window active).`
      );
      broadcastDeviceState();
      // Transition from yellow reconnecting -> grey disconnected after 30s if not reconnected
      setTimeout(() => {
        if (!deviceSockets.has(verified.deviceId) && recentlyDisconnected.has(verified.deviceId)) {
          recentlyDisconnected.delete(verified.deviceId);
          broadcastDeviceState();
        }
      }, 30_500);
    });
  });

  // 2. GEMINI LIVE VOICE BRIDGE (/ws/live)
  liveWss.on('connection', async (clientWs: WebSocket, req: IncomingMessage) => {
    const url = new URL(req.url || '/', 'http://localhost');
    const sourceDevice = url.searchParams.get('source') || 'Web Dashboard';

    if (!process.env.GEMINI_API_KEY) {
      clientWs.send(
        JSON.stringify({
          type: 'error',
          message: 'GEMINI_API_KEY is not configured in Settings > Secrets.',
        })
      );
      clientWs.close();
      return;
    }

    const settings = getSettings();
    const loc = latestBrowserLocation;
    const locSummary = loc
      ? `Lat ${loc.latitude.toFixed(4)}, Lng ${loc.longitude.toFixed(4)}${loc.address ? ` (${loc.address})` : ''}`
      : undefined;

    let session: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;
    let isClosing = false;

    const sendSafe = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      const recentConvo = getConversations()
        .slice(-8)
        .map((c) => `${c.speaker}: ${c.text}`)
        .join('\n');

      const baseInstruction = buildAaiyraSystemInstruction({
        emotion: settings.emotion,
        language: settings.language,
        memories: getMemories(),
        memoryEnabled: settings.memoryEnabled,
        devices: getConnectedDeviceTelemetry(),
        locationSummary: locSummary,
      });

      const systemInstruction = recentConvo
        ? `${baseInstruction}\n\nRECENT CROSS-DEVICE CONVERSATION CONTINUITY:\n${recentConvo}`
        : baseInstruction;

      session = await liveAi.live.connect({
        model: 'gemini-4-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: settings.voiceName || 'Zephyr' },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          tools: [{ functionDeclarations: aaiyraToolDeclarations }],
          systemInstruction,
        },
        callbacks: {
          onopen: () => {
            addConnectionLog(
              'Voice Core',
              'Live Session Started',
              `Connected from ${sourceDevice} with voice ${settings.voiceName}`
            );
            sendSafe({ type: 'ready', voiceName: settings.voiceName, emotion: settings.emotion });
          },
          onmessage: async (message: LiveServerMessage) => {
            const content = message.serverContent;

            if (content?.interrupted) {
              sendSafe({ type: 'interrupted' });
            }
            if (content?.inputTranscription?.text) {
              const txt = content.inputTranscription.text;
              sendSafe({ type: 'inputTranscript', text: txt });
              const saved = appendConversationTurn('Prince', txt, sourceDevice);
              if (saved) broadcastToAllClients({ type: 'conversation:append', entry: saved });
            }
            if (content?.outputTranscription?.text) {
              const txt = content.outputTranscription.text;
              sendSafe({ type: 'outputTranscript', text: txt });
              const saved = appendConversationTurn('Aaiyra', txt, sourceDevice);
              if (saved) broadcastToAllClients({ type: 'conversation:append', entry: saved });
            }
            if (content?.turnComplete) {
              sendSafe({ type: 'turnComplete' });
            }

            for (const part of content?.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                sendSafe({ type: 'audio', data: part.inlineData.data });
              }
            }

            if (message.toolCall?.functionCalls?.length) {
              const responses = [];
              for (const call of message.toolCall.functionCalls) {
                const toolName = call.name || 'unknown';
                const toolArgs = (call.args || {}) as Record<string, unknown>;
                sendSafe({ type: 'toolStart', name: toolName, args: toolArgs });

                const { result, uiEvent } = await executeAaiyraTool(toolName, toolArgs, 'voice');
                if (uiEvent) {
                  sendSafe({ type: 'uiEvent', event: uiEvent });
                }

                responses.push({
                  id: call.id,
                  name: toolName,
                  response: result,
                });
              }

              if (session && !isClosing) {
                session.sendToolResponse({ functionResponses: responses });
              }
            }
          },
          onerror: (err) => {
            console.error('[GeminiLive] Session error:', err);
            sendSafe({
              type: 'error',
              message: err?.message || 'Gemini Live connection interrupted.',
            });
          },
          onclose: () => {
            if (!isClosing) {
              sendSafe({ type: 'closed' });
            }
          },
        },
      });
    } catch (err) {
      console.error('[GeminiLive] Connect failed:', err);
      sendSafe({
        type: 'error',
        message: err instanceof Error ? err.message : 'Unable to start Gemini Live session.',
      });
      clientWs.close();
      return;
    }

    clientWs.on('message', (raw) => {
      if (!session || isClosing) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          audio?: string;
          video?: string;
          text?: string;
          emotion?: EmotionMode;
          language?: string;
        };

        if (msg.audio) {
          session.sendRealtimeInput({
            audio: { data: msg.audio, mimeType: 'audio/pcm;rate=16000' },
          });
        } else if (msg.video) {
          const clean = msg.video.includes(',') ? msg.video.split(',')[1] : msg.video;
          setLatestCameraFrame(msg.video, 'live_stream');
          session.sendRealtimeInput({
            video: { data: clean, mimeType: 'image/jpeg' },
          });
        } else if (msg.text) {
          session.sendRealtimeInput({ text: msg.text });
        } else if (msg.type === 'contextUpdate') {
          const updated = getSettings();
          const newInstruction = buildAaiyraSystemInstruction({
            emotion: msg.emotion ?? updated.emotion,
            language: (msg.language as typeof updated.language) ?? updated.language,
            memories: getMemories(),
            memoryEnabled: updated.memoryEnabled,
            devices: getConnectedDeviceTelemetry(),
            locationSummary: locSummary,
          });
          session.sendContextUpdate({ systemInstruction: newInstruction });
        }
      } catch (err) {
        console.error('[GeminiLive] Error forwarding client frame:', err);
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      try {
        session?.close();
      } catch {
        // ignore close errors
      }
    });
  });
}
