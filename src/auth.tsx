import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import type { User } from './shared';
import { api } from './api';
import { supabase } from './lib/supabase';
import { clearIdentity } from './data/server';

interface AuthState {
  user: User | null;
  extra: any;
  loading: boolean;
  /** Signed in with Supabase, but no LIVYA profile matches the email. */
  noRoleEmail: string | null;
  sendCode: (email: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<void>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthState>(null as any);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [extra, setExtra] = useState<any>({});
  const [loading, setLoading] = useState(true);
  const [noRoleEmail, setNoRoleEmail] = useState<string | null>(null);
  const lastUid = useRef<string | null>(null);

  const restore = async (session: Session | null) => {
    if (!session) {
      lastUid.current = null;
      clearIdentity();
      setUser(null);
      setExtra({});
      setLoading(false);
      return;
    }
    try {
      const me = await api('/auth/me');
      setUser(me.user);
      setExtra(me);
      setNoRoleEmail(null);
    } catch {
      setUser(null);
      setExtra({});
      setNoRoleEmail(session.user.email || 'this email');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      lastUid.current = data.session?.user.id ?? null;
      restore(data.session);
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      // Token refreshes keep the same user: no need to reload the profile.
      const uid = session?.user.id ?? null;
      if (event === 'TOKEN_REFRESHED' || (event !== 'SIGNED_OUT' && uid && uid === lastUid.current)) return;
      lastUid.current = uid;
      clearIdentity();
      // Defer: supabase-js forbids awaiting its own calls inside this callback.
      setTimeout(() => restore(session), 0);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const sendCode = async (email: string) => {
    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim().toLowerCase(),
      options: { shouldCreateUser: true, emailRedirectTo: window.location.origin },
    });
    if (error) throw error;
  };
  const verifyCode = async (email: string, code: string) => {
    const { error } = await supabase.auth.verifyOtp({ email: email.trim().toLowerCase(), token: code.trim(), type: 'email' });
    if (error) throw error;
  };
  const logout = async () => {
    await supabase.auth.signOut();
    clearIdentity();
    setUser(null);
    setExtra({});
    setNoRoleEmail(null);
  };
  const refresh = async () => {
    clearIdentity();
    const { data } = await supabase.auth.getSession();
    await restore(data.session);
  };

  return <AuthContext.Provider value={{ user, extra, loading, noRoleEmail, sendCode, verifyCode, logout, refresh }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => useContext(AuthContext);
export const isStaff = (u: User | null) => !!u && ['SUPER_ADMIN', 'CENTER_MANAGER', 'COORDINATOR', 'CONCIERGE_AGENT'].includes(u.role);
export const isManager = (u: User | null) => !!u && ['SUPER_ADMIN', 'CENTER_MANAGER'].includes(u.role);
export const isSuper = (u: User | null) => !!u && u.role === 'SUPER_ADMIN';
