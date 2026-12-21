import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import { AppUser } from '@/entities/types';
import { supabase } from '@/shared/lib/supabase';
import { fetchAppUser } from '@/shared/api/authProfile';
import { useAuthStore } from '@/app/store/authStore';
import { createAuthHydrationGuard } from './authHydrationGuard';
import {
  clearCachedAuthProfile,
  clearTechnicianDataCache,
} from '@/widgets/executor/offlineSyncUtils';
import { clearLegacyPendingInvite } from '@/shared/api/inviteService';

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
    const store = useAuthStore.getState();
    const prior=store.user;
    // Routine background checks should not reset an in-progress worksheet.
    // Preserve the object reference when the actual profile is unchanged.
    const stable=u&&prior&&JSON.stringify(u)===JSON.stringify(prior)?prior:u;
    setUserState(stable);
    setStatus(stable ? 'authenticated' : 'unauthenticated');
    if(stable!==prior) store.setUser(stable);
    store.setLoading(false);
  }, []);

  const hydrate = useCallback(async (uid: string | null, ticket: number, background = false) => {
    if (!guard.current.current(ticket)) return;
    if (!uid) { applyUser(null); return; }
    if (!background) setStatus('checking');
    setAuthError(null);
    try {
      // Internet is required for Fieldwork. A cached profile cannot authorize
      // a suspended, removed or switched account. Draft storage is separate.
      if (typeof navigator !== 'undefined' && !navigator.onLine) {
        setAuthError('Koneksi internet diperlukan untuk memeriksa sesi. Sambungkan kembali jaringan.');
        applyUser(null);
        return;
      }
      const verified=await supabase.auth.getUser();
      if (!guard.current.current(ticket)) return;
      if (verified.error || verified.data.user?.id !== uid || !verified.data.user.email_confirmed_at || verified.data.user.is_anonymous) {
        clearCachedAuthProfile(uid);
        setAuthError('Sesi belum dapat diverifikasi. Coba masuk kembali atau periksa koneksi.');
        applyUser(null);
        // Retryable transport failures keep the actual Supabase session for recovery.
        if (!verified.error || [400,401,403].includes(verified.error.status ?? 0)) {
          await supabase.auth.signOut();
        }
        return;
      }
      const res = await fetchAppUser(uid);
      if (!guard.current.current(ticket)) return;
      if (!res.user) {
        clearCachedAuthProfile(uid);
        setAuthError(res.message ?? 'Profil akun tidak dapat digunakan.');
        // A transient profile failure is not an invalid login. Keep the session
        // for retry, but never expose protected screens without a validated profile.
        applyUser(null);
        if (!res.retryable) await supabase.auth.signOut();
        return;
      }
      applyUser(res.user);
    } catch {
      if (!guard.current.current(ticket)) return;
      setAuthError('Profil akun belum dapat dimuat. Periksa koneksi lalu coba lagi.');
      applyUser(null);
    }
  }, [applyUser]);

  useEffect(() => {
    let active = true;
    // Old versions cached identity and invite details. Never use them for auth.
    clearCachedAuthProfile();
    clearLegacyPendingInvite();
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
      if (event === 'SIGNED_IN' && uid && useAuthStore.getState().user?.uid === uid) return;
      const ticket = guard.current.begin();
      if (event === 'SIGNED_OUT' || !uid) { applyUser(null); return; }
      const sameIdentity = useAuthStore.getState().user?.uid === uid;
      // Clear the old identity synchronously before deferred hydration.
      if (useAuthStore.getState().user?.uid !== uid) {
        applyUser(null);
        setStatus('checking');
      }
      // Supabase callbacks must not wait for a nested session/profile request.
      setTimeout(() => {
        if (active && guard.current.current(ticket)) void hydrate(uid, ticket, sameIdentity);
      }, 0);
    });

    return () => {
      active = false;
      guard.current.begin();
      subscription.unsubscribe();
    };
  }, [hydrate, applyUser]);

  const revalidate = useCallback(async (background: boolean) => {
    const ticket = guard.current.begin();
    try {
      const { data: { session }, error } = await supabase.auth.getSession();
      if (!guard.current.current(ticket)) return;
      if (error) throw error;
      const uid=session?.user?.id ?? null;
      const sameIdentity=uid!==null&&useAuthStore.getState().user?.uid===uid;
      if (!sameIdentity) applyUser(null);
      await hydrate(uid, ticket, background&&sameIdentity);
    } catch {
      if (!guard.current.current(ticket)) return;
      setAuthError('Sesi belum dapat dimuat. Silakan coba masuk kembali.');
      applyUser(null);
    }
  }, [hydrate, applyUser]);
  const refreshUser=useCallback(()=>revalidate(false),[revalidate]);

  useEffect(()=>{
    const offline=()=>{
      guard.current.begin();
      clearCachedAuthProfile();
      setAuthError('Koneksi internet diperlukan. Sambungkan kembali jaringan untuk melanjutkan.');
      applyUser(null);
    };
    const online=()=>{void revalidate(true);};
    const visible=()=>{if(document.visibilityState==='visible') void revalidate(true);};
    const timer=window.setInterval(visible,60_000);
    window.addEventListener('offline',offline);
    window.addEventListener('online',online);
    document.addEventListener('visibilitychange',visible);
    return ()=>{
      window.clearInterval(timer);
      window.removeEventListener('offline',offline);
      window.removeEventListener('online',online);
      document.removeEventListener('visibilitychange',visible);
    };
  },[applyUser,revalidate]);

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
