import assert from 'node:assert/strict';
import test from 'node:test';
import type { WorksheetDraft } from './TechnicianWorksheet';
import { restoreWorksheetDraft } from './worksheetDraftRestore';

const base: WorksheetDraft = {
  serviceMode:'PCO', findingsMode:'UNSET', operationMode:'UNSET', termiteEntries:[],
  pestEntries:[{id:'pest-1', name:'Uji', selected:false, quantity:0, conditions:[],locationNote:''}],
  methods:[],customMethods:[],chemicalName:'',dosage:'',treatmentAreaSqm:'',
  selectedAreas:[],priorityAreas:[],customAreas:[],recommendations:'',
  technicianSignature:'',clientName:'',clientRole:'PIC Utama',clientPhone:'',workPointLocation:null,
};
test('valid draft survives reload, but signature, location and unknown feedback never restore', () => {
  const saved = {...base, clientName:'PIC QA', findingsMode:'FOUND', operationMode:'MONITORING', selectedAreas:['Area QA'],
    pestEntries:[{...base.pestEntries[0],selected:true,quantity:2}], technicianSignature:'private',workPointLocation:{latitude:1},customerFeedback:'private'};
  const output=restoreWorksheetDraft(base,JSON.stringify(saved));
  assert.equal(output.repaired,false);
  assert.equal(output.draft.clientName,'PIC QA');
  assert.equal(output.draft.pestEntries[0].quantity,2);
  assert.deepEqual(output.draft.selectedAreas,['Area QA']);
  assert.equal(output.draft.technicianSignature,'');
  assert.equal(output.draft.workPointLocation,null);
  assert.ok(!('customerFeedback' in output.draft));
});
test('corrupt draft recovers safe fields and resets broken findings instead of crashing worksheet', () => {
  const result=restoreWorksheetDraft(base,JSON.stringify({findingsMode:'FOUND',pestEntries:[null],termiteEntries:[],selectedAreas:null,clientName:'PIC QA',chemicalName:42}));
  assert.equal(result.repaired,true);
  assert.equal(result.draft.findingsMode,'UNSET');
  assert.deepEqual(result.draft.pestEntries,base.pestEntries);
  assert.deepEqual(result.draft.selectedAreas,[]);
  assert.equal(result.draft.clientName,'PIC QA');
  assert.equal(result.draft.chemicalName,'');
});
test('malformed JSON, wrong service and duplicate IDs never silently validate old treatment or findings', () => {
  assert.equal(restoreWorksheetDraft(base,'{').repaired,true);
  const wrong = restoreWorksheetDraft(base,JSON.stringify({serviceMode:'AR',findingsMode:'NONE',operationMode:'TREATMENT',chemicalName:'X'}));
  assert.equal(wrong.draft.serviceMode,'PCO'); assert.equal(wrong.draft.findingsMode,'UNSET'); assert.equal(wrong.draft.operationMode,'UNSET'); assert.equal(wrong.draft.chemicalName,'');
  const duplicated = restoreWorksheetDraft(base,JSON.stringify({findingsMode:'FOUND',pestEntries:[base.pestEntries[0],base.pestEntries[0]]}));
  assert.equal(duplicated.repaired,true); assert.equal(duplicated.draft.findingsMode,'UNSET');
});
test('incomplete valid findings remain editable; unknown nested keys are never persisted', () => {
  const result = restoreWorksheetDraft(base, JSON.stringify({findingsMode:'FOUND',pestEntries:[{...base.pestEntries[0],customerFeedback:'private'}]}));
  assert.equal(result.repaired,false);
  assert.equal(result.draft.findingsMode,'FOUND');
  assert.deepEqual(result.draft.pestEntries,base.pestEntries);
});
