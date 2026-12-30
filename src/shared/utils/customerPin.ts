/** A customer/project pin is a complete coordinate pair, not device/GPS authenticity.
 * Zero on either axis is valid; (0,0) is the legacy "not set" sentinel. Never mix axes
 * from different records. */
export type CustomerPin = { latitude: number; longitude: number };

export function readCustomerPin(latitude: unknown, longitude: unknown): CustomerPin | null {
  if (typeof latitude !== 'number' || typeof longitude !== 'number' ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ||
      (latitude === 0 && longitude === 0)) return null;
  return { latitude, longitude };
}

export function hasCustomerPin(row: { latitude?: unknown; longitude?: unknown }): boolean {
  return readCustomerPin(row.latitude, row.longitude) !== null;
}

export function optionalCustomerPin(latitude: unknown, longitude: unknown): Partial<CustomerPin> {
  const pin = readCustomerPin(latitude, longitude);
  return { latitude: pin?.latitude, longitude: pin?.longitude };
}
