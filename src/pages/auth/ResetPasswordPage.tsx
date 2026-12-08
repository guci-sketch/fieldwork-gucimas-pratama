import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { supabase } from '@/shared/lib/supabase';

/** The recovery link establishes a Supabase session before a new password can be set. */
export function ResetPasswordPage() {
  const [ready, setReady] = useState(false);
  const [checking, setChecking] = useState(true);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(({ data }) => {
      if (active) { setReady(Boolean(data.session)); setChecking(false); }
    }).catch(() => { if (active) setChecking(false); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => {
      if (active && event === 'PASSWORD_RECOVERY') { setReady(Boolean(session)); setChecking(false); }
    });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password.length < 8 || password !== confirm) {
      setMessage('Kata sandi harus minimal 8 karakter dan cocok dengan konfirmasi.');
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { setMessage(error.message); return; }
    setPassword(''); setConfirm(''); setReady(false);
    setMessage('Kata sandi berhasil diperbarui.');
  }

  return <main className="min-h-screen flex items-center justify-center p-6 bg-slate-50">
    <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow space-y-4">
      <h1 className="text-xl font-bold">Atur Kata Sandi Baru</h1>
      {checking ? <p>Memeriksa tautan pemulihan...</p> : ready ?
        <form onSubmit={submit} className="space-y-3">
          <label className="block text-sm">Kata sandi baru<input autoComplete="new-password" type="password" minLength={8} required value={password} onChange={e => setPassword(e.target.value)} className="block w-full border rounded-lg p-2" /></label>
          <label className="block text-sm">Konfirmasi kata sandi<input autoComplete="new-password" type="password" minLength={8} required value={confirm} onChange={e => setConfirm(e.target.value)} className="block w-full border rounded-lg p-2" /></label>
          <button disabled={busy} className="bg-emerald-700 text-white rounded-lg px-4 py-2">{busy ? 'Menyimpan...' : 'Simpan Kata Sandi'}</button>
        </form> : <p>Gunakan tautan pemulihan yang masih berlaku untuk mengatur kata sandi.</p>}
      {message && <p role="status">{message}</p>}
      <Link to="/login" className="text-emerald-700 underline">Kembali ke aplikasi</Link>
    </div>
  </main>;
}
