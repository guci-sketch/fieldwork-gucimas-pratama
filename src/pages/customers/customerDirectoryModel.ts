export type DirectoryCategory = 'PCO' | 'AR';
export type DirectoryAction = 'create' | 'adopt' | 'update' | 'archive' | 'restore';
export interface DirectoryProfile {
  id: string; company_id: string; anchor_key: string; name: string; address: string;
  pic_name: string; phone: string; category: DirectoryCategory; latitude: number | null; longitude: number | null;
  archived_at: string | null; revision: number; aliases: string[];
}
export interface DirectoryDraft {
  name: string; address: string; pic_name: string; phone: string;
  category: DirectoryCategory; latitude: string; longitude: string;
}
export const customerNameKey = (name: string) => name.trim().toLowerCase().replace(/\s+/g, '_');
export function validateDirectoryDraft(input: DirectoryDraft) {
  const name = input.name.trim(), address = input.address.trim(), pic_name = input.pic_name.trim(), phone = input.phone.trim();
  if (!name || name.length > 200) throw new Error('Isi nama pelanggan (maksimum 200 karakter).');
  if (!address || address.length > 1000) throw new Error('Isi alamat lokasi (maksimum 1000 karakter).');
  if (pic_name.length > 160) throw new Error('Nama PIC maksimum 160 karakter.');
  if (phone && (phone.length > 40 || !/^[+0-9() .-]+$/.test(phone) || !/^\d{7,15}$/.test(phone.replace(/\D/g,'')))) throw new Error('Isi nomor kontak yang valid (7–15 digit), atau kosongkan.');
  if (input.category !== 'PCO' && input.category !== 'AR') throw new Error('Pilih layanan utama.');
  const hasLat = input.latitude.trim() !== '', hasLon = input.longitude.trim() !== '';
  const latitude = hasLat ? Number(input.latitude) : null, longitude = hasLon ? Number(input.longitude) : null;
  if (hasLat !== hasLon || (latitude !== null && longitude !== null &&
     (!Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude)>90 || Math.abs(longitude)>180 || (latitude===0 && longitude===0)))) {
    throw new Error('Isi kedua koordinat yang valid atau kosongkan keduanya.');
  }
  return {name,address,pic_name,phone,category:input.category,latitude,longitude};
}
export function directoryAliases(profile: DirectoryProfile): string[] {
  return [...new Set([profile.anchor_key,...profile.aliases,customerNameKey(profile.name)])];
}
/** Each profile owns monotonically recorded aliases; preserve the immutable legacy history key. */
export function groupDirectoryAliases<T>(legacy: ReadonlyMap<string,T>, profile: DirectoryProfile) {
  return directoryAliases(profile).map(key => [key,legacy.get(key)] as const).filter((row): row is readonly [string,T] => row[1] !== undefined);
}
export function parseDirectoryProfiles(raw: unknown, companyId: string): DirectoryProfile[] {
  if (!Array.isArray(raw)) throw new Error('Format master pelanggan tidak valid.');
  const aliases = new Set<string>(), ids = new Set<string>();
  return raw.map((p: any) => {
    if (!p || typeof p.id!=='string' || p.company_id!==companyId || typeof p.anchor_key!=='string' ||
      typeof p.name!=='string' || typeof p.address!=='string' || typeof p.pic_name!=='string' || typeof p.phone!=='string' ||
      !['PCO','AR'].includes(p.category) || !Number.isInteger(p.revision) || p.revision<1 ||
      (p.archived_at!==null && typeof p.archived_at!=='string') || !Array.isArray(p.aliases) || !p.aliases.every((a:unknown)=>typeof a==='string') ||
      !p.aliases.includes(p.anchor_key) || !p.aliases.includes(customerNameKey(p.name)) ||
      !((p.latitude===null && p.longitude===null) || (typeof p.latitude==='number' && typeof p.longitude==='number' &&
        Number.isFinite(p.latitude) && Number.isFinite(p.longitude) && Math.abs(p.latitude)<=90 && Math.abs(p.longitude)<=180 && !(p.latitude===0 && p.longitude===0)))) {
      throw new Error('Master pelanggan tidak sesuai kontrak.');
    }
    if (ids.has(p.id)) throw new Error('Identitas pelanggan duplikat.');
    ids.add(p.id);
    for (const key of new Set<string>(p.aliases)) {
      if (aliases.has(key)) throw new Error('Nama referensi pelanggan bertabrakan.');
      aliases.add(key);
    }
    return p as DirectoryProfile;
  });
}
