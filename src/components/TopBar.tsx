import React, { useEffect, useRef, useState } from 'react';
import {
  Brain,
  ChevronDown,
  Compass,
  Eye,
  EyeOff,
  Gem,
  GitBranch,
  HelpCircle,
  Layers,
  type LucideIcon,
  RotateCcw,
  Search,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { RenderMode } from '../types/brain';
import { PATHWAYS } from '../data/pathways';
import { GUIDED_TOURS } from '../data/toursAndQuiz';

export interface TopBarProps {
  renderMode: RenderMode;
  activePathwayId: string | null;
  quizActive: boolean;
  activeTourId: string | null;
  cinemaMode: boolean;
  onRenderModeChange: (mode: RenderMode) => void;
  onPathwayChange: (pathwayId: string | null) => void;
  onOpenSearch: () => void;
  onSelectTour: (tourId: string | null) => void;
  onToggleQuiz: () => void;
  onResetCamera: () => void;
  onToggleCinema: () => void;
}

const RENDER_MODES: {
  id: RenderMode;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  tooltip: string;
}[] = [
  {
    id: 'bioluminescent',
    label: 'Bioluminescent',
    shortLabel: 'Bio',
    icon: Sparkles,
    tooltip: 'Bioluminescent Glass Atlas',
  },
  {
    id: 'aurelia',
    label: 'Aurelia',
    shortLabel: 'Gold',
    icon: Gem,
    tooltip: 'Aurelia — 24k Gold Leaf & Obsidian Gallery Edition',
  },
  {
    id: 'realistic',
    label: 'Realistic',
    shortLabel: 'Real',
    icon: Sun,
    tooltip: 'In Vivo Anatomical Realism',
  },
  {
    id: 'parcellation',
    label: 'Parcellation',
    shortLabel: 'Atlas',
    icon: Layers,
    tooltip: 'Desikan-Killiany Functional Parcellation',
  },
  {
    id: 'connectome',
    label: 'Connectome',
    shortLabel: 'DTI',
    icon: GitBranch,
    tooltip: 'DTI White Matter Connectome Glow',
  },
];

export const TopBar: React.FC<TopBarProps> = ({
  renderMode,
  activePathwayId,
  quizActive,
  activeTourId,
  cinemaMode,
  onRenderModeChange,
  onPathwayChange,
  onOpenSearch,
  onSelectTour,
  onToggleQuiz,
  onResetCamera,
  onToggleCinema,
}) => {
  const [pathwayMenuOpen, setPathwayMenuOpen] = useState(false);
  const [tourMenuOpen, setTourMenuOpen] = useState(false);
  const pathwayRef = useRef<HTMLDivElement>(null);
  const tourRef = useRef<HTMLDivElement>(null);

  const activePathway = activePathwayId
    ? PATHWAYS.find((p) => p.id === activePathwayId) ?? null
    : null;
  const activeTour = activeTourId
    ? GUIDED_TOURS.find((t) => t.id === activeTourId) ?? null
    : null;

  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (
        pathwayRef.current &&
        !pathwayRef.current.contains(e.target as Node)
      ) {
        setPathwayMenuOpen(false);
      }
      if (tourRef.current && !tourRef.current.contains(e.target as Node)) {
        setTourMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPathwayMenuOpen(false);
        setTourMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  return (
    <header
      className="hud-layer"
      style={{
        position: 'fixed',
        top: 12,
        left: 16,
        right: 16,
        zIndex: 30,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        pointerEvents: 'none',
      }}
    >
      {/* Left Island: Brand Mark */}
      <div
        className="glass-pill"
        style={{
          pointerEvents: 'auto',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 9,
          padding: '6px 14px 6px 10px',
          height: 40,
          flexShrink: 0,
        }}
      >
        <div
          style={{
            width: 24,
            height: 24,
            borderRadius: '50%',
            background:
              renderMode === 'aurelia'
                ? 'radial-gradient(circle at 35% 30%, rgba(246,201,110,0.48), rgba(217,138,60,0.24) 62%, rgba(12,10,8,0.92))'
                : 'radial-gradient(circle at 35% 30%, rgba(92,225,230,0.45), rgba(167,139,250,0.22) 60%, rgba(10,16,30,0.9))',
            border:
              renderMode === 'aurelia'
                ? '1px solid rgba(246,201,110,0.52)'
                : '1px solid rgba(92,225,230,0.42)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: renderMode === 'aurelia' ? '#fef3c7' : '#e6fdff',
            boxShadow:
              renderMode === 'aurelia'
                ? '0 0 16px rgba(246,201,110,0.34)'
                : '0 0 14px rgba(92,225,230,0.28)',
            transition: 'all 320ms ease',
          }}
        >
          <Brain size={14} strokeWidth={1.9} />
        </div>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 7 }}>
          <span
            style={{
              fontFamily: 'var(--font-mono)',
              fontWeight: 600,
              fontSize: 12,
              letterSpacing: '0.16em',
              color: 'var(--text-primary)',
            }}
          >
            CEREBRUM
          </span>
          <span
            className="cerebrum-hide-sm"
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: 10,
              letterSpacing: '0.1em',
              color:
                renderMode === 'aurelia' ? '#f6c96e' : 'var(--accent-cyan)',
              opacity: 0.86,
              transition: 'color 320ms ease',
            }}
          >
            // 3D ATLAS
          </span>
        </div>
      </div>

      {/* Center Island: Render Mode Segmented Control + Pathway Picker */}
      <div
        className="glass-pill"
        style={{
          pointerEvents: 'auto',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 3,
          padding: 4,
          height: 40,
        }}
      >
        {RENDER_MODES.map((mode) => {
          const Icon = mode.icon;
          const active = renderMode === mode.id;
          const isAurelia = mode.id === 'aurelia';
          return (
            <button
              key={mode.id}
              type="button"
              onClick={() => onRenderModeChange(mode.id)}
              title={mode.tooltip}
              aria-pressed={active}
              className={`hud-btn ${active && !isAurelia ? 'active' : ''}`}
              style={{
                height: 30,
                padding: '0 9px',
                borderRadius: 999,
                fontSize: 11.5,
                gap: 5,
                ...(active && isAurelia
                  ? {
                      background:
                        'linear-gradient(135deg, rgba(246, 201, 110, 0.24), rgba(217, 138, 60, 0.16))',
                      borderColor: 'rgba(246, 201, 110, 0.56)',
                      color: '#fff4d4',
                      boxShadow:
                        '0 0 20px rgba(246, 201, 110, 0.24), inset 0 1px 0 rgba(255, 242, 194, 0.22)',
                    }
                  : !active && isAurelia
                    ? {
                        color: 'rgba(246, 201, 110, 0.82)',
                      }
                    : {}),
              }}
            >
              <Icon size={13} strokeWidth={1.85} />
              <span className="cerebrum-hide-sm">{mode.label}</span>
            </button>
          );
        })}

        <div
          style={{
            width: 1,
            height: 20,
            background: 'rgba(148, 197, 255, 0.16)',
            margin: '0 4px',
          }}
        />

        {/* Pathway Quick-Picker */}
        <div ref={pathwayRef} style={{ position: 'relative' }}>
          <button
            type="button"
            onClick={() => {
              setPathwayMenuOpen((v) => !v);
              setTourMenuOpen(false);
            }}
            className={`hud-btn ${activePathway ? 'active' : ''}`}
            style={{
              height: 30,
              padding: '0 11px',
              borderRadius: 999,
              fontSize: 11.5,
              gap: 6,
              borderColor: activePathway ? `${activePathway.color}66` : undefined,
              background: activePathway ? `${activePathway.color}1f` : undefined,
            }}
            title="Simulate neural circuit pathway"
          >
            <span
              style={{
                width: 7,
                height: 7,
                borderRadius: '50%',
                background: activePathway ? activePathway.color : 'rgba(148,197,255,0.35)',
                boxShadow: activePathway ? `0 0 8px ${activePathway.color}` : 'none',
                flexShrink: 0,
              }}
            />
            <span
              style={{
                maxWidth: 122,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {activePathway ? activePathway.name : 'Pathways'}
            </span>
            <ChevronDown size={13} style={{ opacity: 0.7 }} />
          </button>

          {pathwayMenuOpen && (
            <div
              className="glass-panel-elevated hud-scroll animate-hud-in"
              style={{
                position: 'absolute',
                top: 42,
                right: 0,
                width: 288,
                maxHeight: 400,
                padding: 6,
                zIndex: 45,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '5px 9px 7px',
                }}
              >
                <span className="eyebrow">Functional Circuits</span>
                {activePathway && (
                  <button
                    type="button"
                    onClick={() => {
                      onPathwayChange(null);
                      setPathwayMenuOpen(false);
                    }}
                    className="hud-btn"
                    style={{ padding: '2px 6px', fontSize: 10.5 }}
                  >
                    <X size={11} /> Clear
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  onPathwayChange(null);
                  setPathwayMenuOpen(false);
                }}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 9,
                  padding: '7px 9px',
                  borderRadius: 'var(--radius-sm)',
                  border: '1px solid transparent',
                  background: !activePathway
                    ? 'rgba(148,197,255,0.1)'
                    : 'transparent',
                  color: !activePathway
                    ? 'var(--text-primary)'
                    : 'var(--text-secondary)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontSize: 12,
                  marginBottom: 2,
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: '50%',
                    border: '1px solid rgba(148,197,255,0.45)',
                  }}
                />
                <span>None (Baseline Resting State)</span>
              </button>

              {PATHWAYS.map((p) => {
                const selected = p.id === activePathwayId;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      onPathwayChange(p.id);
                      setPathwayMenuOpen(false);
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      alignItems: 'flex-start',
                      gap: 9,
                      padding: '8px 9px',
                      borderRadius: 'var(--radius-sm)',
                      border: selected
                        ? `1px solid ${p.color}55`
                        : '1px solid transparent',
                      background: selected ? `${p.color}18` : 'transparent',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      transition: 'background 140ms ease',
                      marginBottom: 2,
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        marginTop: 4,
                        background: p.color,
                        boxShadow: `0 0 8px ${p.color}aa`,
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontSize: 12, fontWeight: 500 }}>
                        {p.name}
                      </div>
                      <div
                        style={{
                          fontSize: 10.5,
                          color: 'var(--text-muted)',
                          lineHeight: 1.3,
                          marginTop: 1,
                        }}
                      >
                        {p.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Right Island: Search, Tours, Quiz, Reset, Cinema */}
      <div
        className="glass-pill"
        style={{
          pointerEvents: 'auto',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 3,
          padding: 4,
          height: 40,
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          onClick={onOpenSearch}
          className="hud-btn"
          style={{ height: 30, borderRadius: 999, padding: '0 10px', fontSize: 11.5 }}
          title="Search all structures (Cmd/Ctrl+K)"
        >
          <Search size={13} strokeWidth={1.9} />
          <span className="cerebrum-hide-sm">Search</span>
          <span className="kbd cerebrum-hide-sm">⌘K</span>
        </button>

        {/* Guided Tours dropdown */}
        <div ref={tourRef} style={{ position: 'relative' }}>
          <button
            type="button"
            onClick={() => {
              setTourMenuOpen((v) => !v);
              setPathwayMenuOpen(false);
            }}
            className={`hud-btn ${activeTour ? 'active' : ''}`}
            style={{ height: 30, borderRadius: 999, padding: '0 10px', fontSize: 11.5 }}
            title="Launch guided cross-scale tour"
          >
            <Compass size={13} strokeWidth={1.85} />
            <span className="cerebrum-hide-sm">Tours</span>
          </button>

          {tourMenuOpen && (
            <div
              className="glass-panel-elevated animate-hud-in"
              style={{
                position: 'absolute',
                top: 42,
                right: 0,
                width: 292,
                padding: 6,
                zIndex: 45,
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '5px 9px 7px',
                }}
              >
                <span className="eyebrow">Guided Tours</span>
                {activeTour && (
                  <button
                    type="button"
                    onClick={() => {
                      onSelectTour(null);
                      setTourMenuOpen(false);
                    }}
                    className="hud-btn"
                    style={{ padding: '2px 6px', fontSize: 10.5 }}
                  >
                    <X size={11} /> Exit
                  </button>
                )}
              </div>

              {GUIDED_TOURS.map((tour) => {
                const active = tour.id === activeTourId;
                return (
                  <button
                    key={tour.id}
                    type="button"
                    onClick={() => {
                      onSelectTour(tour.id);
                      setTourMenuOpen(false);
                    }}
                    style={{
                      width: '100%',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 2,
                      padding: '8px 10px',
                      borderRadius: 'var(--radius-sm)',
                      border: active
                        ? '1px solid rgba(92,225,230,0.4)'
                        : '1px solid transparent',
                      background: active
                        ? 'rgba(92,225,230,0.12)'
                        : 'transparent',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      textAlign: 'left',
                      marginBottom: 2,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                      }}
                    >
                      <span style={{ fontSize: 12, fontWeight: 500 }}>
                        {tour.title}
                      </span>
                      <span
                        className="font-mono-tabular"
                        style={{
                          fontSize: 9.5,
                          color: 'var(--accent-cyan)',
                          padding: '1px 6px',
                          borderRadius: 999,
                          background: 'rgba(92,225,230,0.1)',
                          flexShrink: 0,
                        }}
                      >
                        {tour.durationLabel}
                      </span>
                    </div>
                    <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {tour.subtitle}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={onToggleQuiz}
          className={`hud-btn ${quizActive ? 'active' : ''}`}
          style={{ height: 30, borderRadius: 999, padding: '0 10px', fontSize: 11.5 }}
          title="Clinical & Neuroanatomy Quiz"
        >
          <HelpCircle size={13} strokeWidth={1.85} />
          <span className="cerebrum-hide-sm">Quiz</span>
        </button>

        <div
          style={{
            width: 1,
            height: 20,
            background: 'rgba(148, 197, 255, 0.16)',
            margin: '0 2px',
          }}
        />

        <button
          type="button"
          onClick={onResetCamera}
          className="hud-btn"
          style={{ width: 30, height: 30, padding: 0, borderRadius: '50%' }}
          title="Reset camera view (R)"
          aria-label="Reset camera view"
        >
          <RotateCcw size={13} strokeWidth={1.85} />
        </button>

        <button
          type="button"
          onClick={onToggleCinema}
          className={`hud-btn ${cinemaMode ? 'active' : ''}`}
          style={{ width: 30, height: 30, padding: 0, borderRadius: '50%' }}
          title="Toggle Cinema Mode (H)"
          aria-label="Toggle Cinema Mode"
        >
          {cinemaMode ? (
            <Eye size={13} strokeWidth={1.85} />
          ) : (
            <EyeOff size={13} strokeWidth={1.85} />
          )}
        </button>
      </div>
    </header>
  );
};
