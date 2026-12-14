import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { AppUser } from '@/entities/types';
import { supabase } from '@/shared/lib/supabase';
import { fetchAppUser } from '@/shared/api/authProfile';
import { useAuthStore } from '@/app/store/authStore';
import { createAuthHydrationGuard } from './authHydrationGuard';
import {
  clearCachedAuthProfile,
  clearTechnicianDataCache,
  loadCachedAuthProfile,
  saveCachedAuthProfile,
} from '@/widgets/executor/offlineSyncUtils';

interface AuthContextValue {
  user: AppUser | null;
  status: 'checking' | 'authenticated' | 'unauthenticated';
  authError: string | null;
  refreshUser: () => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUserState] = useState<AppUser | null>(null);
  const [status, setStatus] = useState<'checking' | 'authenticated' | 'unauthenticated'>('checking');
  const [authError, setAuthError] = useState<string | null>(null);
  const guard = useRef(createAuthHydrationGuard());

  const applyUser = useCallback((u: AppUser | null) => {
    setUserState(u);
    setStatus(u ? 'authenticated' : 'unauthenticated');
    const store = useAuthStore.getState();
    store.setUser(u);
    store.setLoading(false);
  }, []);

  const hydrate = useCallback(async (uid: string | null, ticket: number) => {
    if (!guard.current.current(ticket)) return;
    if (!uid) { applyUser(null); return; }
    setStatus('checking');
    setAuthError(null);
    try {
      // Cached profile only for a known existing session when the device is offline.
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        const cached = loadCachedAuthProfile(uid);
        if (cached) {
          if (guard.current.current(ticket)) applyUser(cached);
          return;
        }
      }
      const res = await fetchAppUser(uid);
      if (!guard.current.current(ticket)) return;
      if (!res.user) {
        if (typeof navigator !== 'undefined' && !navigator.onLine) {
          const cached = loadCachedAuthProfile(uid);
          if (cached) { applyUser(cached); return; }
        }
        setAuthError(res.message ?? 'Profil akun tidak dapat digunakan.');
        // A transient profile failure is not an invalid login. Keep the session
        // for retry, but never expose protected screens without a validated profile.
        if (!res.retryable) {
          await supabase.auth.signOut();
          if (!guard.current.current(ticket)) return;
        }
        applyUser(null);
        return;
      }
      saveCachedAuthProfile(res.user);
      applyUser(res.user);
    } catch {
      if (!guard.current.current(ticket)) return;
      setAuthError('Profil akun belum dapat dimuat. Periksa koneksi lalu coba lagi.');
      applyUser(null);
    }
  }, [applyUser]);

  useEffect(() => {
    let active = true;
    const initialTicket = guard.current.begin();
    void supabase.auth.getSession().then(({ data: { session }, error }) => {
      if (!active || !guard.current.current(initialTicket)) return;
      if (error) {
        setAuthError('Sesi belum dapat dimuat. Silakan coba masuk kembali.');
        applyUser(null);
        return;
      }
      void hydrate(session?.user?.id ?? null, initialTicket);
    }).catch(() => {
      if (!active || !guard.current.current(initialTicket)) return;
      setAuthError('Sesi belum dapat dimuat. Silakan coba masuk kembali.');
      applyUser(null);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      const uid = session?.user?.id ?? null;
      if ((event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN') && uid && useAuthStore.getState().user?.uid === uid) return;
      const ticket = guard.current.begin();
      if (event === 'SIGNED_OUT' || !uid) { applyUser(null); return; }
      // Clear the old identity synchronously before deferred hydration.
      if (useAuthStore.getState().user?.uid !== uid) {
        applyUser(null);
        setStatus('checking');
      }
      // Supabase callbacks must not wait for a nested session/profile request.
      setTimeout(() => {
        if (active && guard.current.current(ticket)) void hydrate(uid, ticket);
      }, 0);
    });

    return () => {
      active = false;
      guard.current.begin();
      subscription.unsubscribe();
    };
  }, [hydrate, applyUser]);

  const refreshUser = useCallback(async () => {
    const ticket = guard.current.begin();
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (!guard.current.current(ticket)) return;
      if (error) throw error;
      await hydrate(session?.user?.id ?? null, ticket);
    } catch {
      if (!guard.current.current(ticket)) return;
      setAuthError('Sesi belum dapat dimuat. Silakan coba masuk kembali.');
      applyUser(null);
    }
  }, [hydrate, applyUser]);

  const logout = useCallback(async () => {
    const uid = user?.uid ?? useAuthStore.getState().user?.uid;
    guard.current.begin();
    clearCachedAuthProfile(uid);
    clearTechnicianDataCache(uid, user?.companyId ?? useAuthStore.getState().user?.companyId);
    setAuthError(null);
    applyUser(null); // invalidate local identity before any network wait
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error('Sesi belum dapat ditutup. Silakan coba lagi.');
  }, [applyUser, user?.uid, user?.companyId]);

  return (
    <AuthContext.Provider value={{ user, status, authError, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
