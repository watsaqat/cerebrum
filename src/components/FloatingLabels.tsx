import React, { useMemo } from 'react';
import type {
  ProjectedLabel,
  RenderMode,
  ScaleLevel,
  StructureCategory,
} from '../types/brain';

export interface FloatingLabelsProps {
  labels: ProjectedLabel[];
  visible: boolean;
  scaleLevel?: ScaleLevel;
  renderMode?: RenderMode;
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

export const FloatingLabels: React.FC<FloatingLabelsProps> = ({
  labels,
  visible,
  scaleLevel,
  renderMode,
}) => {
  const isAurelia = renderMode === 'aurelia';

  const placedLabels = useMemo(() => {
    if (!visible || labels.length === 0) return [];

    const vw = typeof window !== 'undefined' ? window.innerWidth : 1440;
    const vh = typeof window !== 'undefined' ? window.innerHeight : 900;

    // Infer macro scale if scaleLevel prop is omitted so the brain sculpture stays uncluttered
    const isMacro =
      scaleLevel === 'macro' ||
      (scaleLevel === undefined &&
        labels.some(
          (l) =>
            l.category === 'cortical' ||
            l.category === 'subcortical' ||
            l.category === 'tract',
        ));
    const maxLabels = isMacro ? 7 : 9;

    // Generous viewport safe margins keeping callouts clear of TopBar and edges
    const marginX = 48;
    const topSafe = 74;
    const bottomSafe = 38;

    const candidates = labels
      .filter(
        (l) =>
          l.visible &&
          l.x >= marginX &&
          l.x <= vw - marginX &&
          l.y >= topSafe &&
          l.y <= vh - bottomSafe,
      )
      // Selected labels always win collision priority
      .sort((a, b) => Number(b.selected) - Number(a.selected));

    const boxes: PlacedBox[] = [];
    const result: ProjectedLabel[] = [];

    for (const label of candidates) {
      if (result.length >= maxLabels && !label.selected) continue;

      const estWidth = Math.min(188, Math.max(70, label.name.length * 6.5 + 30));
      const estHeight = 28;
      const padX = isMacro ? 14 : 9;
      const padY = isMacro ? 10 : 6;
      const box: PlacedBox = {
        x1: label.x - estWidth / 2 - padX,
        y1: label.y - estHeight / 2 - padY,
        x2: label.x + estWidth / 2 + padX,
        y2: label.y + estHeight / 2 + padY,
      };

      const collides = boxes.some((other) => overlaps(box, other));
      if (!collides || label.selected) {
        boxes.push(box);
        result.push(label);
      }
    }

    return result;
  }, [labels, visible, scaleLevel]);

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
        const baseColor = CATEGORY_DOT_COLORS[label.category] ?? '#5ce1e6';
        const dotColor =
          isAurelia &&
          (label.category === 'cortical' || label.category === 'tract')
            ? '#f6c96e'
            : baseColor;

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
              gap: 6,
              padding: label.selected ? '3.5px 10px 3.5px 8px' : '2.5px 8px 2.5px 7px',
              borderRadius: 999,
              background: label.selected
                ? 'rgba(8, 12, 24, 0.72)'
                : 'rgba(6, 10, 22, 0.42)',
              backdropFilter: 'blur(10px)',
              WebkitBackdropFilter: 'blur(10px)',
              border: label.selected
                ? `1px solid ${dotColor}88`
                : '1px solid rgba(255, 255, 255, 0.10)',
              boxShadow: label.selected
                ? `0 0 18px ${dotColor}30, 0 4px 16px rgba(0,0,0,0.38)`
                : '0 2px 10px rgba(0,0,0,0.24)',
              color: label.selected
                ? '#f8fbff'
                : isAurelia
                  ? 'rgba(255, 246, 224, 0.84)'
                  : 'rgba(226, 236, 255, 0.80)',
              fontSize: label.selected ? 10.5 : 9.5,
              fontWeight: label.selected ? 600 : 500,
              letterSpacing: '0.03em',
              whiteSpace: 'nowrap',
              willChange: 'transform',
              transition:
                'border-color 220ms ease, background 220ms ease, color 220ms ease',
            }}
          >
            {/* Luminous beacon dot with delicate outer halo ring */}
            <span
              style={{
                position: 'relative',
                width: label.selected ? 10 : 9,
                height: label.selected ? 10 : 9,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '50%',
                  border: `1px solid ${dotColor}${label.selected ? '88' : '44'}`,
                  background: `${dotColor}18`,
                }}
              />
              <span
                style={{
                  width: label.selected ? 4.5 : 4,
                  height: label.selected ? 4.5 : 4,
                  borderRadius: '50%',
                  background: dotColor,
                  boxShadow: `0 0 6px ${dotColor}`,
                }}
              />
            </span>
            <span>{label.name}</span>
          </div>
        );
      })}
    </div>
  );
};
