import test from 'node:test'
import assert from 'node:assert/strict'
import { evaluateWorkReportRisk } from '../backend-src/modules/risk/riskEngine.ts'
import type { RiskEvaluationInput } from '../backend-src/types.ts'
import { reviewRequired } from '../src/shared/utils/locationReview.ts'

// Synthetic evidence: no prescriptive pesticide amounts and no external DB.
const normal: RiskEvaluationInput = {
  scheduledStartTime:'09:00',
  checkInAt:'2026-12-14T02:00:00Z',checkOutAt:'2026-12-14T03:00:00Z',
  checkInDistance:40,checkOutDistance:40,projectRadius:100,
  checkInValid:true,checkOutValid:true,
  photos:[{photoType:'CHECK_IN'},{photoType:'PROGRESS'},{photoType:'CHECK_OUT'}],
  serviceType:'TERMITE_CONTROL',
  treatmentRecord:{applicationMethod:'SPRAYING',chemicalName:'QA fixture',dosage:'QA recorded value'},
}

test('Server risk engine: complete normal operational evidence reports score zero', () => {
  const result = evaluateWorkReportRisk(normal)
  assert.equal(result.level,'NORMAL')
  assert.equal(result.score,0)
  assert.equal(result.isFlagged,false)
  assert.deepEqual(result.events,[])
})

test('Server risk engine: outside GPS, short duration and missing treatment/photos are counted once', () => {
  const result = evaluateWorkReportRisk({...normal,checkInDistance:650,checkInValid:false,checkOutDistance:650,checkOutValid:false,
    checkOutAt:'2026-12-14T02:10:00Z',photos:[{photoType:'CHECK_IN'}],treatmentRecord:null})
  assert.equal(result.level,'CRITICAL')
  assert.equal(result.score,95)
  assert.equal(result.isFlagged,true)
  assert.deepEqual(result.events.map(x=>x.eventType).sort(), ['INSUFFICIENT_PHOTOS','MISSING_TREATMENT_RECORD','NO_PROGRESS_PHOTO','OUTSIDE_RADIUS','SHORT_DURATION'])
})

test('Missing fumigation aeration recorded as safety risk, not inferred as completed', () => {
  const result = evaluateWorkReportRisk({...normal,serviceType:'FUMIGATION',treatmentRecord:{...normal.treatmentRecord!,aerationCompletedAt:null}})
  assert.equal(result.score,40)
  assert.equal(result.level,'REVIEW')
  assert.equal(result.isFlagged,true)
  assert.equal(result.events[0]?.eventType,'FUMIGATION_SAFETY_INCOMPLETE')
})

test('Out-of-radius evidence requires review even below generic score threshold', () => {
  const result = evaluateWorkReportRisk({...normal,checkInDistance:101,checkInValid:false})
  assert.equal(result.score,30)
  assert.equal(result.isFlagged,false,'Standalone generic scoring threshold is not the final attendance decision')
  assert.equal(reviewRequired(result.isFlagged,false,true),true)
})

test.skip('Legacy SNI 2404/2405 chemical dosing calculator and under-dosing anomaly engine — absent from thesis repo, not certified')
