import { Eye, MonitorPlay, RefreshCw } from 'lucide-react';
import { useState } from 'react';

interface LiveScreenViewProps {
  pcScreenFrame: { dataUrl: string; updatedAt: string; ocrText?: string } | null;
  pcConnected: boolean;
  onRequestScreenshot: () => Promise<void>;
}

export function LiveScreenView({
  pcScreenFrame,
  pcConnected,
  onRequestScreenshot,
}: LiveScreenViewProps) {
  const [question, setQuestion] = useState('What am I currently doing on my screen and what should I do next?');
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const analyzeScreen = async () => {
    setAnalyzing(true);
    setError(null);
    try {
      const res = await fetch('/api/vision/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ source: 'pc_screen', question }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Screen analysis failed');
      setAnalysis(data.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze screen');
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Live Windows Screen Understanding</h2>
          <p className="text-sm text-slate-400 mt-1">
            {pcConnected
              ? 'Authorized screen stream active — Aaiyra can inspect visible windows, OCR text, and assist.'
              : 'Connect your Windows PC with --stream-screen in Aaiyra Connect to mirror and understand your desktop.'}
          </p>
        </div>
        <button
          type="button"
          onClick={onRequestScreenshot}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#07090F] border border-white/15 text-xs font-medium text-slate-200 hover:border-cyan-400/50 cursor-pointer"
        >
          <RefreshCw className="w-4 h-4 text-cyan-400" />
          Capture Fresh Frame
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-[#0D121E] border border-white/10 rounded-2xl p-4">
          {pcScreenFrame ? (
            <div className="space-y-2">
              <img
                src={pcScreenFrame.dataUrl}
                alt="Authorized Windows Desktop Preview"
                referrerPolicy="no-referrer"
                className="w-full rounded-xl border border-white/10 object-contain bg-black"
              />
              <div className="text-xs text-slate-400 tabular-nums">
                Last captured: {new Date(pcScreenFrame.updatedAt).toLocaleTimeString()}
              </div>
            </div>
          ) : (
            <div className="aspect-video rounded-xl bg-[#07090F] border border-white/8 flex flex-col items-center justify-center text-center p-8">
              <MonitorPlay className="w-10 h-10 text-slate-500 mb-3" />
              <p className="text-sm text-slate-300">Waiting for Windows PC screen frame</p>
              <p className="text-xs text-slate-500 mt-1 max-w-md">
                Run the downloaded Windows Desktop Agent with <span className="font-mono">--stream-screen</span> to stream an authorized preview here.
              </p>
            </div>
          )}
        </div>

        <div className="lg:col-span-4 bg-[#0D121E] border border-white/10 rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-100 border-b border-white/8 pb-3">
            Aaiyra Visual Screen Analysis
          </h3>
          <textarea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="w-full bg-[#07090F] border border-white/10 rounded-lg p-3 text-sm text-slate-100 focus:outline-none focus:border-cyan-400/50"
          />
          <button
            type="button"
            disabled={analyzing || !pcScreenFrame}
            onClick={analyzeScreen}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-400 text-[#07090F] text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            {analyzing ? 'Analyzing Screen...' : 'Analyze Current Screen'}
          </button>

          {error && <p className="text-xs text-rose-300">{error}</p>}

          {analysis && (
            <div className="p-3.5 rounded-xl bg-[#07090F] border border-white/10 text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
              {analysis}
            </div>
          )}

          {pcScreenFrame?.ocrText && (
            <div className="pt-3 border-t border-white/8">
              <div className="text-xs font-medium text-slate-400 mb-1.5">Extracted OCR Text</div>
              <pre className="text-xs font-mono text-slate-300 bg-[#07090F] border border-white/8 rounded-lg p-3 max-h-48 overflow-y-auto whitespace-pre-wrap">
                {pcScreenFrame.ocrText}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
