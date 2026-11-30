import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient';
import { getCurrentAppUser, signOut, type AppUser } from '../api/auth';
import { isSuccess } from '../lib/result';

type AuthStatus = 'loading' | 'authenticated' | 'unauthenticated' | 'suspended';

interface AuthContextValue {
  session: Session | null;
  appUser: AppUser | null;
  status: AuthStatus;
  refreshAppUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [appUser, setAppUser] = useState<AppUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>('loading');

  async function loadAppUser() {
    const result = await getCurrentAppUser();
    if (!isSuccess(result)) {
      setAppUser(null);
      setStatus('unauthenticated');
      return;
    }
    if (result.value.status === 'suspended') {
      await signOut();
      setAppUser(null);
      setStatus('suspended');
      return;
    }
    setAppUser(result.value);
    setStatus('authenticated');
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      if (data.session) {
        loadAppUser();
      } else {
        setStatus('unauthenticated');
      }
    });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      if (nextSession) {
        loadAppUser();
      } else {
        setAppUser(null);
        setStatus('unauthenticated');
      }
    });

    return () => subscription.subscription.unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ session, appUser, status, refreshAppUser: loadAppUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within an AuthProvider');
  return context;
}
