import {readCustomerPin} from '@/shared/utils/customerPin';
import type {AddressSuggestion} from '@/shared/utils/geocoding';

export const ADDRESS_MIN_LENGTH=4;
export const ADDRESS_DEBOUNCE_MS=650;
export const ADDRESS_MIN_REQUEST_INTERVAL_MS=1200;
export type AddressLookupState={status:'idle'|'loading'|'ready'|'empty'|'error';results:AddressSuggestion[];retryAt?:number};
const DEFAULT_COOLDOWN_MS=30000;
export class AddressLookupBusyError extends Error {
  constructor(public retryAt:number){super('Address service unavailable (busy)');}
}
export function addressRetryAt(header:string|null,now=Date.now()):number{
  if(header&&/^\d+$/.test(header.trim())){const seconds=Number(header);if(Number.isSafeInteger(seconds)&&seconds<=Number.MAX_SAFE_INTEGER/1000)return now+Math.max(1200,seconds*1000);}
  const date=header?Date.parse(header):NaN;
  return Number.isFinite(date)?Math.max(now+1200,date):now+DEFAULT_COOLDOWN_MS;
}
const idle:AddressLookupState={status:'idle',results:[]};
const clean=(v:unknown)=>typeof v==='string'?v.trim():'';
const object=(v:unknown):Record<string,unknown>=>v&&typeof v==='object'?v as Record<string,unknown>:{};

/** No invented coordinates or labels; only actual Indonesian GeoJSON points. */
export function parseCustomerAddressResults(value:unknown):AddressSuggestion[]{
  const features=object(value).features;
  if(!Array.isArray(features))throw new Error('Invalid address response');
  const results:AddressSuggestion[]=[];
  const seen=new Set<string>();
  for(const feature of features){
    const f=object(feature),p=object(f.properties),g=object(f.geometry);
    if(clean(p.countrycode).toUpperCase()!=='ID'||g.type!=='Point'||!Array.isArray(g.coordinates))continue;
    const pin=readCustomerPin(g.coordinates[1],g.coordinates[0]);
    if(!pin)continue;
    const street=[clean(p.street),clean(p.housenumber)].filter(Boolean).join(' ');
    const parts=[clean(p.name),street,clean(p.district),clean(p.city)||clean(p.county),clean(p.state),clean(p.postcode)].filter(Boolean);
    if(!parts.length)continue;
    const unique=[...new Set(parts)];
    const mainText=unique[0],secondaryText=[...unique.slice(1),'Indonesia'].join(', ');
    const displayName=[mainText,secondaryText].join(', ');
    if(displayName.length>1000)continue;
    const key=JSON.stringify([displayName,pin.latitude,pin.longitude]);
    if(seen.has(key))continue;
    seen.add(key);
    results.push({displayName,mainText,secondaryText,lat:pin.latitude,lng:pin.longitude});
    if(results.length===6)break;
  }
  return results;
}

export async function lookupCustomerAddress(query:string,signal:AbortSignal):Promise<AddressSuggestion[]>{
  const q=query.trim();
  if(q.length<ADDRESS_MIN_LENGTH||q.length>1000)return [];
  // Photon supports search-as-you-type. Do not use public Nominatim for autocomplete.
  const params=new URLSearchParams({q,limit:'6',countrycode:'ID'});
  const response=await fetch('https://photon.komoot.io/api/?'+params.toString(),{
    signal,credentials:'omit',referrerPolicy:'no-referrer',
  });
  if(response.status===429||response.status===503)throw new AddressLookupBusyError(addressRetryAt(response.headers.get('retry-after')));
  if(!response.ok)throw new Error('Address service unavailable');
  return parseCustomerAddressResults(await response.json());
}

/** Per-form request coordinator. Only current input can update results.
 * Cancelling never changes a selected pin, and responses never write customer data. */
export function createCustomerAddressLookup(
  publish:(state:AddressLookupState)=>void,
  lookup=lookupCustomerAddress,
  debounce=ADDRESS_DEBOUNCE_MS,
  interval=ADDRESS_MIN_REQUEST_INTERVAL_MS,
  timeout=10000,
){
  let generation=0,timer:ReturnType<typeof setTimeout>|undefined,active:AbortController|undefined;
  let deadline:ReturnType<typeof setTimeout>|undefined,lastRequest=-Infinity;
  const cache=new Map<string,{results:AddressSuggestion[];expires:number}>();
  let retryAt=0;
  const stop=()=>{
    generation++;clearTimeout(timer);clearTimeout(deadline);
    active?.abort();active=undefined;
  };
  const cancel=()=>{stop();publish(idle);};
  function search(raw:string,immediate=false){
    stop();
    const q=raw.trim(),id=generation;
    if(q.length<ADDRESS_MIN_LENGTH||q.length>1000){publish(idle);return;}
    const key=q.toLocaleLowerCase('id');
    const cached=cache.get(key);
    if(cached&&cached.expires>Date.now()){publish({status:cached.results.length?'ready':'empty',results:cached.results});return;}
    cache.delete(key);
    if(Date.now()<retryAt){publish({status:'error',results:[],retryAt});return;}
    publish({status:'loading',results:[]});
    timer=setTimeout(async()=>{
      if(id!==generation)return;
      const controller=new AbortController();active=controller;lastRequest=Date.now();
      deadline=setTimeout(()=>{
        if(generation!==id)return;
        stop();publish({status:'error',results:[]});
      },timeout);
      try{
        const results=await lookup(q,controller.signal);
        if(id!==generation||controller.signal.aborted)return;
        if(cache.size>=20)cache.delete(cache.keys().next().value!);
        cache.set(key,{results,expires:Date.now()+(results.length?300000:30000)});
        publish({status:results.length?'ready':'empty',results});
      }catch(error){
        if(id===generation&&!controller.signal.aborted){
          if(error instanceof AddressLookupBusyError){retryAt=error.retryAt;publish({status:'error',results:[],retryAt});}
          else publish({status:'error',results:[]});
        }
      }finally{
        if(id===generation){clearTimeout(deadline);active=undefined;}
      }
    },Math.max(immediate?0:debounce,interval-(Date.now()-lastRequest)));
  }
  return {search,cancel,dispose:()=>{stop();cache.clear();}};
}
