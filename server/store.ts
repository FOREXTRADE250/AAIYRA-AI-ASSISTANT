import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AaiyraAccountPublic,
  AaiyraSettings,
  ConnectionLogEntry,
  ContactEntry,
  DevicePermissions,
  DevicePlatform,
  LiveTranscriptItem,
  MemoryEntry,
  PairingHistoryEntry,
  PendingPairingApproval,
  PriceAlertEntry,
  ScheduledTaskEntry,
} from '../src/types/aaiyra.ts';

export interface PairedDeviceRecord {
  deviceId: string;
  accountId: string;
  sessionId: string;
  name: string;
  platform: DevicePlatform;
  connectionType: 'Local Wi-Fi' | 'Remote Bridge' | 'Web Session';
  tokenHash: string;
  permissions: DevicePermissions;
  pairedAt: string;
  lastSeen: string;
}

export interface QrPairingSession {
  pairingSessionId: string;
  accountId: string;
  code: string;
  oneTimeTokenHash: string;
  nonce: string;
  initiatorPlatform: DevicePlatform;
  status: 'waiting' | 'awaiting_approval' | 'approved' | 'rejected' | 'expired';
  tokenConsumed: boolean;
  expiresAt: number;
  createdAt: string;
  requestedDevice?: {
    deviceName: string;
    platform: DevicePlatform;
    networkType: string;
    requestedAt: string;
  };
  statusCheckTokenHash?: string;
  issuedCredentials?: {
    deviceId: string;
    sessionId: string;
    deviceToken: string;
    deviceName: string;
    accountId: string;
  };
}

const DATA_DIR = path.resolve(process.cwd(), '.aaiyra_data');
const DB_FILE = path.join(DATA_DIR, 'aaiyra.db');
const LEGACY_STATE_FILE = path.join(DATA_DIR, 'state.json');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new DatabaseSync(DB_FILE);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS accounts (
    account_id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    email TEXT NOT NULL,
    owner_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS cloud_settings (
    account_id TEXT PRIMARY KEY,
    settings_json TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS memories (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    category TEXT NOT NULL,
    content TEXT NOT NULL,
    approved INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS conversations (
    seq INTEGER PRIMARY KEY AUTOINCREMENT,
    id TEXT NOT NULL UNIQUE,
    account_id TEXT NOT NULL,
    speaker TEXT NOT NULL,
    text TEXT NOT NULL,
    device_source TEXT,
    device_id TEXT,
    timestamp TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    title TEXT NOT NULL,
    notes TEXT NOT NULL,
    due_at TEXT NOT NULL,
    recurrence TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'scheduled',
    last_triggered_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS contacts (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    name TEXT NOT NULL,
    phone TEXT NOT NULL,
    whatsapp TEXT,
    email TEXT,
    tag TEXT
  );

  CREATE TABLE IF NOT EXISTS alerts (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    symbol TEXT NOT NULL,
    target_price REAL NOT NULL,
    direction TEXT NOT NULL,
    currency TEXT NOT NULL,
    active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS paired_devices (
    device_id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    session_id TEXT NOT NULL,
    name TEXT NOT NULL,
    platform TEXT NOT NULL,
    connection_type TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    permissions_json TEXT NOT NULL,
    paired_at TEXT NOT NULL,
    last_seen TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS pairing_history (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    device_name TEXT NOT NULL,
    platform TEXT NOT NULL,
    connection_type TEXT NOT NULL,
    status TEXT NOT NULL,
    detail TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS connection_logs (
    id TEXT PRIMARY KEY,
    account_id TEXT NOT NULL,
    timestamp TEXT NOT NULL,
    source TEXT NOT NULL,
    event TEXT NOT NULL,
    detail TEXT NOT NULL
  );
`);

const DEFAULT_ACCOUNT_ID = 'acct-prince-primary';

export function defaultDevicePermissions(platform: DevicePlatform): DevicePermissions {
  if (platform === 'windows') {
    return {
      allowRemoteAppLaunch: true,
      allowScreenShare: false,
      allowFileTools: false,
      allowNotifications: true,
      requireLocalConfirm: true,
    };
  }
  if (platform === 'android') {
    return {
      allowRemoteAppLaunch: false,
      allowScreenShare: false,
      allowFileTools: false,
      allowNotifications: true,
      requireLocalConfirm: true,
    };
  }
  return {
    allowRemoteAppLaunch: true,
    allowScreenShare: true,
    allowFileTools: true,
    allowNotifications: true,
    requireLocalConfirm: true,
  };
}

export function createDefaultSettings(): AaiyraSettings {
  return {
    assistantName: 'Aaiyra',
    personalityTone: 'Witty, confident, supportive, and sharp Hinglish/English companion',
    aiModel: 'gemini-4-hydrogen',
    voiceName: 'Zephyr',
    language: 'Hinglish',
    emotion: 'Happy',
    speechSpeed: 1.0,
    speechVolume: 1.0,
    wakeWordEnabled: false,
    proactiveMode: true,
    memoryEnabled: true,
    confirmSensitiveActions: true,
    requireNewDeviceApproval: true,
    autoRestoreSession: true,
    quickShortcut: 'Ctrl+Shift+A',
    marketCurrency: 'INR',
    accentColor: 'cyan',
    syncVersion: 1,
    updatedAt: new Date().toISOString(),
  };
}

// Migrate legacy JSON state once if SQLite tables are empty
function migrateLegacyJsonIfNeeded() {
  const settingsCount = (
    db.prepare('SELECT COUNT(*) as c FROM cloud_settings').get() as { c: number }
  ).c;
  if (settingsCount > 0) return;

  const now = new Date().toISOString();
  let legacy: Record<string, unknown> | null = null;
  if (fs.existsSync(LEGACY_STATE_FILE)) {
    try {
      legacy = JSON.parse(fs.readFileSync(LEGACY_STATE_FILE, 'utf-8')) as Record<string, unknown>;
    } catch {
      legacy = null;
    }
  }

  const baseSettings = createDefaultSettings();
  const mergedSettings: AaiyraSettings = {
    ...baseSettings,
    ...((legacy?.settings as Partial<AaiyraSettings>) || {}),
    syncVersion: 1,
    updatedAt: now,
  };
  db.prepare('INSERT INTO cloud_settings (account_id, settings_json) VALUES (?, ?)').run(
    DEFAULT_ACCOUNT_ID,
    JSON.stringify(mergedSettings)
  );

  const mems = Array.isArray(legacy?.memories)
    ? (legacy.memories as MemoryEntry[])
    : [
        {
          id: 'mem-owner',
          category: 'Personal',
          content: 'Owner name is Prince. Preferred developer credit: Made by sudhanshu.',
          approved: true,
          createdAt: now,
          updatedAt: now,
        },
        {
          id: 'mem-lang',
          category: 'Preference',
          content: 'Prince prefers natural Hinglish (Hindi + English) conversational style with witty humor.',
          approved: true,
          createdAt: now,
          updatedAt: now,
        },
      ];

  const insertMem = db.prepare(
    'INSERT OR IGNORE INTO memories (id, account_id, category, content, approved, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  );
  for (const m of mems) {
    insertMem.run(
      m.id,
      DEFAULT_ACCOUNT_ID,
      m.category,
      m.content,
      m.approved ? 1 : 0,
      m.createdAt || now,
      m.updatedAt || now
    );
  }

  if (Array.isArray(legacy?.conversations)) {
    const insertConv = db.prepare(
      'INSERT OR IGNORE INTO conversations (id, account_id, speaker, text, device_source, device_id, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const c of legacy.conversations as LiveTranscriptItem[]) {
      insertConv.run(
        c.id,
        DEFAULT_ACCOUNT_ID,
        c.speaker,
        c.text,
        c.deviceSource || 'Web Dashboard',
        c.deviceId || null,
        c.timestamp || now
      );
    }
  }

  if (Array.isArray(legacy?.contacts)) {
    const insertCnt = db.prepare(
      'INSERT OR IGNORE INTO contacts (id, account_id, name, phone, whatsapp, email, tag) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    for (const c of legacy.contacts as ContactEntry[]) {
      insertCnt.run(
        c.id,
        DEFAULT_ACCOUNT_ID,
        c.name,
        c.phone,
        c.whatsapp || c.phone,
        c.email || '',
        c.tag || 'Personal'
      );
    }
  }

  if (Array.isArray(legacy?.alerts)) {
    const insertAlert = db.prepare(
      'INSERT OR IGNORE INTO alerts (id, account_id, symbol, target_price, direction, currency, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const a of legacy.alerts as PriceAlertEntry[]) {
      insertAlert.run(
        a.id,
        DEFAULT_ACCOUNT_ID,
        a.symbol,
        a.targetPrice,
        a.direction,
        a.currency,
        a.active ? 1 : 0,
        a.createdAt || now
      );
    }
  }

  if (Array.isArray(legacy?.pairedDevices)) {
    const insertDev = db.prepare(
      'INSERT OR IGNORE INTO paired_devices (device_id, account_id, session_id, name, platform, connection_type, token_hash, permissions_json, paired_at, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    );
    for (const d of legacy.pairedDevices as Array<{
      deviceId: string;
      name: string;
      platform: DevicePlatform;
      connectionType?: string;
      tokenHash: string;
      pairedAt: string;
      lastSeen: string;
    }>) {
      insertDev.run(
        d.deviceId,
        DEFAULT_ACCOUNT_ID,
        `sess-${crypto.randomUUID().slice(0, 8)}`,
        d.name,
        d.platform,
        d.connectionType || 'Remote Bridge',
        d.tokenHash,
        JSON.stringify(defaultDevicePermissions(d.platform)),
        d.pairedAt || now,
        d.lastSeen || now
      );
    }
  }
}

migrateLegacyJsonIfNeeded();

const qrSessions = new Map<string, QrPairingSession>();

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function safeEqualHex(hexA: string, hexB: string): boolean {
  if (!hexA || !hexB || hexA.length !== hexB.length) return false;
  try {
    return crypto.timingSafeEqual(Buffer.from(hexA, 'hex'), Buffer.from(hexB, 'hex'));
  } catch {
    return false;
  }
}

function hashPasswordScrypt(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPasswordScrypt(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return safeEqualHex(derived, expectedHex);
}

// ---------- Central Account System ----------

export function hasAccount(): boolean {
  const row = db.prepare('SELECT COUNT(*) as c FROM accounts').get() as { c: number };
  return row.c > 0;
}

export function getPrimaryAccount(): AaiyraAccountPublic | null {
  const row = db
    .prepare('SELECT account_id, username, email, owner_name, created_at FROM accounts LIMIT 1')
    .get() as
    | {
        account_id: string;
        username: string;
        email: string;
        owner_name: string;
        created_at: string;
      }
    | undefined;
  if (!row) return null;
  return {
    accountId: row.account_id,
    username: row.username,
    email: row.email,
    ownerName: row.owner_name,
    createdAt: row.created_at,
  };
}

export function getActiveAccountId(): string {
  return getPrimaryAccount()?.accountId || DEFAULT_ACCOUNT_ID;
}

export function bootstrapAccount(params: {
  username: string;
  email: string;
  ownerName?: string;
  password: string;
  deviceName: string;
  platform: DevicePlatform;
}):
  | {
      ok: true;
      account: AaiyraAccountPublic;
      deviceId: string;
      sessionId: string;
      deviceToken: string;
    }
  | { ok: false; error: string } {
  if (hasAccount()) {
    return { ok: false, error: 'Account already exists. Please sign in.' };
  }
  const cleanUser = params.username.trim().toLowerCase();
  const cleanEmail = params.email.trim().toLowerCase();
  const cleanOwner = (params.ownerName || 'Prince').trim();
  if (!cleanUser || cleanUser.length < 3 || params.password.length < 6) {
    return { ok: false, error: 'Username (3+ chars) and password (6+ chars) are required.' };
  }

  const now = new Date().toISOString();
  const accountId = DEFAULT_ACCOUNT_ID;
  const passwordHash = hashPasswordScrypt(params.password);

  db.prepare(
    'INSERT INTO accounts (account_id, username, email, owner_name, password_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(accountId, cleanUser, cleanEmail || `${cleanUser}@aaiyra.local`, cleanOwner, passwordHash, now);

  const sessionCreds = issueDeviceSession({
    accountId,
    deviceName: params.deviceName || 'Primary Workstation Browser',
    platform: params.platform,
    connectionType: params.platform === 'web' ? 'Web Session' : 'Local Wi-Fi',
  });

  addConnectionLog('Security', 'Account Created', `Central Aaiyra account claimed by ${cleanOwner} (${cleanUser}).`);

  return {
    ok: true,
    account: {
      accountId,
      username: cleanUser,
      email: cleanEmail || `${cleanUser}@aaiyra.local`,
      ownerName: cleanOwner,
      createdAt: now,
    },
    ...sessionCreds,
  };
}

export function loginAccount(params: {
  identifier: string;
  password: string;
  deviceName: string;
  platform: DevicePlatform;
}):
  | {
      ok: true;
      account: AaiyraAccountPublic;
      deviceId: string;
      sessionId: string;
      deviceToken: string;
    }
  | { ok: false; error: string } {
  const cleanId = params.identifier.trim().toLowerCase();
  const row = db
    .prepare(
      'SELECT account_id, username, email, owner_name, password_hash, created_at FROM accounts WHERE lower(username) = ? OR lower(email) = ? LIMIT 1'
    )
    .get(cleanId, cleanId) as
    | {
        account_id: string;
        username: string;
        email: string;
        owner_name: string;
        password_hash: string;
        created_at: string;
      }
    | undefined;

  const envPasscode = process.env.AAIYRA_ADMIN_PASSCODE?.trim();
  const envPassOk = Boolean(envPasscode && params.password === envPasscode);

  if (!row) {
    return { ok: false, error: 'Account not found.' };
  }

  if (!envPassOk && !verifyPasswordScrypt(params.password, row.password_hash)) {
    addConnectionLog('Security', 'Login Failed', `Invalid credentials attempt for ${cleanId} from ${params.deviceName}.`);
    return { ok: false, error: 'Invalid username/email or password.' };
  }

  const sessionCreds = issueDeviceSession({
    accountId: row.account_id,
    deviceName: params.deviceName || `${params.platform} Device`,
    platform: params.platform,
    connectionType: params.platform === 'web' ? 'Web Session' : 'Remote Bridge',
  });

  addConnectionLog(
    'Security',
    'Device Signed In',
    `${params.deviceName} authenticated into ${row.owner_name}'s central account (Session ${sessionCreds.sessionId}).`
  );

  return {
    ok: true,
    account: {
      accountId: row.account_id,
      username: row.username,
      email: row.email,
      ownerName: row.owner_name,
      createdAt: row.created_at,
    },
    ...sessionCreds,
  };
}

export function issueDeviceSession(params: {
  accountId: string;
  deviceName: string;
  platform: DevicePlatform;
  connectionType: 'Local Wi-Fi' | 'Remote Bridge' | 'Web Session';
}): { deviceId: string; sessionId: string; deviceToken: string } {
  const deviceId = `${params.platform}-${crypto.randomUUID().slice(0, 8)}`;
  const sessionId = `sess-${crypto.randomUUID().slice(0, 8)}`;
  const deviceToken = crypto.randomBytes(32).toString('hex');
  const now = new Date().toISOString();
  const perms = defaultDevicePermissions(params.platform);

  db.prepare(
    'INSERT INTO paired_devices (device_id, account_id, session_id, name, platform, connection_type, token_hash, permissions_json, paired_at, last_seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(
    deviceId,
    params.accountId,
    sessionId,
    params.deviceName,
    params.platform,
    params.connectionType,
    hashToken(deviceToken),
    JSON.stringify(perms),
    now,
    now
  );

  return { deviceId, sessionId, deviceToken };
}

export function verifyDeviceToken(deviceId: string, token: string): PairedDeviceRecord | null {
  if (!deviceId || !token) return null;
  const row = db
    .prepare(
      'SELECT device_id, account_id, session_id, name, platform, connection_type, token_hash, permissions_json, paired_at, last_seen FROM paired_devices WHERE device_id = ?'
    )
    .get(deviceId) as
    | {
        device_id: string;
        account_id: string;
        session_id: string;
        name: string;
        platform: DevicePlatform;
        connection_type: 'Local Wi-Fi' | 'Remote Bridge' | 'Web Session';
        token_hash: string;
        permissions_json: string;
        paired_at: string;
        last_seen: string;
      }
    | undefined;

  if (!row) return null;
  if (!safeEqualHex(row.token_hash, hashToken(token))) return null;

  const now = new Date().toISOString();
  db.prepare('UPDATE paired_devices SET last_seen = ? WHERE device_id = ?').run(now, deviceId);

  let perms: DevicePermissions;
  try {
    perms = { ...defaultDevicePermissions(row.platform), ...JSON.parse(row.permissions_json) };
  } catch {
    perms = defaultDevicePermissions(row.platform);
  }

  return {
    deviceId: row.device_id,
    accountId: row.account_id,
    sessionId: row.session_id,
    name: row.name,
    platform: row.platform,
    connectionType: row.connection_type,
    tokenHash: row.token_hash,
    permissions: perms,
    pairedAt: row.paired_at,
    lastSeen: now,
  };
}

// ---------- Cloud-Synced Settings ----------

export function getSettings(): AaiyraSettings {
  const accountId = getActiveAccountId();
  const row = db
    .prepare('SELECT settings_json FROM cloud_settings WHERE account_id = ?')
    .get(accountId) as { settings_json: string } | undefined;
  if (!row) {
    const def = createDefaultSettings();
    db.prepare('INSERT OR REPLACE INTO cloud_settings (account_id, settings_json) VALUES (?, ?)').run(
      accountId,
      JSON.stringify(def)
    );
    return def;
  }
  try {
    return { ...createDefaultSettings(), ...JSON.parse(row.settings_json) };
  } catch {
    return createDefaultSettings();
  }
}

export function updateSettings(
  partial: Partial<AaiyraSettings>,
  baseSyncVersion?: number
): { settings: AaiyraSettings; conflictResolved: boolean } {
  const accountId = getActiveAccountId();
  const current = getSettings();
  const conflictResolved =
    typeof baseSyncVersion === 'number' && baseSyncVersion < current.syncVersion;

  const next: AaiyraSettings = {
    ...current,
    ...partial,
    syncVersion: (current.syncVersion || 1) + 1,
    updatedAt: new Date().toISOString(),
  };

  db.prepare('INSERT OR REPLACE INTO cloud_settings (account_id, settings_json) VALUES (?, ?)').run(
    accountId,
    JSON.stringify(next)
  );

  if (conflictResolved) {
    addConnectionLog(
      'Cloud Sync',
      'Sync Conflict Resolved',
      `Merged settings update from stale v${baseSyncVersion} -> authoritative v${next.syncVersion}.`
    );
  }

  return { settings: next, conflictResolved };
}

// ---------- Cloud-Synced Conversations (Deduplicated) ----------

export function getConversations(): LiveTranscriptItem[] {
  const accountId = getActiveAccountId();
  const rows = db
    .prepare(
      'SELECT seq, id, speaker, text, device_source, device_id, timestamp FROM conversations WHERE account_id = ? ORDER BY seq ASC'
    )
    .all(accountId) as Array<{
    seq: number;
    id: string;
    speaker: LiveTranscriptItem['speaker'];
    text: string;
    device_source: string | null;
    device_id: string | null;
    timestamp: string;
  }>;

  return rows.map((r) => ({
    id: r.id,
    speaker: r.speaker,
    text: r.text,
    deviceSource: r.device_source || 'Web Dashboard',
    deviceId: r.device_id || undefined,
    syncSeq: r.seq,
    timestamp: r.timestamp,
  }));
}

export function appendConversationTurn(
  speaker: LiveTranscriptItem['speaker'],
  text: string,
  deviceSource = 'Web Dashboard',
  deviceId?: string,
  clientTurnId?: string
): LiveTranscriptItem | null {
  const clean = text.trim();
  if (!clean) return null;
  const accountId = getActiveAccountId();

  // Deduplicate exact clientTurnId if re-sent after network reconnect
  if (clientTurnId) {
    const existing = db
      .prepare('SELECT seq, id, speaker, text, device_source, device_id, timestamp FROM conversations WHERE id = ?')
      .get(clientTurnId) as
      | {
          seq: number;
          id: string;
          speaker: LiveTranscriptItem['speaker'];
          text: string;
          device_source: string | null;
          device_id: string | null;
          timestamp: string;
        }
      | undefined;
    if (existing) {
      return {
        id: existing.id,
        speaker: existing.speaker,
        text: existing.text,
        deviceSource: existing.device_source || deviceSource,
        deviceId: existing.device_id || undefined,
        syncSeq: existing.seq,
        timestamp: existing.timestamp,
      };
    }
  }

  // Coalesce contiguous same-speaker voice fragments within 5s from same source
  const last = db
    .prepare(
      'SELECT seq, id, speaker, text, device_source, device_id, timestamp FROM conversations WHERE account_id = ? ORDER BY seq DESC LIMIT 1'
    )
    .get(accountId) as
    | {
        seq: number;
        id: string;
        speaker: LiveTranscriptItem['speaker'];
        text: string;
        device_source: string | null;
        device_id: string | null;
        timestamp: string;
      }
    | undefined;

  const now = Date.now();
  if (
    !clientTurnId &&
    last &&
    last.speaker === speaker &&
    last.device_source === deviceSource &&
    now - new Date(last.timestamp).getTime() < 5000
  ) {
    const combined = `${last.text} ${clean}`.trim();
    db.prepare('UPDATE conversations SET text = ? WHERE seq = ?').run(combined, last.seq);
    return {
      id: last.id,
      speaker: last.speaker,
      text: combined,
      deviceSource: last.device_source || deviceSource,
      deviceId: last.device_id || undefined,
      syncSeq: last.seq,
      timestamp: last.timestamp,
    };
  }

  const id = clientTurnId || `conv-${crypto.randomUUID().slice(0, 10)}`;
  const ts = new Date(now).toISOString();
  const info = db
    .prepare(
      'INSERT INTO conversations (id, account_id, speaker, text, device_source, device_id, timestamp) VALUES (?, ?, ?, ?, ?, ?, ?)'
    )
    .run(id, accountId, speaker, clean, deviceSource, deviceId || null, ts);

  return {
    id,
    speaker,
    text: clean,
    deviceSource,
    deviceId,
    syncSeq: Number(info.lastInsertRowid),
    timestamp: ts,
  };
}

export function clearConversations(): void {
  const accountId = getActiveAccountId();
  db.prepare('DELETE FROM conversations WHERE account_id = ?').run(accountId);
}

// ---------- Cloud-Synced Memory ----------

export function getMemories(): MemoryEntry[] {
  const accountId = getActiveAccountId();
  const rows = db
    .prepare(
      'SELECT id, category, content, approved, created_at, updated_at FROM memories WHERE account_id = ? ORDER BY updated_at DESC'
    )
    .all(accountId) as Array<{
    id: string;
    category: MemoryEntry['category'];
    content: string;
    approved: number;
    created_at: string;
    updated_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    category: r.category,
    content: r.content,
    approved: r.approved === 1,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export function addMemory(
  category: MemoryEntry['category'],
  content: string,
  approved = true
): MemoryEntry {
  const accountId = getActiveAccountId();
  const now = new Date().toISOString();
  const entry: MemoryEntry = {
    id: `mem-${crypto.randomUUID().slice(0, 8)}`,
    category,
    content: content.trim(),
    approved,
    createdAt: now,
    updatedAt: now,
  };
  db.prepare(
    'INSERT INTO memories (id, account_id, category, content, approved, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(entry.id, accountId, entry.category, entry.content, approved ? 1 : 0, now, now);
  return entry;
}

export function updateMemory(
  id: string,
  updates: Partial<Pick<MemoryEntry, 'category' | 'content' | 'approved'>>
): MemoryEntry | null {
  const accountId = getActiveAccountId();
  const row = db
    .prepare('SELECT id, category, content, approved, created_at, updated_at FROM memories WHERE id = ? AND account_id = ?')
    .get(id, accountId) as
    | {
        id: string;
        category: MemoryEntry['category'];
        content: string;
        approved: number;
        created_at: string;
        updated_at: string;
      }
    | undefined;
  if (!row) return null;

  const next: MemoryEntry = {
    id: row.id,
    category: updates.category ?? row.category,
    content: updates.content !== undefined ? updates.content.trim() : row.content,
    approved: updates.approved !== undefined ? updates.approved : row.approved === 1,
    createdAt: row.created_at,
    updatedAt: new Date().toISOString(),
  };

  db.prepare(
    'UPDATE memories SET category = ?, content = ?, approved = ?, updated_at = ? WHERE id = ? AND account_id = ?'
  ).run(next.category, next.content, next.approved ? 1 : 0, next.updatedAt, id, accountId);

  return next;
}

export function deleteMemory(id: string): boolean {
  const accountId = getActiveAccountId();
  const res = db.prepare('DELETE FROM memories WHERE id = ? AND account_id = ?').run(id, accountId);
  return res.changes > 0;
}

export function clearMemories(): void {
  const accountId = getActiveAccountId();
  db.prepare('DELETE FROM memories WHERE account_id = ?').run(accountId);
}

// ---------- Cloud-Synced Tasks & Reminders ----------

export function getTasks(): ScheduledTaskEntry[] {
  const accountId = getActiveAccountId();
  const rows = db
    .prepare(
      'SELECT id, title, notes, due_at, recurrence, enabled, status, last_triggered_at, created_at, updated_at FROM tasks WHERE account_id = ? ORDER BY due_at ASC'
    )
    .all(accountId) as Array<{
    id: string;
    title: string;
    notes: string;
    due_at: string;
    recurrence: ScheduledTaskEntry['recurrence'];
    enabled: number;
    status: ScheduledTaskEntry['status'];
    last_triggered_at: string | null;
    created_at: string;
    updated_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    notes: r.notes,
    dueAt: r.due_at,
    recurrence: r.recurrence,
    enabled: r.enabled === 1,
    status: r.status,
    lastTriggeredAt: r.last_triggered_at,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }));
}

export function addTask(input: {
  title: string;
  notes?: string;
  dueAt: string;
  recurrence?: ScheduledTaskEntry['recurrence'];
}): ScheduledTaskEntry {
  const accountId = getActiveAccountId();
  const now = new Date().toISOString();
  const entry: ScheduledTaskEntry = {
    id: `tsk-${crypto.randomUUID().slice(0, 8)}`,
    title: input.title.trim(),
    notes: (input.notes || '').trim(),
    dueAt: input.dueAt,
    recurrence: input.recurrence || 'once',
    enabled: true,
    status: 'scheduled',
    lastTriggeredAt: null,
    createdAt: now,
    updatedAt: now,
  };
  db.prepare(
    'INSERT INTO tasks (id, account_id, title, notes, due_at, recurrence, enabled, status, last_triggered_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, NULL, ?, ?)'
  ).run(entry.id, accountId, entry.title, entry.notes, entry.dueAt, entry.recurrence, entry.status, now, now);
  return entry;
}

export function updateTask(
  id: string,
  updates: Partial<Pick<ScheduledTaskEntry, 'title' | 'notes' | 'dueAt' | 'recurrence' | 'enabled' | 'status' | 'lastTriggeredAt'>>
): ScheduledTaskEntry | null {
  const accountId = getActiveAccountId();
  const existing = getTasks().find((t) => t.id === id);
  if (!existing) return null;
  const next: ScheduledTaskEntry = {
    ...existing,
    ...updates,
    updatedAt: new Date().toISOString(),
  };
  db.prepare(
    'UPDATE tasks SET title = ?, notes = ?, due_at = ?, recurrence = ?, enabled = ?, status = ?, last_triggered_at = ?, updated_at = ? WHERE id = ? AND account_id = ?'
  ).run(
    next.title,
    next.notes,
    next.dueAt,
    next.recurrence,
    next.enabled ? 1 : 0,
    next.status,
    next.lastTriggeredAt || null,
    next.updatedAt,
    id,
    accountId
  );
  return next;
}

export function deleteTask(id: string): boolean {
  const accountId = getActiveAccountId();
  return db.prepare('DELETE FROM tasks WHERE id = ? AND account_id = ?').run(id, accountId).changes > 0;
}

// ---------- Contacts & Price Alerts ----------

export function getContacts(): ContactEntry[] {
  const accountId = getActiveAccountId();
  return db
    .prepare('SELECT id, name, phone, whatsapp, email, tag FROM contacts WHERE account_id = ?')
    .all(accountId) as unknown as ContactEntry[];
}

export function upsertContact(input: Omit<ContactEntry, 'id'> & { id?: string }): ContactEntry {
  const accountId = getActiveAccountId();
  const id = input.id || `cnt-${crypto.randomUUID().slice(0, 8)}`;
  const entry: ContactEntry = {
    id,
    name: input.name.trim(),
    phone: input.phone.trim(),
    whatsapp: input.whatsapp?.trim() || input.phone.trim(),
    email: input.email?.trim() || '',
    tag: input.tag?.trim() || 'Personal',
  };
  db.prepare(
    'INSERT OR REPLACE INTO contacts (id, account_id, name, phone, whatsapp, email, tag) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(entry.id, accountId, entry.name, entry.phone, entry.whatsapp || '', entry.email || '', entry.tag || 'Personal');
  return entry;
}

export function syncPhoneContacts(contacts: Array<Omit<ContactEntry, 'id'>>): ContactEntry[] {
  const existing = getContacts();
  const seen = new Set(existing.map((c) => c.phone.replace(/\s+/g, '')));
  for (const raw of contacts) {
    const cleanPhone = raw.phone?.replace(/\s+/g, '') || '';
    if (!raw.name || !cleanPhone || seen.has(cleanPhone)) continue;
    seen.add(cleanPhone);
    upsertContact({
      name: raw.name,
      phone: raw.phone,
      whatsapp: raw.whatsapp,
      email: raw.email,
      tag: raw.tag || 'Synced from Phone',
    });
  }
  return getContacts();
}

export function deleteContact(id: string): boolean {
  const accountId = getActiveAccountId();
  return db.prepare('DELETE FROM contacts WHERE id = ? AND account_id = ?').run(id, accountId).changes > 0;
}

export function getAlerts(): PriceAlertEntry[] {
  const accountId = getActiveAccountId();
  const rows = db
    .prepare(
      'SELECT id, symbol, target_price, direction, currency, active, created_at FROM alerts WHERE account_id = ? ORDER BY created_at DESC'
    )
    .all(accountId) as Array<{
    id: string;
    symbol: string;
    target_price: number;
    direction: 'above' | 'below';
    currency: 'USD' | 'INR';
    active: number;
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    symbol: r.symbol,
    targetPrice: r.target_price,
    direction: r.direction,
    currency: r.currency,
    active: r.active === 1,
    createdAt: r.created_at,
  }));
}

export function addAlert(input: Omit<PriceAlertEntry, 'id' | 'createdAt' | 'active'>): PriceAlertEntry {
  const accountId = getActiveAccountId();
  const entry: PriceAlertEntry = {
    id: `alt-${crypto.randomUUID().slice(0, 8)}`,
    symbol: input.symbol.toUpperCase(),
    targetPrice: input.targetPrice,
    direction: input.direction,
    currency: input.currency,
    active: true,
    createdAt: new Date().toISOString(),
  };
  db.prepare(
    'INSERT INTO alerts (id, account_id, symbol, target_price, direction, currency, active, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?)'
  ).run(entry.id, accountId, entry.symbol, entry.targetPrice, entry.direction, entry.currency, entry.createdAt);
  return entry;
}

export function deleteAlert(id: string): boolean {
  const accountId = getActiveAccountId();
  return db.prepare('DELETE FROM alerts WHERE id = ? AND account_id = ?').run(id, accountId).changes > 0;
}

// ---------- Pairing History & Quick Connect QR Sessions ----------

function addPairingHistory(entry: Omit<PairingHistoryEntry, 'id' | 'timestamp'>) {
  const accountId = getActiveAccountId();
  const id = `ph-${crypto.randomUUID().slice(0, 8)}`;
  const ts = new Date().toISOString();
  db.prepare(
    'INSERT INTO pairing_history (id, account_id, timestamp, device_name, platform, connection_type, status, detail) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  ).run(id, accountId, ts, entry.deviceName, entry.platform, entry.connectionType, entry.status, entry.detail);
}

export function getPairingHistory(): PairingHistoryEntry[] {
  const accountId = getActiveAccountId();
  const rows = db
    .prepare(
      'SELECT id, timestamp, device_name, platform, connection_type, status, detail FROM pairing_history WHERE account_id = ? ORDER BY timestamp DESC LIMIT 80'
    )
    .all(accountId) as Array<{
    id: string;
    timestamp: string;
    device_name: string;
    platform: DevicePlatform;
    connection_type: string;
    status: PairingHistoryEntry['status'];
    detail: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    timestamp: r.timestamp,
    deviceName: r.device_name,
    platform: r.platform,
    connectionType: r.connection_type,
    status: r.status,
    detail: r.detail,
  }));
}

function cleanupExpiredQrSessions() {
  const now = Date.now();
  for (const [id, sess] of qrSessions.entries()) {
    if (sess.expiresAt < now && sess.status === 'waiting') {
      sess.status = 'expired';
    }
    if (sess.expiresAt + 10 * 60_000 < now) {
      qrSessions.delete(id);
    }
  }
}

export function createQuickConnectSession(initiatorPlatform: DevicePlatform = 'web'): {
  pairingSessionId: string;
  code: string;
  oneTimeToken: string;
  nonce: string;
  expiresAt: number;
} {
  cleanupExpiredQrSessions();
  const pairingSessionId = crypto.randomUUID();
  const code = String(crypto.randomInt(100000, 999999));
  const oneTimeToken = crypto.randomBytes(32).toString('hex');
  const nonce = crypto.randomBytes(16).toString('hex');
  const expiresAt = Date.now() + 3 * 60 * 1000;

  qrSessions.set(pairingSessionId, {
    pairingSessionId,
    accountId: getActiveAccountId(),
    code,
    oneTimeTokenHash: hashToken(oneTimeToken),
    nonce,
    initiatorPlatform,
    status: 'waiting',
    tokenConsumed: false,
    expiresAt,
    createdAt: new Date().toISOString(),
  });

  return { pairingSessionId, code, oneTimeToken, nonce, expiresAt };
}

export function claimQuickConnectQr(params: {
  pairingSessionId: string;
  oneTimeToken: string;
  nonce: string;
  deviceName: string;
  platform: DevicePlatform;
  networkType?: string;
}):
  | {
      ok: true;
      status: 'awaiting_approval' | 'approved';
      pairingSessionId: string;
      statusCheckToken: string;
      deviceId?: string;
      sessionId?: string;
      deviceToken?: string;
      accountId?: string;
    }
  | { ok: false; error: string } {
  cleanupExpiredQrSessions();
  const sess = qrSessions.get(params.pairingSessionId);
  if (!sess) {
    return { ok: false, error: 'Pairing session not found or expired.' };
  }
  if (sess.expiresAt < Date.now() || sess.status === 'expired') {
    sess.status = 'expired';
    return { ok: false, error: 'QR code expired. Generate a fresh QR code.' };
  }
  if (sess.tokenConsumed) {
    addConnectionLog('Security', 'Replay Blocked', `Blocked duplicate QR scan for session ${sess.pairingSessionId}.`);
    return { ok: false, error: 'QR pairing token already consumed. Generate a new QR code.' };
  }
  if (!safeEqualHex(sess.oneTimeTokenHash, hashToken(params.oneTimeToken)) || sess.nonce !== params.nonce) {
    addConnectionLog('Security', 'Invalid QR Token', 'Rejected forged or mismatched QR pairing attempt.');
    return { ok: false, error: 'Invalid QR pairing signature.' };
  }

  sess.tokenConsumed = true;
  const statusCheckToken = crypto.randomBytes(24).toString('hex');
  sess.statusCheckTokenHash = hashToken(statusCheckToken);
  const netLabel = params.networkType || (params.platform === 'web' ? 'Web Session' : 'Remote Bridge');
  sess.requestedDevice = {
    deviceName: params.deviceName,
    platform: params.platform,
    networkType: netLabel,
    requestedAt: new Date().toISOString(),
  };

  const settings = getSettings();
  if (!settings.requireNewDeviceApproval) {
    const issued = finalizePairingDevice(sess);
    return {
      ok: true,
      status: 'approved',
      pairingSessionId: sess.pairingSessionId,
      statusCheckToken,
      ...issued,
    };
  }

  sess.status = 'awaiting_approval';
  addConnectionLog(
    'Security',
    'Approval Requested',
    `${params.deviceName} scanned Quick Connect QR (${netLabel}). Waiting for main-device approval.`
  );
  return {
    ok: true,
    status: 'awaiting_approval',
    pairingSessionId: sess.pairingSessionId,
    statusCheckToken,
  };
}

function finalizePairingDevice(sess: QrPairingSession): {
  deviceId: string;
  sessionId: string;
  deviceToken: string;
  deviceName: string;
  accountId: string;
} {
  const reqDev = sess.requestedDevice!;
  const connType: 'Local Wi-Fi' | 'Remote Bridge' | 'Web Session' =
    reqDev.platform === 'web'
      ? 'Web Session'
      : reqDev.networkType.toLowerCase().includes('wi-fi') || reqDev.networkType.toLowerCase().includes('lan')
      ? 'Local Wi-Fi'
      : 'Remote Bridge';

  const creds = issueDeviceSession({
    accountId: sess.accountId,
    deviceName: reqDev.deviceName,
    platform: reqDev.platform,
    connectionType: connType,
  });

  sess.status = 'approved';
  sess.issuedCredentials = {
    deviceId: creds.deviceId,
    sessionId: creds.sessionId,
    deviceToken: creds.deviceToken,
    deviceName: reqDev.deviceName,
    accountId: sess.accountId,
  };

  addPairingHistory({
    deviceName: reqDev.deviceName,
    platform: reqDev.platform,
    connectionType: connType,
    status: 'Approved',
    detail: `Independent session ${creds.sessionId} paired via QR`,
  });

  addConnectionLog(
    reqDev.platform === 'windows' ? 'Windows PC' : reqDev.platform === 'android' ? 'Android Phone' : 'Cloud Sync',
    'Quick Connect Approved',
    `${reqDev.deviceName} paired with unique ID ${creds.deviceId} (${connType}).`
  );

  return sess.issuedCredentials;
}

export function resolvePendingQrApproval(
  pairingSessionId: string,
  approved: boolean
): { ok: boolean; status: string; deviceName?: string; platform?: DevicePlatform } {
  const sess = qrSessions.get(pairingSessionId);
  if (!sess || sess.status !== 'awaiting_approval' || !sess.requestedDevice) {
    return { ok: false, status: 'not_found' };
  }
  if (!approved) {
    sess.status = 'rejected';
    addPairingHistory({
      deviceName: sess.requestedDevice.deviceName,
      platform: sess.requestedDevice.platform,
      connectionType: sess.requestedDevice.networkType,
      status: 'Rejected',
      detail: 'Rejected during main-device verification',
    });
    addConnectionLog(
      'Security',
      'Pairing Rejected',
      `Declined pairing request from ${sess.requestedDevice.deviceName}.`
    );
    return {
      ok: true,
      status: 'rejected',
      deviceName: sess.requestedDevice.deviceName,
      platform: sess.requestedDevice.platform,
    };
  }

  const issued = finalizePairingDevice(sess);
  return {
    ok: true,
    status: 'approved',
    deviceName: issued.deviceName,
    platform: sess.requestedDevice.platform,
  };
}

export function checkQuickConnectStatus(
  pairingSessionId: string,
  statusCheckToken: string
): {
  status: string;
  deviceId?: string;
  sessionId?: string;
  deviceToken?: string;
  deviceName?: string;
  accountId?: string;
} {
  const sess = qrSessions.get(pairingSessionId);
  if (!sess || !sess.statusCheckTokenHash) return { status: 'not_found' };
  if (!safeEqualHex(sess.statusCheckTokenHash, hashToken(statusCheckToken))) {
    return { status: 'unauthorized' };
  }
  if (sess.status === 'approved' && sess.issuedCredentials) {
    const creds = sess.issuedCredentials;
    sess.issuedCredentials = undefined;
    return {
      status: 'approved',
      deviceId: creds.deviceId,
      sessionId: creds.sessionId,
      deviceToken: creds.deviceToken,
      deviceName: creds.deviceName,
      accountId: creds.accountId,
    };
  }
  return { status: sess.status };
}

export function getPendingQrApprovals(): PendingPairingApproval[] {
  cleanupExpiredQrSessions();
  const list: PendingPairingApproval[] = [];
  for (const sess of qrSessions.values()) {
    if (sess.status === 'awaiting_approval' && sess.requestedDevice) {
      list.push({
        pairingSessionId: sess.pairingSessionId,
        deviceName: sess.requestedDevice.deviceName,
        platform: sess.requestedDevice.platform,
        networkType: sess.requestedDevice.networkType,
        requestedAt: sess.requestedDevice.requestedAt,
        expiresAt: sess.expiresAt,
      });
    }
  }
  return list;
}

export function claimPairingCode(
  code: string,
  deviceName: string,
  platform: DevicePlatform,
  networkType = 'Remote Bridge'
): { deviceId: string; sessionId: string; deviceToken: string } | null {
  cleanupExpiredQrSessions();
  const cleanCode = code.trim();
  let matched: QrPairingSession | undefined;
  for (const sess of qrSessions.values()) {
    if (sess.code === cleanCode && sess.status === 'waiting' && !sess.tokenConsumed) {
      matched = sess;
      break;
    }
  }
  if (!matched || matched.expiresAt < Date.now()) {
    return null;
  }

  matched.tokenConsumed = true;
  matched.requestedDevice = {
    deviceName,
    platform,
    networkType,
    requestedAt: new Date().toISOString(),
  };
  const issued = finalizePairingDevice(matched);
  return { deviceId: issued.deviceId, sessionId: issued.sessionId, deviceToken: issued.deviceToken };
}

// ---------- Device Management & Per-Device Permissions ----------

export function getPairedDevices(): Array<Omit<PairedDeviceRecord, 'tokenHash'>> {
  const accountId = getActiveAccountId();
  const rows = db
    .prepare(
      'SELECT device_id, account_id, session_id, name, platform, connection_type, permissions_json, paired_at, last_seen FROM paired_devices WHERE account_id = ? ORDER BY paired_at DESC'
    )
    .all(accountId) as Array<{
    device_id: string;
    account_id: string;
    session_id: string;
    name: string;
    platform: DevicePlatform;
    connection_type: 'Local Wi-Fi' | 'Remote Bridge' | 'Web Session';
    permissions_json: string;
    paired_at: string;
    last_seen: string;
  }>;

  return rows.map((r) => {
    let perms: DevicePermissions;
    try {
      perms = { ...defaultDevicePermissions(r.platform), ...JSON.parse(r.permissions_json) };
    } catch {
      perms = defaultDevicePermissions(r.platform);
    }
    return {
      deviceId: r.device_id,
      accountId: r.account_id,
      sessionId: r.session_id,
      name: r.name,
      platform: r.platform,
      connectionType: r.connection_type,
      permissions: perms,
      pairedAt: r.paired_at,
      lastSeen: r.last_seen,
    };
  });
}

export function renamePairedDevice(deviceId: string, newName: string): boolean {
  const clean = newName.trim();
  if (!clean) return false;
  const accountId = getActiveAccountId();
  const res = db
    .prepare('UPDATE paired_devices SET name = ? WHERE device_id = ? AND account_id = ?')
    .run(clean, deviceId, accountId);
  if (res.changes > 0) {
    addConnectionLog('Cloud Sync', 'Device Renamed', `Renamed device ${deviceId} to "${clean}".`);
    return true;
  }
  return false;
}

export function updateDevicePermissions(
  deviceId: string,
  patch: Partial<DevicePermissions>
): DevicePermissions | null {
  const accountId = getActiveAccountId();
  const dev = getPairedDevices().find((d) => d.deviceId === deviceId && d.accountId === accountId);
  if (!dev) return null;
  const next = { ...dev.permissions, ...patch };
  db.prepare('UPDATE paired_devices SET permissions_json = ? WHERE device_id = ? AND account_id = ?').run(
    JSON.stringify(next),
    deviceId,
    accountId
  );
  addConnectionLog('Security', 'Device Permissions Updated', `Updated local permission policy for ${dev.name}.`);
  return next;
}

export function revokePairedDevice(deviceId: string): boolean {
  const accountId = getActiveAccountId();
  const existing = getPairedDevices().find((d) => d.deviceId === deviceId && d.accountId === accountId);
  const res = db
    .prepare('DELETE FROM paired_devices WHERE device_id = ? AND account_id = ?')
    .run(deviceId, accountId);
  if (res.changes > 0) {
    if (existing) {
      addPairingHistory({
        deviceName: existing.name,
        platform: existing.platform,
        connectionType: existing.connectionType,
        status: 'Revoked',
        detail: `Session ${existing.sessionId} revoked for ${existing.name}`,
      });
    }
    addConnectionLog('Security', 'Device Revoked', `Access revoked for device ${deviceId}.`);
    return true;
  }
  return false;
}

export function revokeAllDevices(accountId = getActiveAccountId()): number {
  const res = db.prepare('DELETE FROM paired_devices WHERE account_id = ?').run(accountId);
  addConnectionLog(
    'Security',
    'Account-Wide Logout',
    `Revoked all ${res.changes} active device session(s) across the account.`
  );
  return Number(res.changes);
}

// ---------- Connection & Security Logs ----------

export function getConnectionLogs(): ConnectionLogEntry[] {
  const accountId = getActiveAccountId();
  return db
    .prepare(
      'SELECT id, timestamp, source, event, detail FROM connection_logs WHERE account_id = ? ORDER BY timestamp DESC LIMIT 200'
    )
    .all(accountId) as unknown as ConnectionLogEntry[];
}

export function clearConnectionLogs(): void {
  const accountId = getActiveAccountId();
  db.prepare('DELETE FROM connection_logs WHERE account_id = ?').run(accountId);
}

export function addConnectionLog(
  source: ConnectionLogEntry['source'],
  event: string,
  detail: string
): ConnectionLogEntry {
  const accountId = getActiveAccountId();
  const entry: ConnectionLogEntry = {
    id: `log-${crypto.randomUUID().slice(0, 8)}`,
    timestamp: new Date().toISOString(),
    source,
    event,
    detail,
  };
  db.prepare(
    'INSERT INTO connection_logs (id, account_id, timestamp, source, event, detail) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(entry.id, accountId, entry.timestamp, entry.source, entry.event, entry.detail);
  return entry;
}
