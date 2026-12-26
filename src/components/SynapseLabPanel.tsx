import React, { useState } from 'react';
import {
  Atom,
  ChevronDown,
  ChevronUp,
  Play,
  SkipForward,
  Sparkles,
  Zap,
} from 'lucide-react';
import type {
  NeurotransmitterType,
  SynapseConfigPartial,
  SynapseTelemetry,
} from '../types/brain';

export interface SynapseLabPanelProps {
  telemetry: SynapseTelemetry;
  onFirePulse: () => void;
  onStepCascade: () => void;
  onTriggerLTP: () => void;
  onUpdateConfig: (partial: SynapseConfigPartial) => void;
}

const NT_META: Record<
  NeurotransmitterType,
  {
    label: string;
    color: string;
    receptor: string;
    badge: string;
  }
> = {
  glutamate: {
    label: 'Glutamate',
    color: '#5ce1e6',
    receptor: 'AMPA / NMDA',
    badge: 'Excitatory · Learning & LTP',
  },
  gaba: {
    label: 'GABA',
    color: '#a78bfa',
    receptor: 'GABA-A / B',
    badge: 'Inhibitory · Cl⁻ Hyperpolarization',
  },
  dopamine: {
    label: 'Dopamine',
    color: '#fbbf24',
    receptor: 'D1 / D2 GPCR',
    badge: 'Reward · Motivation & Motor',
  },
  serotonin: {
    label: 'Serotonin',
    color: '#34d399',
    receptor: '5-HT1A / 2A',
    badge: 'Mood · Sleep & Plasticity',
  },
};

const CASCADE_STAGES = [
  'AP Arrival',
  'Ca²⁺ Influx',
  'SNARE Fusion',
  'Diffusion',
  'Receptor Bind',
  'Reuptake',
];

export const SynapseLabPanel: React.FC<SynapseLabPanelProps> = ({
  telemetry,
  onFirePulse,
  onStepCascade,
  onTriggerLTP,
  onUpdateConfig,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const meta = NT_META[telemetry.neurotransmitter];
  const ltpPct = Math.min(
    100,
    Math.max(0, ((telemetry.ltpStrength - 1.0) / 1.4) * 100),
  );

  // Support either 0-indexed (0..5) or 1-indexed (1..6) cascadeStep cleanly
  const activeStepIdx =
    telemetry.cascadeStep >= 1 && telemetry.cascadeStep <= 6
      ? telemetry.cascadeStep - 1
      : Math.max(0, Math.min(5, telemetry.cascadeStep));

  return (
    <section
      className="hud-layer glass-panel-elevated animate-hud-in"
      aria-label="Molecular Synapse Lab"
      style={{
        position: 'fixed',
        bottom: 18,
        left: 16,
        zIndex: 24,
        width: 416,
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
          <Atom size={14} style={{ color: meta.color }} />
          <div>
            <div className="eyebrow" style={{ fontSize: 9.5 }}>
              Tripartite Synapse Lab
            </div>
            <div
              style={{
                fontSize: 12.5,
                fontWeight: 600,
                color: 'var(--text-primary)',
                lineHeight: 1.15,
              }}
            >
              Molecular Transmission · 500 nm
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setCollapsed((v) => !v)}
          className="hud-btn"
          style={{ width: 24, height: 24, padding: 0, borderRadius: '50%' }}
          aria-label={collapsed ? 'Expand Synapse Lab' : 'Collapse Synapse Lab'}
        >
          {collapsed ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
        </button>
      </div>

      {!collapsed && (
        <>
          {/* Neurotransmitter Selector Pills */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(4, 1fr)',
                gap: 4,
              }}
            >
              {(Object.keys(NT_META) as NeurotransmitterType[]).map((nt) => {
                const info = NT_META[nt];
                const active = telemetry.neurotransmitter === nt;
                return (
                  <button
                    key={nt}
                    type="button"
                    onClick={() => onUpdateConfig({ neurotransmitter: nt })}
                    className="hud-btn"
                    style={{
                      padding: '5px 4px',
                      fontSize: 10.5,
                      borderColor: active
                        ? `${info.color}77`
                        : 'rgba(148,197,255,0.12)',
                      background: active
                        ? `${info.color}20`
                        : 'rgba(148,197,255,0.03)',
                      color: active ? '#f4feff' : 'var(--text-secondary)',
                      boxShadow: active ? `0 0 14px ${info.color}22` : 'none',
                    }}
                  >
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: info.color,
                        flexShrink: 0,
                      }}
                    />
                    <span>{info.label}</span>
                  </button>
                );
              })}
            </div>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '4px 8px',
                borderRadius: 'var(--radius-xs)',
                background: `${meta.color}12`,
                border: `1px solid ${meta.color}30`,
                fontSize: 10.5,
              }}
            >
              <span
                className="font-mono-tabular"
                style={{ color: meta.color, fontWeight: 600 }}
              >
                {meta.receptor}
              </span>
              <span style={{ color: 'var(--text-secondary)' }}>{meta.badge}</span>
            </div>
          </div>

          {/* 6-Stage Cascade Stepper */}
          <div
            style={{
              padding: '8px 9px',
              borderRadius: 'var(--radius-sm)',
              background: 'rgba(5, 10, 22, 0.62)',
              border: '1px solid rgba(148,197,255,0.1)',
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(6, 1fr)',
                gap: 4,
              }}
            >
              {CASCADE_STAGES.map((label, idx) => {
                const active = idx === activeStepIdx;
                const past = idx < activeStepIdx;
                return (
                  <div
                    key={label}
                    title={`${idx + 1}. ${label}`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 3,
                    }}
                  >
                    <div
                      style={{
                        width: '100%',
                        height: 4,
                        borderRadius: 99,
                        background: active
                          ? meta.color
                          : past
                            ? `${meta.color}66`
                            : 'rgba(148,197,255,0.14)',
                        boxShadow: active ? `0 0 8px ${meta.color}` : 'none',
                        transition: 'background 220ms ease',
                      }}
                    />
                    <span
                      className="font-mono-tabular"
                      style={{
                        fontSize: 8.5,
                        color: active ? '#f0feff' : 'var(--text-muted)',
                      }}
                    >
                      {idx + 1}
                    </span>
                  </div>
                );
              })}
            </div>
            <div>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                  }}
                >
                  {telemetry.stepTitle || CASCADE_STAGES[activeStepIdx]}
                </span>
                <span
                  className="font-mono-tabular"
                  style={{ fontSize: 9.5, color: 'var(--text-muted)' }}
                >
                  {telemetry.vesiclesDocked} docked · {telemetry.receptorsBound} bound
                </span>
              </div>
              <div
                style={{
                  fontSize: 10.5,
                  color: 'var(--text-secondary)',
                  lineHeight: 1.35,
                  marginTop: 2,
                }}
              >
                {telemetry.stepDescription}
              </div>
            </div>
          </div>

          {/* Transport Controls + Slow-Motion Slider */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr 0.95fr',
              gap: 6,
            }}
          >
            <button
              type="button"
              onClick={onFirePulse}
              className="hud-btn hud-btn-primary"
              style={{ fontSize: 11, padding: '6px 7px' }}
              title="Fire presynaptic action potential (Space)"
            >
              <Zap size={12} /> Fire Pulse
            </button>
            <button
              type="button"
              onClick={onStepCascade}
              className="hud-btn"
              style={{
                fontSize: 11,
                padding: '6px 7px',
                borderColor: 'rgba(148,197,255,0.16)',
                background: 'rgba(148,197,255,0.05)',
              }}
            >
              <SkipForward size={12} /> Step
            </button>
            <button
              type="button"
              onClick={() => onUpdateConfig({ autoFire: !telemetry.autoFire })}
              className={`hud-btn ${telemetry.autoFire ? 'active' : ''}`}
              style={{ fontSize: 11, padding: '6px 7px' }}
            >
              <Play size={11} /> Auto
            </button>
          </div>

          <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 10.5,
                color: 'var(--text-secondary)',
              }}
            >
              <span>Simulation Speed (Slow-Motion)</span>
              <span
                className="font-mono-tabular"
                style={{ color: 'var(--accent-cyan)' }}
              >
                {telemetry.timeScale.toFixed(1)}×
              </span>
            </div>
            <input
              type="range"
              min={0.2}
              max={1.5}
              step={0.1}
              value={telemetry.timeScale}
              onChange={(e) =>
                onUpdateConfig({ timeScale: parseFloat(e.target.value) })
              }
            />
          </label>

          {/* Hebbian LTP Trigger + Weight Meter + NMDA Mg2+ Block Status */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
              paddingTop: 6,
              borderTop: '1px solid rgba(148,197,255,0.1)',
            }}
          >
            <button
              type="button"
              onClick={onTriggerLTP}
              className="hud-btn"
              style={{
                width: '100%',
                padding: '8px 12px',
                fontSize: 11.5,
                fontWeight: 600,
                background:
                  'linear-gradient(135deg, rgba(251,191,36,0.24), rgba(244,114,182,0.22), rgba(92,225,230,0.2))',
                border: '1px solid rgba(251,191,36,0.52)',
                color: '#fef9c3',
                boxShadow:
                  telemetry.ltpStrength > 1.2
                    ? '0 0 22px rgba(251,191,36,0.28)'
                    : '0 0 14px rgba(244,114,182,0.16)',
              }}
            >
              <Sparkles size={13} style={{ color: '#fde047' }} />
              <span>Trigger LTP (Hebbian Plasticity)</span>
            </button>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 3 }}>
                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: 9.5,
                  }}
                >
                  <span style={{ color: 'var(--text-muted)' }}>
                    Synaptic Weight
                  </span>
                  <span
                    className="font-mono-tabular"
                    style={{ color: '#fde047', fontWeight: 600 }}
                  >
                    {telemetry.ltpStrength.toFixed(2)}×
                  </span>
                </div>
                <div
                  style={{
                    height: 5,
                    borderRadius: 99,
                    background: 'rgba(148,197,255,0.14)',
                    overflow: 'hidden',
                  }}
                >
                  <div
                    style={{
                      height: '100%',
                      width: `${Math.max(4, ltpPct)}%`,
                      borderRadius: 99,
                      background:
                        'linear-gradient(90deg, #5ce1e6 0%, #f472b6 55%, #fbbf24 100%)',
                      transition: 'width 320ms cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                </div>
              </div>

              <div
                className="font-mono-tabular"
                style={{
                  padding: '4px 8px',
                  borderRadius: 999,
                  fontSize: 9.5,
                  fontWeight: 600,
                  whiteSpace: 'nowrap',
                  background: telemetry.mgBlockCleared
                    ? 'rgba(52,211,153,0.16)'
                    : 'rgba(251,191,36,0.12)',
                  border: telemetry.mgBlockCleared
                    ? '1px solid rgba(52,211,153,0.52)'
                    : '1px solid rgba(251,191,36,0.34)',
                  color: telemetry.mgBlockCleared ? '#6ee7b7' : '#fcd34d',
                }}
              >
                NMDA Mg²⁺: {telemetry.mgBlockCleared ? 'CLEARED' : 'BLOCKED'}
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
};
