import type {JenisLayanan, ServiceType} from '@/entities/types';

export type AddressPinDraft = {address:string; latitude:string; longitude:string};

/** Never carry an old location into a changed address, even while coordinates are incomplete.
 * Formatting-only differences do not invalidate a pin. The old pin is not silently recalled. */
export function changeAddressPin<T extends AddressPinDraft>(draft:T,address:string):T {
  const normalized=(value:string)=>value.trim().replace(/\s+/g,' ').toLocaleLowerCase('id-ID');
  if(normalized(draft.address)===normalized(address))return {...draft,address};
  return {...draft,address,latitude:'',longitude:''};
}

const quotationServices:Partial<Record<JenisLayanan,ServiceType>>={
  anti_rayap_injeksi:'TERMITE_CONTROL',anti_rayap_pipanisasi:'TERMITE_CONTROL',
  anti_rayap_baiting:'TERMITE_CONTROL',anti_rayap_soil:'TERMITE_CONTROL',
  anti_rayap_fumigasi:'FUMIGATION',pest_spraying:'GENERAL_PEST_CONTROL',
  pest_umum:'GENERAL_PEST_CONTROL',pest_rodent:'RODENT_CONTROL',pest_fogging:'MOSQUITO_CONTROL',
};
export function quotationWarrantyService(service:JenisLayanan):ServiceType|undefined{
  return quotationServices[service];
}

export type ScheduleWarranty = {serviceType?:ServiceType;garansiBulan:number;isActive:boolean;expiredAt:Date};
/** Only known, active and matching service warranties. Never infer from customer name or label. */
export function matchingWarrantyMonths(warranties:readonly ScheduleWarranty[],service:ServiceType):number{
  const matching=warranties.filter(w=>w.serviceType===service&&w.isActive&&Number.isInteger(w.garansiBulan)&&w.garansiBulan>0&&w.garansiBulan<=120&&Number.isFinite(w.expiredAt.getTime()));
  return matching.sort((a,b)=>b.expiredAt.getTime()-a.expiredAt.getTime())[0]?.garansiBulan??0;
}
