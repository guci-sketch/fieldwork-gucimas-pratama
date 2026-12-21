import { publicAppOrigin } from '@/shared/lib/publicAppOrigin';
import { supabase } from '@/shared/lib/supabase';
import { requestInvite } from '@/shared/api/inviteService';
import type { InviteRole } from '@/shared/api/inviteService';


/** Ganti password: verifikasi password lama (login ulang), lalu perbarui di Supabase Auth. */
export async function changePassword(oldPassword: string, newPassword: string): Promise<string> {
  const { data: { user } } = await supabase.auth.getUser();
  if (!user?.email) throw new Error('Sesi tidak ditemukan. Silakan masuk kembali.');
  const { error: verifyErr } = await supabase.auth.signInWithPassword({ email: user.email, password: oldPassword });
  if (verifyErr) throw new Error('Kata sandi lama salah.');
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) throw new Error(error.message);
  return 'Kata sandi berhasil diubah.';
}

export async function generateInvite(role: InviteRole, context: { companyId: string; createdBy: string; companyName?: string }): Promise<{ token: string; expiresAt: Date; role: InviteRole }> {
  return requestInvite({ ...context, companyName: context.companyName || 'Perusahaan', role });
}

export async function sendPasswordResetEmail(email: string): Promise<string> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail) throw new Error('Email wajib diisi.');
  const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
    redirectTo: `${publicAppOrigin()}/reset-password`,
  });
  if (error) throw new Error(error.message);
  return 'Tautan pemulihan kata sandi telah dikirim ke email Anda.';
}
