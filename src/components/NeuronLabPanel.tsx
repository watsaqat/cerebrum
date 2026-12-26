import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import type { NeuronTelemetry } from '../types/brain';

export interface NeuronLabPanelProps {
  telemetry: NeuronTelemetry;
  onInjectEPSP: () => void;
  onInjectIPSP: () => void;
  onTriggerBurst: () => void;
  onToggleDemyelinated: (demyelinated: boolean) => void;
  onDiveToSynapse: () => void;
}

export const NeuronLabPanel: React.FC<NeuronLabPanelProps> = ({
  telemetry,
  onInjectEPSP,
  onInjectIPSP,
  onTriggerBurst,
  onToggleDemyelinated,
  onDiveToSynapse,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const telemetryRef = useRef<NeuronTelemetry>(telemetry);
  telemetryRef.current = telemetry;

  useEffect(() => {
    if (collapsed) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(160, Math.floor(rect.width));
      const h = 132;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = canvas.width / dpr;
      const h = 132;
      const tel = telemetryRef.current;
      const hist = tel.history;

      ctx.clearRect(0, 0, w, h);

      // Oscilloscope background
      ctx.fillStyle = 'rgba(4, 8, 18, 0.85)';
      ctx.fillRect(0, 0, w, h);

      const leftPad = 34;
      const rightPad = 8;
      const topPad = 10;
      const botPad = 14;
      const plotW = Math.max(40, w - leftPad - rightPad);
      const plotH = h - topPad - botPad;

      const vMin = -90;
      const vMax = 50;
      const vToY = (v: number) =>
        topPad + (1 - (Math.max(vMin, Math.min(vMax, v)) - vMin) / (vMax - vMin)) * plotH;

      // Grid lines
      ctx.strokeStyle = 'rgba(148, 197, 255, 0.08)';
      ctx.lineWidth = 1;
      for (const mv of [40, 0, -70]) {
        const y = vToY(mv);
        ctx.beginPath();
        ctx.moveTo(leftPad, y);
        ctx.lineTo(w - rightPad, y);
        ctx.stroke();

        ctx.font = '500 9px "JetBrains Mono", ui-monospace, monospace';
        ctx.fillStyle = 'rgba(167, 182, 214, 0.55)';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${mv}`, leftPad - 5, y);
      }

      // Dashed -55 mV firing threshold
      const threshY = vToY(-55);
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.62)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(leftPad, threshY);
      ctx.lineTo(w - rightPad, threshY);
      ctx.stroke();
      ctx.restore();

      ctx.font = '500 8.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = 'rgba(251, 191, 36, 0.8)';
      ctx.textAlign = 'right';
      ctx.fillText('-55', leftPad - 5, threshY);

      if (hist.length > 1) {
        const count = hist.length;
        const xFor = (idx: number) => leftPad + (idx / (count - 1)) * plotW;

        // Normalize gNa / gK conductances (lower band height = 44% of plot)
        const maxNa = Math.max(1.2, ...hist.map((s) => s.na));
        const maxK = Math.max(1.2, ...hist.map((s) => s.k));
        const condY = (val: number, maxVal: number) =>
          topPad + plotH - Math.min(1, val / maxVal) * plotH * 0.42;

        // gNa conductance curve (coral/amber)
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.68)';
        ctx.lineWidth = 1.25;
        hist.forEach((s, i) => {
          const x = xFor(i);
          const y = condY(s.na, maxNa);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();

        // gK conductance curve (violet)
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.72)';
        ctx.lineWidth = 1.25;
        hist.forEach((s, i) => {
          const x = xFor(i);
          const y = condY(s.k, maxK);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();

        // Membrane potential Vm gradient fill under curve
        const vGrad = ctx.createLinearGradient(0, topPad, 0, topPad + plotH);
        vGrad.addColorStop(0, 'rgba(92, 225, 230, 0.28)');
        vGrad.addColorStop(1, 'rgba(92, 225, 230, 0.0)');
        ctx.beginPath();
        hist.forEach((s, i) => {
          const x = xFor(i);
          const y = vToY(s.v);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.lineTo(xFor(count - 1), topPad + plotH);
        ctx.lineTo(xFor(0), topPad + plotH);
        ctx.closePath();
        ctx.fillStyle = vGrad;
        ctx.fill();

        // Membrane potential Vm trace
        ctx.beginPath();
        ctx.strokeStyle = tel.isSpiking ? '#fef08a' : '#5ce1e6';
        ctx.lineWidth = 2;
        ctx.shadowColor = tel.isSpiking ? '#fbbf24' : '#5ce1e6';
        ctx.shadowBlur = tel.isSpiking ? 10 : 5;
        hist.forEach((s, i) => {
          const x = xFor(i);
          const y = vToY(s.v);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.shadowBlur = 0;

        // Live tip dot
        const last = hist[count - 1];
        const lx = xFor(count - 1);
        const ly = vToY(last.v);
        ctx.beginPath();
        ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = tel.isSpiking ? '#fef08a' : '#ecfeff';
        ctx.shadowColor = tel.isSpiking ? '#fbbf24' : '#5ce1e6';
        ctx.shadowBlur = 12;
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // Legend inside bottom-left of plot
      ctx.textAlign = 'left';
      ctx.font = '500 8.5px "JetBrains Mono", ui-monospace, monospace';
      ctx.fillStyle = '#5ce1e6';
      ctx.fillText('Vm', leftPad + 4, h - 5);
      ctx.fillStyle = '#fb7185';
      ctx.fillText('gNa', leftPad + 28, h - 5);
      ctx.fillStyle = '#a78bfa';
      ctx.fillText('gK', leftPad + 56, h - 5);

      // Threshold label anchored left with subtle pill backing so spikes never overlap it
      const threshLabel = 'Threshold';
      ctx.font = '500 8.5px "JetBrains Mono", ui-monospace, monospace';
      const labelW = ctx.measureText(threshLabel).width + 8;
      ctx.fillStyle = 'rgba(4, 8, 18, 0.84)';
      ctx.fillRect(leftPad + 3, threshY - 13, labelW, 11);
      ctx.fillStyle = 'rgba(251, 191, 36, 0.88)';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(threshLabel, leftPad + 7, threshY - 7.5);

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [collapsed]);

  return (
    <section
      className="hud-layer glass-panel-elevated animate-hud-in"
      aria-label="Hodgkin-Huxley Electrophysiology Lab"
      style={{
        position: 'fixed',
        bottom: 18,
        left: 16,
        zIndex: 24,
        width: 404,
        maxWidth: 'calc(100vw - 32px)',
        padding: '11px 13px',
        display: 'flex',
        flexDirection: 'column',
        gap: 9,
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
          <Activity size={14} style={{ color: 'var(--accent-cyan)' }} />
          <div>
            <div className="eyebrow" style={{ fontSize: 9.5 }}>
              Hodgkin-Huxley Lab
            </div>
            <div
              style={{
                fontSize: 12.5,
                fontWeight: 600,
                color: 'var(--text-primary)',
                lineHeight: 1.15,
              }}
            >
              L5 Pyramidal Neuron
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {telemetry.isSpiking && (
            <span
              className="font-mono-tabular"
              style={{
                fontSize: 9.5,
                padding: '2px 7px',
                borderRadius: 999,
                background: 'rgba(251,191,36,0.2)',
                border: '1px solid rgba(251,191,36,0.6)',
                color: '#fef08a',
                boxShadow: '0 0 12px rgba(251,191,36,0.35)',
              }}
            >
              SPIKE
            </span>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((v) => !v)}
            className="hud-btn"
            style={{ width: 24, height: 24, padding: 0, borderRadius: '50%' }}
            aria-label={collapsed ? 'Expand Neuron Lab' : 'Collapse Neuron Lab'}
          >
            {collapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
          </button>
        </div>
      </div>

      {!collapsed && (
        <>
          {/* Live Telemetry Readouts */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 6,
            }}
          >
            <MetricChip
              label="Membrane Vm"
              value={`${telemetry.membranePotentialMv.toFixed(1)} mV`}
              color={telemetry.isSpiking ? '#fef08a' : '#5ce1e6'}
            />
            <MetricChip
              label="Firing Rate"
              value={`${telemetry.firingRateHz.toFixed(1)} Hz`}
              color="#a78bfa"
            />
            <MetricChip
              label="Conduction"
              value={`${telemetry.conductionVelocityMs.toFixed(0)} m/s`}
              color={telemetry.demyelinated ? '#fb7185' : '#34d399'}
            />
          </div>

          {/* Oscilloscope Canvas */}
          <div
            style={{
              borderRadius: 'var(--radius-sm)',
              overflow: 'hidden',
              border: '1px solid rgba(148,197,255,0.16)',
            }}
          >
            <canvas
              ref={canvasRef}
              style={{ display: 'block', width: '100%', height: 132 }}
            />
          </div>

          {/* Stimulation Buttons */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 1.2fr',
              gap: 6,
            }}
          >
            <button
              type="button"
              onClick={onInjectEPSP}
              className="hud-btn hud-btn-primary"
              style={{ fontSize: 11, padding: '6px 7px' }}
              title="Depolarize soma (+12 mV EPSP)"
            >
              <Plus size={12} /> EPSP
            </button>
            <button
              type="button"
              onClick={onInjectIPSP}
              className="hud-btn hud-btn-violet"
              style={{ fontSize: 11, padding: '6px 7px' }}
              title="Hyperpolarize soma (−10 mV IPSP)"
            >
              <Minus size={12} /> IPSP
            </button>
            <button
              type="button"
              onClick={onTriggerBurst}
              className="hud-btn hud-btn-amber"
              style={{ fontSize: 11, padding: '6px 7px' }}
              title="Fire action potential burst (Space)"
            >
              <Zap size={12} /> AP Burst
            </button>
          </div>

          {/* Footer: Demyelination Toggle + Dive to Synapse */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 7,
              paddingTop: 2,
            }}
          >
            <button
              type="button"
              onClick={() => onToggleDemyelinated(!telemetry.demyelinated)}
              className={`hud-btn ${telemetry.demyelinated ? 'hud-btn-amber' : ''}`}
              style={{
                flex: 1,
                fontSize: 10.5,
                padding: '6px 8px',
                borderColor: telemetry.demyelinated
                  ? 'rgba(251,113,133,0.55)'
                  : 'rgba(52,211,153,0.34)',
                background: telemetry.demyelinated
                  ? 'rgba(251,113,133,0.14)'
                  : 'rgba(52,211,153,0.1)',
                color: telemetry.demyelinated ? '#ffe4e6' : '#d1fae5',
              }}
              title="Toggle myelin sheath integrity (Healthy saltatory conduction vs Multiple Sclerosis)"
            >
              {telemetry.demyelinated ? (
                <>
                  <ShieldAlert size={12} />
                  <span>MS · 4 m/s</span>
                </>
              ) : (
                <>
                  <ShieldCheck size={12} />
                  <span>Healthy · 80 m/s</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onDiveToSynapse}
              className="hud-btn hud-btn-primary"
              style={{ fontSize: 11, padding: '6px 11px', fontWeight: 600 }}
            >
              <span>Dive to Synapse</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </>
      )}
    </section>
  );
};

const MetricChip: React.FC<{
  label: string;
  value: string;
  color: string;
}> = ({ label, value, color }) => (
  <div
    style={{
      padding: '5px 8px',
      borderRadius: 'var(--radius-xs)',
      background: 'rgba(5, 10, 22, 0.6)',
      border: '1px solid rgba(148,197,255,0.1)',
    }}
  >
    <div style={{ fontSize: 9.5, color: 'var(--text-muted)' }}>{label}</div>
    <div
      className="font-mono-tabular"
      style={{ fontSize: 12.5, fontWeight: 600, color, marginTop: 1 }}
    >
      {value}
    </div>
  </div>
);
