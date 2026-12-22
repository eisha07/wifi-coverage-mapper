import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { api, setUnauthorizedHandler, tokenStore } from '../lib/api.js';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [checking, setChecking] = useState(Boolean(tokenStore.get()));

  const signOut = useCallback(() => {
    tokenStore.clear();
    setUser(null);
  }, []);

  // Restore the session from a saved token on page load.
  useEffect(() => {
    setUnauthorizedHandler(signOut);
    if (!tokenStore.get()) return;
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch(() => tokenStore.clear())
      .finally(() => setChecking(false));
  }, [signOut]);

  const finish = (data) => {
    tokenStore.set(data.token);
    setUser(data.user);
    return data.user;
  };
  const signIn = useCallback((email, password) => api('/auth/login', { method: 'POST', body: { email, password } }).then(finish), []);
  const register = useCallback((body) => api('/auth/register', { method: 'POST', body }).then(finish), []);

  const value = useMemo(
    () => ({ user, checking, isIt: user?.role === 'it', signIn, register, signOut }),
    [user, checking, signIn, register, signOut],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}
