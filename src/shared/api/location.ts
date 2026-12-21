import { reportFailure } from '@/shared/utils/fieldworkDiagnostics';
import { supabase } from '@/shared/lib/supabase';
import { useAuthStore } from '@/app/store/authStore';
import type { UserLocation } from '@/entities/types';
import {
  fetchTrackingJourney, fetchTrackingLocations, fetchTrackingTechnicians, getTrackingDay,
  trackingAccuracy, trackingCoordinates, TRACKING_TECHNICIAN_ROLE, type TrackingSnapshot,
} from './trackingEvidence';

export type { UserLocation };

export interface PostLocationInput {
  latitude: number;
  longitude: number;
  accuracy?: number;
}

export async function postLocation(input: PostLocationInput): Promise<{ success: boolean }> {
  const user = useAuthStore.getState().user;
  const coordinates = trackingCoordinates(input.latitude, input.longitude);
  const accuracy = trackingAccuracy(input.accuracy);
  // Database requires accuracy; do not insert a fictitious value for a missing fix.
  if (!user?.isActive || user.role !== TRACKING_TECHNICIAN_ROLE || !coordinates || accuracy === undefined)
    return { success: false };

  const { error } = await supabase.from('user_locations').insert({
    user_id: user.uid, ...coordinates, accuracy, tracked_at: new Date().toISOString(),
  });

  if (error) {
    reportFailure('GPS_TRACKING_INSERT', error, 'Lokasi belum dapat dicatat.');
    return { success: false };
  }
  return { success: true };
}

function trackingScope() {
  const { user, activeCompanyId } = useAuthStore.getState();
  if (!user?.isActive || !['MASTER_SUPER_ADMIN', 'SUPERADMIN', 'ADMIN'].includes(user.role))
    throw new Error('Akses pelacakan tidak tersedia.');
  const companyId = user.role === 'MASTER_SUPER_ADMIN' ? activeCompanyId || user.companyId : user.companyId;
  if (!companyId) throw new Error('Perusahaan aktif belum tersedia.');
  return { companyId, userId: user.uid };
}

function ensureCurrent(scope: ReturnType<typeof trackingScope>) {
  const current = trackingScope();
  if (current.companyId !== scope.companyId || current.userId !== scope.userId)
    throw new Error('Perusahaan aktif atau sesi telah berubah.');
}

export async function fetchLatestLocations(): Promise<UserLocation[]> {
  const scope = trackingScope();
  const members = await fetchTrackingTechnicians(scope.companyId, supabase);
  ensureCurrent(scope);
  const locations = await fetchTrackingLocations(members, supabase);
  ensureCurrent(scope);
  return locations;
}

export async function fetchTrackingSnapshot(expectedCompanyId: string, mode: 'live' | 'journey'): Promise<TrackingSnapshot> {
  const scope = trackingScope();
  if (scope.companyId !== expectedCompanyId) throw new Error('Perusahaan aktif atau sesi telah berubah.');
  const now = new Date();
  const members = await fetchTrackingTechnicians(scope.companyId, supabase);
  ensureCurrent(scope);
  const [locations, journeyStops] = await Promise.all([
    // Journey evidence is independent of live pings, including when no ping is available.
    mode === 'live' ? fetchTrackingLocations(members, supabase, now) : Promise.resolve([]),
    mode === 'journey' ? fetchTrackingJourney(scope.companyId, members, supabase, now) : Promise.resolve([]),
  ]);
  ensureCurrent(scope);
  return { date: getTrackingDay(now).date, members, locations, journeyStops };
}
