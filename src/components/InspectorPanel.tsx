import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Lightbulb,
  Link2,
  X,
} from 'lucide-react';
import type {
  AnatomicalStructure,
  BrainAppState,
  RenderMode,
  ScaleLevel,
} from '../types/brain';
import {
  LOBE_COLORS,
  STRUCTURES_BY_ID,
  getStructureById,
} from '../data/neuroanatomy';
import { PATHWAYS } from '../data/pathways';
import { EEGMonitor } from './EEGMonitor';

export interface InspectorPanelProps {
  state: BrainAppState;
  renderMode?: RenderMode;
  onSelectStructure: (id: string) => void;
  onCloseSelection: () => void;
  onDiveToScale: (level: ScaleLevel, regionId?: string) => void;
  onClearPathway: () => void;
  onStepPathway?: (stepIndex: number) => void;
}

function resolveStructure(id: string | null): AnatomicalStructure | null {
  if (!id) return null;
  const direct = getStructureById(id) ?? STRUCTURES_BY_ID[id];
  if (direct) return direct;
  // Handle hemisphere-prefixed picks such as "lh_precentral" or "left_thalamus"
  const stripped = id.replace(/^(lh_|rh_|left_|right_)/, '');
  return getStructureById(stripped) ?? STRUCTURES_BY_ID[stripped] ?? null;
}

export const InspectorPanel: React.FC<InspectorPanelProps> = ({
  state,
  renderMode,
  onSelectStructure,
  onCloseSelection,
  onDiveToScale,
  onClearPathway,
  onStepPathway,
}) => {
  const [eegOpen, setEegOpen] = useState(true);
  const isAurelia = (renderMode ?? state.renderMode) === 'aurelia';
  const accent = isAurelia ? '#f6c96e' : 'var(--accent-cyan)';
  const accentRgb = isAurelia ? '246, 201, 110' : '92, 225, 230';

  const structure = useMemo(
    () => resolveStructure(state.selectedStructureId),
    [state.selectedStructureId],
  );

  const activePathway = useMemo(
    () =>
      state.activePathwayId
        ? PATHWAYS.find((p) => p.id === state.activePathwayId) ?? null
        : null,
    [state.activePathwayId],
  );

  if (!structure && !activePathway) return null;

  const activeStep =
    activePathway?.steps[
      Math.min(
        Math.max(0, state.activePathwayStepIndex),
        activePathway.steps.length - 1,
      )
    ] ?? null;

  const lobeColor =
    structure?.lobe && LOBE_COLORS[structure.lobe]
      ? LOBE_COLORS[structure.lobe]
      : structure?.color ?? '#5ce1e6';

  const diveCTA = (() => {
    if (!structure) return null;
    if (structure.category === 'cortical' || state.scaleLevel === 'macro') {
      if (structure.category === 'cortical') {
        return {
          label: 'Dive Into Cortex',
          target: 'column' as ScaleLevel,
          regionId: structure.id,
        };
      }
      return {
        label: 'Explore Cortical Layers',
        target: 'column' as ScaleLevel,
        regionId: undefined,
      };
    }
    if (state.scaleLevel === 'column') {
      return {
        label: 'Inspect Pyramidal Neuron',
        target: 'neuron' as ScaleLevel,
        regionId: undefined,
      };
    }
    if (state.scaleLevel === 'neuron') {
      return {
        label: 'Zoom to Synapse',
        target: 'synapse' as ScaleLevel,
        regionId: undefined,
      };
    }
    return null;
  })();

  return (
    <aside
      className="hud-layer animate-hud-in"
      aria-label="Structure inspector and pathway telemetry"
      style={{
        position: 'fixed',
        bottom: 18,
        right: 16,
        zIndex: 24,
        width: 344,
        maxWidth: 'calc(100vw - 32px)',
        maxHeight: 'calc(100vh - 344px)',
        display: 'flex',
        flexDirection: 'column',
        gap: 10,
        pointerEvents: 'none',
      }}
    >
      {/* Active Pathway Simulation Card */}
      {activePathway && (
        <div
          className="glass-panel-elevated"
          style={{
            pointerEvents: 'auto',
            padding: '11px 12px',
            borderColor: `${activePathway.color}48`,
            boxShadow: `0 16px 40px rgba(0,0,0,0.48), 0 0 28px ${activePathway.color}1a`,
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    background: activePathway.color,
                    boxShadow: `0 0 10px ${activePathway.color}`,
                    flexShrink: 0,
                  }}
                />
                <span
                  className="eyebrow"
                  style={{ fontSize: 9.5, color: activePathway.color }}
                >
                  Active Circuit
                </span>
              </div>
              <div
                style={{
                  fontSize: 13.5,
                  fontWeight: 600,
                  color: 'var(--text-primary)',
                  marginTop: 2,
                }}
              >
                {activePathway.name}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
              <button
                type="button"
                onClick={() => setEegOpen((v) => !v)}
                className="hud-btn"
                style={{ height: 24, padding: '0 6px', fontSize: 10 }}
                title={eegOpen ? 'Hide EEG monitor' : 'Show EEG monitor'}
              >
                <Activity size={12} style={{ color: activePathway.color }} />
                <span>EEG</span>
                {eegOpen ? <ChevronDown size={11} /> : <ChevronUp size={11} />}
              </button>
              <button
                type="button"
                onClick={onClearPathway}
                className="hud-btn"
                style={{ width: 24, height: 24, padding: 0, borderRadius: '50%' }}
                aria-label="Stop pathway simulation"
              >
                <X size={13} />
              </button>
            </div>
          </div>

          {/* Step progress + narration */}
          {activeStep && (
            <div
              style={{
                padding: '7px 9px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(5, 10, 22, 0.55)',
                border: '1px solid rgba(148,197,255,0.1)',
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                {activePathway.steps.map((_, idx) => {
                  const isCurrent = idx === state.activePathwayStepIndex;
                  const isPast = idx < state.activePathwayStepIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => onStepPathway?.(idx)}
                      title={`Jump to step ${idx + 1}`}
                      style={{
                        flex: 1,
                        height: 4,
                        border: 'none',
                        borderRadius: 99,
                        padding: 0,
                        cursor: onStepPathway ? 'pointer' : 'default',
                        background: isCurrent
                          ? activePathway.color
                          : isPast
                            ? `${activePathway.color}88`
                            : 'rgba(148,197,255,0.16)',
                        boxShadow: isCurrent
                          ? `0 0 8px ${activePathway.color}`
                          : 'none',
                        transition: 'background 200ms ease',
                      }}
                    />
                  );
                })}
              </div>
              <div
                style={{
                  fontSize: 11.5,
                  color: 'var(--text-primary)',
                  lineHeight: 1.35,
                }}
              >
                <span
                  className="font-mono-tabular"
                  style={{
                    color: activePathway.color,
                    fontSize: 10,
                    marginRight: 6,
                  }}
                >
                  {state.activePathwayStepIndex + 1}/{activePathway.steps.length}
                </span>
                {activeStep.label}
              </div>
            </div>
          )}

          {eegOpen && (
            <EEGMonitor
              bandWeights={activePathway.eegBandWeights}
              accentColor={activePathway.color}
              compact={Boolean(structure)}
            />
          )}
        </div>
      )}

      {/* Selected Structure Encyclopedia Card */}
      {structure && (
        <div
          className="glass-panel-elevated"
          style={{
            pointerEvents: 'auto',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            minHeight: 0,
            flex: 1,
          }}
        >
          {/* Card Header */}
          <div
            style={{
              padding: '12px 13px 9px',
              borderBottom: '1px solid rgba(148,197,255,0.11)',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'space-between',
              gap: 8,
            }}
          >
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  flexWrap: 'wrap',
                  marginBottom: 4,
                }}
              >
                <span
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                    padding: '1.5px 7px',
                    borderRadius: 999,
                    fontSize: 9.5,
                    fontFamily: 'var(--font-mono)',
                    letterSpacing: '0.06em',
                    textTransform: 'uppercase',
                    color: '#f0feff',
                    background: `${lobeColor}26`,
                    border: `1px solid ${lobeColor}55`,
                  }}
                >
                  <span
                    style={{
                      width: 5,
                      height: 5,
                      borderRadius: '50%',
                      background: lobeColor,
                    }}
                  />
                  {structure.lobe ?? structure.category}
                </span>
                {structure.brodmannAreas?.map((ba) => (
                  <span
                    key={ba}
                    className="font-mono-tabular"
                    style={{
                      padding: '1.5px 6px',
                      borderRadius: 999,
                      fontSize: 9.5,
                      color: accent,
                      background: `rgba(${accentRgb}, 0.11)`,
                      border: `1px solid rgba(${accentRgb}, 0.32)`,
                    }}
                  >
                    {ba}
                  </span>
                ))}
              </div>
              <h2
                style={{
                  margin: 0,
                  fontSize: 16,
                  fontWeight: 600,
                  lineHeight: 1.2,
                  color: 'var(--text-primary)',
                }}
              >
                {structure.name}
              </h2>
              <div
                className="font-latin"
                style={{
                  fontSize: 13.5,
                  color: 'var(--text-secondary)',
                  marginTop: 1,
                }}
              >
                {structure.latinName}
              </div>
            </div>
            <button
              type="button"
              onClick={onCloseSelection}
              className="hud-btn"
              style={{
                width: 24,
                height: 24,
                padding: 0,
                borderRadius: '50%',
                flexShrink: 0,
              }}
              aria-label="Close structure inspector"
            >
              <X size={13} />
            </button>
          </div>

          {/* Scrollable Encyclopedia Content */}
          <div
            className="hud-scroll"
            style={{
              padding: '10px 13px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              flex: 1,
            }}
          >
            <p
              style={{
                margin: 0,
                fontSize: 12,
                color: 'var(--text-primary)',
                lineHeight: 1.48,
              }}
            >
              {structure.summary}
            </p>

            {/* Physiological Function */}
            <div>
              <div className="eyebrow" style={{ fontSize: 9.5, marginBottom: 3 }}>
                Physiological Function
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: 11.5,
                  color: 'var(--text-secondary)',
                  lineHeight: 1.48,
                }}
              >
                {structure.detailedFunction}
              </p>
            </div>

            {/* Clinical Lesion Effects (Amber Highlight Box) */}
            <div
              style={{
                padding: '8px 10px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(251, 191, 36, 0.09)',
                border: '1px solid rgba(251, 191, 36, 0.3)',
                display: 'flex',
                flexDirection: 'column',
                gap: 3,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 5,
                  fontFamily: 'var(--font-mono)',
                  fontSize: 9.5,
                  fontWeight: 600,
                  letterSpacing: '0.1em',
                  textTransform: 'uppercase',
                  color: '#fbbf24',
                }}
              >
                <AlertTriangle size={11} />
                Clinical Lesion Effects
              </div>
              <p
                style={{
                  margin: 0,
                  fontSize: 11.5,
                  color: '#fef3c7',
                  lineHeight: 1.45,
                  opacity: 0.92,
                }}
              >
                {structure.clinicalSignificance}
              </p>
            </div>

            {/* Key Connections (Clickable Jump Chips) */}
            {structure.keyConnections.length > 0 && (
              <div>
                <div
                  className="eyebrow"
                  style={{
                    fontSize: 9.5,
                    marginBottom: 5,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <Link2 size={10} />
                  Key Connections
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                  {structure.keyConnections.map((connId) => {
                    const target = resolveStructure(connId);
                    const label = target
                      ? target.name
                      : connId.replace(/_/g, ' ');
                    return (
                      <button
                        key={connId}
                        type="button"
                        onClick={() => onSelectStructure(target?.id ?? connId)}
                        className="hud-btn"
                        style={{
                          padding: '3px 8px',
                          fontSize: 10.5,
                          borderRadius: 999,
                          background: 'rgba(148,197,255,0.06)',
                          border: '1px solid rgba(148,197,255,0.16)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        {target && (
                          <span
                            style={{
                              width: 5,
                              height: 5,
                              borderRadius: '50%',
                              background: target.color,
                            }}
                          />
                        )}
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Fun Fact */}
            <div
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: 7,
                padding: '7px 9px',
                borderRadius: 'var(--radius-sm)',
                background: 'rgba(167,139,250,0.08)',
                border: '1px solid rgba(167,139,250,0.2)',
                fontSize: 11,
                color: 'var(--text-secondary)',
                lineHeight: 1.42,
              }}
            >
              <Lightbulb
                size={13}
                style={{ color: '#c4b5fd', marginTop: 1, flexShrink: 0 }}
              />
              <span>{structure.funFact}</span>
            </div>
          </div>

          {/* Dive CTA Footer */}
          {diveCTA && (
            <div
              style={{
                padding: '9px 12px',
                borderTop: '1px solid rgba(148,197,255,0.11)',
                background: 'rgba(7, 12, 26, 0.5)',
              }}
            >
              <button
                type="button"
                onClick={() => onDiveToScale(diveCTA.target, diveCTA.regionId)}
                className="hud-btn hud-btn-primary"
                style={{
                  width: '100%',
                  padding: '8px 12px',
                  fontSize: 12,
                  fontWeight: 600,
                  justifyContent: 'center',
                  ...(isAurelia
                    ? {
                        background:
                          'linear-gradient(135deg, rgba(246,201,110,0.26), rgba(217,138,60,0.20))',
                        borderColor: 'rgba(246,201,110,0.52)',
                        color: '#fff6d8',
                        boxShadow: '0 0 22px rgba(246,201,110,0.20)',
                      }
                    : {}),
                }}
              >
                <span>{diveCTA.label}</span>
                <ArrowRight size={14} />
              </button>
            </div>
          )}
        </div>
      )}
    </aside>
  );
};
