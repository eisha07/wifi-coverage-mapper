import { buildingName } from '../lib/format.js';

export default function StatsBar({ summary, loading }) {
  const t = summary?.totals;
  const items = [
    ['Active reports', t ? String(t.active) : '…'],
    ['Critical', t ? String(t.critical) : '…'],
    ['Avg. speed', t ? (t.avgSpeed === null ? '—' : `${t.avgSpeed} Mbps`) : '…'],
    ['Worst area', summary ? (summary.worstArea ? buildingName(summary.worstArea) : 'None') : '…'],
  ];
  return (
    <dl className="stats" aria-label="Live summary" aria-busy={loading || undefined}>
      {items.map(([term, value]) => (
        <div key={term}>
          <dt>{term}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
