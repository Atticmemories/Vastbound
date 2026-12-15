import React from 'react';
import type { RubricCriterion } from '../types/vastbound';

interface RubricRadarChartProps {
  criteria: RubricCriterion[];
  scores: Record<string, number>;
  accentColor?: string;
  centerLabel?: string;
  size?: number;
}

export const RubricRadarChart: React.FC<RubricRadarChartProps> = ({
  criteria,
  scores,
  accentColor = 'var(--vb-accent)',
  centerLabel,
  size = 248,
}) => {
  if (criteria.length < 3) {
    return (
      <div className="space-y-2.5 py-2">
        {criteria.map((c) => {
          const val = Math.max(0, Math.min(10, scores[c.id] ?? 0));
          return (
            <div key={c.id} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[var(--vb-muted)]">{c.label}</span>
                <span className="font-mono-num font-semibold text-[var(--vb-text)]">{val.toFixed(1)}</span>
              </div>
              <div className="h-1.5 w-full overflow-hidden bg-[var(--vb-border)]" style={{ borderRadius: '3px' }}>
                <div
                  className="h-full transition-all duration-300"
                  style={{ width: `${Math.max(4, val * 10)}%`, backgroundColor: accentColor }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  const cx = 160;
  const cy = 128;
  const maxR = 74;
  const rings = [0.25, 0.5, 0.75, 1];
  const count = criteria.length;

  const pointAt = (index: number, ratio: number): [number, number] => {
    const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
    return [cx + Math.cos(angle) * maxR * ratio, cy + Math.sin(angle) * maxR * ratio];
  };

  const polygonPoints = criteria
    .map((c, idx) => {
      const val = Math.max(0, Math.min(10, scores[c.id] ?? 0));
      const [x, y] = pointAt(idx, val / 10);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="flex flex-col items-center">
      <svg
        viewBox="0 0 320 256"
        style={{ width: '100%', maxWidth: `${size + 72}px`, height: 'auto' }}
        role="img"
        aria-label="Weighted rating rubric radar chart"
        className="overflow-visible select-none"
      >
        {/* Concentric archival polygon grid rings */}
        {rings.map((ratio) => {
          const ringPts = criteria
            .map((_, idx) => {
              const [x, y] = pointAt(idx, ratio);
              return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
          return (
            <polygon
              key={ratio}
              points={ringPts}
              fill="none"
              stroke="var(--vb-border-strong)"
              strokeWidth={ratio === 1 ? 1.15 : 0.75}
              strokeDasharray={ratio === 1 ? undefined : '2 3'}
              opacity={ratio === 1 ? 0.85 : 0.6}
            />
          );
        })}

        {/* Radial spokes */}
        {criteria.map((c, idx) => {
          const [x, y] = pointAt(idx, 1);
          return (
            <line
              key={c.id}
              x1={cx}
              y1={cy}
              x2={x}
              y2={y}
              stroke="var(--vb-border-strong)"
              strokeWidth={0.75}
              opacity={0.65}
            />
          );
        })}

        {/* Filled score polygon */}
        <polygon
          points={polygonPoints}
          fill={accentColor}
          fillOpacity={0.22}
          stroke={accentColor}
          strokeWidth={2}
          strokeLinejoin="round"
        />

        {/* Vertex points */}
        {criteria.map((c, idx) => {
          const val = Math.max(0, Math.min(10, scores[c.id] ?? 0));
          const [x, y] = pointAt(idx, val / 10);
          return (
            <circle
              key={c.id}
              cx={x}
              cy={y}
              r={3.5}
              fill={accentColor}
              stroke="var(--vb-surface)"
              strokeWidth={1.5}
            />
          );
        })}

        {/* Center weighted score readout */}
        {centerLabel && (
          <text
            x={cx}
            y={cy + 4}
            textAnchor="middle"
            fill="var(--vb-text)"
            className="font-mono-num"
            style={{ fontSize: '12px', fontWeight: 700 }}
          >
            {centerLabel}
          </text>
        )}

        {/* Axis labels + tabular scores */}
        {criteria.map((c, idx) => {
          const val = Math.max(0, Math.min(10, scores[c.id] ?? 0));
          const [lx, ly] = pointAt(idx, 1.24);
          const dx = lx - cx;
          const anchor: 'start' | 'middle' | 'end' =
            Math.abs(dx) < 12 ? 'middle' : dx > 0 ? 'start' : 'end';
          const shortLabel = c.label.length > 16 ? `${c.label.slice(0, 15)}…` : c.label;
          const dyOffset = ly < cy - 55 ? -4 : ly > cy + 55 ? 8 : 0;

          return (
            <g key={c.id}>
              <text
                x={lx}
                y={ly + dyOffset}
                textAnchor={anchor}
                fill="var(--vb-muted)"
                style={{ fontSize: '10px', fontWeight: 500 }}
              >
                {shortLabel}
              </text>
              <text
                x={lx}
                y={ly + dyOffset + 12}
                textAnchor={anchor}
                fill="var(--vb-text)"
                className="font-mono-num"
                style={{ fontSize: '10px', fontWeight: 600 }}
              >
                {val.toFixed(1)}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
};
