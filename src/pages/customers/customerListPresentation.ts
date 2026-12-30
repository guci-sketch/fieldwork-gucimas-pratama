export const minCustomerTableWidth=760;

export function effectiveCustomerViewMode(preferred:'card'|'table', containerWidth:number):'card'|'table' {
  return preferred==='table' && containerWidth>minCustomerTableWidth?'table':'card';
}

export function customerListState({ready,error,filtersActive,archived,count}:{
  ready:boolean;error:string|null;filtersActive:boolean;archived:boolean;count:number;
}):'loading'|'error'|'filtered-empty'|'archived-empty'|'empty'|'results' {
  if (error) return 'error';
  if (!ready) return 'loading';
  if (count>0) return 'results';
  if (filtersActive) return 'filtered-empty';
  return archived?'archived-empty':'empty';
}
