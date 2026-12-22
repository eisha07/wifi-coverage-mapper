import { BUILDINGS } from '../lib/constants.js';
import { buildingName, levelById, plural } from '../lib/format.js';

/** Heat-map tiles from /api/reports/summary. Clicking a tile toggles the building filter. */
export default function CampusMap({ buildings = [], selected = 'all', onSelect }) {
  return (
    <div className="map-layout">
      <div className="campus-map" role="group" aria-label="Campus buildings">
        {BUILDINGS.map((b) => {
          const row = buildings.find((x) => x.building === b.id) || { active: 0, level: null };
          const level = levelById(row.level);
          return (
            <button
              key={b.id}
              type="button"
              className={`map-tile heat-${level ? level.heat : 0}`}
              style={{ gridArea: b.id }}
              aria-pressed={selected === b.id}
              onClick={() => onSelect(selected === b.id ? 'all' : b.id)}
            >
              <strong>{b.name}</strong>
              <span className="tile-count">{plural(row.active, 'active issue')}</span>
              <span className="tile-level">{level ? level.label : 'Clear'}</span>
            </button>
          );
        })}
      </div>
      <aside className="legend card" aria-labelledby="legend-title">
        <h3 id="legend-title">Legend</h3>
        <ul className="legend-list">
          <li><span className="swatch heat-0" aria-hidden="true" />No active issues</li>
          <li><span className="swatch heat-1" aria-hidden="true" />Low</li>
          <li><span className="swatch heat-2" aria-hidden="true" />Medium</li>
          <li><span className="swatch heat-3" aria-hidden="true" />High</li>
          <li><span className="swatch heat-4" aria-hidden="true" />Critical</li>
        </ul>
        <p className="map-status" aria-live="polite">
          {selected === 'all' ? 'Showing all buildings.' : `Issue list filtered to ${buildingName(selected)}. Select it again to show all.`}
        </p>
      </aside>
    </div>
  );
}
