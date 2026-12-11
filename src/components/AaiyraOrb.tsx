import { useEffect, useRef } from 'react';
import type { EmotionMode, OrbState } from '../types/aaiyra';

interface AaiyraOrbProps {
  orbState: OrbState;
  emotion: EmotionMode;
  micLevel: number;
  outputLevel: number;
}

const EMOTION_PALETTES: Record<EmotionMode, { primary: string; secondary: string; core: string }> = {
  Happy: { primary: '#22D3EE', secondary: '#8B5CF6', core: '#E0F2FE' },
  Excited: { primary: '#38BDF8', secondary: '#EC4899', core: '#FDF2F8' },
  Calm: { primary: '#2DD4BF', secondary: '#3B82F6', core: '#CCFBF1' },
  Serious: { primary: '#60A5FA', secondary: '#6366F1', core: '#DBEAFE' },
  Caring: { primary: '#A78BFA', secondary: '#22D3EE', core: '#F3E8FF' },
  Funny: { primary: '#06B6D4', secondary: '#F59E0B', core: '#ECFEFF' },
  Professional: { primary: '#38BDF8', secondary: '#818CF8', core: '#F0F9FF' },
};

export function AaiyraOrb({ orbState, emotion, micLevel, outputLevel }: AaiyraOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef({ orbState, emotion, micLevel, outputLevel });

  useEffect(() => {
    stateRef.current = { orbState, emotion, micLevel, outputLevel };
  }, [orbState, emotion, micLevel, outputLevel]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let phase = 0;
    let smoothedEnergy = 0;

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(260, rect.width);
      const height = Math.max(260, rect.height);
      if (canvas.width !== Math.round(width * dpr) || canvas.height !== Math.round(height * dpr)) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const { orbState: mode, emotion: mood, micLevel: mic, outputLevel: out } = stateRef.current;
      const palette = EMOTION_PALETTES[mood];

      const targetEnergy =
        mode === 'speaking'
          ? Math.max(0.25, out)
          : mode === 'listening'
            ? Math.max(0.12, mic)
            : mode === 'thinking'
              ? 0.22
              : 0.04;
      smoothedEnergy += (targetEnergy - smoothedEnergy) * 0.16;

      if (!prefersReducedMotion) {
        const speed = mode === 'thinking' ? 0.055 : mode === 'speaking' ? 0.045 : 0.018;
        phase += speed;
      }

      const cx = width / 2;
      const cy = height / 2;
      const breath = prefersReducedMotion ? 1 : 1 + Math.sin(phase * 0.9) * 0.035;
      const baseRadius = Math.min(width, height) * 0.25 * breath * (1 + smoothedEnergy * 0.28);

      // Ambient outer bloom
      const halo = ctx.createRadialGradient(cx, cy, baseRadius * 0.4, cx, cy, baseRadius * 1.95);
      halo.addColorStop(0, `${palette.primary}38`);
      halo.addColorStop(0.55, `${palette.secondary}1A`);
      halo.addColorStop(1, 'rgba(7, 9, 15, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 1.95, 0, Math.PI * 2);
      ctx.fill();

      // Harmonic outer waveform rings
      const rings = mode === 'thinking' ? 4 : 3;
      for (let r = 1; r <= rings; r++) {
        const ringRadius = baseRadius * (1.16 + r * 0.14);
        const amp =
          mode === 'idle'
            ? 2.2
            : mode === 'thinking'
              ? 6 + r * 2
              : 4 + smoothedEnergy * (20 + r * 7);

        ctx.beginPath();
        const steps = 120;
        for (let i = 0; i <= steps; i++) {
          const theta = (i / steps) * Math.PI * 2;
          const wave =
            Math.sin(theta * (r + 3) + phase * (r % 2 === 0 ? 1.4 : -1.8)) *
            Math.cos(theta * 2 - phase * 0.7) *
            amp;
          const rad = ringRadius + wave;
          const x = cx + Math.cos(theta) * rad;
          const y = cy + Math.sin(theta) * rad;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = r % 2 === 0 ? `${palette.secondary}AA` : `${palette.primary}BB`;
        ctx.lineWidth = r === 1 ? 2.1 : 1.25;
        ctx.stroke();
      }

      // Central luminescent orb core
      const coreGrad = ctx.createRadialGradient(
        cx - baseRadius * 0.25,
        cy - baseRadius * 0.25,
        baseRadius * 0.08,
        cx,
        cy,
        baseRadius
      );
      coreGrad.addColorStop(0, palette.core);
      coreGrad.addColorStop(0.35, palette.primary);
      coreGrad.addColorStop(0.85, palette.secondary);
      coreGrad.addColorStop(1, '#0F172A');

      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius, 0, Math.PI * 2);
      ctx.fill();

      // Inner precision horizon ring
      ctx.strokeStyle = 'rgba(255,255,255,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, baseRadius * 0.88, 0, Math.PI * 2);
      ctx.stroke();

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <div className="relative flex items-center justify-center w-[280px] h-[280px] sm:w-[320px] sm:h-[320px]">
      <canvas
        ref={canvasRef}
        className="w-full h-full"
        aria-label={`Aaiyra AI orb in ${orbState} state`}
      />
    </div>
  );
}
