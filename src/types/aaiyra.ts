export type EmotionMode =
  | 'Happy'
  | 'Excited'
  | 'Calm'
  | 'Serious'
  | 'Caring'
  | 'Funny'
  | 'Professional';

export type AssistantLanguage = 'Hinglish' | 'English' | 'Hindi';

export type OrbState = 'idle' | 'listening' | 'thinking' | 'speaking';

export type AccentTheme = 'cyan' | 'violet' | 'emerald' | 'amber';

export type GeminiChatModel = 'gemini-4-hydrogen' | 'gemini-3.5-flash-lite';

export interface AaiyraAccountPublic {
  accountId: string;
  username: string;
  email: string;
  ownerName: string;
  createdAt: string;
}

export interface MemoryEntry {
  id: string;
  category: 'Preference' | 'Project' | 'Reminder' | 'App' | 'Personal' | 'Conversation';
  content: string;
  approved: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AaiyraSettings {
  assistantName: string;
  personalityTone: string;
  aiModel: GeminiChatModel;
  voiceName: string;
  language: AssistantLanguage;
  emotion: EmotionMode;
  speechSpeed: number;
  speechVolume: number;
  wakeWordEnabled: boolean;
  proactiveMode: boolean;
  memoryEnabled: boolean;
  confirmSensitiveActions: boolean;
  requireNewDeviceApproval: boolean;
  autoRestoreSession: boolean;
  quickShortcut: string;
  marketCurrency: 'USD' | 'INR';
  accentColor: AccentTheme;
  syncVersion: number;
  updatedAt: string;
}

export interface DevicePermissions {
  allowRemoteAppLaunch: boolean;
  allowScreenShare: boolean;
  allowFileTools: boolean;
  allowNotifications: boolean;
  requireLocalConfirm: boolean;
}

export interface ScheduledTaskEntry {
  id: string;
  title: string;
  notes: string;
  dueAt: string;
  recurrence: 'once' | 'daily' | 'weekly';
  enabled: boolean;
  status: 'scheduled' | 'completed' | 'missed';
  lastTriggeredAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ContactEntry {
  id: string;
  name: string;
  phone: string;
  whatsapp?: string;
  email?: string;
  tag?: string;
}

export interface PriceAlertEntry {
  id: string;
  symbol: string;
  targetPrice: number;
  direction: 'above' | 'below';
  currency: 'USD' | 'INR';
  active: boolean;
  createdAt: string;
}

export type DeviceConnectionState = 'connected' | 'reconnecting' | 'disconnected';

export type DevicePlatform = 'windows' | 'android' | 'web';

export interface DeviceTelemetry {
  deviceId: string;
  sessionId?: string;
  name: string;
  platform: DevicePlatform;
  connected: boolean;
  connectionState: DeviceConnectionState;
  connectionType: 'Local Wi-Fi' | 'Remote Bridge' | 'Web Session';
  permissions: DevicePermissions;
  batteryPercent?: number | null;
  isCharging?: boolean | null;
  cpuPercent?: number | null;
  ramPercent?: number | null;
  activeWindow?: string | null;
  localTime?: string | null;
  networkType?: string | null;
  location?: {
    latitude: number;
    longitude: number;
    accuracy?: number;
    address?: string;
    updatedAt: string;
  } | null;
  pairedAt?: string;
  lastSeen: string;
  lastSyncAt: string;
}

export interface PairingHistoryEntry {
  id: string;
  timestamp: string;
  deviceName: string;
  platform: DevicePlatform;
  connectionType: string;
  status: 'Approved' | 'Rejected' | 'Revoked' | 'Expired';
  detail: string;
}

export interface PendingPairingApproval {
  pairingSessionId: string;
  deviceName: string;
  platform: DevicePlatform;
  networkType: string;
  requestedAt: string;
  expiresAt: number;
}

export interface ConnectionLogEntry {
  id: string;
  timestamp: string;
  source: 'Server' | 'Windows PC' | 'Android Phone' | 'Voice Core' | 'Security' | 'Cloud Sync' | 'Scheduler';
  event: string;
  detail: string;
}

export interface PendingConfirmation {
  id: string;
  source: 'voice' | 'dashboard' | 'pc' | 'phone';
  targetDevice: 'windows' | 'android';
  action: string;
  description: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface MarketCoin {
  id: string;
  symbol: string;
  name: string;
  priceUsd: number;
  priceInr: number;
  change24h: number;
  high24h: number;
  low24h: number;
  volume24h: number;
  marketCap: number;
  sparkline: number[];
  rsi14: number | null;
  macd: {
    macdLine: number;
    signalLine: number;
    histogram: number;
  } | null;
  ema20: number | null;
  support: number | null;
  resistance: number | null;
  trend: 'Bullish' | 'Bearish' | 'Consolidating';
  isLive: boolean;
  source: string;
  lastUpdated: string;
}

export interface PriceIntelSource {
  title: string;
  uri: string;
}

export interface PriceIntelResult {
  query: string;
  summary: string;
  estimatedOrLiveStatus: string;
  sources: PriceIntelSource[];
  verifiedAt: string;
}

export interface ResearchReportResult {
  topic: string;
  language: string;
  summary: string;
  verifiedFacts: string[];
  uncertainOrDeveloping: string[];
  sources: PriceIntelSource[];
  generatedAt: string;
}

export interface VoiceOption {
  id: string;
  displayName: string;
  gender?: string;
  languageCode?: string;
  description?: string;
}

export interface LiveTranscriptItem {
  id: string;
  speaker: 'Prince' | 'Aaiyra' | 'System';
  text: string;
  timestamp: string;
  deviceSource?: string;
  deviceId?: string;
  syncSeq?: number;
  emotion?: EmotionMode;
}
