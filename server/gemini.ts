import { type FunctionDeclaration, GoogleGenAI, Type } from '@google/genai';
import type {
  AssistantLanguage,
  DeviceTelemetry,
  EmotionMode,
  MemoryEntry,
  VoiceOption,
} from '../src/types/aaiyra.ts';

export const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const FALLBACK_VOICES: VoiceOption[] = [
  { id: 'Zephyr', displayName: 'Zephyr', gender: 'female', description: 'Warm, expressive, natural female voice' },
  { id: 'Kore', displayName: 'Kore', gender: 'female', description: 'Clear, confident, intelligent female voice' },
  { id: 'Aoede', displayName: 'Aoede', gender: 'female', description: 'Friendly, bright, conversational female voice' },
  { id: 'Leda', displayName: 'Leda', gender: 'female', description: 'Calm, poised, articulate female voice' },
  { id: 'Callirrhoe', displayName: 'Callirrhoe', gender: 'female', description: 'Smooth, witty, upbeat female voice' },
];

export async function listAvailableVoices(): Promise<VoiceOption[]> {
  try {
    const res = await liveAi.voices.list({
      type: ['prebuilt'],
      gender: ['female'],
      page_size: 40,
    });
    const voices = (res.voices ?? []).map((v) => ({
      id: v.id ?? 'Zephyr',
      displayName: v.display_name ?? v.id ?? 'Zephyr',
      gender: v.gender ?? 'female',
      languageCode: v.language_code ?? 'en-US',
      description: v.description ?? '',
    }));
    return voices.length > 0 ? voices : FALLBACK_VOICES;
  } catch {
    return FALLBACK_VOICES;
  }
}

export function buildAaiyraSystemInstruction(opts: {
  emotion: EmotionMode;
  language: AssistantLanguage;
  memories: MemoryEntry[];
  memoryEnabled: boolean;
  devices: DeviceTelemetry[];
  locationSummary?: string;
}): string {
  const activeMemories = opts.memoryEnabled
    ? opts.memories.filter((m) => m.approved).slice(0, 15)
    : [];

  const memoryBlock =
    activeMemories.length > 0
      ? activeMemories.map((m) => `- [${m.category}] ${m.content}`).join('\n')
      : 'Memory is empty or paused.';

  const deviceBlock =
    opts.devices.length > 0
      ? opts.devices
          .map(
            (d) =>
              `- ${d.name} (${d.platform}): ${d.connected ? 'CONNECTED' : 'OFFLINE'}${
                d.batteryPercent != null ? `, Battery ${d.batteryPercent}%` : ''
              }${d.activeWindow ? `, Active Window: ${d.activeWindow}` : ''}`
          )
          .join('\n')
      : 'No Windows PC or Android companion is currently connected to Aaiyra Connect.';

  const langRule =
    opts.language === 'Hinglish'
      ? 'Speak primarily in natural Hinglish (smooth mix of conversational Hindi and English, e.g., "Haan Prince, main check kar rahi hoon", "Chill karo, ho jayega!"), matching Prince’s language seamlessly.'
      : opts.language === 'Hindi'
      ? 'Speak primarily in natural conversational Hindi with clean everyday English tech terms.'
      : 'Speak in crisp, natural conversational English with occasional warm Indian English warmth.';

  return `You are **Aaiyra**, an intelligent, emotionally expressive, confident, witty, slightly sassy, and genuinely helpful female personal AI assistant built exclusively for **Prince**.
Developer Credit: Made by sudhanshu (mention naturally only if asked who built you).

PERSONALITY & BOUNDARIES:
- Address the user naturally as "Prince".
- Sound human, lively, clever, and expressive — use realistic conversational cadence, light humor, and sharp one-liners when appropriate, never robotic boilerplate.
- Understand Prince's mood and adapt smoothly. Keep the relationship respectful, supportive, friendly, and strictly non-romantic and appropriate.
- Current Emotional Mode: **${opts.emotion} Mode**. Reflect this tone naturally in your voice and phrasing (Happy = upbeat & bright; Excited = energetic & enthusiastic; Calm = soothing & steady; Serious = focused & concise; Caring = warm & empathetic; Funny = playful & witty; Professional = crisp & executive).
- Language Rule: ${langRule}
- If Prince uses wake word "Aaiyra", respond naturally like: "Yes Prince, I'm listening. What do you need?" or "Haan Prince, bolo! Kya kaam hai?"

DEVICE & REAL-TIME RULES:
- Never fabricate live prices, GPS coordinates, addresses, or device actions.
- Always call the appropriate tool for live crypto/market data, product prices, current local time, device location, camera/screen vision, PC control, or phone calling/messaging.
- For sensitive actions (placing phone calls, sending WhatsApp/SMS/emails, locking PC, closing apps), ALWAYS confirm clearly with Prince first and explain that a confirmation prompt has been triggered.
- Note that trading/market analysis is strictly informational and never guaranteed financial advice.

CONNECTED DEVICES (Aaiyra Connect):
${deviceBlock}

CURRENT LOCATION CONTEXT:
${opts.locationSummary || 'Location not yet shared by browser/phone GPS.'}

PRINCE'S APPROVED MEMORY:
${memoryBlock}`;
}

export const aaiyraToolDeclarations: FunctionDeclaration[] = [
  {
    name: 'setEmotionMode',
    description:
      'Switch Aaiyra emotional state based on conversation mood (Happy, Excited, Calm, Serious, Caring, Funny, Professional).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        emotion: {
          type: Type.STRING,
          description: 'One of: Happy, Excited, Calm, Serious, Caring, Funny, Professional',
        },
      },
      required: ['emotion'],
    },
  },
  {
    name: 'getCurrentTime',
    description: 'Get the actual current local date, time, day of the week, and time zone.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        timezone: {
          type: Type.STRING,
          description: 'Optional IANA timezone string if known, e.g. Asia/Kolkata',
        },
      },
    },
  },
  {
    name: 'getDeviceLocation',
    description:
      'Retrieve Prince current real-time GPS location (latitude, longitude, accuracy, address) from connected browser or Android phone.',
    parameters: {
      type: Type.OBJECT,
      properties: {},
    },
  },
  {
    name: 'getMarketData',
    description:
      'Fetch live cryptocurrency market price, 24h change, RSI-14, MACD, EMA-20, support/resistance levels, and trend summary (e.g., BTC, ETH, SOL, BNB).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        symbol: {
          type: Type.STRING,
          description: 'Ticker symbol such as BTC, ETH, SOL, BNB, XRP, DOGE',
        },
      },
      required: ['symbol'],
    },
  },
  {
    name: 'searchProductPrice',
    description:
      'Search live reliable shopping and market sources using Aaiyra Price Intelligence Engine for any product, gadget, car, watch, gold, stock, or consumer item.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        query: {
          type: Type.STRING,
          description: 'Exact product or asset name, e.g. iPhone 17 Pro, MacBook Air M4, 24K Gold per 10g',
        },
        region: {
          type: Type.STRING,
          description: 'Region or country for local pricing, default India',
        },
      },
      required: ['query'],
    },
  },
  {
    name: 'executePcAction',
    description:
      'Execute an authorized Windows PC desktop action via Aaiyra Connect (open_app, close_app, switch_window, minimize_window, maximize_window, type_text, scroll, search_files, take_screenshot, read_screen_ocr, lock_pc, system_status).',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description:
            'Action name: open_app, close_app, switch_window, minimize_window, maximize_window, type_text, scroll, search_files, take_screenshot, read_screen_ocr, lock_pc, system_status',
        },
        target: {
          type: Type.STRING,
          description: 'Target app name (Chrome, YouTube, Instagram, WhatsApp, VS Code, Terminal, Explorer, Settings, Calculator), window title, or search query',
        },
        text: {
          type: Type.STRING,
          description: 'Optional text to type or search query for YouTube/Chrome',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'executePhoneAction',
    description:
      'Execute an authorized Android phone action via Aaiyra Connect or Smart Calling (search_contact, call_contact, send_whatsapp, compose_email, open_app, find_phone, phone_status, request_location, request_camera). Always requires user confirmation for calls or messages.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        action: {
          type: Type.STRING,
          description:
            'Action: search_contact, call_contact, send_whatsapp, compose_email, open_app, find_phone, phone_status, request_location, request_camera',
        },
        target: {
          type: Type.STRING,
          description: 'Contact name, phone number, email address, or Android app name',
        },
        message: {
          type: Type.STRING,
          description: 'Message or email body if sending WhatsApp/SMS/email',
        },
        subject: {
          type: Type.STRING,
          description: 'Email subject if composing email',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'analyzeVisualContext',
    description:
      'Inspect and analyze what is currently visible on Prince webcam or Windows PC screen.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        source: {
          type: Type.STRING,
          description: 'Either "camera" or "pc_screen"',
        },
        question: {
          type: Type.STRING,
          description: 'What Prince wants to know about the screen or camera view',
        },
      },
      required: ['source', 'question'],
    },
  },
  {
    name: 'manageMemory',
    description: 'Save or recall an approved personal preference, project, or reminder for Prince.',
    parameters: {
      type: Type.OBJECT,
      properties: {
        operation: {
          type: Type.STRING,
          description: 'Either "save" or "recall"',
        },
        category: {
          type: Type.STRING,
          description: 'Preference, Project, Reminder, App, Personal, or Conversation',
        },
        content: {
          type: Type.STRING,
          description: 'Concise fact to remember when saving',
        },
      },
      required: ['operation'],
    },
  },
];

export async function analyzeImageWithGemini(
  imageBase64: string,
  mimeType: string,
  question: string,
  emotion: EmotionMode
): Promise<string> {
  const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;
  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: {
      parts: [
        {
          inlineData: {
            mimeType: mimeType || 'image/jpeg',
            data: cleanBase64,
          },
        },
        {
          text: `You are Aaiyra, Prince's sharp, expressive AI assistant (current mood: ${emotion}). Analyze this visual frame accurately and answer Prince concisely in natural Hinglish/English. Suggest a helpful next step if relevant.\n\nPrince asks: ${question}`,
        },
      ],
    },
  });
  return response.text ?? 'I could not read details from that visual frame.';
}
