// An external edit must recenter for sub-10m adjustments as well. A 5cm
// tolerance avoids feedback from floating-point map roundtrips.
export const shouldSyncMapCenter=(distanceMeters:number):boolean=>Number.isFinite(distanceMeters)&&distanceMeters>0.05;
export const OSM_TILE_ATTRIBUTION='&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';
export function runMapInternalMove<T>(guard:{current:boolean},move:()=>T):T{
  const previous=guard.current;
  guard.current=true;
  try{return move();}finally{guard.current=previous;}
}
