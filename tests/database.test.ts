import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { validateGeofence } from '../src/shared/utils/geo.ts'
import { DB_ROLES } from '../src/shared/lib/roles.ts'

// Historical suite imported backend-src/db/seed.ts, which executes seed() on
// module load. Never import it in a read-only test. These are source-DDL
// contract tests, NOT evidence of the deployed database contents or RLS.
const schema = readFileSync(new URL('../supabase/guci_emas_full_database_setup.sql.txt', import.meta.url), 'utf8')
function table(name: string): string {
  const match = schema.match(new RegExp(`CREATE TABLE IF NOT EXISTS public\\.${name} \\(\\s*([\\s\\S]*?)\\n\\);`))
  assert.ok(match, `Missing schema table ${name}`)
  return match[1]
}

test('Schema contract: tenant membership, unique user email and shared role enum', () => {
  const users = table('users')
  assert.match(users, /company_id uuid REFERENCES public\.companies\(id\)/)
  assert.match(users, /email varchar NOT NULL UNIQUE/)
  assert.match(users, /is_active boolean NOT NULL DEFAULT true/)
  const roles = schema.match(/CREATE TYPE public\.user_role AS ENUM \(([\s\S]*?)\);/)?.[1].match(/'([^']+)'/g)?.map(x => x.slice(1,-1))
  assert.deepEqual(roles, [...DB_ROLES])
  assert.ok(!roles?.includes('SUPERVISOR'), 'Retired role is not a shared-schema role')
})

test('Schema contract: SPK technician, project and nullable report owner relations', () => {
  assert.match(table('spk'), /technician_id uuid REFERENCES public\.users\(id\)/)
  for (const name of ['spk','projects','work_reports']) assert.match(table(name), /company_id uuid NOT NULL REFERENCES public\.companies\(id\)/)
  const reports = table('work_reports')
  assert.match(reports, /project_id uuid NOT NULL UNIQUE REFERENCES public\.projects\(id\) ON DELETE CASCADE/)
  assert.match(reports, /executor_id uuid REFERENCES public\.users\(id\) ON DELETE SET NULL/)
  assert.match(reports, /team_members jsonb NOT NULL DEFAULT '\[\]'::jsonb/)
  assert.match(reports, /status public\.work_report_status NOT NULL DEFAULT 'READY'/)
})

test('Schema contract: treatment belongs to one report and requires chemical, method and dosage', () => {
  const treatment = table('treatment_records')
  assert.match(treatment, /work_report_id uuid NOT NULL UNIQUE REFERENCES public\.work_reports\(id\) ON DELETE CASCADE/)
  assert.match(treatment, /application_method public\.application_method NOT NULL/)
  assert.match(treatment, /chemical_name varchar NOT NULL/)
  assert.match(treatment, /dosage varchar NOT NULL/)
  for (const name of ['documentation_photos','risk_events']) {
    assert.match(table(name), /work_report_id uuid NOT NULL REFERENCES public\.work_reports\(id\) ON DELETE CASCADE/)
  }
})

test('Local geofence fixture: synthetic coordinate within 100m versus >3km away', () => {
  const project = {latitude: -6, longitude: 106}
  const inside = validateGeofence({latitude:-6.0003, longitude:106}, project, 100)
  assert.equal(inside.isInside, true)
  assert.ok(inside.distanceMeters > 30 && inside.distanceMeters < 40)
  const outside = validateGeofence({latitude:-6.03, longitude:106}, project, 100)
  assert.equal(outside.isInside, false)
  assert.ok(outside.distanceMeters > 3000)
  assert.ok(outside.differenceMeters > 0)
})

test.skip('Legacy live operational seed counts, customer records and SNI inventory catalogue — not a read-only thesis test')
