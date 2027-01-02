import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getRiskEventSeverityLabel, formatRiskEventText } from '../src/shared/utils/riskEventDisplay';
import { getRiskLevelMeta, getWorkReportStatusMeta } from '../src/shared/utils/riskMeta';

const read = (path: string) => readFileSync(path, 'utf8');

test('AL-D02 severity labels are display-only, including safe fallback for unknown types', () => {
  assert.deepEqual(['LOW', 'MEDIUM', 'HIGH', 'CRITICAL'].map(getRiskEventSeverityLabel), ['Rendah', 'Sedang', 'Tinggi', 'Kritis']);
  assert.equal(getRiskEventSeverityLabel('UNKNOWN'), 'UNKNOWN');
  assert.equal(getRiskEventSeverityLabel('__proto__'), '__proto__');
  assert.equal(getRiskEventSeverityLabel(''), '');
});

test('AL-D02 precisely localizes known system risk text without changing free-form or unknown data', () => {
  const knownType = 'MISSING_TREATMENT_RECORD';
  assert.equal(formatRiskEventText('Catatan treatment belum ada', knownType), 'Catatan tindakan pekerjaan belum ada');
  assert.equal(formatRiskEventText('Data perlakuan (treatment) belum diisi', knownType), 'Catatan tindakan pekerjaan belum diisi');
  assert.equal(formatRiskEventText('Formulir treatment terisi', knownType), 'Formulir tindakan pekerjaan terisi');
  const userNote = 'Catatan treatment belum ada';
  assert.equal(formatRiskEventText(userNote, 'FIELD_ISSUE_ESCALATION'), userNote);
  const custom = 'Pemeriksaan treatment oleh teknisi Budi pada 28 Desember.';
  assert.equal(formatRiskEventText(custom, 'LEGACY'), custom);
  assert.equal(formatRiskEventText('932 m', knownType), '932 m');
  assert.equal(formatRiskEventText('', knownType), '');
});

test('AL-D02 form labels are localized without losing original coordinate/radius bindings and constraints', () => {
  const customers = read('src/pages/customers/CustomersPage.tsx');
  const directory = read('src/pages/customers/CustomerDirectoryModal.tsx');
  assert.match(customers, /Radius Toleransi \(meter\)<\/label>[\s\S]*?min=\{25\}[\s\S]*?max=\{5000\}[\s\S]*?value=\{radius\}[\s\S]*?setRadius\(Number\(e.target.value\)\)/);
  assert.match(customers, /value=\{latitude\}[\s\S]*?setLocation\(d=>\(\{\.\.\.d,latitude:e.target.value\}\)\)[\s\S]*?placeholder="Lintang" aria-label="Lintang"/);
  assert.match(customers, /value=\{longitude\}[\s\S]*?setLocation\(d=>\(\{\.\.\.d,longitude:e.target.value\}\)\)[\s\S]*?placeholder="Bujur" aria-label="Bujur"/);
  assert.match(directory, /Titik lokasi \(opsional\)/);
  assert.match(directory, />Lintang<input[^>]*value=\{draft.latitude\}/);
  assert.match(directory, />Bujur<input[^>]*value=\{draft.longitude\}/);
  assert.match(directory, /latitude:'',longitude:''\}\)\);\}\} className=\{secondary\}>Kosongkan titik lokasi/);
  for (const ui of [customers, directory]) {
    assert.doesNotMatch(ui, /Radius Haversine \(meter\)|>Latitude(?:<|\b)|>Longitude(?:<|\b)|placeholder="(?:Latitude|Longitude)"|>Kosongkan pin</);
  }
});

test('AL-D02 risk tooltips and readable rules remain tied to unchanged risk configuration keys', () => {
  assert.equal(getRiskLevelMeta('HIGH_RISK').label, 'Risiko Tinggi');
  assert.match(getRiskLevelMeta('HIGH_RISK').description, /tindakan pekerjaan/);
  assert.equal(getWorkReportStatusMeta('WORKING').status, 'WORKING');
  assert.match(getWorkReportStatusMeta('WORKING').description, /melaksanakan pekerjaan/);
  const panel = read('src/widgets/admin/RiskConfigPanel.tsx');
  assert.match(panel, /field\('missingTreatmentRecordPoints', 'Poin catatan tindakan pekerjaan belum diisi', 'poin'\)/);
  assert.match(panel, /field\('minTotalPhotos', 'Batas jumlah foto untuk penilaian risiko', 'foto'\)/);
  assert.match(panel, /tepat 6 foto pekerjaan serta 2 foto presensi internal/);
});

test('AL-D02 report detail uses localized presentation while retaining event values and points', () => {
  const dashboard = read('src/widgets/admin/AdminDashboard.tsx');
  assert.match(dashboard, /getRiskEventSeverityLabel\(evt.severity\)/);
  for (const field of ['title', 'description', 'expectedValue', 'actualValue']) {
    assert.ok(dashboard.includes(`formatRiskEventText(evt.${field}, evt.eventType)`), field);
  }
  assert.match(dashboard, /evt.expectedValue && evt.actualValue/);
  assert.match(dashboard, /\+\{evt.points\}/);
  assert.doesNotMatch(dashboard, /\{evt.severity\}/);
});
