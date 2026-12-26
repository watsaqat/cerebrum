import React, { useMemo } from 'react';
import type { ProjectedLabel, StructureCategory } from '../types/brain';

export interface FloatingLabelsProps {
  labels: ProjectedLabel[];
  visible: boolean;
}

const CATEGORY_DOT_COLORS: Record<StructureCategory, string> = {
  cortical: '#5ce1e6',
  subcortical: '#fbbf24',
  tract: '#a78bfa',
  layer: '#6ea8fe',
  neuron: '#34d399',
  synapse: '#f472b6',
};

interface PlacedBox {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

function overlaps(a: PlacedBox, b: PlacedBox): boolean {
  return !(a.x2 < b.x1 || a.x1 > b.x2 || a.y2 < b.y1 || a.y1 > b.y2);
}

const MAX_LABELS = 10;

export const FloatingLabels: React.FC<FloatingLabelsProps> = ({
  labels,
  visible,
}) => {
  const placedLabels = useMemo(() => {
    if (!visible || labels.length === 0) return [];

    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;

    // Keep badges clear of TopBar and screen margins
    const marginX = 36;
    const topSafe = 66;
    const bottomSafe = 28;

    const candidates = labels
      .filter(
        (l) =>
          l.visible &&
          l.x >= marginX &&
          l.x <= vw - marginX &&
          l.y >= topSafe &&
          l.y <= vh - bottomSafe,
      )
      // Selected labels always win collision checks
      .sort((a, b) => Number(b.selected) - Number(a.selected));

    const boxes: PlacedBox[] = [];
    const result: ProjectedLabel[] = [];

    for (const label of candidates) {
      if (result.length >= MAX_LABELS && !label.selected) continue;

      const estWidth = Math.min(180, Math.max(66, label.name.length * 6.4 + 26));
      const estHeight = 24;
      const box: PlacedBox = {
        x1: label.x - estWidth / 2 - 4,
        y1: label.y - estHeight / 2 - 3,
        x2: label.x + estWidth / 2 + 4,
        y2: label.y + estHeight / 2 + 3,
      };

      const collides = boxes.some((other) => overlaps(box, other));
      if (!collides || label.selected) {
        boxes.push(box);
        result.push(label);
      }
    }

    return result;
  }, [labels, visible]);

  if (!visible || placedLabels.length === 0) return null;

  return (
    <div
      className="hud-layer"
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10,
        pointerEvents: 'none',
        overflow: 'hidden',
      }}
    >
      {placedLabels.map((label) => {
        const dotColor = CATEGORY_DOT_COLORS[label.category] ?? '#5ce1e6';
        return (
          <div
            key={label.id}
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              transform: `translate3d(${Math.round(label.x)}px, ${Math.round(label.y)}px, 0) translate(-50%, -50%)`,
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: label.selected ? '3px 9px' : '2px 7px',
              borderRadius: 999,
              background: label.selected
                ? 'rgba(12, 22, 42, 0.86)'
                : 'rgba(8, 13, 25, 0.56)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
              border: label.selected
                ? `1px solid ${dotColor}aa`
                : '1px solid rgba(148, 197, 255, 0.16)',
              boxShadow: label.selected
                ? `0 0 16px ${dotColor}44, 0 4px 12px rgba(0,0,0,0.4)`
                : '0 2px 8px rgba(0,0,0,0.32)',
              color: label.selected ? '#f4feff' : 'rgba(226, 236, 255, 0.86)',
              fontSize: label.selected ? 11 : 10,
              fontWeight: label.selected ? 600 : 500,
              letterSpacing: '0.015em',
              whiteSpace: 'nowrap',
              willChange: 'transform',
              transition: 'border-color 180ms ease, background 180ms ease',
            }}
          >
            <span
              style={{
                width: label.selected ? 6 : 5,
                height: label.selected ? 6 : 5,
                borderRadius: '50%',
                background: dotColor,
                boxShadow: `0 0 6px ${dotColor}`,
                flexShrink: 0,
              }}
            />
            <span>{label.name}</span>
          </div>
        );
      })}
    </div>
  );
};
