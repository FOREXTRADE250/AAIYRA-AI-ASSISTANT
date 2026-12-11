import { createServer } from 'node:http';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';
import type { MemoryEntry } from './src/types/aaiyra.ts';
import { buildCompanionZip } from './server/companionBuilder.ts';
import {
  aaiyraToolDeclarations,
  ai,
  analyzeImageWithGemini,
  buildAaiyraSystemInstruction,
  listAvailableVoices,
} from './server/gemini.ts';
import { fetchLiveCryptoMarket, searchUniversalProductPrice } from './server/market.ts';
import {
  addAlert,
  addConnectionLog,
  addMemory,
  appendConversationTurn,
  checkQuickConnectStatus,
  claimPairingCode,
  claimQuickConnectQr,
  clearConversations,
  clearMemories,
  createQuickConnectSession,
  deleteAlert,
  deleteContact,
  deleteMemory,
  getAlerts,
  getConnectionLogs,
  getContacts,
  getConversations,
  getMemories,
  getPairedDevices,
  getPairingHistory,
  getPendingQrApprovals,
  getSettings,
  resolvePendingQrApproval,
  revokePairedDevice,
  updateMemory,
  updateSettings,
  upsertContact,
} from './server/store.ts';
import {
  approveOrRejectConfirmation,
  broadcastDeviceState,
  broadcastToAllClients,
  disconnectSingleDevice,
  emergencyDisconnectAll,
  executeAaiyraTool,
  getBrowserLocation,
  getConnectedDeviceTelemetry,
  getLatestFrames,
  getPendingConfirmationsList,
  setBrowserLocation,
  setLatestCameraFrame,
  setupWebSocketServers,
} from './server/wsBridge.ts';

dotenv.config();

const PORT = 3000;

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '15mb' }));

  const httpServer = createServer(app);
  setupWebSocketServers(httpServer);

  const getPublicBaseUrl = (req: express.Request): string => {
    if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, '');
    const proto = req.headers['x-forwarded-proto'] || req.protocol || 'http';
    const host = req.headers['x-forwarded-host'] || req.get('host') || `localhost:${PORT}`;
    return `${proto}://${host}`;
  };

  // Health
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, assistant: 'Aaiyra AI', owner: 'Prince', credit: 'Made by sudhanshu' });
  });

  // Full dashboard bootstrap state (with persistent session & conversation restoration)
  app.get('/api/state', (_req, res) => {
    res.json({
      settings: getSettings(),
      memories: getMemories(),
      conversations: getConversations().slice(-100),
      contacts: getContacts(),
      alerts: getAlerts(),
      pairedDevices: getPairedDevices(),
      connectedDevices: getConnectedDeviceTelemetry(),
      pendingConfirmations: getPendingConfirmationsList(),
      pendingQrApprovals: getPendingQrApprovals(),
      pairingHistory: getPairingHistory(),
      connectionLogs: getConnectionLogs(),
      frames: getLatestFrames(),
      browserLocation: getBrowserLocation(),
    });
  });

  // Persistent Conversations (No artificial cap)
  app.get('/api/conversations', (_req, res) => {
    res.json({ conversations: getConversations() });
  });

  app.delete('/api/conversations', (_req, res) => {
    clearConversations();
    broadcastToAllClients({ type: 'conversation:sync', conversations: [] });
    res.json({ ok: true });
  });

  // Voices
  app.get('/api/voices', async (_req, res) => {
    const voices = await listAvailableVoices();
    res.json({ voices });
  });

  // Settings
  app.patch('/api/settings', (req, res) => {
    const allowed = [
      'voiceName',
      'language',
      'emotion',
      'wakeWordEnabled',
      'proactiveMode',
      'memoryEnabled',
      'confirmSensitiveActions',
      'requireNewDeviceApproval',
      'autoRestoreSession',
      'quickShortcut',
      'marketCurrency',
    ] as const;
    const patch: Record<string, unknown> = {};
    for (const key of allowed) {
      if (req.body && key in req.body) {
        patch[key] = req.body[key];
      }
    }
    const updated = updateSettings(patch);
    res.json({ settings: updated });
  });

  // Smart Memory CRUD
  app.post('/api/memories', (req, res) => {
    const { category = 'Preference', content } = req.body || {};
    if (typeof content !== 'string' || !content.trim()) {
      res.status(400).json({ error: 'Memory content is required.' });
      return;
    }
    const entry = addMemory(category as MemoryEntry['category'], content, true);
    res.json({ memory: entry });
  });

  app.patch('/api/memories/:id', (req, res) => {
    const updated = updateMemory(req.params.id, req.body || {});
    if (!updated) {
      res.status(404).json({ error: 'Memory not found.' });
      return;
    }
    res.json({ memory: updated });
  });

  app.delete('/api/memories/:id', (req, res) => {
    res.json({ ok: deleteMemory(req.params.id) });
  });

  app.delete('/api/memories', (_req, res) => {
    clearMemories();
    res.json({ ok: true });
  });

  // Contacts CRUD
  app.post('/api/contacts', (req, res) => {
    const { id, name, phone, whatsapp, email, tag } = req.body || {};
    if (!name || !phone) {
      res.status(400).json({ error: 'Contact name and phone number are required.' });
      return;
    }
    const contact = upsertContact({ id, name, phone, whatsapp, email, tag });
    res.json({ contact });
  });

  app.delete('/api/contacts/:id', (req, res) => {
    res.json({ ok: deleteContact(req.params.id) });
  });

  // Live Market Data & Alerts
  app.get('/api/market', async (_req, res) => {
    const data = await fetchLiveCryptoMarket();
    res.json(data);
  });

  app.post('/api/alerts', (req, res) => {
    const { symbol, targetPrice, direction, currency = 'USD' } = req.body || {};
    if (!symbol || typeof targetPrice !== 'number' || !['above', 'below'].includes(direction)) {
      res.status(400).json({ error: 'Valid symbol, numeric targetPrice, and direction required.' });
      return;
    }
    const alert = addAlert({ symbol, targetPrice, direction, currency });
    res.json({ alert });
  });

  app.delete('/api/alerts/:id', (req, res) => {
    res.json({ ok: deleteAlert(req.params.id) });
  });

  // Universal Price Intelligence (Google Search Grounded)
  app.post('/api/price-intel', async (req, res) => {
    try {
      const { query, region = 'India' } = req.body || {};
      if (typeof query !== 'string' || !query.trim()) {
        res.status(400).json({ error: 'Product or asset query is required.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
        return;
      }
      const result = await searchUniversalProductPrice(query.trim(), String(region));
      res.json(result);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Price intelligence request failed.',
      });
    }
  });

  // Camera & PC Screen Vision Analysis
  app.post('/api/vision/analyze', async (req, res) => {
    try {
      const { imageDataUrl, source = 'camera', question = 'Analyze what you see.' } = req.body || {};
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
        return;
      }
      let frameDataUrl = typeof imageDataUrl === 'string' ? imageDataUrl : '';
      if (!frameDataUrl) {
        const frames = getLatestFrames();
        frameDataUrl =
          source === 'pc_screen' ? frames.pcScreen?.dataUrl || '' : frames.camera?.dataUrl || '';
      } else if (source === 'camera') {
        setLatestCameraFrame(frameDataUrl, 'browser_capture');
      }

      if (!frameDataUrl) {
        res.status(400).json({ error: 'No image frame provided or captured yet.' });
        return;
      }

      const settings = getSettings();
      const analysis = await analyzeImageWithGemini(
        frameDataUrl,
        'image/jpeg',
        String(question),
        settings.emotion
      );
      res.json({ analysis, analyzedAt: new Date().toISOString() });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Visual analysis failed.',
      });
    }
  });

  // Real-time Location Update & Reverse Geocoding
  app.post('/api/location', async (req, res) => {
    const { latitude, longitude, accuracy } = req.body || {};
    if (typeof latitude !== 'number' || typeof longitude !== 'number') {
      res.status(400).json({ error: 'Numeric latitude and longitude are required.' });
      return;
    }

    let address = '';
    try {
      const geoUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(
        latitude
      )}&lon=${encodeURIComponent(longitude)}`;
      const geoRes = await fetch(geoUrl, {
        headers: { 'User-Agent': 'AaiyraAssistant/1.0' },
      });
      if (geoRes.ok) {
        const geoJson = (await geoRes.json()) as { display_name?: string };
        address = geoJson.display_name || '';
      }
    } catch {
      address = '';
    }

    const loc = {
      latitude,
      longitude,
      accuracy: typeof accuracy === 'number' ? accuracy : undefined,
      address: address || `${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
      updatedAt: new Date().toISOString(),
    };
    setBrowserLocation(loc);
    res.json({ location: loc });
  });

  // Text / Quick Command Assistant Route (with persistent conversation continuity)
  app.post('/api/assistant/command', async (req, res) => {
    try {
      const { prompt, sourceDevice = 'Web Dashboard' } = req.body || {};
      if (typeof prompt !== 'string' || !prompt.trim()) {
        res.status(400).json({ error: 'Prompt is required.' });
        return;
      }
      if (!process.env.GEMINI_API_KEY) {
        res.status(500).json({ error: 'GEMINI_API_KEY is not configured in Settings > Secrets.' });
        return;
      }

      const userSaved = appendConversationTurn('Prince', prompt.trim(), String(sourceDevice));
      if (userSaved) broadcastToAllClients({ type: 'conversation:append', entry: userSaved });

      const settings = getSettings();
      const loc = getBrowserLocation();
      const recentConvo = getConversations()
        .slice(-10)
        .map((c) => `${c.speaker}: ${c.text}`)
        .join('\n');

      const baseInstruction = buildAaiyraSystemInstruction({
        emotion: settings.emotion,
        language: settings.language,
        memories: getMemories(),
        memoryEnabled: settings.memoryEnabled,
        devices: getConnectedDeviceTelemetry(),
        locationSummary: loc ? `${loc.address} (${loc.latitude}, ${loc.longitude})` : undefined,
      });

      const systemInstruction = recentConvo
        ? `${baseInstruction}\n\nRECENT CONVERSATION CONTEXT:\n${recentConvo}`
        : baseInstruction;

      const response1 = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: [{ role: 'user', parts: [{ text: prompt.trim() }] }],
        config: {
          systemInstruction,
          tools: [{ functionDeclarations: aaiyraToolDeclarations }],
        },
      });

      const functionCalls = response1.functionCalls ?? [];
      const uiEvents: Array<Record<string, unknown>> = [];
      let finalReply = response1.text ?? 'Haan Prince, main sun rahi hoon.';

      if (functionCalls.length > 0 && response1.candidates?.[0]?.content) {
        const toolParts = [];
        for (const call of functionCalls) {
          const { result, uiEvent } = await executeAaiyraTool(
            call.name || 'unknown',
            (call.args || {}) as Record<string, unknown>,
            'dashboard'
          );
          if (uiEvent) uiEvents.push(uiEvent);
          toolParts.push({
            functionResponse: {
              id: call.id,
              name: call.name || 'unknown',
              response: result,
            },
          });
        }

        const response2 = await ai.models.generateContent({
          model: 'gemini-4-hydrogen',
          contents: [
            { role: 'user', parts: [{ text: prompt.trim() }] },
            response1.candidates[0].content,
            { role: 'user', parts: toolParts },
          ],
          config: {
            systemInstruction,
            tools: [{ functionDeclarations: aaiyraToolDeclarations }],
          },
        });
        finalReply = response2.text ?? 'Done, Prince.';
      }

      const aiSaved = appendConversationTurn('Aaiyra', finalReply, String(sourceDevice));
      if (aiSaved) broadcastToAllClients({ type: 'conversation:append', entry: aiSaved });

      res.json({
        reply: finalReply,
        toolCalls: functionCalls.map((f) => f.name),
        uiEvents,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Assistant command failed.',
      });
    }
  });

  // AAIYRA QUICK CONNECT — Cryptographic QR Pairing + Replay Protection + Approval
  app.post('/api/connect/pair/create', async (req, res) => {
    const initiator = req.body?.initiator === 'windows' ? 'windows' : 'dashboard';
    const session = createQuickConnectSession(initiator);
    const serverUrl = getPublicBaseUrl(req);
    const qrPayload = JSON.stringify({
      type: 'aaiyra_quick_connect',
      serverUrl,
      pairingSessionId: session.pairingSessionId,
      oneTimeToken: session.oneTimeToken,
      nonce: session.nonce,
      code: session.code,
      expiresAt: session.expiresAt,
    });
    const qrDataUrl = await QRCode.toDataURL(qrPayload, {
      margin: 2,
      width: 260,
      color: { dark: '#22D3EE', light: '#0B101B' },
    });
    res.json({
      pairingSessionId: session.pairingSessionId,
      code: session.code,
      expiresAt: session.expiresAt,
      serverUrl,
      qrDataUrl,
      qrPayload,
    });
  });

  // Android scans QR -> verifies one-time token & nonce -> enters awaiting_approval
  app.post('/api/connect/qr/claim', (req, res) => {
    const { pairingSessionId, oneTimeToken, nonce, deviceName, platform, networkType } = req.body || {};
    if (!pairingSessionId || !oneTimeToken || !nonce || !deviceName || !['windows', 'android'].includes(platform)) {
      res.status(400).json({ error: 'Incomplete QR pairing payload.' });
      return;
    }
    const outcome = claimQuickConnectQr({
      pairingSessionId: String(pairingSessionId),
      oneTimeToken: String(oneTimeToken),
      nonce: String(nonce),
      deviceName: String(deviceName),
      platform,
      networkType: typeof networkType === 'string' ? networkType : 'Remote Bridge',
    });
    if (!outcome.ok) {
      res.status(401).json({ error: outcome.error });
      return;
    }

    broadcastDeviceState();
    broadcastToAllClients({
      type: 'pairing:approval_required',
      pairingSessionId: outcome.pairingSessionId,
      deviceName,
      platform,
      networkType: networkType || 'Remote Bridge',
    });

    res.json(outcome);
  });

  // Android polls approval result securely using statusCheckToken
  app.post('/api/connect/qr/status/:pairingSessionId', (req, res) => {
    const { statusCheckToken } = req.body || {};
    if (!statusCheckToken) {
      res.status(400).json({ error: 'statusCheckToken required.' });
      return;
    }
    const result = checkQuickConnectStatus(req.params.pairingSessionId, String(statusCheckToken));
    res.json(result);
  });

  // Prince approves or rejects the scanned device on PC / Web Dashboard
  app.post('/api/connect/pair/approve/:pairingSessionId', (req, res) => {
    const approved = Boolean(req.body?.approved);
    const result = resolvePendingQrApproval(req.params.pairingSessionId, approved);
    if (!result.ok) {
      res.status(404).json({ error: 'Pairing approval request not found or expired.' });
      return;
    }
    broadcastDeviceState();
    broadcastToAllClients({
      type: 'pairing:resolved',
      pairingSessionId: req.params.pairingSessionId,
      status: result.status,
      deviceName: result.deviceName,
      platform: result.platform,
    });
    res.json(result);
  });

  // Legacy/CLI 6-digit code pairing for Windows Desktop Agent
  app.post('/api/connect/pair/claim', (req, res) => {
    const { code, deviceName, platform, networkType } = req.body || {};
    if (!code || !deviceName || !['windows', 'android'].includes(platform)) {
      res.status(400).json({ error: 'Valid code, deviceName, and platform (windows|android) required.' });
      return;
    }
    const claimed = claimPairingCode(
      String(code),
      String(deviceName),
      platform,
      typeof networkType === 'string' ? networkType : 'Remote Bridge'
    );
    if (!claimed) {
      res.status(401).json({ error: 'Invalid or expired pairing code.' });
      return;
    }
    broadcastDeviceState();
    res.json({
      deviceId: claimed.deviceId,
      deviceToken: claimed.deviceToken,
      deviceName,
    });
  });

  app.post('/api/connect/command', async (req, res) => {
    const { targetDevice, action, target, text, message, subject } = req.body || {};
    if (!['windows', 'android'].includes(targetDevice) || !action) {
      res.status(400).json({ error: 'targetDevice and action are required.' });
      return;
    }
    const toolName = targetDevice === 'windows' ? 'executePcAction' : 'executePhoneAction';
    const outcome = await executeAaiyraTool(
      toolName,
      { action, target, text, message, subject },
      'dashboard'
    );
    res.json(outcome);
  });

  app.post('/api/connect/confirm/:id', (req, res) => {
    const approved = Boolean(req.body?.approved);
    const outcome = approveOrRejectConfirmation(req.params.id, approved);
    res.json(outcome);
  });

  app.post('/api/connect/devices/:deviceId/disconnect', (req, res) => {
    const ok = disconnectSingleDevice(req.params.deviceId);
    res.json({ ok });
  });

  app.post('/api/connect/emergency-disconnect', (_req, res) => {
    const disconnectedCount = emergencyDisconnectAll();
    res.json({ ok: true, disconnectedCount });
  });

  app.delete('/api/connect/devices/:deviceId', (req, res) => {
    disconnectSingleDevice(req.params.deviceId);
    const ok = revokePairedDevice(req.params.deviceId);
    broadcastDeviceState();
    res.json({ ok });
  });

  // Companion Project ZIP Downloads
  app.get('/api/companion/download/:target', async (req, res) => {
    const target = req.params.target;
    if (target !== 'windows' && target !== 'android') {
      res.status(404).json({ error: 'Unknown companion target.' });
      return;
    }
    try {
      const serverUrl = getPublicBaseUrl(req);
      const buffer = await buildCompanionZip(target, serverUrl);
      addConnectionLog('Server', 'Companion Downloaded', `Downloaded ${target} companion package.`);
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', `attachment; filename="aaiyra-${target}-companion.zip"`);
      res.send(buffer);
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to package companion files.',
      });
    }
  });

  // Vite Dev Middleware OR Static Production Dist
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[Aaiyra Server] Running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('[Aaiyra Server] Fatal startup error:', err);
  process.exit(1);
});
