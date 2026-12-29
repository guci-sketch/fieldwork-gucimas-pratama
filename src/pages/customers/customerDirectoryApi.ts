import {supabase} from '@/shared/lib/supabase';
import {useAuthStore} from '@/app/store/authStore';
import {parseDirectoryProfiles, type DirectoryAction, type DirectoryProfile} from './customerDirectoryModel';

export const customerDirectoryEnabled = import.meta.env?.VITE_FIELDWORK_CUSTOMER_DIRECTORY_V1 === 'true';
function requireAdminScope(companyId: string, actorId: string) {
  const s=useAuthStore.getState();
  if (!customerDirectoryEnabled || s.user?.role!=='ADMIN' || s.user.uid!==actorId || s.user.companyId!==companyId ||
    s.user.isActive!==true || (s.activeCompanyId && s.activeCompanyId!==companyId)) throw new Error('Sesi Admin atau perusahaan berubah. Muat ulang halaman.');
}
export async function readCustomerDirectory(companyId:string,actorId:string) {
  requireAdminScope(companyId,actorId);
  const {data,error} = await supabase.rpc('fieldwork_customer_directory_list',{p_company:companyId});
  if(error) throw error;
  requireAdminScope(companyId,actorId);
  return parseDirectoryProfiles(data,companyId);
}
export async function mutateCustomerDirectory(scope:{companyId:string;actorId:string},action:DirectoryAction,
    profile:DirectoryProfile|null,payload:Record<string,unknown> = {}) {
  requireAdminScope(scope.companyId,scope.actorId);
  if(profile && profile.company_id!==scope.companyId) throw new Error('Pelanggan tidak sesuai perusahaan.');
  const {data,error} = await supabase.rpc('fieldwork_customer_directory_mutate',{
    p_company:scope.companyId,p_action:action,p_id:profile?.id??null,p_revision:profile?.revision??null,p_payload:payload,
  });
  if(error) {
    if(error.code==='23505') throw new Error('Nama pelanggan sudah terdaftar. Cari dan gunakan data yang ada.');
    if(error.code==='40001') throw new Error('Data berubah. Tutup formulir dan muat ulang daftar pelanggan.');
    if(error.code==='42501') throw new Error('Akses perubahan pelanggan ditolak.');
    throw new Error('Perubahan belum dapat dipastikan. Muat ulang daftar sebelum mencoba lagi.');
  }
  requireAdminScope(scope.companyId,scope.actorId);
  if(typeof data !== 'string') throw new Error('Hasil penyimpanan belum dapat dipastikan. Muat ulang daftar.');
  return data;
}
