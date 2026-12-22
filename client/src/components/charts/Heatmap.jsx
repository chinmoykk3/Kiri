const LEVEL_COLORS = ['#E5E2D9', '#D0EBDD', '#8CCBA6', '#4BA774', '#168344'];

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  day: 'numeric',
  month: 'short',
});

function formatDateKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getLevel(count, maxCount) {
  if (count <= 0) return 0;
  if (maxCount <= 1) return 4;
  const ratio = count / maxCount;
  if (ratio <= 0.25) return 1;
  if (ratio <= 0.5) return 2;
  if (ratio <= 0.75) return 3;
  return 4;
}

export function Heatmap({ data = [] }) {
  const countMap = new Map(data.map((row) => [row.date, row.count]));
  const maxCount = Math.max(0, ...data.map((row) => row.count));

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const cells = [];
  for (let offset = 363; offset >= 0; offset -= 1) {
    const day = new Date(today);
    day.setDate(today.getDate() - offset);
    const key = formatDateKey(day);
    const count = countMap.get(key) || 0;
    const label = `${dateFormatter.format(day)}: ${count} order${count === 1 ? '' : 's'}`;
    cells.push({
      key,
      count,
      label,
      level: getLevel(count, maxCount),
    });
  }

  const activeDays = cells.filter((cell) => cell.count > 0);

  return (
    <div className="stack-sm">
      <div className="heatmap-scroll">
        <div className="heatmap-grid" aria-hidden="true">
          {cells.map((cell) => (
            <span
              key={cell.key}
              className="heatmap-cell"
              style={{ backgroundColor: LEVEL_COLORS[cell.level] }}
              title={cell.label}
            />
          ))}
        </div>
      </div>

      <ul className="sr-only">
        {activeDays.length === 0 ? (
          <li>No orders recorded in the past year.</li>
        ) : (
          activeDays.map((cell) => <li key={cell.key}>{cell.label}</li>)
        )}
      </ul>

      <div className="heatmap-legend" aria-hidden="true">
        <span className="mono-meta">Less</span>
        {LEVEL_COLORS.map((color) => (
          <span key={color} className="heatmap-cell" style={{ backgroundColor: color }} />
        ))}
        <span className="mono-meta">More</span>
      </div>
    </div>
  );
}
