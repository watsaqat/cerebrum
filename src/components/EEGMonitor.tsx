import React, { useEffect, useRef } from 'react';
import type { EEGBandWeights } from '../types/brain';

export interface EEGMonitorProps {
  bandWeights: EEGBandWeights;
  accentColor?: string;
  pathwayName?: string;
  compact?: boolean;
}

const CHANNELS = [
  { id: 'Fp1', region: 'Frontal', color: '#5ce1e6', bias: { delta: 1.0, theta: 1.15, alpha: 0.72, beta: 1.18, gamma: 1.05 } },
  { id: 'C3', region: 'Central', color: '#6ea8fe', bias: { delta: 0.92, theta: 0.95, alpha: 0.88, beta: 1.25, gamma: 1.0 } },
  { id: 'T3', region: 'Temporal', color: '#a78bfa', bias: { delta: 0.96, theta: 1.22, alpha: 0.85, beta: 0.95, gamma: 1.2 } },
  { id: 'O1', region: 'Occipital', color: '#34d399', bias: { delta: 0.9, theta: 0.88, alpha: 1.38, beta: 0.85, gamma: 1.12 } },
] as const;

const BAND_META: {
  key: keyof EEGBandWeights;
  symbol: string;
  freq: string;
  color: string;
}[] = [
  { key: 'delta', symbol: 'δ', freq: '1–4 Hz', color: '#818cf8' },
  { key: 'theta', symbol: 'θ', freq: '4–8 Hz', color: '#a78bfa' },
  { key: 'alpha', symbol: 'α', freq: '8–13 Hz', color: '#34d399' },
  { key: 'beta', symbol: 'β', freq: '13–30 Hz', color: '#5ce1e6' },
  { key: 'gamma', symbol: 'γ', freq: '30–80 Hz', color: '#fbbf24' },
];

export const EEGMonitor: React.FC<EEGMonitorProps> = ({
  bandWeights,
  accentColor = '#5ce1e6',
  pathwayName,
  compact = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const weightsRef = useRef<EEGBandWeights>(bandWeights);
  weightsRef.current = bandWeights;

  const canvasHeight = compact ? 104 : 128;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let phase = 0;
    let lastTime = performance.now();

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(120, Math.floor(rect.width));
      const h = canvasHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      phase += dt;

      const w = canvas.width / Math.min(window.devicePixelRatio || 1, 2);
      const h = canvasHeight;
      const bw = weightsRef.current;
      const normSum = Math.max(
        0.001,
        bw.delta + bw.theta + bw.alpha + bw.beta + bw.gamma,
      );

      ctx.clearRect(0, 0, w, h);

      // Background tint
      ctx.fillStyle = 'rgba(4, 8, 18, 0.72)';
      ctx.fillRect(0, 0, w, h);

      // Faint clinical grid
      ctx.strokeStyle = 'rgba(148, 197, 255, 0.065)';
      ctx.lineWidth = 1;
      for (let gx = 42; gx < w; gx += 28) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }

      const rowH = h / CHANNELS.length;
      const leftPad = 36;
      const plotW = Math.max(40, w - leftPad - 6);

      CHANNELS.forEach((ch, ci) => {
        const cy = rowH * ci + rowH * 0.5;

        // Baseline
        ctx.strokeStyle = 'rgba(148, 197, 255, 0.09)';
        ctx.beginPath();
        ctx.moveTo(leftPad, cy);
        ctx.lineTo(w - 6, cy);
        ctx.stroke();

        // Channel label
        ctx.font = '600 9.5px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = ch.color;
        ctx.textBaseline = 'middle';
        ctx.fillText(ch.id, 6, cy);

        // Multi-band waveform
        const dW = (bw.delta / normSum) * ch.bias.delta;
        const tW = (bw.theta / normSum) * ch.bias.theta;
        const aW = (bw.alpha / normSum) * ch.bias.alpha;
        const bW = (bw.beta / normSum) * ch.bias.beta;
        const gW = (bw.gamma / normSum) * ch.bias.gamma;
        const chPhase = ci * 1.47;

        ctx.beginPath();
        ctx.strokeStyle = ch.color;
        ctx.lineWidth = 1.35;
        ctx.shadowColor = ch.color;
        ctx.shadowBlur = 4;

        const amp = rowH * 0.42;
        const step = 2;
        for (let px = 0; px <= plotW; px += step) {
          const t = px / plotW;
          const sTime = t * 2.2 - phase * 1.15;
          const env = 0.8 + 0.2 * Math.sin(sTime * 2.1 + chPhase);
          const yVal =
            dW * 1.15 * Math.sin(2 * Math.PI * 1.9 * sTime + chPhase) +
            tW * 0.95 * Math.sin(2 * Math.PI * 4.8 * sTime + chPhase * 1.3) +
            aW * 1.05 * Math.sin(2 * Math.PI * 9.5 * sTime + chPhase * 0.7) * env +
            bW * 0.78 * Math.sin(2 * Math.PI * 17.5 * sTime + chPhase * 2.1) +
            gW * 0.56 * Math.sin(2 * Math.PI * 31.0 * sTime + chPhase * 3.0) +
            0.09 * Math.sin(41.7 * sTime + px * 0.13 + chPhase);

          const x = leftPad + px;
          const y = cy - Math.max(-1, Math.min(1, yVal * 1.45)) * amp;
          if (px === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      });

      // Vertical sweep bar accent
      ctx.fillStyle = `${accentColor}55`;
      ctx.fillRect(w - 7, 0, 1.5, h);

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [accentColor, canvasHeight]);

  const totalPower = Math.max(
    0.001,
    bandWeights.delta +
      bandWeights.theta +
      bandWeights.alpha +
      bandWeights.beta +
      bandWeights.gamma,
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <span className="eyebrow" style={{ fontSize: 9.5 }}>
          4-Ch Live EEG {pathwayName ? `· ${pathwayName}` : ''}
        </span>
        <span
          className="font-mono-tabular"
          style={{ fontSize: 9.5, color: 'var(--text-muted)' }}
        >
          50 µV / div
        </span>
      </div>

      <div
        style={{
          borderRadius: 'var(--radius-sm)',
          overflow: 'hidden',
          border: '1px solid rgba(148,197,255,0.14)',
        }}
      >
        <canvas
          ref={canvasRef}
          style={{
            display: 'block',
            width: '100%',
            height: canvasHeight,
          }}
        />
      </div>

      {/* Band Power Bars */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
          gap: 6,
        }}
      >
        {BAND_META.map((band) => {
          const pct = Math.round((bandWeights[band.key] / totalPower) * 100);
          return (
            <div
              key={band.key}
              title={`${band.key.toUpperCase()} (${band.freq})`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
                padding: '4px 5px',
                borderRadius: 'var(--radius-xs)',
                background: 'rgba(148,197,255,0.045)',
                border: '1px solid rgba(148,197,255,0.08)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                }}
              >
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 600,
                    color: band.color,
                  }}
                >
                  {band.symbol}
                </span>
                <span
                  className="font-mono-tabular"
                  style={{ fontSize: 9, color: 'var(--text-secondary)' }}
                >
                  {pct}%
                </span>
              </div>
              <div
                style={{
                  height: 3,
                  borderRadius: 99,
                  background: 'rgba(148,197,255,0.12)',
                  overflow: 'hidden',
                }}
              >
                <div
                  style={{
                    height: '100%',
                    width: `${Math.min(100, pct * 1.8)}%`,
                    background: band.color,
                    borderRadius: 99,
                    transition: 'width 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
