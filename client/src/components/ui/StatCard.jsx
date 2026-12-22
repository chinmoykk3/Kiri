import { Card } from './Card.jsx';

export function StatCard({ label, value, context, variant = 'white', className = '' }) {
  return (
    <Card variant={variant} className={`stat-card ${className}`.trim()}>
      <p className="section-label">{label}</p>
      <p className="stat-number">{value}</p>
      {context && <p className="mono-meta stat-context">{context}</p>}
    </Card>
  );
}
