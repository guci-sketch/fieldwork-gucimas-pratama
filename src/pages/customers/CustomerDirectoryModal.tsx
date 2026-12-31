import {useEffect,useRef,useState,type FormEvent} from 'react';
import {readCustomerPin} from '@/shared/utils/customerPin';
import {X,MapPin,Archive,RotateCcw} from 'lucide-react';
import {ManagedModal} from '@/shared/ui/ManagedModal';
import {MapPicker} from '@/widgets/common/MapPicker';
import {CustomerAddressField} from './CustomerAddressField';
import {useGpsRequest} from '@/shared/hooks/useGpsRequest';
import {GpsPermissionRecoveryAlert} from '@/shared/ui/GpsPermissionRecoveryAlert';
import {mutateCustomerDirectory} from './customerDirectoryApi';
import {validateDirectoryDraft,type DirectoryDraft,type DirectoryProfile} from './customerDirectoryModel';
export interface DirectoryEditorTarget {
  profile:DirectoryProfile|null; anchorKey?:string; draft:DirectoryDraft;
}
const inputClass='min-h-11 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-primary)] px-3 py-2 text-sm text-[var(--text-primary)]';
const primary='min-h-11 rounded-lg bg-[var(--accent)] px-4 text-sm font-semibold text-white disabled:opacity-50';
const secondary='min-h-11 rounded-lg border border-[var(--border-subtle)] px-4 text-sm font-medium text-[var(--text-primary)] disabled:opacity-50';
type Scope={companyId:string;actorId:string};
export function CustomerDirectoryModal({target,scope,onClose,onSaved}:{target:DirectoryEditorTarget;scope:Scope;onClose:()=>void;onSaved:()=>void}){
  const [draft,setDraft]=useState(target.draft),[saving,setSaving]=useState(false),[error,setError]=useState(''),[showMap,setShowMap]=useState(false),[uncertain,setUncertain]=useState(false);
  const [addressPinNeedsReview,setAddressPinNeedsReview]=useState(false),[lookupVersion,setLookupVersion]=useState(0);
  const cancelLookup=()=>setLookupVersion(v=>v+1);
  const busy=useRef(false);
  const addressEscape=useRef<(()=>boolean)|null>(null);
  const mapHeading=useRef<HTMLHeadingElement>(null);
  const [mapFocusRequest,setMapFocusRequest]=useState(0);
  useEffect(()=>{if(mapFocusRequest)mapHeading.current?.focus();},[mapFocusRequest]);
  const locked=saving||uncertain;
  const change=(key:keyof DirectoryDraft,value:string)=>{if(!busy.current&&!uncertain)setDraft(d=>({...d,[key]:value}));};
  const gps=useGpsRequest('GPS_CUSTOMER',pos=>{if(!busy.current&&!uncertain){cancelLookup();setAddressPinNeedsReview(false);setDraft(d=>({...d,latitude:String(pos.coords.latitude),longitude:String(pos.coords.longitude)}));}});
  const previewPin=draft.latitude.trim()&&draft.longitude.trim()?readCustomerPin(Number(draft.latitude),Number(draft.longitude)):null;
  const title=target.profile?'Ubah data pelanggan':target.anchorKey?'Kelola pelanggan dari riwayat':'Tambah pelanggan';
  async function submit(e:FormEvent){
    e.preventDefault(); if(busy.current||uncertain)return;
    let payload; try{payload=validateDirectoryDraft(draft);}catch(e){setError((e as Error).message);return;}
    gps.cancel(); cancelLookup(); busy.current=true;setSaving(true);setShowMap(false);setError('');
    try{
      await mutateCustomerDirectory(scope,target.profile?'update':target.anchorKey?'adopt':'create',target.profile,{...payload,anchor_key:target.anchorKey});
      onSaved();onClose();
    }catch(e){setError(e instanceof Error?e.message:'Gagal menyimpan. Muat ulang dahulu.');setUncertain(true);}
    finally{busy.current=false;setSaving(false);}
  }
  return <ManagedModal title={title} onClose={onClose} dismissBlocked={saving} consumeEscape={()=>addressEscape.current?.()??false} panelClassName="fw-customer-directory-modal max-w-2xl rounded-2xl bg-[var(--bg-card)] border border-[var(--border-subtle)] text-[var(--text-primary)] flex flex-col overflow-hidden shadow-xl">
    <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-[var(--border-subtle)]">
      <div><h2 className="text-xl font-semibold">{title}</h2><p className="mt-1 text-xs text-[var(--text-secondary)]">Profil pelanggan Fieldwork; laporan dan penawaran lama tidak diubah.</p></div>
      <button type="button" disabled={saving} onClick={onClose} aria-label="Tutup formulir" className="min-h-10 min-w-10 grid place-items-center rounded-lg hover:bg-[var(--bg-tertiary)]"><X size={18}/></button>
    </div>
    <form onSubmit={submit} aria-busy={saving} className="flex min-h-0 flex-col">
      <div className="overflow-y-auto p-5 space-y-4">
        {error&&<p role="alert" className="rounded-lg border border-[var(--status-flagged-border)] bg-[var(--status-flagged-bg)] p-3 text-sm text-[var(--status-flagged-text)]">{error}</p>}
        <fieldset disabled={locked} className="min-w-0 space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block text-xs font-medium sm:col-span-2">Nama pelanggan *<input data-dialog-initial-focus required maxLength={200} value={draft.name} onChange={e=>change('name',e.target.value)} className={inputClass+' mt-1'}/></label>
          <label className="block text-xs font-medium">Nama PIC<input maxLength={160} value={draft.pic_name} onChange={e=>change('pic_name',e.target.value)} className={inputClass+' mt-1'}/></label>
          <label className="block text-xs font-medium">Telepon / WhatsApp<input type="tel" maxLength={40} value={draft.phone} onChange={e=>change('phone',e.target.value)} className={inputClass+' mt-1'}/></label>
          <label className="block text-xs font-medium sm:col-span-2">Layanan utama<select value={draft.category} onChange={e=>change('category',e.target.value)} className={inputClass+' mt-1'}><option value="PCO">Pest Control</option><option value="AR">Anti Rayap</option></select></label>
          <CustomerAddressField address={draft.address} disabled={locked} inputClass={inputClass} cancelVersion={lookupVersion} escapeRef={addressEscape}
            onChange={value=>{if(busy.current||uncertain)return;gps.cancel();if(previewPin)setAddressPinNeedsReview(true);change('address',value);}}
            onSelect={result=>{if(busy.current||uncertain)return;gps.cancel();setAddressPinNeedsReview(false);setDraft(d=>({...d,address:result.displayName,latitude:String(result.lat),longitude:String(result.lng)}));setShowMap(true);setMapFocusRequest(v=>v+1);}}/>
        </div>
        <section className="rounded-xl border border-[var(--border-subtle)] p-3 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><h3 ref={mapHeading} tabIndex={-1} className="font-semibold text-sm flex items-center gap-2"><MapPin size={16}/> Titik lokasi (opsional)</h3><button type="button" onClick={()=>{cancelLookup();setShowMap(v=>!v);}} className={secondary}>{showMap?'Tutup peta':'Pilih di peta'}</button></div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-xs font-medium">Lintang<input inputMode="decimal" value={draft.latitude} onChange={e=>{gps.cancel();cancelLookup();setAddressPinNeedsReview(false);change('latitude',e.target.value);}} className={inputClass+' mt-1'}/></label>
            <label className="text-xs font-medium">Bujur<input inputMode="decimal" value={draft.longitude} onChange={e=>{gps.cancel();cancelLookup();setAddressPinNeedsReview(false);change('longitude',e.target.value);}} className={inputClass+' mt-1'}/></label>
          </div>
          {addressPinNeedsReview&&previewPin&&<div role="status" className="rounded-lg border border-[var(--border-subtle)] p-3 text-xs text-[var(--text-secondary)]">Alamat berubah. Titik sebelumnya masih tersimpan; periksa kembali sebelum menyimpan. <button type="button" onClick={()=>{cancelLookup();setShowMap(true);setMapFocusRequest(v=>v+1);}} className="font-semibold text-[var(--accent)] underline">Periksa peta</button> · <button type="button" onClick={()=>setAddressPinNeedsReview(false)} className="font-semibold text-[var(--accent)] underline">Titik sudah sesuai</button></div>}
          {showMap&&!locked&&<><MapPicker latitude={previewPin?.latitude??-6.2} longitude={previewPin?.longitude??106.816666} onChange={(lat,lon)=>{if(busy.current||uncertain)return;gps.cancel();cancelLookup();setAddressPinNeedsReview(false);setDraft(d=>({...d,latitude:String(lat),longitude:String(lon)}));}}/><p className="text-xs text-[var(--text-secondary)]">Geser peta untuk menentukan titik lokasi; posisi awal peta bukan bukti GPS.</p></>}
          <div className="flex flex-wrap gap-2">
            {gps.status==='idle'&&<button type="button" onClick={()=>{cancelLookup();gps.request();}} disabled={saving} className={secondary}>Gunakan GPS perangkat</button>}
            <button type="button" disabled={saving} onClick={()=>{gps.cancel();cancelLookup();setAddressPinNeedsReview(false);setDraft(d=>({...d,latitude:'',longitude:''}));}} className={secondary}>Kosongkan titik lokasi</button>
          </div>
          {gps.status!=='idle'&&!locked&&<GpsPermissionRecoveryAlert status={gps.status} onRetry={gps.request} onCancel={gps.cancel} cancelLabel="Tutup"/>}
        </section>
        </fieldset>
      </div>
      <div className="px-5 py-3 border-t border-[var(--border-subtle)] flex flex-wrap justify-end gap-2">
        <button type="button" disabled={saving} onClick={onClose} className={secondary}>{uncertain?'Tutup & muat ulang':'Batal'}</button>
        <button type="submit" disabled={saving||uncertain} className={primary}>{saving?'Menyimpan…':'Simpan pelanggan'}</button>
      </div>
    </form>
  </ManagedModal>
}
export function CustomerArchiveModal({profile,scope,onClose,onSaved}:{profile:DirectoryProfile;scope:Scope;onClose:()=>void;onSaved:()=>void}){
  const restoring=!!profile.archived_at;
  const [saving,setSaving]=useState(false),[error,setError]=useState('');const busy=useRef(false);
  async function confirm(){
    if(busy.current||error)return;busy.current=true;setSaving(true);
    try{await mutateCustomerDirectory(scope,restoring?'restore':'archive',profile);onSaved();onClose();}
    catch(e){setError((e as Error).message);}
    finally{busy.current=false;setSaving(false);}
  }
  return <ManagedModal title={restoring?'Pulihkan pelanggan':'Arsipkan pelanggan'} onClose={onClose} dismissBlocked={saving} panelClassName="fw-customer-directory-modal max-w-md bg-[var(--bg-card)] text-[var(--text-primary)] rounded-xl p-5 border border-[var(--border-subtle)] space-y-4">
    <h2 className="font-semibold text-lg flex items-center gap-2">{restoring?<RotateCcw size={19}/>:<Archive size={19}/>} {restoring?'Pulihkan pelanggan':'Arsipkan pelanggan'}</h2>
    <p className="text-sm break-words [overflow-wrap:anywhere]"><strong>{profile.name}</strong></p>
    <p className="text-sm text-[var(--text-secondary)]">{restoring?'Pelanggan akan muncul kembali di daftar aktif.':'Pelanggan disembunyikan dari daftar aktif dan penjadwalan baru di halaman ini. Laporan, penawaran, serta tugas yang sudah ada tidak dihapus atau dibatalkan.'}</p>
    {error&&<p role="alert" className="text-sm text-[var(--status-flagged-text)]">{error}</p>}
    <div className="flex justify-end gap-2"><button type="button" data-dialog-initial-focus onClick={onClose} disabled={saving} className={secondary}>Batal</button><button type="button" onClick={confirm} disabled={saving||!!error} className={primary}>{saving?'Memproses…':restoring?'Pulihkan':'Arsipkan'}</button></div>
  </ManagedModal>
}
