import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router';
import { describeError } from '../lib/api.js';
import { NUST_EMAIL_PATTERN } from '../lib/constants.js';
import { useAuth } from '../context/AuthContext.jsx';
import { Field, Message } from '../components/ui.jsx';

function AuthShell({ title, intro, children }) {
  return (
    <section className="section" aria-labelledby="auth-title">
      <div className="container auth-wrap">
        <div className="card auth-card">
          <h1 id="auth-title" className="page-title">{title}</h1>
          <p className="hint">{intro}</p>
          {children}
        </div>
      </div>
    </section>
  );
}

function useAuthForm(initial, submit) {
  const [values, setValues] = useState(initial);
  const [fields, setFields] = useState({});
  const [msg, setMsg] = useState({ text: '', tone: 'info' });
  const [busy, setBusy] = useState(false);
  const bind = (name) => ({
    value: values[name],
    onChange: (e) => { setValues((v) => ({ ...v, [name]: e.target.value })); setFields(({ [name]: _x, ...rest }) => rest); },
  });
  const onSubmit = async (e) => {
    e.preventDefault();
    if (!e.currentTarget.reportValidity()) return;
    setBusy(true);
    setMsg({ text: 'Signing in…', tone: 'info' });
    try {
      await submit(values);
    } catch (err) {
      setFields(err.fields || {});
      setMsg({ text: describeError(err), tone: 'error' });
      setBusy(false);
    }
  };
  return { bind, fields, msg, busy, onSubmit };
}

export function LoginPage() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const from = useLocation().state?.from || '/';
  const f = useAuthForm({ email: '', password: '' }, async (v) => {
    await signIn(v.email, v.password);
    navigate(from, { replace: true });
  });
  if (user) return <Navigate to={from} replace />;

  return (
    <AuthShell title="Sign in" intro="Sign in to report problems, confirm other reports and follow updates.">
      <form onSubmit={f.onSubmit} className="auth-form">
        <Field id="email" label="University email" error={f.fields.email}>
          {(a) => <input {...a} type="email" autoComplete="username" required {...f.bind('email')} />}
        </Field>
        <Field id="password" label="Password" error={f.fields.password}>
          {(a) => <input {...a} type="password" autoComplete="current-password" required {...f.bind('password')} />}
        </Field>
        <button type="submit" className="btn btn-primary" disabled={f.busy}>Sign in</button>
        <Message tone={f.msg.tone}>{f.msg.text}</Message>
      </form>
      <p>New here? <Link to="/register" state={{ from }}>Create an account</Link></p>
    </AuthShell>
  );
}

export function RegisterPage() {
  const { user, register } = useAuth();
  const navigate = useNavigate();
  const from = useLocation().state?.from || '/';
  const f = useAuthForm({ name: '', email: '', password: '' }, async (v) => {
    await register(v);
    navigate(from, { replace: true });
  });
  if (user) return <Navigate to={from} replace />;

  return (
    <AuthShell title="Create an account" intro="Use your NUST email. New accounts are reporters; IT support accounts are set up by the IT team.">
      <form onSubmit={f.onSubmit} className="auth-form">
        <Field id="name" label="Name" error={f.fields.name}>
          {(a) => <input {...a} type="text" autoComplete="name" minLength={2} maxLength={60} required {...f.bind('name')} />}
        </Field>
        <Field id="email" label="University email" error={f.fields.email}>
          {(a) => (
            <input {...a} type="email" autoComplete="email" placeholder="name@seecs.edu.pk" pattern={NUST_EMAIL_PATTERN}
              title="Use your NUST email, e.g. name@seecs.edu.pk" required {...f.bind('email')} />
          )}
        </Field>
        <Field id="password" label="Password" hint="At least 8 characters, with a letter and a number." error={f.fields.password}>
          {(a) => <input {...a} type="password" autoComplete="new-password" minLength={8} maxLength={72} required {...f.bind('password')} />}
        </Field>
        <button type="submit" className="btn btn-primary" disabled={f.busy}>Create account</button>
        <Message tone={f.msg.tone}>{f.msg.text}</Message>
      </form>
      <p>Already registered? <Link to="/login" state={{ from }}>Sign in</Link></p>
    </AuthShell>
  );
}
