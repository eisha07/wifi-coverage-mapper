import { describe, expect, test, vi, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import IssueCard from '../components/IssueCard.jsx';
import ProtectedRoute from '../components/ProtectedRoute.jsx';
import { AsyncState } from '../components/ui.jsx';
import { AuthProvider } from '../context/AuthContext.jsx';
import { calculateSeverity, levelFor } from '../lib/format.js';

const report = (can = {}, extra = {}) => ({
  id: 'r1', building: 'seecs', floor: 2, spot: 'Lab 3', type: 'drops', bars: 1, speed: 2.4,
  observedAt: new Date().toISOString(), device: 'laptop', note: 'Drops a lot', status: 'open', confirms: 2,
  severity: 87, level: 'critical', assignedTo: null, mine: false, confirmedByMe: false,
  can: { confirm: false, edit: false, delete: false, triage: false, comment: false, ...can }, ...extra,
});

const renderCard = (r, props = {}) => render(
  <MemoryRouter><ul><IssueCard report={r} onConfirm={vi.fn()} onDelete={vi.fn()} signedIn {...props} /></ul></MemoryRouter>,
);

describe('IssueCard role-aware actions', () => {
  test('a visitor without permissions sees no edit/delete/confirm buttons', () => {
    renderCard(report(), { signedIn: false });
    expect(screen.queryByRole('button', { name: /me too/i })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(screen.getByRole('link', { name: /sign in to confirm/i })).toBeInTheDocument();
  });

  test('the owner sees Edit and Delete but not Me too', () => {
    renderCard(report({ edit: true, delete: true, comment: true }, { mine: true }));
    expect(screen.getByRole('link', { name: 'Edit' })).toHaveAttribute('href', '/report/r1/edit');
    expect(screen.getByRole('button', { name: 'Delete' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /me too/i })).toBeNull();
  });

  test('another signed-in user can confirm, and the click calls onConfirm', async () => {
    const onConfirm = vi.fn();
    renderCard(report({ confirm: true }), { onConfirm });
    await userEvent.click(screen.getByRole('button', { name: /i have this problem too/i }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  test('IT staff get a Triage link; severity is shown as text, not colour alone', () => {
    renderCard(report({ triage: true, delete: true }));
    expect(screen.getByRole('link', { name: /details for lab 3/i })).toHaveTextContent('Triage');
    expect(screen.getByText('Critical · 87')).toBeInTheDocument();
  });
});

describe('ProtectedRoute', () => {
  afterEach(() => vi.unstubAllGlobals());

  test('redirects a signed-out visitor to /login', () => {
    render(
      <MemoryRouter initialEntries={['/report/new']}>
        <AuthProvider>
          <Routes>
            <Route path="/report/new" element={<ProtectedRoute><p>secret form</p></ProtectedRoute>} />
            <Route path="/login" element={<p>login page</p>} />
          </Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
    expect(screen.getByText('login page')).toBeInTheDocument();
    expect(screen.queryByText('secret form')).toBeNull();
  });

  test('blocks a reporter from an IT-only page', async () => {
    sessionStorage.setItem('signalmap.token', 'fake');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ user: { id: 'u', name: 'Ayesha', role: 'reporter' } }), { status: 200 })));
    render(
      <MemoryRouter initialEntries={['/it']}>
        <AuthProvider>
          <Routes><Route path="/it" element={<ProtectedRoute role="it"><p>it tools</p></ProtectedRoute>} /></Routes>
        </AuthProvider>
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText('Not allowed')).toBeInTheDocument());
    expect(screen.queryByText('it tools')).toBeNull();
  });
});

describe('AsyncState', () => {
  test('shows loading, error with retry, empty, then content', async () => {
    const retry = vi.fn();
    const { rerender } = render(<AsyncState loading>content</AsyncState>);
    expect(screen.getByRole('status')).toHaveTextContent('Loading');
    rerender(<AsyncState error={new Error('Server down')} onRetry={retry}>content</AsyncState>);
    expect(screen.getByRole('alert')).toHaveTextContent('Server down');
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(retry).toHaveBeenCalled();
    rerender(<AsyncState empty emptyTitle="No reports yet">content</AsyncState>);
    expect(screen.getByText('No reports yet')).toBeInTheDocument();
    rerender(<AsyncState>content</AsyncState>);
    expect(screen.getByText('content')).toBeInTheDocument();
  });
});

describe('severity preview (same formula as the server)', () => {
  test.each([
    [{ type: 'no-signal', bars: 0, speed: 0 }, 100, 'critical'],
    [{ type: 'slow', bars: 3, speed: 4.1 }, 47, 'high'],
    [{ type: 'login', bars: 4, speed: 20 }, 20, 'low'],
    [{ type: 'drops', bars: 2, speed: 8.5, confirms: 10 }, 80, 'critical'],
  ])('%o → %i (%s)', (input, score, level) => {
    expect(calculateSeverity(input)).toBe(score);
    expect(levelFor(score).id).toBe(level);
  });
});
