// Small presentational building blocks used across pages.
import { LEVELS, STATUS_LABELS } from '../lib/constants.js';

/** Live-region message. tone: info | success | error */
export function Message({ children, tone = 'info', id }) {
  return (
    <p className="form-message" data-tone={tone} role={tone === 'error' ? 'alert' : 'status'} aria-live="polite" id={id}>
      {children}
    </p>
  );
}

/** Severity or status pill. Pass `level` (low…critical) or `status`. Text is always shown, so colour is never the only signal. */
export function Badge({ level, status, score }) {
  if (status) {
    const look = { resolved: 'resolved', 'in-progress': 'progress', open: 'open' }[status];
    return <span className="badge" data-level={look}>{STATUS_LABELS[status]}</span>;
  }
  const l = LEVELS.find((x) => x.id === level);
  if (!l) return <span className="badge">Clear</span>;
  return <span className="badge" data-level={l.id}>{score === undefined ? l.label : `${l.label} · ${score}`}</span>;
}

export function SignalBars({ count }) {
  return (
    <span className="bars" data-bars={count} role="img" aria-label={`${count} of 4 bars`}>
      <i /><i /><i /><i />
    </span>
  );
}

/**
 * The shared loading / error / empty wrapper. Renders children only on success with data.
 *   <AsyncState loading error empty={list.length === 0} onRetry emptyTitle emptyText emptyAction>
 */
export function AsyncState({ loading, error, empty, onRetry, loadingText = 'Loading…', emptyTitle = 'Nothing to show', emptyText, emptyAction, children }) {
  if (loading) {
    return (
      <div className="state-card card" role="status" aria-live="polite" aria-busy="true">
        <span className="spinner" aria-hidden="true" />
        <p>{loadingText}</p>
      </div>
    );
  }
  if (error) {
    return (
      <div className="state-card card state-error" role="alert">
        <h3>Couldn&apos;t load this</h3>
        <p>{error.message}</p>
        {onRetry && <button type="button" className="btn btn-primary btn-small" onClick={() => onRetry()}>Try again</button>}
      </div>
    );
  }
  if (empty) {
    return (
      <div className="state-card card">
        <h3>{emptyTitle}</h3>
        {emptyText && <p>{emptyText}</p>}
        {emptyAction}
      </div>
    );
  }
  return children;
}

/** Labelled form field with an optional hint and error text wired up for screen readers. */
export function Field({ id, label, hint, error, wide, optional, children }) {
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined;
  return (
    <div className={`field${wide ? ' field-wide' : ''}`}>
      <label htmlFor={id}>
        {label} {optional && <span className="optional">(optional)</span>}
      </label>
      {typeof children === 'function' ? children({ id, 'aria-describedby': describedBy, 'aria-invalid': error ? true : undefined }) : children}
      {hint && <small id={`${id}-hint`} className="hint">{hint}</small>}
      {error && <small id={`${id}-error`} className="field-error">{error}</small>}
    </div>
  );
}
