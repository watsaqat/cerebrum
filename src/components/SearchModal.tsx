import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CornerDownLeft, Search, X } from 'lucide-react';
import {
  SCALE_PRESETS,
  type AnatomicalStructure,
  type ScaleLevel,
} from '../types/brain';
import { ALL_STRUCTURES } from '../data/neuroanatomy';

export interface SearchModalProps {
  open: boolean;
  onClose: () => void;
  onSelectStructure: (id: string) => void;
}

const SCALE_FILTERS: { id: ScaleLevel | 'all'; label: string }[] = [
  { id: 'all', label: 'All Scales' },
  { id: 'macro', label: 'Whole Brain' },
  { id: 'column', label: 'Cortical Layers' },
  { id: 'neuron', label: 'Neuron' },
  { id: 'synapse', label: 'Synapse' },
];

function scoreStructure(s: AnatomicalStructure, q: string): number {
  if (!q) return 1;
  const name = s.name.toLowerCase();
  const latin = s.latinName.toLowerCase();
  const id = s.id.toLowerCase();
  const ba = (s.brodmannAreas ?? []).join(' ').toLowerCase();
  const lobe = (s.lobe ?? '').toLowerCase();
  const summary = s.summary.toLowerCase();
  const clinical = s.clinicalSignificance.toLowerCase();

  if (name === q || id === q) return 120;
  if (name.startsWith(q)) return 95;
  if (latin.startsWith(q)) return 82;
  if (ba.includes(q)) return 76;
  if (name.includes(q)) return 68;
  if (latin.includes(q)) return 52;
  if (lobe.includes(q) || s.category.includes(q)) return 40;
  if (summary.includes(q)) return 24;
  if (clinical.includes(q)) return 16;
  return 0;
}

export const SearchModal: React.FC<SearchModalProps> = ({
  open,
  onClose,
  onSelectStructure,
}) => {
  const [query, setQuery] = useState('');
  const [scaleFilter, setScaleFilter] = useState<ScaleLevel | 'all'>('all');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setScaleFilter('all');
      requestAnimationFrame(() => inputRef.current?.focus());
    }
  }, [open]);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_STRUCTURES.filter(
      (s) => scaleFilter === 'all' || s.scaleLevel === scaleFilter,
    )
      .map((s) => ({ structure: s, score: scoreStructure(s, q) }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) =>
        b.score !== a.score
          ? b.score - a.score
          : a.structure.name.localeCompare(b.structure.name),
      )
      .slice(0, 40)
      .map((entry) => entry.structure);
  }, [query, scaleFilter]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, scaleFilter]);

  useEffect(() => {
    if (!open || !listRef.current) return;
    const item = listRef.current.querySelector<HTMLButtonElement>(
      `[data-search-idx="${activeIndex}"]`,
    );
    item?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) =>
          results.length === 0 ? 0 : (prev + 1) % results.length,
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          results.length === 0
            ? 0
            : (prev - 1 + results.length) % results.length,
        );
      } else if (e.key === 'Enter' && results[activeIndex]) {
        e.preventDefault();
        onSelectStructure(results[activeIndex].id);
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, results, activeIndex, onClose, onSelectStructure]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Search brain structures"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 60,
        display: 'flex',
        alignItems: 'flex-start',
        justifyContent: 'center',
        paddingTop: '11vh',
        background: 'rgba(3, 6, 15, 0.58)',
        backdropFilter: 'blur(8px)',
        WebkitBackdropFilter: 'blur(8px)',
      }}
    >
      <div
        className="glass-panel-elevated animate-hud-in"
        style={{
          width: 580,
          maxWidth: 'calc(100vw - 28px)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          maxHeight: '72vh',
        }}
      >
        {/* Search Input Row */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            padding: '12px 14px',
            borderBottom: '1px solid rgba(148,197,255,0.12)',
          }}
        >
          <Search
            size={16}
            style={{ color: 'var(--accent-cyan)', flexShrink: 0 }}
          />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search structures, Brodmann areas, Latin names, lesions..."
            style={{
              flex: 1,
              background: 'transparent',
              border: 'none',
              outline: 'none',
              color: 'var(--text-primary)',
              fontSize: 13.5,
              fontFamily: 'inherit',
            }}
          />
          <span className="kbd">ESC</span>
          <button
            type="button"
            onClick={onClose}
            className="hud-btn"
            style={{ width: 26, height: 26, padding: 0, borderRadius: '50%' }}
            aria-label="Close search"
          >
            <X size={14} />
          </button>
        </div>

        {/* Scale Filter Chips */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 5,
            padding: '8px 12px',
            borderBottom: '1px solid rgba(148,197,255,0.08)',
            flexWrap: 'wrap',
          }}
        >
          {SCALE_FILTERS.map((f) => {
            const active = scaleFilter === f.id;
            return (
              <button
                key={f.id}
                type="button"
                onClick={() => setScaleFilter(f.id)}
                className={`hud-btn ${active ? 'active' : ''}`}
                style={{
                  padding: '3px 9px',
                  fontSize: 11,
                  borderRadius: 999,
                }}
              >
                {f.label}
              </button>
            );
          })}
          <span
            className="font-mono-tabular"
            style={{
              marginLeft: 'auto',
              fontSize: 10,
              color: 'var(--text-muted)',
            }}
          >
            {results.length} found
          </span>
        </div>

        {/* Results */}
        <div
          ref={listRef}
          className="hud-scroll"
          style={{ padding: 6, flex: 1, minHeight: 160 }}
        >
          {results.length === 0 ? (
            <div
              style={{
                padding: '32px 16px',
                textAlign: 'center',
                color: 'var(--text-muted)',
                fontSize: 12.5,
              }}
            >
              No matching structures for “{query}”.
            </div>
          ) : (
            results.map((s, idx) => {
              const active = idx === activeIndex;
              const preset = SCALE_PRESETS[s.scaleLevel];
              return (
                <button
                  key={s.id}
                  type="button"
                  data-search-idx={idx}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    onSelectStructure(s.id);
                    onClose();
                  }}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 10,
                    padding: '8px 10px',
                    borderRadius: 'var(--radius-sm)',
                    border: active
                      ? '1px solid rgba(92,225,230,0.34)'
                      : '1px solid transparent',
                    background: active
                      ? 'rgba(92,225,230,0.11)'
                      : 'transparent',
                    cursor: 'pointer',
                    textAlign: 'left',
                    color: 'var(--text-primary)',
                    marginBottom: 2,
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: '50%',
                      background: s.color,
                      boxShadow: `0 0 8px ${s.color}99`,
                      flexShrink: 0,
                    }}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        gap: 7,
                      }}
                    >
                      <span
                        style={{
                          fontSize: 12.5,
                          fontWeight: 500,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {s.name}
                      </span>
                      <span
                        className="font-latin"
                        style={{
                          fontSize: 11.5,
                          color: 'var(--text-muted)',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {s.latinName}
                      </span>
                    </div>
                    <div
                      style={{
                        fontSize: 10.5,
                        color: 'var(--text-secondary)',
                        opacity: 0.8,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {s.lobe ? `${s.lobe} · ` : ''}
                      {s.category}
                      {s.brodmannAreas && s.brodmannAreas.length > 0
                        ? ` · ${s.brodmannAreas.slice(0, 3).join(', ')}`
                        : ''}
                    </div>
                  </div>
                  <span
                    className="font-mono-tabular"
                    style={{
                      fontSize: 9.5,
                      color: 'var(--text-muted)',
                      padding: '2px 6px',
                      borderRadius: 999,
                      background: 'rgba(148,197,255,0.08)',
                      flexShrink: 0,
                    }}
                  >
                    {preset.sizeLabel}
                  </span>
                  {active && (
                    <CornerDownLeft
                      size={12}
                      style={{ color: 'var(--accent-cyan)', flexShrink: 0 }}
                    />
                  )}
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hint */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: '7px 14px',
            borderTop: '1px solid rgba(148,197,255,0.09)',
            fontSize: 10.5,
            color: 'var(--text-muted)',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span className="kbd">↑</span>
            <span className="kbd">↓</span> Navigate
          </span>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <span className="kbd">↵</span> Fly to structure
          </span>
          <span style={{ marginLeft: 'auto' }}>
            {ALL_STRUCTURES.length} indexed landmarks
          </span>
        </div>
      </div>
    </div>
  );
};
