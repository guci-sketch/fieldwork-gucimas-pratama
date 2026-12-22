import test from 'node:test'
import assert from 'node:assert/strict'
import { requireCompletionSignatures } from '../backend-src/modules/workReports/workReportRoutes.ts'
import { aggregateOperationalSummaryFromRows, type RawOperationalReportRow } from '../src/shared/utils/operationalSummary.ts'

// Signature format checks are not proof of identity, legal enforceability or
// independent PIC consent. Metrics below are deterministic synthetic fixtures.
const image = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jB9kAAAAASUVORK5CYII='

test('Completion requires two signatures; missing or invalid signature is rejected', () => {
  assert.doesNotThrow(() => requireCompletionSignatures({customerSignature:image,technicianSignature:image},{}))
  assert.throws(() => requireCompletionSignatures({customerSignature:image},{}),/teknisi/)
  assert.throws(() => requireCompletionSignatures({technicianSignature:image},{}),/PIC/)
  assert.throws(() => requireCompletionSignatures({customerSignature:'not-image',technicianSignature:image},{}),/PIC/)
  assert.doesNotThrow(() => requireCompletionSignatures({}, {customer_signature:image,technician_signature:image}))
})

test('Operational dashboard: actual report status counts, no claim of perfect zero-fraud', () => {
  const created_at = '2026-12-13T02:00:00Z'
  const rows: RawOperationalReportRow[] = [
    {id:'complete',status:'COMPLETED',risk_level:'NORMAL',risk_score:0,created_at,check_out_at:'2026-12-13T03:00:00Z'},
    {id:'reviewed',status:'REVIEWED',risk_level:'REVIEW',risk_score:40,created_at,check_out_at:'2026-12-13T03:00:00Z'},
    {id:'working',status:'WORKING',risk_level:'NORMAL',risk_score:0,created_at},
    {id:'ready',status:'READY',risk_level:'NORMAL',risk_score:0,created_at},
    {id:'flagged',status:'FLAGGED',risk_level:'HIGH_RISK',risk_score:60,created_at},
    {id:'expired',status:'COMPLETED',risk_level:'NORMAL',risk_score:0,created_at:'2026-09-01T02:00:00Z'},
  ]
  const result = aggregateOperationalSummaryFromRows(rows,new Date('2026-12-14T04:00:00Z'),30)
  assert.equal(result.totalJobs,5)
  assert.equal(result.completedJobs,2)
  assert.equal(result.workingJobs,1)
  assert.equal(result.flaggedJobs,1)
  assert.equal(result.highRiskCount,1)
  assert.equal(result.statusBreakdown.find(x => x.status === 'READY')?.count,1)
  assert.ok(result.priorityReports.some(x => x.id === 'flagged'))
})

test.skip('Legacy BAP verification hash and legal validity/rating-category engine — removed module; no equivalent legal claim')
test.skip('Legacy company-wide stock, zero-fraud and audit-compliance KPIs — ERP, no live operational data used')
