import { readCustomerPin } from '@/shared/utils/customerPin';
import { customerNameKey } from './customerDirectoryModel';

export interface LegacyLocation {
  sourceId: string;
  name: string;
  address: string;
  latitude?: unknown;
  longitude?: unknown;
}

/** Compare normalized rendering of addresses, never similarity/fuzzy matching. */
export function addressIdentity(value: string): string {
  return value.trim().toLowerCase().replace(/[\s,;]+/g, ' ').trim();
}

function locationIdentity(row: LegacyLocation): string {
  const addr = addressIdentity(row.address);
  if (addr) return 'address:' + addr;
  const pin = readCustomerPin(row.latitude, row.longitude);
  return pin ? 'pin:' + pin.latitude + ',' + pin.longitude : '';
}

/** Name-only legacy IDs are retained for unambiguous names (historical checklists depend on
 * them). When there are multiple observed locations for the same name, split the view
 * into distinct source/site groups. Unknown-site records may not be assigned to any of
 * those sites. Split keys are read-model identifiers, never SQL master aliases. */
export function buildLegacyIdentity(rows: readonly LegacyLocation[]) {
  const sites = new Map<string, Set<string>>();
  for (const row of rows) {
    const key = customerNameKey(row.name), site = locationIdentity(row);
    if (!key || !site) continue;
    const existing = sites.get(key) ?? new Set<string>();
    existing.add(site); sites.set(key, existing);
  }
  const ambiguousNames = new Set([...sites].filter(([, set]) => set.size > 1).map(([key]) => key));
  return {
    ambiguousNames,
    key(row: LegacyLocation): string {
      const name = customerNameKey(row.name);
      if (!ambiguousNames.has(name)) return name;
      // Length-framed prefix avoids collision with an ordinary customer name.
      return 'legacy-site:' + JSON.stringify([name, locationIdentity(row) || 'unknown:' + row.sourceId]);
    },
    isAmbiguous(name: string) { return ambiguousNames.has(customerNameKey(name)); },
  };
}

/** A master profile and same-name legacy location with differing recorded addresses
 * require explicit reconciliation, never automatic history inheritance. */
export function canLinkDirectoryHistory(masterAddress: string, legacyAddress: string): boolean {
  const master = addressIdentity(masterAddress), legacy = addressIdentity(legacyAddress);
  return Boolean(master && legacy && master === legacy);
}

export function directoryCustomerViewKey(profileId: string) {
  return 'master:' + profileId;
}
