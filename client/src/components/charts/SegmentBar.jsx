import { formatPaise } from '../../utils/money.js';

const SEGMENT_COLORS = [
  'var(--green)',
  'var(--blue)',
  'var(--yellow)',
  'var(--blue-dark)',
  'var(--amber)',
];

export function SegmentBar({ segments = [], emptyText = 'No paid revenue yet.' }) {
  const visible = segments.slice(0, 5);
  const total = visible.reduce((sum, item) => sum + item.valuePaise, 0);

  if (visible.length === 0 || total <= 0) {
    return <p className="muted-copy">{emptyText}</p>;
  }

  return (
    <div className="stack-md">
      <div className="segment-track" role="img" aria-label="Revenue distribution bar">
        {visible.map((segment, idx) => {
          const pct = (segment.valuePaise / total) * 100;
          return (
            <div
              key={segment.key || segment.label}
              className="segment-piece"
              style={{
                width: `${pct}%`,
                backgroundColor: SEGMENT_COLORS[idx % SEGMENT_COLORS.length],
              }}
              title={`${segment.label}: ${formatPaise(segment.valuePaise)}`}
            />
          );
        })}
      </div>

      <ul className="segment-legend">
        {visible.map((segment, idx) => {
          const pct = Math.round((segment.valuePaise / total) * 100);
          return (
            <li key={segment.key || segment.label} className="segment-legend-item">
              <span
                className="legend-swatch"
                style={{ backgroundColor: SEGMENT_COLORS[idx % SEGMENT_COLORS.length] }}
                aria-hidden="true"
              />
              <span className="legend-label">{segment.label}</span>
              <span className="mono-meta legend-value">
                {formatPaise(segment.valuePaise)} ({pct}%)
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
