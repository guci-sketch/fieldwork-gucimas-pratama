import { supabase, createActorSupabaseClient } from '@/shared/lib/supabase';
import { useAuthStore } from '@/app/store/authStore';
import { parseQaList, parseQaPreview, parseQaReceipt, parseQaHiddenIds, QA_PAGE_SIZE,
  type QaAction, type QaEntityType, type QaPreview, type QaSelection, type QaState } from './qaCleanupModel';

export const qaCleanupEnabled = import.meta.env?.VITE_FIELDWORK_QA_CLEANUP_V1 === 'true';
export interface QaScope { companyId: string; actorId: string }

function validateScope(scope: QaScope) {
  const user=useAuthStore.getState().user;
  if(!qaCleanupEnabled||user?.uid!==scope.actorId||user.companyId!==scope.companyId||user.role!=='ADMIN'||user.isActive!==true)
    throw new Error('Sesi Admin atau perusahaan berubah. Muat ulang sebelum melanjutkan.');
}
async function rpc(scope: QaScope, name: string, args: Record<string,unknown>,mutation = false) {
  validateScope(scope);
  const {data:{session},error:sessionError}=await supabase.auth.getSession();
  if(sessionError||!session||session.user.id!==scope.actorId) throw new Error('Sesi Admin tidak tersedia.');
  validateScope(scope);
  const client=createActorSupabaseClient(session.access_token);
  const {data,error}=await client.rpc(name,{p_company:scope.companyId,...args});
  validateScope(scope);
  if(error){
    if(error.code==='42501')throw new Error('Akses pengelolaan data uji ditolak atau sesi berubah.');
    if(error.code==='40001'||error.code==='55000')throw new Error('Data atau data terkait berubah. Gunakan daftar terbaru dan pratinjau baru.');
    if(error.code==='54000')throw new Error('Batas pengelolaan data uji terlampaui. Kurangi jumlah data yang dipilih, pulihkan arsip, atau hubungi pemilik data.');
    if(error.code==='22023')throw new Error('Pilihan tidak valid.');
    if(error.code==='55P03'||error.code==='40P01')throw new Error('Data sedang dipakai. Tunggu aktivitas berhenti lalu coba kembali.');
    if(error.code==='PGRST202'||error.code==='42883')throw new Error('Fitur arsip data uji belum tersedia. Hubungi pengelola sistem.');
    throw new Error(mutation?'Hasil perubahan belum terkonfirmasi. Ulangi konfirmasi pada pratinjau yang sama, jangan membuat pilihan baru.':'Data uji belum dapat dimuat. Muat ulang; tidak ada perubahan data sumber.');
  }
  return data;
}
export async function readQaCleanup(scope:QaScope,state:QaState,filter:QaEntityType|'ALL',offset:number) {
  const data=await rpc(scope,'fieldwork_qa_cleanup_list',{p_state:state,p_type:filter,p_offset:offset,p_limit:QA_PAGE_SIZE});
  return parseQaList(data,state,filter);
}
export async function previewQaCleanup(scope:QaScope,action:QaAction,selection:QaSelection[]) {
  const data=await rpc(scope,'fieldwork_qa_cleanup_preview',{p_action:action,p_selection:selection});
  return parseQaPreview(data,action,selection);
}
export async function applyQaCleanup(scope:QaScope,preview:QaPreview) {
  // Retain the preview token if network response is uncertain; server returns the same receipt on retry.
  const data=await rpc(scope,'fieldwork_qa_cleanup_apply',{p_token:preview.token},true);
  return parseQaReceipt(data,preview);
}
export async function readQaHiddenIds(companyId:string,actorId:string) {
  if(!qaCleanupEnabled)return {report_ids:[],project_ids:[]};
  const data=await rpc({companyId,actorId},'fieldwork_qa_cleanup_hidden',{});
  return parseQaHiddenIds(data);
}
