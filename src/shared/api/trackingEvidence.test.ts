import test from 'node:test';
import assert from 'node:assert/strict';
import type { supabase } from '@/shared/lib/supabase';
import {
  trackingMembers, buildTrackingLocations, trackingFreshness, buildJourneyStops,
  fetchTrackingTechnicians, fetchTrackingLocations, fetchTrackingJourney, getTrackingDay,
  } from './trackingEvidence';

const now = new Date('2026-12-14T04:00:00Z');
const tech = { id: 'tech', name: 'Teknisi Asli', role: 'TEKNISI_LAPANGAN', company_id: 'company', is_active: true };
const team = { ...tech, id: 'team', name: 'Anggota tim' };
const admin = { ...tech, id: 'admin', name: 'Admin Operasional', role: 'ADMIN' };
const other = { ...tech, id: 'other', company_id: 'other-company' };
const inactive = { ...tech, id: 'inactive', is_active: false };
const members = trackingMembers([tech, team, admin, other, inactive], 'company');
const checkIn = {
  id: 'r1', company_id: 'company', status: 'WORKING' as const, executor_id: tech.id,
  check_in_at: '2026-12-14T01:00:00Z', check_in_latitude: -6.25, check_in_longitude: 106.9,
  projects: { project_name: 'Pelanggan A', client_name: 'Uji', company_id: 'company' },
  documentation_photos: [{ operation_actor: tech.id, photo_type: 'CHECK_IN', captured_at: '2026-12-14T01:00:00Z' }],
};
const ping = { user_id: tech.id, latitude: -6.25, longitude: 106.9, accuracy: 17.5, tracked_at: '2026-12-14T03:53:00Z' };

test('L-B01: tracking roster only tenant technicians; no special email exception', () => {
  assert.deepEqual(members.map(m => m.id), ['tech', 'team', 'inactive']);
  assert.deepEqual(trackingMembers([tech, admin, other], ''), []);
});

test('L-B01: exclude non-technician / cross-tenant / inactive pings, invalid coordinates and future records; unknown accuracy remains unknown', () => {
  const locations = buildTrackingLocations([
    { ...ping, user_id: admin.id }, { ...ping, user_id: other.id }, { ...ping, user_id: inactive.id },
    { ...ping, user_id: team.id, latitude: null },
    { ...ping, user_id: team.id, latitude: 0, longitude: 0 },
    { ...ping, user_id: team.id, latitude: -91 },
    { ...ping, user_id: team.id, longitude: NaN },
    { ...ping, user_id: team.id, longitude: 181 },
    { ...ping, tracked_at: 'not-a-date' },
    { ...ping, tracked_at: '2026-12-14T04:05:00Z' },
    { ...ping, tracked_at: '2026-12-14T03:50:00Z' },
    { ...ping, accuracy: null },
  ], members, now);
  assert.equal(locations.length, 1);
  assert.equal(locations[0].userName, tech.name);
  assert.equal(locations[0].trackedAt, ping.tracked_at);
  assert.equal(locations[0].accuracy, undefined);
});

test('L-B01: freshness is evidence-based; no GPS or disabled account is never active', () => {
  const valid = buildTrackingLocations([ping], members, now)[0];
  const member = members[0];
  assert.equal(trackingFreshness(member, valid, now), 'RECENT');
  assert.equal(trackingFreshness(member, { ...valid, trackedAt: '2026-12-14T03:30:00Z' }, now), 'WITHIN_HOUR');
  assert.equal(trackingFreshness(member, { ...valid, trackedAt: '2026-12-14T02:59:00Z' }, now), 'STALE');
  assert.equal(trackingFreshness(member, { ...valid, trackedAt: '2026-12-14T04:01:00Z' }, now), 'NO_GPS');
  assert.equal(trackingFreshness(member, undefined, now), 'NO_GPS');
  assert.equal(trackingFreshness(members[2], valid, now), 'INACTIVE');
});

test('L-B02: only genuine same-tenant same-day check-in points; no project pin or READY/createdAt fallback', () => {
  const actual = buildJourneyStops([
    { ...checkIn, id: 'later', check_in_at: '2026-12-14T02:00:00Z', documentation_photos: [] },
    checkIn,
    checkIn,
    { ...checkIn, id: 'ready', status: 'READY', check_in_at: null, check_in_latitude: null, check_in_longitude: null },
    { ...checkIn, id: 'bad-ready', status: 'READY' },
    { ...checkIn, id: 'bad-draft', status: 'DRAFT' },
    { ...checkIn, id: 'no-time', check_in_at: null },
    { ...checkIn, id: 'bad-time', check_in_at: 'bad' },
    { ...checkIn, id: 'bad-coordinate', check_in_latitude: null },
    { ...checkIn, id: 'zero', check_in_latitude: 0, check_in_longitude: 0 },
    { ...checkIn, id: 'range', check_in_latitude: 91 },
    { ...checkIn, id: 'before-today', check_in_at: '2026-12-13T16:59:59Z' },
    { ...checkIn, id: 'future', check_in_at: '2026-12-14T04:01:00Z' },
    { ...checkIn, id: 'other', company_id: other.company_id },
    { ...checkIn, id: 'other-project', projects: { ...checkIn.projects, company_id: other.company_id } },
    { ...checkIn, id: 'admin-actor', documentation_photos: [{ ...checkIn.documentation_photos[0], operation_actor: admin.id }] },
    { ...checkIn, id: 'admin-owner', executor_id: admin.id, documentation_photos: [] },
    { ...checkIn, id: 'ownerless', executor_id: null, documentation_photos: [] },
  ], members, 'company', now);
  assert.deepEqual(actual.map(s => s.id), ['r1','later']);
  assert.deepEqual(actual.map(s => s.order), [1,2]);
  assert.equal(actual[0].timeLabel, '08.00');
  assert.equal(actual[0].latitude, -6.25);
  assert.equal(actual[0].longitude, 106.9);
  assert.equal(actual[0].userName, tech.name);
  assert.equal(actual[0].attribution, 'CHECK_IN_ACTOR');
  assert.equal(actual[1].attribution, 'REPORT_OWNER');
  assert.deepEqual(buildJourneyStops([], members, 'company', now), []);
});

test('L-B02: actual team actor is used rather than owner; legacy reports labelled owner-only, outside-radius review retained', () => {
  const result = buildJourneyStops([
    { ...checkIn, status: 'FLAGGED', documentation_photos: [{ ...checkIn.documentation_photos[0], operation_actor: team.id }] },
    { ...checkIn, id: 'legacy', check_in_at: '2026-12-14T02:00:00Z', documentation_photos: [] },
  ], members, 'company', now);
  assert.equal(result[0].userId, team.id);
  assert.equal(result[0].attribution, 'CHECK_IN_ACTOR');
  assert.equal(result[1].userId, tech.id);
  assert.equal(result[1].attribution, 'REPORT_OWNER');
  assert.deepEqual(result.map(s => s.order), [1,1]);
});

test('L-B02: WIB day boundary independent of host time zone', () => {
  assert.deepEqual(getTrackingDay(new Date('2026-12-13T17:00:00Z')), {
    date: '2026-12-14', from: '2026-12-13T17:00:00.000Z', before: '2026-12-14T17:00:00.000Z',
  });
});

test('L-B01/L-B02: query explicitly scopes roles, tenant, actual check-in and bounded WIB day; reads second page', async () => {
  const calls: [string, ...unknown[]][] = [];
  let reportRanges = 0;
  const fake = { from(table: string) {
    calls.push(['from', table]);
    const query: any = {
      select(...args: unknown[]) { calls.push(['select', ...args]); return query; },
      eq(...args: unknown[]) { calls.push(['eq', ...args]); return query; },
      in(...args: unknown[]) { calls.push(['in', ...args]); return query; },
      gte(...args: unknown[]) { calls.push(['gte', ...args]); return query; },
      lt(...args: unknown[]) { calls.push(['lt', ...args]); return query; },
      lte(...args: unknown[]) { calls.push(['lte', ...args]); return query; },
      order(...args: unknown[]) { calls.push(['order', ...args]); return query; },
      limit(...args: unknown[]) { calls.push(['limit', ...args]); return query; },
      range(from: number, to: number) {
        calls.push(['range', from, to]);
        if (table === 'users') return Promise.resolve({ data: [tech, admin, other], error: null });
        reportRanges++;
        return Promise.resolve({ data: from === 0 ? Array.from({ length: 1000 }, (_, i) => ({ ...checkIn, id: 'r-' + i })) : [{ ...checkIn, id: 'second-page' }], error: null });
      },
      then(resolve: (value: unknown) => unknown) { return Promise.resolve(resolve({ data: [ping], error: null })); },
    };
    return query;
  }} as unknown as typeof supabase;
  const roster = await fetchTrackingTechnicians('company', fake);
  assert.deepEqual(roster.map(m => m.id), [tech.id]);
  assert.deepEqual(await fetchTrackingLocations(roster, fake, now), buildTrackingLocations([ping], roster, now));
  const stops = await fetchTrackingJourney('company', roster, fake, now);
  assert.equal(reportRanges, 2);
  assert.equal(stops.length, 1001);
  assert.ok(calls.some(c => c[0] === 'eq' && c[1] === 'company_id' && c[2] === 'company'));
  assert.ok(calls.some(c => c[0] === 'eq' && c[1] === 'role' && c[2] === 'TEKNISI_LAPANGAN'));
  assert.ok(calls.some(c => c[0] === 'eq' && c[1] === 'user_id' && c[2] === tech.id));
  assert.ok(calls.some(c => c[0] === 'gte' && c[1] === 'check_in_at' && c[2] === '2026-12-13T17:00:00.000Z'));
  assert.ok(calls.some(c => c[0] === 'lt' && c[1] === 'check_in_at' && c[2] === '2026-12-14T17:00:00.000Z'));
  assert.ok(calls.some(c => c[0] === 'range' && c[1] === 1000 && c[2] === 1999));
  assert.ok(calls.some(c => c[0] === 'select' && String(c[1]).includes('check_in_latitude,check_in_longitude')));
});

test('L-B02: failed query is distinguishable from genuinely empty evidence', async () => {
  const mock = {} as typeof supabase;
  await assert.rejects(fetchTrackingJourney('', members, mock, now), /Perusahaan aktif/);
  await assert.rejects(fetchTrackingTechnicians('', mock), /Perusahaan aktif/);
  const query: any = {};
  for (const method of ['select','eq','gte','lt','lte','in','order']) query[method] = () => query;
  query.range = () => Promise.resolve({ data: null, error: { message: 'network' } });
  const broken = { from: () => query } as unknown as typeof supabase;
  await assert.rejects(fetchTrackingJourney('company', members, broken, now), /Data pelacakan/);
  assert.deepEqual(await fetchTrackingJourney('company', [], broken, now), []);
});

test('L-B02: route lines exclude legacy owner-attributed points and cannot append live GPS', async () => {
  const { journeyPathCoordinates } = await import('./trackingEvidence');
  const stops = buildJourneyStops([
    checkIn,
    { ...checkIn, id: 'next', check_in_at: '2026-12-14T02:00:00Z', check_in_latitude: -6.3,
      documentation_photos: [{ ...checkIn.documentation_photos[0], captured_at: '2026-12-14T02:00:00Z' }] },
    { ...checkIn, id: 'legacy', check_in_at: '2026-12-14T03:00:00Z', check_in_latitude: -6.1, documentation_photos: [] },
  ], members, 'company', now);
  assert.deepEqual(journeyPathCoordinates(stops), [[-6.25, 106.9], [-6.3, 106.9]]);
});

test('L-B02: installed Supabase SDK builds expected nested JSON alias + photo type filter request', async () => {
  const { createClient } = await import('@supabase/supabase-js');
  let requested: URL | undefined;
  const client = createClient('https://example.test', 'test-anon-key', {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async input => {
      requested = new URL(String(input));
      return new Response('[]', { status: 200, headers: { 'content-type': 'application/json' } });
    } },
  });
  assert.deepEqual(await fetchTrackingJourney('company', members, client, now), []);
  assert.equal(requested?.pathname, '/rest/v1/work_reports');
  assert.ok(requested?.searchParams.get('select')?.includes('documentation_photos(photo_type,captured_at,operation_actor:metadata->>operationActor)'));
  assert.equal(requested?.searchParams.get('documentation_photos.photo_type'), 'eq.CHECK_IN');
});
