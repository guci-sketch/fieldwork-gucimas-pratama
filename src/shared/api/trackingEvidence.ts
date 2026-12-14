import type { UserLocation, WorkReportStatus } from '@/entities/types';
import type { supabase } from '@/shared/lib/supabase';
import { reportDateBounds, reportDatePreset } from './adminReportFilters';
import { getWorkReportStatusMeta } from '@/shared/utils/riskMeta';

export const TRACKING_TECHNICIAN_ROLE = 'TEKNISI_LAPANGAN';
export type TrackingTechnician = { id: string; name: string; isActive: boolean };
export type JourneyStopPoint = {
  id: string;
  order: number;
  userId: string;
  userName: string;
  projectName: string;
  clientName: string;
  latitude: number;
  longitude: number;
  timeLabel: string;
  statusLabel: string;
  // Older evidence does not identify which team member checked in.
  attribution: 'CHECK_IN_ACTOR' | 'REPORT_OWNER';
};
export type TrackingSnapshot = {
  date: string;
  members: TrackingTechnician[];
  locations: UserLocation[];
  journeyStops: JourneyStopPoint[];
};

type TrackingUserRow = { id: string; name: string; role: string; company_id: string; is_active: boolean };
type LocationRow = { user_id: string; latitude: unknown; longitude: unknown; accuracy: unknown; tracked_at: string };
type TrackingProject = { project_name?: string; client_name?: string; company_id?: string };
type CheckInRow = {
  id: string;
  company_id: string;
  status: WorkReportStatus;
  executor_id: string | null;
  check_in_at: string | null;
  check_in_latitude: unknown;
  check_in_longitude: unknown;
  projects?: TrackingProject | TrackingProject[] | null;
  documentation_photos?: Array<{ photo_type: string; captured_at: string; operation_actor: string | null }>;
};

export function trackingCoordinates(latitude: unknown, longitude: unknown): { latitude: number; longitude: number } | null {
  // Missing, NaN/Infinity and the legacy (0,0) placeholder are not GPS evidence.
  if (typeof latitude !== 'number' || typeof longitude !== 'number' ||
      !Number.isFinite(latitude) || !Number.isFinite(longitude) ||
      Math.abs(latitude) > 90 || Math.abs(longitude) > 180 ||
      (latitude === 0 && longitude === 0)) return null;
  return { latitude, longitude };
}

export function trackingAccuracy(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : undefined;
}

export function trackingMembers(rows: TrackingUserRow[], companyId: string): TrackingTechnician[] {
  if (!companyId) return [];
  return rows.filter(row => row.company_id === companyId && row.role === TRACKING_TECHNICIAN_ROLE)
    .map(row => ({ id: row.id, name: row.name, isActive: row.is_active === true }));
}

export function buildTrackingLocations(rows: LocationRow[], members: TrackingTechnician[], now: Date): UserLocation[] {
  const memberById = new Map(members.map(m => [m.id, m]));
  const latest = new Map<string, UserLocation>();
  for (const row of rows) {
    const member = memberById.get(row.user_id);
    const coordinates = trackingCoordinates(row.latitude, row.longitude);
    const timestamp = Date.parse(row.tracked_at);
    if (!member?.isActive || !coordinates || !Number.isFinite(timestamp) || timestamp > now.getTime()) continue;
    const previous = latest.get(row.user_id);
    if (previous && Date.parse(previous.trackedAt) >= timestamp) continue;
    latest.set(row.user_id, {
      userId: member.id, userName: member.name, ...coordinates,
      trackedAt: row.tracked_at, accuracy: trackingAccuracy(row.accuracy),
    });
  }
  return [...latest.values()];
}

export function trackingFreshness(member: TrackingTechnician, location?: UserLocation, now = new Date()) {
  if (!member.isActive) return 'INACTIVE';
  if (!location || !trackingCoordinates(location.latitude, location.longitude)) return 'NO_GPS';
  const age = now.getTime() - Date.parse(location.trackedAt);
  if (!Number.isFinite(age) || age < 0) return 'NO_GPS';
  if (age <= 10 * 60_000) return 'RECENT';
  if (age <= 60 * 60_000) return 'WITHIN_HOUR';
  return 'STALE';
}

export function trackingClock(timestamp: string): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit',
  }).format(new Date(timestamp));
}

export function getTrackingDay(now: Date) {
  const date = reportDatePreset('today', now).startDate!;
  const { from, before } = reportDateBounds(date, date);
  return { date, from: from!, before: before! };
}

function projectFor(row: CheckInRow): TrackingProject | null {
  return Array.isArray(row.projects) ? (row.projects.length === 1 ? row.projects[0] : null) : row.projects ?? null;
}

export function buildJourneyStops(rows: CheckInRow[], members: TrackingTechnician[], companyId: string, now: Date): JourneyStopPoint[] {
  const day = getTrackingDay(now);
  const memberById = new Map(members.map(m => [m.id, m]));
  const dedupe = new Set<string>();
  const orders = new Map<string, number>();
  return rows
    .filter(row => {
      const timestamp = row.check_in_at ? Date.parse(row.check_in_at) : NaN;
      return row.company_id === companyId &&
        projectFor(row)?.company_id === companyId &&
        ['WORKING', 'COMPLETED', 'FLAGGED', 'REVIEWED'].includes(row.status) &&
        Number.isFinite(timestamp) &&
        timestamp >= Date.parse(day.from) && timestamp < Date.parse(day.before) &&
        timestamp <= now.getTime() &&
        trackingCoordinates(row.check_in_latitude, row.check_in_longitude) !== null;
    })
    .sort((a, b) => Date.parse(a.check_in_at!) - Date.parse(b.check_in_at!) || a.id.localeCompare(b.id))
    .flatMap(row => {
      if (dedupe.has(row.id)) return [];
      dedupe.add(row.id);
      // RUN-K records the actual submitting technician in server-written attendance metadata.
      // Legacy reports retain real check-in points but only report-owner attribution.
      const actorId = row.documentation_photos?.find(photo =>
        photo.photo_type === 'CHECK_IN' && photo.operation_actor &&
        Date.parse(photo.captured_at) === Date.parse(row.check_in_at!))?.operation_actor;
      const member = memberById.get(actorId || row.executor_id || '');
      if (!member) return [];
      const order = (orders.get(member.id) ?? 0) + 1;
      orders.set(member.id, order);
      return [{
        id: row.id,
        order,
        userId: member.id,
        userName: member.name,
        projectName: projectFor(row)?.project_name ?? '',
        clientName: projectFor(row)?.client_name ?? '',
        ...trackingCoordinates(row.check_in_latitude, row.check_in_longitude)!,
        timeLabel: trackingClock(row.check_in_at!),
        statusLabel: getWorkReportStatusMeta(row.status).label,
        attribution: actorId ? 'CHECK_IN_ACTOR' as const : 'REPORT_OWNER' as const,
      }];
    });
}

/** Connecting lines may only include check-ins attributed to an actual submitting technician. */
export function journeyPathCoordinates(stops: JourneyStopPoint[]): [number, number][] {
  return [...stops]
    .filter(stop => stop.attribution === 'CHECK_IN_ACTOR' && trackingCoordinates(stop.latitude, stop.longitude))
    .sort((a,b) => a.order - b.order)
    .map(stop => [stop.latitude, stop.longitude]);
}

// Fetch all matching rows, independent of report-list filters/pagination (PostgREST defaults to a 1,000 row cap).
async function fetchTrackingPages<Row>(
  load: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: unknown }>,
): Promise<Row[]> {
  const result: Row[] = [];
  for (let from = 0; ; from = result.length) {
    const { data, error } = await load(from, from + 999);
    if (error || !data) throw new Error('Data pelacakan belum dapat dimuat. Periksa koneksi dan izin akses.');
    result.push(...data);
    if (data.length < 1000) return result;
  }
}

export async function fetchTrackingTechnicians(companyId: string, client: typeof supabase): Promise<TrackingTechnician[]> {
  if (!companyId) throw new Error('Perusahaan aktif belum tersedia.');
  const rows = await fetchTrackingPages<TrackingUserRow>((from, to) =>
    client.from('users').select('id,name,role,company_id,is_active')
      .eq('company_id', companyId).eq('role', TRACKING_TECHNICIAN_ROLE)
      .order('id').range(from, to));
  return trackingMembers(rows, companyId).sort((a, b) => a.name.localeCompare(b.name, 'id-ID') || a.id.localeCompare(b.id));
}

export async function fetchTrackingLocations(members: TrackingTechnician[], client: typeof supabase, now = new Date()): Promise<UserLocation[]> {
  // One latest row per active technician; a busy transmitter must not crowd other technicians out.
  const rows = await Promise.all(members.filter(m => m.isActive).map(async member => {
    const { data, error } = await client.from('user_locations')
      .select('user_id,latitude,longitude,accuracy,tracked_at')
      .eq('user_id', member.id).lte('tracked_at', now.toISOString())
      .order('tracked_at', { ascending: false }).limit(1);
    if (error || !data) throw new Error('Posisi terakhir teknisi belum dapat dimuat.');
    return data;
  }));
  return buildTrackingLocations(rows.flat(), members, now);
}

export async function fetchTrackingJourney(companyId: string, members: TrackingTechnician[], client: typeof supabase, now = new Date()): Promise<JourneyStopPoint[]> {
  if (!companyId) throw new Error('Perusahaan aktif belum tersedia.');
  if (!members.length) return [];
  const day = getTrackingDay(now);
  const rows = await fetchTrackingPages<CheckInRow>((from, to) => client.from('work_reports')
    .select('id,company_id,status,executor_id,check_in_at,check_in_latitude,check_in_longitude,projects(project_name,client_name,company_id),documentation_photos(photo_type,captured_at,operation_actor:metadata->>operationActor)')
    .eq('company_id', companyId).gte('check_in_at', day.from).lt('check_in_at', day.before)
    .lte('check_in_at', now.toISOString())
    .in('status', ['WORKING', 'COMPLETED', 'FLAGGED', 'REVIEWED'])
    .eq('documentation_photos.photo_type', 'CHECK_IN')
    .order('check_in_at', { ascending: true }).order('id', { ascending: true }).range(from, to));
  return buildJourneyStops(rows, members, companyId, now);
}
