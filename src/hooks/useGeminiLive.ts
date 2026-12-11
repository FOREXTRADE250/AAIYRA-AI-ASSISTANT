import { useCallback, useEffect, useRef, useState } from 'react';
import type { AssistantLanguage, EmotionMode, LiveTranscriptItem, OrbState } from '../types/aaiyra';

interface UseGeminiLiveOptions {
  emotion: EmotionMode;
  language: AssistantLanguage;
  wakeWordEnabled: boolean;
  initialTranscripts?: LiveTranscriptItem[];
  onUiEvent?: (event: Record<string, unknown>) => void;
}

function pcmFloat32ToBase64(float32: Float32Array): string {
  const int16 = new Int16Array(float32.length);
  for (let i = 0; i < float32.length; i++) {
    const s = Math.max(-1, Math.min(1, float32[i]));
    int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array<ArrayBuffer> {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const view = new DataView(bytes.buffer);
  const sampleCount = bytes.byteLength / 2;
  const samples = new Float32Array(new ArrayBuffer(sampleCount * 4));
  for (let i = 0; i < sampleCount; i++) {
    samples[i] = view.getInt16(i * 2, true) / 32768;
  }
  return samples;
}

export function useGeminiLive({
  emotion,
  language,
  wakeWordEnabled,
  initialTranscripts,
  onUiEvent,
}: UseGeminiLiveOptions) {
  const [orbState, setOrbState] = useState<OrbState>('idle');
  const [connected, setConnected] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [outputLevel, setOutputLevel] = useState(0);
  const [statusText, setStatusText] = useState('Standing by for Prince');
  const [error, setError] = useState<string | null>(null);
  const [transcripts, setTranscripts] = useState<LiveTranscriptItem[]>(initialTranscripts ?? []);

  const wsRef = useRef<WebSocket | null>(null);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const nextStartTimeRef = useRef(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const onUiEventRef = useRef(onUiEvent);
  const connectedRef = useRef(false);
  const wakeRecRef = useRef<{ stop: () => void } | null>(null);

  useEffect(() => {
    onUiEventRef.current = onUiEvent;
  }, [onUiEvent]);

  const mergeRemoteTranscripts = useCallback((items: LiveTranscriptItem[]) => {
    setTranscripts(items);
  }, []);

  const appendRemoteTurn = useCallback((entry: LiveTranscriptItem) => {
    setTranscripts((prev) => {
      const idx = prev.findIndex((p) => p.id === entry.id);
      if (idx !== -1) {
        const next = [...prev];
        next[idx] = entry;
        return next;
      }
      return [...prev, entry];
    });
  }, []);

  const appendTranscript = useCallback(
    (speaker: LiveTranscriptItem['speaker'], text: string) => {
      const clean = text.trim();
      if (!clean) return;
      setTranscripts((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.speaker === speaker && Date.now() - new Date(last.timestamp).getTime() < 4500) {
          const merged = [...prev];
          merged[merged.length - 1] = {
            ...last,
            text: `${last.text} ${clean}`.trim(),
          };
          return merged;
        }
        return [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            speaker,
            text: clean,
            deviceSource: 'Web Dashboard',
            timestamp: new Date().toISOString(),
          },
        ];
      });
    },
    []
  );

  const stopPlaybackQueue = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // already stopped
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    }
    setOutputLevel(0);
  }, []);

  const playPcmChunk = useCallback((base64Data: string) => {
    const ctx = outputCtxRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    const samples = base64PcmToFloat32(base64Data);
    if (samples.length === 0) return;

    let peak = 0;
    for (let i = 0; i < samples.length; i += 8) {
      const v = Math.abs(samples[i]);
      if (v > peak) peak = v;
    }
    setOutputLevel(Math.min(1, peak * 1.8));

    const buffer = ctx.createBuffer(1, samples.length, 24000);
    buffer.copyToChannel(samples, 0);

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.connect(ctx.destination);

    const now = ctx.currentTime;
    const startAt = Math.max(now + 0.015, nextStartTimeRef.current);
    source.start(startAt);
    nextStartTimeRef.current = startAt + buffer.duration;

    activeSourcesRef.current.add(source);
    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0 && connectedRef.current) {
        setOutputLevel(0);
        setOrbState('listening');
        setStatusText('Listening to Prince');
      }
    };
  }, []);

  const stopSession = useCallback(() => {
    connectedRef.current = false;
    setConnected(false);
    stopPlaybackQueue();

    try {
      processorRef.current?.disconnect();
    } catch {
      // ignore
    }
    processorRef.current = null;

    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }

    if (inputCtxRef.current) {
      void inputCtxRef.current.close();
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      void outputCtxRef.current.close();
      outputCtxRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setMicLevel(0);
    setOutputLevel(0);
    setOrbState('idle');
    setStatusText('Standing by for Prince');
  }, [stopPlaybackQueue]);

  const startSession = useCallback(
    async (proactivePrompt?: string) => {
      if (connectedRef.current) return;
      setError(null);
      setOrbState('thinking');
      setStatusText('Connecting voice core');

      try {
        wakeRecRef.current?.stop();
        wakeRecRef.current = null;

        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            channelCount: 1,
            sampleRate: 16000,
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
        streamRef.current = stream;

        const inputCtx = new AudioContext({ sampleRate: 16000 });
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        inputCtxRef.current = inputCtx;
        outputCtxRef.current = outputCtx;
        nextStartTimeRef.current = outputCtx.currentTime;

        const wsProto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const ws = new WebSocket(`${wsProto}//${window.location.host}/ws/live?source=Web%20Dashboard`);
        wsRef.current = ws;

        ws.onmessage = (event) => {
          const msg = JSON.parse(event.data) as Record<string, unknown>;
          const type = String(msg.type || '');

          if (type === 'ready') {
            connectedRef.current = true;
            setConnected(true);
            setOrbState('listening');
            setStatusText('Listening to Prince');

            const source = inputCtx.createMediaStreamSource(stream);
            const processor = inputCtx.createScriptProcessor(4096, 1, 1);
            processorRef.current = processor;

            processor.onaudioprocess = (e) => {
              if (!connectedRef.current || ws.readyState !== WebSocket.OPEN) return;
              const channel = e.inputBuffer.getChannelData(0);
              let sum = 0;
              for (let i = 0; i < channel.length; i += 4) {
                sum += channel[i] * channel[i];
              }
              const rms = Math.sqrt(sum / (channel.length / 4));
              setMicLevel(Math.min(1, rms * 4.2));
              ws.send(JSON.stringify({ audio: pcmFloat32ToBase64(channel) }));
            };

            source.connect(processor);
            processor.connect(inputCtx.destination);

            if (proactivePrompt) {
              ws.send(JSON.stringify({ text: proactivePrompt }));
            }
          } else if (type === 'audio' && typeof msg.data === 'string') {
            setOrbState('speaking');
            setStatusText('Aaiyra is speaking');
            playPcmChunk(msg.data);
          } else if (type === 'interrupted') {
            stopPlaybackQueue();
            setOrbState('listening');
            setStatusText('Listening to Prince');
          } else if (type === 'inputTranscript' && typeof msg.text === 'string') {
            appendTranscript('Prince', msg.text);
          } else if (type === 'outputTranscript' && typeof msg.text === 'string') {
            appendTranscript('Aaiyra', msg.text);
          } else if (type === 'toolStart') {
            setOrbState('thinking');
            setStatusText(`Running ${String(msg.name || 'tool')}`);
          } else if (type === 'uiEvent' && msg.event) {
            onUiEventRef.current?.(msg.event as Record<string, unknown>);
          } else if (type === 'error') {
            setError(String(msg.message || 'Voice session error'));
            stopSession();
          } else if (type === 'closed') {
            stopSession();
          }
        };

        ws.onerror = () => {
          setError('Unable to reach Aaiyra Live Voice server.');
          stopSession();
        };

        ws.onclose = () => {
          if (connectedRef.current) stopSession();
        };
      } catch (err) {
        setError(
          err instanceof Error
            ? `Microphone or connection error: ${err.message}`
            : 'Microphone permission denied or unavailable.'
        );
        stopSession();
      }
    },
    [appendTranscript, playPcmChunk, stopPlaybackQueue, stopSession]
  );

  useEffect(() => {
    if (connected && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'contextUpdate', emotion, language }));
    }
  }, [connected, emotion, language]);

  useEffect(() => {
    if (!wakeWordEnabled || connected) {
      wakeRecRef.current?.stop();
      wakeRecRef.current = null;
      return;
    }

    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) return;

    let cancelled = false;
    const rec = new SpeechRec() as {
      continuous: boolean;
      interimResults: boolean;
      lang: string;
      onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
      stop: () => void;
    };
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = 'en-IN';

    rec.onresult = (event) => {
      for (let i = 0; i < event.results.length; i++) {
        const text = event.results[i][0]?.transcript?.toLowerCase() || '';
        if (/\b(aaiyra|aira|ayra|ira)\b/.test(text)) {
          cancelled = true;
          rec.stop();
          void startSession(
            'Prince just called your wake word "Aaiyra". Respond naturally: "Yes Prince, I\'m listening. What do you need?"'
          );
          break;
        }
      }
    };
    rec.onend = () => {
      if (!cancelled && wakeWordEnabled && !connectedRef.current) {
        setTimeout(() => {
          try {
            if (!cancelled) rec.start();
          } catch {
            // ignore
          }
        }, 600);
      }
    };
    rec.onerror = () => {};

    try {
      rec.start();
      wakeRecRef.current = rec;
    } catch {
      // ignore
    }

    return () => {
      cancelled = true;
      try {
        rec.stop();
      } catch {
        // ignore
      }
      wakeRecRef.current = null;
    };
  }, [wakeWordEnabled, connected, startSession]);

  const sendVideoFrame = useCallback((jpegDataUrl: string) => {
    if (connectedRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ video: jpegDataUrl }));
    }
  }, []);

  const sendTextCommand = useCallback(
    async (text: string) => {
      const clean = text.trim();
      if (!clean) return;
      appendTranscript('Prince', clean);

      if (connectedRef.current && wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ text: clean }));
        return;
      }

      setOrbState('thinking');
      setStatusText('Processing command');
      setError(null);
      try {
        const res = await fetch('/api/assistant/command', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: clean, sourceDevice: 'Web Dashboard' }),
        });
        const data = (await res.json()) as {
          reply?: string;
          error?: string;
          uiEvents?: Array<Record<string, unknown>>;
        };
        if (!res.ok) throw new Error(data.error || 'Command failed');
        if (data.reply) appendTranscript('Aaiyra', data.reply);
        for (const evt of data.uiEvents ?? []) {
          onUiEventRef.current?.(evt);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to execute command.');
      } finally {
        setOrbState('idle');
        setStatusText('Standing by for Prince');
      }
    },
    [appendTranscript]
  );

  const clearTranscripts = useCallback(async () => {
    setTranscripts([]);
    await fetch('/api/conversations', { method: 'DELETE' }).catch(() => {});
  }, []);

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, [stopSession]);

  return {
    orbState,
    connected,
    micLevel,
    outputLevel,
    statusText,
    error,
    transcripts,
    mergeRemoteTranscripts,
    appendRemoteTurn,
    startSession,
    stopSession,
    sendVideoFrame,
    sendTextCommand,
    clearTranscripts,
  };
}
