import { Link } from 'react-router';
import { api } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { ISSUE_TYPES } from '../lib/constants.js';
import { buildingName } from '../lib/format.js';
import { AsyncState, Badge } from '../components/ui.jsx';

/** One-hue horizontal meter inside a table cell. The number is always printed next to it. */
function Meter({ value, max, label }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <span className="meter" title={label}>
      <span className="meter-track" aria-hidden="true"><span className="meter-fill" style={{ width: `${pct}%` }} /></span>
      <span className="meter-value">{value}</span>
    </span>
  );
}

export default function SummaryPage() {
  const { data, error, loading, reload } = useApi((signal) => api('/reports/summary', { signal }), []);
  const t = data?.totals;
  const buildings = data ? [...data.buildings].sort((a, b) => b.totalSeverity - a.totalSeverity || b.active - a.active) : [];
  const maxActive = Math.max(0, ...buildings.map((b) => b.active));
  const maxType = Math.max(0, ...(data?.types ?? []).map((x) => x.active));

  const tiles = t && [
    ['Active', t.active, 'open + in progress'],
    ['Critical', t.critical, 'score 70 or more'],
    ['In progress', t['in-progress'], 'assigned to IT'],
    ['Resolved this week', t.resolvedLastWeek, `${t.resolved} resolved in total`],
    ['Avg. time to fix', t.avgHoursToResolve === null ? '—' : `${t.avgHoursToResolve} h`, 'from report to resolved'],
    ['Avg. speed', t.avgSpeed === null ? '—' : `${t.avgSpeed} Mbps`, 'across active reports'],
  ];

  return (
    <section className="section" aria-labelledby="summary-title">
      <div className="container">
        <header className="section-head">
          <h1 id="summary-title" className="page-title">Coverage summary</h1>
          <p>Computed live on the server with a MongoDB aggregation pipeline. Buildings are ranked by total severity of their active issues.</p>
        </header>

        <AsyncState loading={loading} error={error} onRetry={reload} empty={t && t.active + t.resolved === 0}
          emptyTitle="No reports yet" emptyText="The summary fills in once reports come in."
          emptyAction={<Link className="btn btn-primary btn-small" to="/report/new">Report a problem</Link>}>
          {data && (
            <>
              <dl className="kpi-grid">
                {tiles.map(([label, value, sub]) => (
                  <div key={label} className="card kpi">
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                    <dd className="hint">{sub}</dd>
                  </div>
                ))}
              </dl>

              <div className="summary-grid">
                <section className="card" aria-labelledby="by-building">
                  <h2 id="by-building" className="h3">By building</h2>
                  <div className="table-scroll">
                    <table className="data-table">
                      <caption className="visually-hidden">Active WiFi issues per building, worst first</caption>
                      <thead>
                        <tr>
                          <th scope="col">Building</th>
                          <th scope="col">Active issues</th>
                          <th scope="col">Critical</th>
                          <th scope="col">Worst</th>
                          <th scope="col" className="num">Avg. speed</th>
                          <th scope="col" className="num">Confirmations</th>
                        </tr>
                      </thead>
                      <tbody>
                        {buildings.map((b) => (
                          <tr key={b.building}>
                            <th scope="row"><Link to={`/?building=${b.building}`}>{buildingName(b.building)}</Link></th>
                            <td><Meter value={b.active} max={maxActive} label={`${b.active} active issues`} /></td>
                            <td className="num">{b.critical}</td>
                            <td>{b.level ? <Badge level={b.level} score={b.worstSeverity} /> : <span className="hint">Clear</span>}</td>
                            <td className="num">{b.avgSpeed === null ? '—' : `${b.avgSpeed} Mbps`}</td>
                            <td className="num">{b.confirms}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                <section className="card" aria-labelledby="by-type">
                  <h2 id="by-type" className="h3">By issue type</h2>
                  <div className="table-scroll">
                  <table className="data-table">
                    <caption className="visually-hidden">Active WiFi issues per issue type</caption>
                    <thead>
                      <tr><th scope="col">Type</th><th scope="col">Active</th><th scope="col" className="num">Avg. score</th></tr>
                    </thead>
                    <tbody>
                      {data.types.map((x) => (
                        <tr key={x.type}>
                          <th scope="row"><Link to={`/?type=${x.type}`}>{ISSUE_TYPES[x.type].label}</Link></th>
                          <td><Meter value={x.active} max={maxType} label={`${x.active} active`} /></td>
                          <td className="num">{x.avgSeverity ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  </div>
                </section>
              </div>
            </>
          )}
        </AsyncState>
      </div>
    </section>
  );
}
