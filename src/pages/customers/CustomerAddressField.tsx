import {useEffect,useId,useRef,useState,type KeyboardEvent,type RefObject} from 'react';
import {MapPin,MapPinned} from 'lucide-react';
import type {AddressSuggestion} from '@/shared/utils/geocoding';
import {ADDRESS_MIN_LENGTH,createCustomerAddressLookup,type AddressLookupState} from './customerAddressLookup';

// Store only the user's on/off choice in this tab, never address or coordinates.
export const ADDRESS_AUTOCOMPLETE_PREF='fw-address-autocomplete';
export function initialAddressAutocomplete(storage?:Pick<Storage,'getItem'>):boolean{
  try{return storage?.getItem(ADDRESS_AUTOCOMPLETE_PREF)==='on';}catch{return false;}
}

function readAddressPreference():boolean{
  try{return initialAddressAutocomplete(typeof window==='undefined'?undefined:window.sessionStorage);}catch{return false;}
}

export function CustomerAddressField({address,onChange,onSelect,disabled=false,cancelVersion=0,escapeRef,inputClass}:{
  address:string;onChange:(v:string)=>void;onSelect:(suggestion:AddressSuggestion)=>void;
  disabled?:boolean;cancelVersion?:number;escapeRef?:RefObject<(()=>boolean)|null>;inputClass:string;
}){
  const id=useId(),inputRef=useRef<HTMLTextAreaElement>(null);
  const resultRefs=useRef<(HTMLButtonElement|null)[]>([]);
  const [auto,setAuto]=useState(readAddressPreference),[state,setState]=useState<AddressLookupState>({status:'idle',results:[]});
  const [lookup]=useState(()=>createCustomerAddressLookup(setState));
  const [selected,setSelected]=useState(false);
  const ready=state.status==='ready'&&state.results.length>0;
  useEffect(()=>()=>lookup.dispose(),[lookup]);
  useEffect(()=>{if(disabled)lookup.cancel();},[disabled,lookup]);
  useEffect(()=>{lookup.cancel();setSelected(false);},[cancelVersion,lookup]);
  useEffect(()=>{
    if(!escapeRef)return;
    escapeRef.current=()=>{
      if(state.status==='idle')return false;
      lookup.cancel();inputRef.current?.focus();return true;
    };
    return ()=>{escapeRef.current=null;};
  },[escapeRef,state.status,lookup]);
  function choose(result:AddressSuggestion){
    if(disabled)return;
    lookup.cancel();setSelected(true);onSelect(result);
  }
  function onInputKey(e:KeyboardEvent<HTMLTextAreaElement>){
    if(e.key==='ArrowDown'&&ready){e.preventDefault();resultRefs.current[0]?.focus();}
    else if(e.key==='Escape'&&state.status!=='idle'){e.preventDefault();e.stopPropagation();lookup.cancel();}
  }
  return <div className="sm:col-span-2 min-w-0 space-y-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <label htmlFor={id} className="text-xs font-medium">Alamat lokasi *</label>
      <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
        <input type="checkbox" checked={auto} disabled={disabled} onChange={e=>{setAuto(e.target.checked);lookup.cancel();try{window.sessionStorage.setItem(ADDRESS_AUTOCOMPLETE_PREF,e.target.checked?'on':'off');}catch{}}}/> Saran alamat otomatis
      </label>
    </div>
    <p id={id+'-help'} className="text-xs text-[var(--text-secondary)]">
      Pencarian mengirim alamat ke Photon. Aktifkan saran otomatis jika diperlukan; untuk alamat pribadi, gunakan titik manual.
    </p>
    <textarea id={id} ref={inputRef} required maxLength={1000} rows={2} disabled={disabled}
      value={address} placeholder="Contoh: Jalan Margonda Raya, Depok"
      onChange={e=>{setSelected(false);onChange(e.target.value);if(auto)lookup.search(e.target.value);else lookup.cancel();}}
      onKeyDown={onInputKey} aria-describedby={id+'-help'} className={inputClass+' resize-y'}/>
    <div className="flex flex-wrap items-center gap-2">
      <button type="button" disabled={disabled||address.trim().length<ADDRESS_MIN_LENGTH} onClick={()=>{setSelected(false);lookup.search(address,true);}}
        className="min-h-11 inline-flex items-center justify-center gap-2 rounded-lg border border-[var(--accent)] px-3 text-sm font-semibold text-[var(--accent)] disabled:opacity-50">
        <MapPinned size={16}/> Titikkan alamat di peta
      </button>
      {state.status!=='idle'&&<button type="button" disabled={disabled} onClick={lookup.cancel} className="min-h-11 px-2 text-xs text-[var(--text-secondary)]">Tutup hasil</button>}
    </div>
    <div role="status" aria-live="polite" className="text-xs text-[var(--text-secondary)]">
      {state.status==='loading'?'Mencari alamat…':state.status==='empty'?'Alamat belum ditemukan. Coba nama jalan dan kota, atau pilih titik manual.':state.status==='error'?(state.retryAt?'Pencarian sedang sibuk. Coba lagi nanti atau pilih titik manual.':'Pencarian gagal. Coba lagi atau pilih titik manual.'):ready?'Pilih alamat yang sesuai untuk menandai lokasinya.':selected?'Alamat dipilih. Periksa titik pada peta.':null}
    </div>
    {ready&&<ul aria-label="Hasil pencarian alamat" className="max-h-56 overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] divide-y divide-[var(--border-subtle)]">
      {state.results.map((result,i)=><li key={JSON.stringify([result.displayName,result.lat,result.lng])}>
        <button type="button" ref={el=>{resultRefs.current[i]=el;}} disabled={disabled} onClick={()=>choose(result)}
          onKeyDown={e=>{if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const next=i+(e.key==='ArrowDown'?1:-1);if(next<0)inputRef.current?.focus();else resultRefs.current[next]?.focus();}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();lookup.cancel();inputRef.current?.focus();}}}
          className="w-full min-h-12 flex items-start gap-2 px-3 py-2.5 text-left hover:bg-[var(--bg-tertiary)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[var(--accent)]">
          <MapPin size={16} className="mt-0.5 shrink-0 text-[var(--accent)]"/>
          <span className="min-w-0 [overflow-wrap:anywhere]"><span className="block text-sm font-medium">{result.mainText}</span><span className="block text-xs text-[var(--text-secondary)]">{result.secondaryText}</span></span>
        </button>
      </li>)}
    </ul>}
    {auto&&address.trim().length<ADDRESS_MIN_LENGTH&&<p className="text-xs text-[var(--text-secondary)]">Ketik minimal {ADDRESS_MIN_LENGTH} karakter.</p>}
  </div>;
}
