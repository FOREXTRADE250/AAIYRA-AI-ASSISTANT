import { Mic, MicOff, Send, Sparkles, Volume2 } from 'lucide-react';
import { useState } from 'react';
import type {
  AssistantLanguage,
  EmotionMode,
  LiveTranscriptItem,
  OrbState,
} from '../../types/aaiyra';
import { AaiyraOrb } from '../AaiyraOrb';

interface VoiceCoreViewProps {
  orbState: OrbState;
  connected: boolean;
  micLevel: number;
  outputLevel: number;
  statusText: string;
  error: string | null;
  emotion: EmotionMode;
  language: AssistantLanguage;
  voiceName: string;
  wakeWordEnabled: boolean;
  proactiveMode: boolean;
  transcripts: LiveTranscriptItem[];
  onStartVoice: (proactivePrompt?: string) => void;
  onStopVoice: () => void;
  onSendCommand: (text: string) => void;
  onChangeEmotion: (emotion: EmotionMode) => void;
  onChangeLanguage: (language: AssistantLanguage) => void;
  onClearTranscripts: () => void;
}

const EMOTIONS: EmotionMode[] = [
  'Happy',
  'Excited',
  'Calm',
  'Serious',
  'Caring',
  'Funny',
  'Professional',
];

const LANGUAGES: AssistantLanguage[] = ['Hinglish', 'English', 'Hindi'];

const QUICK_PROMPTS = [
  'What is the current Bitcoin price?',
  'Check my current time and location',
  'Open Chrome on my Windows PC',
  'What is the price of iPhone 17 Pro in India?',
];

export function VoiceCoreView({
  orbState,
  connected,
  micLevel,
  outputLevel,
  statusText,
  error,
  emotion,
  language,
  voiceName,
  wakeWordEnabled,
  proactiveMode,
  transcripts,
  onStartVoice,
  onStopVoice,
  onSendCommand,
  onChangeEmotion,
  onChangeLanguage,
  onClearTranscripts,
}: VoiceCoreViewProps) {
  const [commandInput, setCommandInput] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!commandInput.trim()) return;
    onSendCommand(commandInput);
    setCommandInput('');
  };

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      {/* Primary Voice Stage */}
      <section className="xl:col-span-8 bg-[#0D121E] border border-white/10 rounded-2xl p-6 sm:p-8 flex flex-col items-center">
        <div className="w-full flex flex-wrap items-center justify-between gap-4 border-b border-white/8 pb-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-100">Aaiyra Voice Core</h2>
            <p className="text-xs text-slate-400 mt-1">
              Voice: {voiceName} <span aria-hidden="true">·</span> {language}{' '}
              <span aria-hidden="true">·</span> {emotion} Mode
              {wakeWordEnabled ? ' · Wake word "Aaiyra" active' : ''}
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 bg-[#07090F] border border-white/10 rounded-lg">
            {LANGUAGES.map((lang) => (
              <button
                key={lang}
                type="button"
                onClick={() => onChangeLanguage(lang)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  language === lang
                    ? 'bg-cyan-500/20 text-cyan-200 border border-cyan-400/30'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="w-full mt-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-200 text-sm">
            {error}
          </div>
        )}

        <div className="my-6 flex flex-col items-center">
          <AaiyraOrb
            orbState={orbState}
            emotion={emotion}
            micLevel={micLevel}
            outputLevel={outputLevel}
          />
          <p className="mt-2 text-sm font-medium text-slate-200">{statusText}</p>
          <p className="mt-1 text-xs text-slate-400">
            {connected
              ? 'Speak naturally anytime — interrupt me mid-sentence whenever you want, Prince.'
              : 'Press Activate Voice to talk in real time using Gemini Live.'}
          </p>
        </div>

        {/* Primary Voice Control + Proactive Trigger */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => (connected ? onStopVoice() : onStartVoice())}
            className={`inline-flex items-center gap-2.5 px-6 py-3 rounded-xl font-medium text-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              connected
                ? 'bg-rose-500/20 text-rose-200 border border-rose-400/40 hover:bg-rose-500/30'
                : 'bg-cyan-400 text-[#07090F] hover:bg-cyan-300'
            }`}
          >
            {connected ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            {connected ? 'End Voice Session' : 'Activate Voice'}
          </button>

          {proactiveMode && !connected && (
            <button
              type="button"
              onClick={() =>
                onStartVoice(
                  'Initiate a proactive friendly greeting for Prince in your current mood. Mention that his workspace is ready and ask what we are tackling today.'
                )
              }
              className="inline-flex items-center gap-2 px-4 py-3 rounded-xl text-sm font-medium bg-[#07090F] border border-white/15 text-slate-200 hover:border-cyan-400/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-cyan-400" />
              Proactive Greeting
            </button>
          )}
        </div>

        {/* Emotional Intelligence Modes */}
        <div className="w-full mt-8 pt-6 border-t border-white/8">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-400">Emotional Tone</span>
            <span className="text-xs text-cyan-300">{emotion}</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2">
            {EMOTIONS.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeEmotion(m)}
                className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  emotion === m
                    ? 'bg-violet-500/25 text-violet-100 border border-violet-400/50'
                    : 'bg-[#07090F] text-slate-400 border border-white/8 hover:text-slate-200'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Right Column: Quick Command Bar & Live Voice Transcript */}
      <aside className="xl:col-span-4 bg-[#0D121E] border border-white/10 rounded-2xl p-5 flex flex-col gap-4 min-h-[540px]">
        <div className="flex items-center justify-between border-b border-white/8 pb-3">
          <div className="flex items-center gap-2">
            <Volume2 className="w-4 h-4 text-cyan-400" />
            <h3 className="text-sm font-semibold text-slate-100">Live Voice Log</h3>
          </div>
          {transcripts.length > 0 && (
            <button
              type="button"
              onClick={onClearTranscripts}
              className="text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto space-y-3 max-h-[340px] pr-1">
          {transcripts.length === 0 ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-slate-400">
                Voice transcripts appear here when you speak with Aaiyra.
              </p>
              <div className="space-y-1.5 text-left">
                <p className="text-xs text-slate-500">Try a quick command:</p>
                {QUICK_PROMPTS.map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onSendCommand(q)}
                    className="w-full text-left px-3 py-2 rounded-lg text-xs text-slate-300 bg-[#07090F] border border-white/8 hover:border-cyan-400/40 transition-colors cursor-pointer"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            transcripts.map((item) => (
              <div key={item.id} className="pb-2.5 border-b border-white/6 last:border-b-0">
                <div className="flex items-center justify-between text-xs text-slate-500 mb-1">
                  <span className={item.speaker === 'Aaiyra' ? 'text-cyan-300 font-medium' : 'text-slate-300 font-medium'}>
                    {item.speaker}
                  </span>
                  <span className="tabular-nums">
                    {new Date(item.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
                <p className="text-sm text-slate-200 leading-relaxed">{item.text}</p>
              </div>
            ))
          )}
        </div>

        <form onSubmit={handleSubmit} className="pt-3 border-t border-white/8 flex gap-2">
          <input
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder="Send direct command to Aaiyra..."
            className="flex-1 bg-[#07090F] border border-white/10 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
          />
          <button
            type="submit"
            aria-label="Send command"
            className="px-3.5 py-2 rounded-lg bg-cyan-500/20 border border-cyan-400/30 text-cyan-200 hover:bg-cyan-500/30 transition-colors cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </form>
      </aside>
    </div>
  );
}
