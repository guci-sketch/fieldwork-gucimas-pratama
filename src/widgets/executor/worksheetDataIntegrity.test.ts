import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePestFindingsFromNotes } from '@/shared/lib/permenkesRecapEngine';
import { validateActualWorksheet, buildActualWorksheetSubmission, type ActualWorksheetInput, type WorksheetMethod } from './worksheetDataIntegrity';

const methods: WorksheetMethod[] = [{ label: 'Penyemprotan', apiMethod: 'SPRAYING', mode: 'BOTH' }];
const noFields: ActualWorksheetInput = {
  serviceMode: 'PCO', findingsMode: 'UNSET', operationMode: 'UNSET', termiteEntries: [],
  pestEntries: [{ name: 'Kecoa', quantity: 0, selected: false, conditions: [], locationNote: '' }],
  methods: [], customMethods: [], chemicalName: '', dosage: '', treatmentAreaSqm: '',
  selectedAreas: [], priorityAreas: [], recommendations: '',
};
const treatment: ActualWorksheetInput = {
  ...noFields, findingsMode: 'NONE', operationMode: 'TREATMENT',
  methods: ['Penyemprotan'], chemicalName: 'Bahan aktual', dosage: 'Dosis aktual', treatmentAreaSqm: '43.5',
  selectedAreas: ['Ruang inspeksi'],
};

test('Fresh blank worksheet cannot fabricate observations or treatment defaults', () => {
  assert.match(validateActualWorksheet(noFields, methods)!, /hasil inspeksi/);
  assert.throws(() => buildActualWorksheetSubmission(noFields, methods));
  assert.match(validateActualWorksheet({ ...treatment, chemicalName: '' }, methods)!, /bahan dan dosis aktual/);
  assert.match(validateActualWorksheet({ ...treatment, treatmentAreaSqm: '0' }, methods)!, /luas/);
  assert.match(validateActualWorksheet({ ...treatment, methods: [], customMethods: ['Metode kustom'] }, methods)!, /terdaftar/);
});

test('Treatment with explicit no findings sends actual values, never a fake pest with quantity 1', () => {
  const result = buildActualWorksheetSubmission(treatment, methods);
  assert.equal(result.monitoringNotes, undefined);
  assert.equal(result.treatment!.applicationMethod, 'SPRAYING');
  assert.equal(result.treatment!.chemicalName, 'Bahan aktual');
  assert.equal(result.treatment!.dosage, 'Dosis aktual');
  assert.equal(result.treatment!.treatmentAreaSqm, 43.5);
  const parsed = parsePestFindingsFromNotes(result.treatment!.technicianNotes);
  assert.deepEqual(parsed.findings, []);
  assert.match(parsed.cleanNotes, /tidak ditemukan hama/);
});

test('Monitoring-only sends notes with actual findings, not a fictitious treatment row', () => {
  const monitoring: ActualWorksheetInput = {
    ...noFields, findingsMode: 'FOUND', operationMode: 'MONITORING', selectedAreas: ['Ruang A'],
    pestEntries: [{ name: 'Kecoa', quantity: 7, selected: true, conditions: ['Hidup'], locationNote: 'Sudut Ruang A' }],
  };
  const result = buildActualWorksheetSubmission(monitoring, methods);
  assert.equal(result.treatment, undefined);
  assert.match(result.monitoringNotes!, /Monitoring saja \(tanpa treatment\)/);
  const parsed = parsePestFindingsFromNotes(result.monitoringNotes);
  assert.equal(parsed.findings.length, 1);
  assert.equal(parsed.findings[0].quantity, 7);
  assert.equal(parsed.findings[0].pestName, 'Kecoa');
  assert.equal(parsed.findings[0].location, 'Sudut Ruang A');
  assert.throws(() => buildActualWorksheetSubmission(monitoring, methods, true), /sudah tercatat/);
});

test('Monitoring with no findings keeps empty counts and no treatment; invalid quantities are rejected', () => {
  const monitoring = { ...noFields, findingsMode: 'NONE' as const, operationMode: 'MONITORING' as const, selectedAreas: ['Area A'] };
  const result = buildActualWorksheetSubmission(monitoring, methods);
  assert.equal(result.treatment, undefined);
  assert.deepEqual(parsePestFindingsFromNotes(result.monitoringNotes).findings, []);
  assert.match(result.monitoringNotes!, /tidak ditemukan hama/);
  assert.throws(() => buildActualWorksheetSubmission({ ...monitoring, findingsMode: 'FOUND', pestEntries: [{ name: 'Tikus', quantity: 0, selected: true, locationNote: '' }] }, methods), /jumlah/);
  assert.throws(() => buildActualWorksheetSubmission({ ...monitoring, serviceMode: 'AR', findingsMode: 'FOUND', termiteEntries: [{ name: 'Rayap', quantity: 0.5, selected: true, locationNote: '' }] }, methods), /jumlah/);
});
