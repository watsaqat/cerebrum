import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Layers,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  DEFAULT_CLIP_PLANES,
  SCALE_PRESETS,
  type AnatomicalStructure,
  type BrainAppState,
  type LayerVisibility,
  type OverlayMode,
  type ScaleLevel,
  type StructureCategory,
} from '../types/brain';
import { ALL_STRUCTURES, LOBE_COLORS } from '../data/neuroanatomy';

export interface ExplorerDrawerProps {
  state: BrainAppState;
  open?: boolean;
  defaultOpen?: boolean;
  onToggleOpen?: (open: boolean) => void;
  onUpdateState: (partial: Partial<BrainAppState>) => void;
  onSelectStructure: (id: string) => void;
  onDiveToScale: (level: ScaleLevel) => void;
}

const OVERLAY_OPTIONS: { id: OverlayMode; label: string; desc: string }[] = [
  { id: 'none', label: 'None', desc: 'Standard surface' },
  { id: 'homunculus', label: 'Homunculus', desc: 'M1/S1 body map' },
  { id: 'myelin', label: 'Myelin', desc: 'Cortical T1/T2 ratio' },
  { id: 'metabolic', label: 'Metabolic', desc: 'FDG-PET activity' },
];

const LAYER_TOGGLES: { key: keyof LayerVisibility; label: string }[] = [
  { key: 'cortexLH', label: 'Left Cortex' },
  { key: 'cortexRH', label: 'Right Cortex' },
  { key: 'subcortical', label: 'Subcortical Nuclei' },
  { key: 'cerebellum', label: 'Cerebellum' },
  { key: 'brainstem', label: 'Brainstem' },
  { key: 'ventricles', label: 'Ventricles (CSF)' },
  { key: 'tracts', label: 'DTI Tracts' },
  { key: 'vasculature', label: 'Vasculature' },
  { key: 'labels', label: '3D Labels' },
];

const TREE_SECTIONS: {
  category: StructureCategory;
  title: string;
  dotColor: string;
}[] = [
  { category: 'cortical', title: 'Cortical Regions', dotColor: '#5ce1e6' },
  { category: 'subcortical', title: 'Subcortical Nuclei', dotColor: '#fbbf24' },
  { category: 'tract', title: 'White Matter Tracts', dotColor: '#a78bfa' },
  { category: 'layer', title: 'Cortical Layers (L1–L6)', dotColor: '#6ea8fe' },
  { category: 'neuron', title: 'Neuron Organelles', dotColor: '#34d399' },
  { category: 'synapse', title: 'Synapse Machinery', dotColor: '#f472b6' },
];

export const ExplorerDrawer: React.FC<ExplorerDrawerProps> = ({
  state,
  open: controlledOpen,
  defaultOpen = false,
  onToggleOpen,
  onUpdateState,
  onSelectStructure,
  onDiveToScale,
}) => {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const [tab, setTab] = useState<'controls' | 'atlas'>('controls');
  const [treeFilter, setTreeFilter] = useState('');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({
    cortical: true,
    subcortical: true,
    tract: false,
    layer: false,
    neuron: false,
    synapse: false,
  });

  const isOpen = controlledOpen ?? internalOpen;
  const setOpen = (next: boolean) => {
    if (controlledOpen === undefined) setInternalOpen(next);
    onToggleOpen?.(next);
  };

  const hasClip =
    state.clipPlanes.sagittal < 0.99 ||
    state.clipPlanes.coronal < 0.99 ||
    state.clipPlanes.axial < 0.99;

  const groupedStructures = useMemo(() => {
    const q = treeFilter.trim().toLowerCase();
    const map: Record<StructureCategory, AnatomicalStructure[]> = {
      cortical: [],
      subcortical: [],
      tract: [],
      layer: [],
      neuron: [],
      synapse: [],
    };
    for (const s of ALL_STRUCTURES) {
      if (q) {
        const hay = `${s.name} ${s.latinName} ${s.lobe ?? ''} ${(s.brodmannAreas ?? []).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) continue;
      }
      if (map[s.category]) {
        map[s.category].push(s);
      }
    }
    return map;
  }, [treeFilter]);

  const setLayer = (key: keyof LayerVisibility, value: boolean) => {
    onUpdateState({
      layers: { ...state.layers, [key]: value },
    });
  };

  const setClip = (axis: 'sagittal' | 'coronal' | 'axial', value: number) => {
    onUpdateState({
      clipPlanes: { ...state.clipPlanes, [axis]: value },
    });
  };

  // Reserve bottom space when NeuronLabPanel or SynapseLabPanel is docked bottom-left
  const hasLabBelow =
    state.scaleLevel === 'neuron' || state.scaleLevel === 'synapse';

  if (!isOpen) {
    return (
      <div
        className="hud-layer"
        style={{
          position: 'fixed',
          top: 68,
          left: 16,
          zIndex: 25,
          display: 'flex',
          alignItems: 'center',
          gap: 6,
        }}
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="glass-pill"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            padding: '8px 14px',
            color: 'var(--text-primary)',
            cursor: 'pointer',
            fontSize: 12,
            fontWeight: 500,
          }}
        >
          <SlidersHorizontal
            size={14}
            style={{ color: 'var(--accent-cyan)' }}
          />
          <span>Controls &amp; Atlas</span>
          <ChevronRight size={13} style={{ opacity: 0.65 }} />
        </button>
      </div>
    );
  }

  return (
    <aside
      className="hud-layer glass-panel animate-hud-in"
      aria-label="Controls and Atlas Explorer"
      style={{
        position: 'fixed',
        top: 68,
        left: 16,
        zIndex: 25,
        width: 286,
        maxWidth: 'calc(100vw - 32px)',
        maxHeight: hasLabBelow
          ? 'calc(100vh - 386px)'
          : 'calc(100vh - 92px)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 10px 8px 12px',
          borderBottom: '1px solid rgba(148,197,255,0.1)',
        }}
      >
        <span className="eyebrow" style={{ fontSize: 10 }}>
          Explorer
        </span>
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="hud-btn"
          style={{ width: 24, height: 24, padding: 0, borderRadius: '50%' }}
          aria-label="Collapse drawer"
        >
          <X size={13} />
        </button>
      </div>

      {/* Tabs */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 4,
          padding: '8px 10px 6px',
        }}
      >
        <button
          type="button"
          onClick={() => setTab('controls')}
          className={`hud-btn ${tab === 'controls' ? 'active' : ''}`}
          style={{ fontSize: 11.5, padding: '5px 8px' }}
        >
          <SlidersHorizontal size={12} />
          Controls
        </button>
        <button
          type="button"
          onClick={() => setTab('atlas')}
          className={`hud-btn ${tab === 'atlas' ? 'active' : ''}`}
          style={{ fontSize: 11.5, padding: '5px 8px' }}
        >
          <Layers size={12} />
          Atlas Tree
        </button>
      </div>

      {/* Body */}
      <div
        className="hud-scroll"
        style={{
          flex: 1,
          padding: '6px 12px 12px',
          display: 'flex',
          flexDirection: 'column',
          gap: 14,
        }}
      >
        {tab === 'controls' ? (
          <>
            {state.scaleLevel !== 'macro' && (
              <div
                style={{
                  padding: '7px 9px',
                  borderRadius: 'var(--radius-sm)',
                  background: 'rgba(92,225,230,0.08)',
                  border: '1px solid rgba(92,225,230,0.2)',
                  fontSize: 11,
                  color: 'var(--text-secondary)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 6,
                }}
              >
                <span>Macro controls apply to Whole Brain.</span>
                <button
                  type="button"
                  onClick={() => onDiveToScale('macro')}
                  className="hud-btn hud-btn-primary"
                  style={{ padding: '2px 7px', fontSize: 10 }}
                >
                  Zoom Out
                </button>
              </div>
            )}

            {/* Morphing & Opacity Sliders */}
            <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <SliderRow
                label="Cortex Opacity"
                valueLabel={`${Math.round(state.cortexOpacity * 100)}%`}
                min={0.05}
                max={1}
                step={0.01}
                value={state.cortexOpacity}
                onChange={(v) => onUpdateState({ cortexOpacity: v })}
              />
              <SliderRow
                label="Cortical Unfolding"
                sub="Pial ↔ Inflated"
                valueLabel={`${Math.round(state.inflateAmount * 100)}%`}
                min={0}
                max={1}
                step={0.01}
                value={state.inflateAmount}
                onChange={(v) => onUpdateState({ inflateAmount: v })}
              />
              <SliderRow
                label="Explode Hemispheres"
                valueLabel={`${Math.round(state.explodeAmount * 100)}%`}
                min={0}
                max={1}
                step={0.01}
                value={state.explodeAmount}
                onChange={(v) => onUpdateState({ explodeAmount: v })}
              />
            </section>

            {/* 3-Axis Dissection Planes */}
            <section
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 9,
                paddingTop: 10,
                borderTop: '1px solid rgba(148,197,255,0.1)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span
                  className="eyebrow"
                  style={{
                    fontSize: 9.5,
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                  }}
                >
                  <Scissors size={11} style={{ color: 'var(--accent-cyan)' }} />
                  3-Axis Dissection
                </span>
                {hasClip && (
                  <button
                    type="button"
                    onClick={() =>
                      onUpdateState({ clipPlanes: { ...DEFAULT_CLIP_PLANES } })
                    }
                    className="hud-btn"
                    style={{ padding: '2px 6px', fontSize: 10 }}
                  >
                    <RotateCcw size={10} /> Reset
                  </button>
                )}
              </div>
              <SliderRow
                label="Sagittal (L ↔ R)"
                valueLabel={
                  state.clipPlanes.sagittal >= 0.99
                    ? 'Full'
                    : `${Math.round(state.clipPlanes.sagittal * 100)}%`
                }
                min={-1}
                max={1}
                step={0.02}
                value={state.clipPlanes.sagittal}
                onChange={(v) => setClip('sagittal', v)}
              />
              <SliderRow
                label="Coronal (P ↔ A)"
                valueLabel={
                  state.clipPlanes.coronal >= 0.99
                    ? 'Full'
                    : `${Math.round(state.clipPlanes.coronal * 100)}%`
                }
                min={-1}
                max={1}
                step={0.02}
                value={state.clipPlanes.coronal}
                onChange={(v) => setClip('coronal', v)}
              />
              <SliderRow
                label="Axial (I ↔ S)"
                valueLabel={
                  state.clipPlanes.axial >= 0.99
                    ? 'Full'
                    : `${Math.round(state.clipPlanes.axial * 100)}%`
                }
                min={-1}
                max={1}
                step={0.02}
                value={state.clipPlanes.axial}
                onChange={(v) => setClip('axial', v)}
              />
            </section>

            {/* Surface Overlay */}
            <section
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 7,
                paddingTop: 10,
                borderTop: '1px solid rgba(148,197,255,0.1)',
              }}
            >
              <span className="eyebrow" style={{ fontSize: 9.5 }}>
                Surface Overlay
              </span>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 5,
                }}
              >
                {OVERLAY_OPTIONS.map((opt) => {
                  const active = state.overlayMode === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => onUpdateState({ overlayMode: opt.id })}
                      className={`hud-btn ${active ? 'active' : ''}`}
                      title={opt.desc}
                      style={{
                        fontSize: 11,
                        padding: '5px 8px',
                        borderColor: active
                          ? undefined
                          : 'rgba(148,197,255,0.1)',
                        background: active
                          ? undefined
                          : 'rgba(148,197,255,0.03)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Layer Visibility Toggles */}
            <section
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 5,
                paddingTop: 10,
                borderTop: '1px solid rgba(148,197,255,0.1)',
              }}
            >
              <span
                className="eyebrow"
                style={{ fontSize: 9.5, marginBottom: 2 }}
              >
                Layer Visibility
              </span>
              {LAYER_TOGGLES.map((item) => {
                const enabled = state.layers[item.key];
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => setLayer(item.key, !enabled)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '4.5px 6px',
                      borderRadius: 'var(--radius-xs)',
                      border: 'none',
                      background: 'transparent',
                      color: enabled
                        ? 'var(--text-primary)'
                        : 'var(--text-muted)',
                      fontSize: 11.5,
                      cursor: 'pointer',
                      transition: 'background 140ms ease',
                    }}
                  >
                    <span>{item.label}</span>
                    <span
                      style={{
                        position: 'relative',
                        width: 28,
                        height: 15,
                        borderRadius: 999,
                        background: enabled
                          ? 'rgba(92,225,230,0.42)'
                          : 'rgba(148,197,255,0.14)',
                        border: enabled
                          ? '1px solid rgba(92,225,230,0.7)'
                          : '1px solid rgba(148,197,255,0.2)',
                        transition: 'background 160ms ease',
                      }}
                    >
                      <span
                        style={{
                          position: 'absolute',
                          top: 1.5,
                          left: enabled ? 14 : 2,
                          width: 10,
                          height: 10,
                          borderRadius: '50%',
                          background: enabled ? '#f0feff' : '#8da0c4',
                          transition: 'left 160ms cubic-bezier(0.22, 1, 0.36, 1)',
                        }}
                      />
                    </span>
                  </button>
                );
              })}
            </section>
          </>
        ) : (
          /* Atlas Tree Tab */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <input
              type="text"
              value={treeFilter}
              onChange={(e) => setTreeFilter(e.target.value)}
              placeholder="Filter structures..."
              style={{
                width: '100%',
                padding: '6px 9px',
                borderRadius: 'var(--radius-xs)',
                border: '1px solid rgba(148,197,255,0.16)',
                background: 'rgba(4, 8, 18, 0.55)',
                color: 'var(--text-primary)',
                fontSize: 11.5,
                fontFamily: 'inherit',
                outline: 'none',
              }}
            />

            {TREE_SECTIONS.map((sec) => {
              const items = groupedStructures[sec.category];
              if (items.length === 0 && treeFilter.trim()) return null;
              const isExpanded =
                Boolean(treeFilter.trim()) || Boolean(expandedGroups[sec.category]);
              return (
                <div
                  key={sec.category}
                  style={{
                    borderRadius: 'var(--radius-xs)',
                    border: '1px solid rgba(148,197,255,0.08)',
                    background: 'rgba(148,197,255,0.025)',
                    overflow: 'hidden',
                  }}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedGroups((prev) => ({
                        ...prev,
                        [sec.category]: !prev[sec.category],
                      }))
                    }
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '6px 8px',
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-primary)',
                      fontSize: 11.5,
                      fontWeight: 500,
                      cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    {isExpanded ? (
                      <ChevronDown size={12} style={{ opacity: 0.7 }} />
                    ) : (
                      <ChevronRight size={12} style={{ opacity: 0.7 }} />
                    )}
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        background: sec.dotColor,
                        flexShrink: 0,
                      }}
                    />
                    <span style={{ flex: 1 }}>{sec.title}</span>
                    <span
                      className="font-mono-tabular"
                      style={{ fontSize: 9.5, color: 'var(--text-muted)' }}
                    >
                      {items.length}
                    </span>
                  </button>

                  {isExpanded && (
                    <div
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 1,
                        padding: '0 4px 5px',
                      }}
                    >
                      {items.map((s) => {
                        const selected = state.selectedStructureId === s.id;
                        const lobeHex =
                          s.lobe && LOBE_COLORS[s.lobe]
                            ? LOBE_COLORS[s.lobe]
                            : s.color;
                        return (
                          <button
                            key={s.id}
                            type="button"
                            onClick={() => onSelectStructure(s.id)}
                            style={{
                              width: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '4px 7px',
                              borderRadius: 'var(--radius-xs)',
                              border: selected
                                ? '1px solid rgba(92,225,230,0.4)'
                                : '1px solid transparent',
                              background: selected
                                ? 'rgba(92,225,230,0.13)'
                                : 'transparent',
                              color: selected
                                ? '#f0feff'
                                : 'var(--text-secondary)',
                              fontSize: 11,
                              cursor: 'pointer',
                              textAlign: 'left',
                            }}
                          >
                            <span
                              style={{
                                width: 5,
                                height: 5,
                                borderRadius: '50%',
                                background: lobeHex,
                                opacity: selected ? 1 : 0.78,
                                flexShrink: 0,
                              }}
                            />
                            <span
                              style={{
                                flex: 1,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {s.name}
                            </span>
                            {s.scaleLevel !== 'macro' ? (
                              <span
                                className="font-mono-tabular"
                                style={{
                                  fontSize: 9,
                                  color: 'var(--text-muted)',
                                }}
                              >
                                {SCALE_PRESETS[s.scaleLevel].sizeLabel}
                              </span>
                            ) : s.brodmannAreas?.[0] ? (
                              <span
                                className="font-mono-tabular"
                                style={{
                                  fontSize: 9,
                                  color: 'var(--text-muted)',
                                }}
                              >
                                {s.brodmannAreas[0]}
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </aside>
  );
};

interface SliderRowProps {
  label: string;
  sub?: string;
  valueLabel: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (v: number) => void;
}

const SliderRow: React.FC<SliderRowProps> = ({
  label,
  sub,
  valueLabel,
  min,
  max,
  step,
  value,
  onChange,
}) => (
  <label style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
    <div
      style={{
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 6,
      }}
    >
      <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
        {label}{' '}
        {sub && (
          <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
            ({sub})
          </span>
        )}
      </span>
      <span
        className="font-mono-tabular"
        style={{ fontSize: 10.5, color: 'var(--accent-cyan)' }}
      >
        {valueLabel}
      </span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      onChange={(e) => onChange(parseFloat(e.target.value))}
    />
  </label>
);
