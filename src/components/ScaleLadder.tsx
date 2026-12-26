import React from 'react';
import { ChevronDown } from 'lucide-react';
import {
  SCALE_ORDER,
  SCALE_PRESETS,
  type RenderMode,
  type ScaleLevel,
} from '../types/brain';

export interface ScaleLadderProps {
  scaleLevel: ScaleLevel;
  renderMode?: RenderMode;
  onSelectScale: (level: ScaleLevel) => void;
}

// Physical scale magnitudes in meters for logarithmic ruler positioning
const LOG_SCALES: Record<ScaleLevel, number> = {
  macro: Math.log10(0.18), // 18 cm
  column: Math.log10(0.0024), // 2.4 mm
  neuron: Math.log10(0.0002), // 200 µm
  synapse: Math.log10(0.0000005), // 500 nm
};

const MAX_LOG = LOG_SCALES.macro;
const MIN_LOG = LOG_SCALES.synapse;

function getNormPct(level: ScaleLevel): number {
  return ((MAX_LOG - LOG_SCALES[level]) / (MAX_LOG - MIN_LOG)) * 100;
}

// Blended visual spacing so labels never collide while preserving logarithmic feel
const DISPLAY_PCT: Record<ScaleLevel, number> = {
  macro: 4,
  column: 39,
  neuron: 61,
  synapse: 95,
};

export const ScaleLadder: React.FC<ScaleLadderProps> = ({
  scaleLevel,
  renderMode,
  onSelectScale,
}) => {
  const activePct = DISPLAY_PCT[scaleLevel];
  const isAurelia = renderMode === 'aurelia';
  const accent = isAurelia ? '#f6c96e' : 'var(--accent-cyan)';
  const accentRgb = isAurelia ? '246, 201, 110' : '92, 225, 230';

  return (
    <aside
      className="hud-layer glass-panel"
      aria-label="Spatial scale ladder"
      style={{
        position: 'fixed',
        top: 68,
        right: 16,
        zIndex: 22,
        width: 206,
        padding: '10px 12px 9px',
        display: 'flex',
        flexDirection: 'column',
        gap: 8,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <span className="eyebrow" style={{ fontSize: 9.5 }}>
          Scale Ladder
        </span>
        <span
          className="font-mono-tabular"
          style={{
            fontSize: 9.5,
            color: accent,
            opacity: 0.92,
            transition: 'color 300ms ease',
          }}
        >
          10⁶×
        </span>
      </div>

      {/* Ruler Track + Clickable Steps */}
      <div style={{ position: 'relative', height: 176 }}>
        {/* Vertical logarithmic tick rail */}
        <div
          style={{
            position: 'absolute',
            left: 5,
            top: 8,
            bottom: 8,
            width: 2,
            borderRadius: 99,
            background: isAurelia
              ? 'linear-gradient(180deg, rgba(246,201,110,0.52) 0%, rgba(217,138,60,0.36) 55%, rgba(167,139,250,0.38) 100%)'
              : 'linear-gradient(180deg, rgba(92,225,230,0.45) 0%, rgba(167,139,250,0.35) 55%, rgba(244,114,182,0.45) 100%)',
          }}
        />

        {/* Subtle intermediate logarithmic minor ticks */}
        {Array.from({ length: 13 }).map((_, idx) => {
          const t = idx / 12;
          return (
            <div
              key={idx}
              style={{
                position: 'absolute',
                left: 8,
                top: `calc(${8 + t * 84}% )`,
                width: idx % 3 === 0 ? 6 : 3,
                height: 1,
                background:
                  idx % 3 === 0
                    ? 'rgba(148,197,255,0.34)'
                    : 'rgba(148,197,255,0.14)',
              }}
            />
          );
        })}

        {/* Animated active depth indicator bar on rail */}
        <div
          style={{
            position: 'absolute',
            left: 1,
            top: `calc(${activePct}% )`,
            width: 10,
            height: 10,
            borderRadius: '50%',
            transform: 'translateY(-50%)',
            background: isAurelia ? '#fff7dc' : '#ecfeff',
            border: `2px solid ${accent}`,
            boxShadow: `0 0 12px rgba(${accentRgb}, 0.9), 0 0 24px rgba(${accentRgb}, 0.45)`,
            transition: 'top 520ms cubic-bezier(0.22, 1, 0.36, 1), border-color 300ms ease',
            pointerEvents: 'none',
            zIndex: 3,
          }}
        />

        {/* Scale Step Buttons */}
        {SCALE_ORDER.map((level) => {
          const preset = SCALE_PRESETS[level];
          const active = level === scaleLevel;
          const pct = DISPLAY_PCT[level];
          const logPct = getNormPct(level);

          return (
            <button
              key={level}
              type="button"
              onClick={() => onSelectScale(level)}
              title={`${preset.label} (${preset.sizeLabel}) — log position ${Math.round(logPct)}%`}
              style={{
                position: 'absolute',
                left: 16,
                right: 0,
                top: `${pct}%`,
                transform: 'translateY(-50%)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'flex-start',
                gap: 0,
                padding: '4px 8px',
                borderRadius: 'var(--radius-xs)',
                border: active
                  ? `1px solid rgba(${accentRgb}, 0.42)`
                  : '1px solid transparent',
                background: active
                  ? `rgba(${accentRgb}, 0.13)`
                  : 'transparent',
                cursor: 'pointer',
                textAlign: 'left',
                transition:
                  'background 180ms ease, border-color 180ms ease, color 180ms ease',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'baseline',
                  justifyContent: 'space-between',
                  width: '100%',
                  gap: 4,
                }}
              >
                <span
                  style={{
                    fontSize: 11.5,
                    fontWeight: active ? 600 : 500,
                    color: active
                      ? isAurelia
                        ? '#fff7dc'
                        : '#f0feff'
                      : 'var(--text-secondary)',
                    lineHeight: 1.2,
                    whiteSpace: 'nowrap',
                  }}
                >
                  {preset.label}
                </span>
                <span
                  className="font-mono-tabular"
                  style={{
                    fontSize: 9.5,
                    color: active ? accent : 'var(--text-muted)',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                >
                  {preset.sizeLabel}
                </span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Micro-cue */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 4,
          paddingTop: 5,
          borderTop: '1px solid rgba(148,197,255,0.1)',
          fontSize: 9.5,
          letterSpacing: '0.03em',
          color: 'var(--text-muted)',
        }}
      >
        <ChevronDown size={11} style={{ color: accent, opacity: 0.78 }} />
        <span>
          {scaleLevel === 'synapse' ? 'Scroll out to ascend' : 'Scroll deep to dive'}
        </span>
      </div>
    </aside>
  );
};
