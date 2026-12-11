import { Camera, CameraOff, Eye, Radio } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface CameraIntelligenceViewProps {
  liveConnected: boolean;
  onStreamFrameToLive: (jpegDataUrl: string) => void;
}

export function CameraIntelligenceView({
  liveConnected,
  onStreamFrameToLive,
}: CameraIntelligenceViewProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [streamToVoice, setStreamToVoice] = useState(false);
  const [question, setQuestion] = useState('What is in front of my camera? Identify objects, text, or products.');
  const [analysis, setAnalysis] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const stopCamera = () => {
    setStreamToVoice(false);
    setCameraActive(false);
    if (streamRef.current) {
      for (const t of streamRef.current.getTracks()) t.stop();
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  };

  const startCamera = async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? `Camera permission denied or unavailable: ${err.message}`
          : 'Camera permission denied or unavailable.'
      );
    }
  };

  const captureFrameDataUrl = (): string | null => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.videoWidth === 0) return null;
    canvas.width = Math.min(960, video.videoWidth);
    canvas.height = Math.round((canvas.width / video.videoWidth) * video.videoHeight);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.8);
  };

  // Optional 1 FPS live frame stream to active Gemini Live session
  useEffect(() => {
    if (!cameraActive || !streamToVoice || !liveConnected) return;
    const id = setInterval(() => {
      const frame = captureFrameDataUrl();
      if (frame) onStreamFrameToLive(frame);
    }, 1000);
    return () => clearInterval(id);
  }, [cameraActive, streamToVoice, liveConnected, onStreamFrameToLive]);

  useEffect(() => () => stopCamera(), []);

  const analyzeCurrentFrame = async () => {
    const frame = captureFrameDataUrl();
    if (!frame) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch('/api/vision/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageDataUrl: frame, source: 'camera', question }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Vision analysis failed');
      setAnalysis(data.analysis);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to analyze camera frame');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="bg-[#0D121E] border border-white/10 rounded-2xl p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-semibold text-slate-100">Camera Intelligence</h2>
          <p className="text-sm text-slate-400 mt-1">
            Permission-based live camera vision — identify objects, read documents, and answer visual questions.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => (cameraActive ? stopCamera() : startCamera())}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-semibold cursor-pointer ${
              cameraActive
                ? 'bg-rose-500/20 border border-rose-400/40 text-rose-200'
                : 'bg-cyan-400 text-[#07090F]'
            }`}
          >
            {cameraActive ? <CameraOff className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
            {cameraActive ? 'Stop Camera' : 'Start Camera'}
          </button>

          {cameraActive && (
            <button
              type="button"
              onClick={() => setStreamToVoice((s) => !s)}
              disabled={!liveConnected}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border cursor-pointer disabled:opacity-40 ${
                streamToVoice && liveConnected
                  ? 'bg-violet-500/25 border-violet-400/50 text-violet-100'
                  : 'bg-[#07090F] border-white/15 text-slate-200'
              }`}
            >
              <Radio className="w-4 h-4" />
              {streamToVoice && liveConnected ? 'Streaming 1 FPS to Voice' : 'Stream to Voice Session'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-[#0D121E] border border-white/10 rounded-2xl p-4 relative">
          {cameraActive && (
            <div className="mb-2 flex items-center justify-between text-xs text-cyan-300">
              <span>Camera Indicator: LIVE</span>
              <span>Visible user-controlled session</span>
            </div>
          )}
          <div className="relative aspect-video rounded-xl overflow-hidden bg-[#07090F] border border-white/8 flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
            />
            {!cameraActive && (
              <div className="text-center p-8">
                <Camera className="w-10 h-10 text-slate-500 mx-auto mb-3" />
                <p className="text-sm text-slate-300">Camera preview is turned off</p>
                <p className="text-xs text-slate-500 mt-1">
                  Click Start Camera to grant visible webcam access.
                </p>
              </div>
            )}
          </div>
          <canvas ref={canvasRef} className="hidden" />
        </div>

        <div className="lg:col-span-5 bg-[#0D121E] border border-white/10 rounded-2xl p-5 space-y-4">
          <h3 className="text-base font-semibold text-slate-100 border-b border-white/8 pb-3">
            Visual Question Answering
          </h3>
          <textarea
            rows={3}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="w-full bg-[#07090F] border border-white/10 rounded-lg p-3 text-sm text-slate-100 focus:outline-none focus:border-cyan-400/50"
          />
          <button
            type="button"
            disabled={!cameraActive || busy}
            onClick={analyzeCurrentFrame}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-400 text-[#07090F] text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            <Eye className="w-4 h-4" />
            {busy ? 'Inspecting Frame...' : 'Capture & Analyze Frame'}
          </button>

          {analysis && (
            <div className="p-4 rounded-xl bg-[#07090F] border border-white/10 text-sm text-slate-200 leading-relaxed whitespace-pre-wrap">
              {analysis}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
