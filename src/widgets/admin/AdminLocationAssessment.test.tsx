import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { parseLocationAssessments, isMissingLocationAssessmentRpc, type LocationAssessment } from '@/shared/api/locationAssessment';
import { LocationAssessmentContent } from './AdminLocationAssessment';

const base: LocationAssessment = {
  action: 'CHECK_IN', assessedAt: '2026-12-28T08:00:00Z',
  result: 'INCONCLUSIVE', reason: 'NO_HISTORY', provenance: 'WEB_UNVERIFIED',
  deviceIntegrity: 'WEB_UNVERIFIED', evidenceIntegrity: 'UNBOUND',
  policyMode: 'OBSERVE', policyVersion: 1, distanceLowerBoundM: null, speedLowerBoundKmh: null,
};
const render = (rows: LocationAssessment[]) => renderToStaticMarkup(<LocationAssessmentContent rows={rows} />);

test('AH-A01 / G05: missing history is explicit, not authentic GPS or suspected fraud', () => {
  assert.deepEqual(parseLocationAssessments([base]), [base]);
  const html = render([base]);
  assert.match(html, /Bukti belum cukup/);
  assert.match(html, /belum dapat dipastikan langsung/);
  assert.match(html, /bukan bukti kecurangan/);
  assert.match(html, /tidak mengubah status pekerjaan/);
  assert.doesNotMatch(html, /GPS asli|Perangkat tepercaya|terbukti curang/);
  assert.equal(render([]), '');
});

test('AH-A01: travel concern and request binding displayed distinctly, neutral language', () => {
  const row: LocationAssessment = { ...base, action: 'CHECK_OUT', result: 'SUSPECTED_ANOMALY',
    reason: 'TRAVEL_THRESHOLD', distanceLowerBoundM: 12000, speedLowerBoundKmh: 180,
    evidenceIntegrity: 'CHALLENGE_BOUND', policyMode: 'REVIEW' };
  const html = render(parseLocationAssessments([base, row]));
  assert.match(html, /Perlu pemeriksaan Admin\/QC/);
  assert.match(html, /Bukti terkait dengan permintaan unik dari server; ini bukan verifikasi sensor GPS/);
  assert.match(html, /12 km/);
  assert.match(html, /180 km\/jam/);
  assert.match(html, /Mode tinjauan/);
});

test('AH-I11: narrow parser strips unknown fields and rejects malformed/native claim', () => {
  const row = parseLocationAssessments([{ ...base, rawToken: 'SECRET', customerFeedback: 'PRIVATE' }])[0];
  assert.doesNotMatch(render([row]), /SECRET|PRIVATE/);
  assert.equal(Object.hasOwn(row, 'rawToken'), false);
  for (const input of [
    null, {}, [null], [base, base], [{ ...base, reason: '<script>fake</script>' }],
    [{ ...base, provenance: 'GPS_VERIFIED' }], [{ ...base, deviceIntegrity: 'NATIVE_ATTESTED' }],
    [{ ...base, policyVersion: 0 }], [{ ...base, distanceLowerBoundM: -1 }],
    [{ ...base, speedLowerBoundKmh: Infinity }], [{ ...base, assessedAt: 'not-a-date' }],
    [{ ...base, evidenceIntegrity: 'VERIFIED_DEVICE' }], [{ ...base, evidenceIntegrity: undefined }],
    [{ ...base, result: 'NO_ANOMALY' }], [{ ...base, distanceLowerBoundM: 12 }],
  ]) assert.throws(() => parseLocationAssessments(input), /tidak valid/);
});

test('AH-R02: only absence of exact assessment RPC is backward-compatible', () => {
  assert.equal(isMissingLocationAssessmentRpc({code: 'PGRST202', message: 'Could not find the function public.fieldwork_ah_read_assessment(p_report_id) in the schema cache'}), true);
  assert.equal(isMissingLocationAssessmentRpc({code: '42883', message: 'function public.fieldwork_ah_read_assessment(uuid) does not exist'}), true);
  for (const err of [{ code: 'PGRST202', message: 'different RPC' }, {code: '42501', message: 'fieldwork_ah_read_assessment'}, {code:'PGRST000'}, null]) {
    assert.equal(isMissingLocationAssessmentRpc(err), false);
  }
});
