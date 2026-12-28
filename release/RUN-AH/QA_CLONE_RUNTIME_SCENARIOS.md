# RUN-AH — Kei independent SQL/runtime security test plan

Date: 28 December 2026 WIB. Status: **NOT RUN / BLOCKED** until an isolated Supabase clone with restore-tested backup exists. Static tests are a separate evidence class. Do not run these cases against the existing shared ERP database; they use synthetic data and intentional invalid requests.

## 0. Test preparation and evidence

1. Owner provisions a distinct clone project, confirms project reference/URL, rotates or isolates clone credentials, restores schema including Auth, RLS and private schemas; verifies restoration and ERP baseline behavior in clone. Point a separate preview build at clone only.
2. Establish two synthetic tenants A/B, Admin A/B, active assigned technician A1/A2/B1, inactive technician A3, non-tech staff A4, team member without executor assignment (as permitted by existing policy), and one disposable legacy completed report. Use genuine clone-only sessions via Auth; do not reuse real worker credentials/locations. Label fixture names `QA_RUN_AH_SIM_...`.
3. Each independent report fixture requires valid project pin/radius, READY report, assigned actor, synthetic camera evidence and GPS (not actual person or property). Prepare exact four process slots, one BEFORE, one AFTER and signatures, synthetic valid PIC phone and synthetic valid private rating when testing checkout. Keep no personal data in evidence logs.
4. Run read-only preview. Verify expected RUN-AF attendance/child source hashes, role grants, report/child/assignment triggers, private rating inaccessible, RLS and policy count. Run guarded clone-only apply only after owner clone acknowledgement; run verify read-only. Owner configures OFF first, later a specific clone tenant as OBSERVE with challenge_enforced=false. challenge_enforced=true is a separate explicit approval/test gate; quiesce all writers before every policy transition, including insertion/deletion of a policy row. The delivered 05 policy script intentionally enables only OFF/OBSERVE with enforcement=false. REVIEW/enforcement=true cases are future gated tests; do not bypass the script with ad hoc policy edits. Never switch the shared DB; no ERP app change is authorized.
5. Record each case's test ID, release/hash, anonymized fixture alias, PostgreSQL/PostgREST response class (not payload), before/after aggregate counts, reviewer and timestamp. Do not record raw auth token, GPS, photo/base64, challenge secret, raw payload, PIC phone/rating or signature. If recording browser screen, mask synthetic/real IDs, location and confidential values. Distinguish client unit, metadata, role runtime, browser and physical device proof.
6. Use actual authenticated API session(s) for direct RPC and role/grant checks, not only Supabase owner SQL Editor. Owner aggregate inspection can verify atomicity and row counts, not authenticated policy correctness. For PostgreSQL-only role harness, validate the session context with `auth.uid()` and JWT claims (fixture-only), then use transaction/rollback where possible; never grant new permanent privileges for a test. Concurrency requires independent sessions committed on clone, not rolled-back-only fixtures.
7. Capture operation/audit counts before and after, then clean synthetic fixtures using owner-approved clone cleanup or reset clone to snapshot. Do not delete existing reports or evidence. If a rollback is required, run guarded REVERT only on the clone, preserve private AH audit.

## 1. Metadata, migration / permissions

| ID | Setup and operation | PASS result |
|---|---|---|
| AH-DB01 | PREVIEW against untouched AF clone, then APPLY with acknowledgement unchanged (NO). | Metadata matches AF contract; no DDL/DML; default APPLY stops before changing catalog. |
| AH-DB02 | In disposable copy alter expected prerequisite function body/ACL, disable expected trigger, or toggle expected RLS separately; try guarded APPLY after clone confirmation. | Each required metadata drift causes fail-safe abort, no partially changed AH objects. Restore test clone before continuing. |
| AH-DB03 | APPLY with correct clone ack, VERIFY, repeat APPLY according to runbook. | Contract match or explicit safe already-installed result; no duplicate objects or new access. Do not treat NOTICE alone as proof. |
| AH-DB04 | Under anon/auth/service-role contexts attempt schema USAGE/table SELECT/INSERT/UPDATE/DELETE/TRUNCATE and invocation of private baseline helper; attempt direct write of policy/challenge/assessment. | All browser roles and unintended service-role paths denied; private schema absent from realtime. Supabase service role's RLS bypass does not justify granting private privileges. |
| AH-DB05 | Under each role invoke public AH RPCs with no JWT, invalid/expired JWT, inactive staff, wrong tenant, unauthorized report; Admin read own assigned tenant, Tech read only if approved and scoped. | No leak across tenant/report or privilege escalation; authorized Admin only receives intended narrow result, no raw GPS/photo/token/PIC feedback. |
| AH-DB06 | OFF: legacy raw direct attendance RPC, old completed exact retry, normal checkout and risk review; verify no new assessment/challenge data. | Old unwrapped contract preserved, no regression or new evidence requirement. |
| AH-DB07 | Clone REVERT with acknowledgement NO, then correctly confirmed after assessment data exists. | NO rejected. Correct REVERT restores original behavior/hash/owner/ACL, disables AH path; private assessment audit retained as documented and still inaccessible. Verify prior completed reports and existing ERP clone flows. |

## 2. Authoritative direct RPC and challenge protocol (non-OFF configured clone tenant)

Obtain the challenge via the public issue RPC using an authorized actor's actual session. Capture exact contract bytes as defined by implementation, not a JSON equivalent reconstructed in a different order, and use valid capture test data. Do not introduce a production bypass to make tests easier.

| ID | Case | PASS result |
|---|---|---|
| AH-I01 | Valid issue and commit, report assigned READY, expected action. | One report attendance transition, one attendance photo, one assessment, one consumed challenge; returned receipt ID unchanged. |
| AH-I02A | Direct legacy raw RPC with OBSERVE/REVIEW + challenge_enforced=false (new first attendance); compare bound and unbound assessments. | Valid legacy operation still succeeds and produces UNBOUND assessment with null challenge_id; valid envelope produces CHALLENGE_BOUND. Neither claims verified GPS/device or fraud. Malformed envelopes or extra unapproved payload fields rejected. |
| AH-I02B | After separate clone-only enforcement approval, direct legacy raw RPC without challenge and challenge_enforced=true (new first attendance), browser claims native/verified platform, malformed envelope. | Reject safely before any new state transition; no trusted native status produced. Exact committed legacy retry remains subject to baseline actor/fingerprint check. |
| AH-I03 | After issuance, change one field at a time: report ID, action, JSON exact bytes (including coordinates or photo), actor/session, tenant, challenge ID/malformed digest; attempt submission. | Every altered binding rejected, no write; other actors cannot observe challenge details. |
| AH-I04 | Previously issued unconsumed challenge after TTL, fresh new challenge, stale/consumed mismatched challenge. | Expired/mismatch rejected; fresh correct succeeds; no false success or partial audit. |
| AH-I05 | Simulate response loss after commit; immediately retry exact committed operation; repeat with changed evidence. Exercise any existing legacy retry contract after rollout. | Exact committed retry reconciles/returns existing receipt, no duplicate photos/assessment/risk/review. Changed committed evidence rejected. If client fetch is already committed, UI reconciles without blindly resending. |
| AH-I06 | Reuse challenge from A1 on A2's valid own report; use it from B1; same actor different session ID; missing/malformed JWT session_id; switch JWT mid-flow and send from inactive/non-tech user. | JWT-derived actor, tenant and auth.jwt()->>'session_id' are authoritative; refresh within same session may work, a different session or missing/malformed claim cannot redeem the challenge; all nonmatching cases denied regardless of browser payload. |
| AH-I07 | Same report concurrent commit, same payload from two sessions, then concurrent check-ins on two reports by same technician. | Same report one side effect; other exact retry allowed only as existing contract permits. Actor-serialized cross-report history cannot both see stale predecessor; no lock-order deadlock/partial commit. Verify same-report team actor changes cannot masquerade as first actor receipt. |
| AH-I08 | Inject controlled clone-only transaction fault or timeout after validation/assessment and before commit (do not add privileged production debug hook). | Attendance, photo, assessment, challenge consumption commit atomically or roll back; no deadlocked partial state. |
| AH-I09 | Admin read same report; Tech/no tenant read; anon; role changed during session. | Scope verified server-side; unauthorized actor sees generic denial/not available, no enumeration and no private data. |
| AH-I10A | Challenge issuance rate limit and TTL: issue six fresh challenges in a 60-second window, then seventh; issue after rate interval. | Bounded burst; generic wait message; no raw payload retained. Owner-approved cleanup plan required; verify preserved historical/exact-retry behavior before deleting expired/consumed challenge rows. |
| AH-I10B | Review source and browser logs for failed/malformed RPC, token/JSON parse exceptions, evidence length controls. | No raw coordinates/GPS, evidence, nonce, challenge digest, private feedback or credential in logs/UI errors. User-safe recovery messages remain; no arbitrary details leak. |

## 3. Impossible travel and GPS trust

Use a synthetic pair, clock from committed server timestamps; set up test timestamps with owner-only fixture arrangement in a disposable clone as needed (do not manipulate an operator's attendance). Reproduce thresholds exactly from versioned server policy. Boundary cases below are designed acceptance tests, not measurements.

| ID | Case | PASS result |
|---|---|---|
| AH-T01 | First valid new event with no qualifying prior authoritative sample. | Explicit inconclusive / no history; not flagged as cheating. Browser provenance remains WEB_UNVERIFIED. |
| AH-T02 | Same actor/tenant, good accuracies and realistic displacement in the accepted time window. | No anomaly; not labelled genuine GPS. |
| AH-T03 | Same actor/tenant, good accuracies, synthetic displacement and elapsed giving conservative speed strictly over threshold and lower bound strictly over distance threshold. | Exactly one potential impossible travel assessment; no automatic punitive action. Existing work can complete per policy. |
| AH-T04 | At threshold, just below/above, near uncertainty overlap, weak accuracy, nonfinite/0,0/out-of-range coordinates, same-time/negative interval, out-of-window events. | Invalid evidence obeys existing GPS validation. Insufficient-quality valid evidence inconclusive; bound tests follow documented strict comparison. |
| AH-T05 | Legacy client tracking ping with altered `tracked_at`, timestamps from browser, randomized payload speed, old history from previous tenant/other actor, same report team member history. | Legacy/user-supplied history cannot become trusted predecessor; scope by actual committed actor and tenant only. |
| AH-T06 | OFF / OBSERVE / REVIEW as supported by candidate; test policy disabled between issuance/commit. | OFF behavior unchanged; OBSERVE/REVIEW with enforcement=false allow UNBOUND; enforcement=true rejects new unbound commits. No unapproved review/status mutation or double risk score. Quiesce writers before switching policy mode/version/enforcement; then challenge issued under old policy cannot authorize new commit. |
| AH-F01 | Browser devtools synthetic location with valid coordinates; deny permission then allow; unavailable API; admin no GPS. | Provenance remains WEB_UNVERIFIED regardless of coordinates; no false genuine/fake claim; existing recovery intact, Admin no GPS. |
| AH-F02 | Device OS mock status + Play Integrity unavailable in web build. | Explicit unavailable/unverified; direct native detection/attestation remain out of scope pending native build and physical tests. |

## 4. Main-flow regressions (existing)

| ID | Case | PASS result |
|---|---|---|
| AH-R01 | Admin without GPS; technician mandatory GPS; assignment and self-claim. | Existing role/access/GPS flow remains working, no bypass. |
| AH-R02 | Check-in only camera; four process + BEFORE/AFTER progress photos including gallery; fifth process/seventh work rejected; first checkout with less than six fails. | Exactly six valid work photos; one check-in and one checkout internal. No gallery presensi, no premature checkout. |
| AH-R03 | Customer custom role/mandatory normalized phone, dual signatures, confidential rating, manual final-doc flow including cancel/recovery. | New checkout accepted only after correct evidence; draft/recovery intact; rating remains private and inaccessible by technician. |
| AH-R04 | Completed old report with fewer than six progress images; byte-identical committed retry; reopen Admin/Tech detail, PDF and ZIP/archive. | Historic reports readable; retry remains idempotent. Customer PDF only work photos; internal ZIP separates presensi. AH internal risk not included in customer PDF/share. |
| AH-R05 | Browser offline/response lost after commit, direct RPC attempt bypass, confirmed actor switch. | No queued synthetic evidence or direct-table bypass; existing reconcile-first behavior. |
| AH-R06 | QA audit of dashboard UI, compact gutters and report data. | Existing RUN-AG UI, responsive actions, report scope, GPS gate and VTT OFF retained. |
| AH-R07 | Clone ERP operational compatibility and restoration. | Existing ERP callers continue in OFF; any tenant sharing non-OFF AH policy requires explicit compatibility decision, never claim application isolation based on browser string. Backup/restore tested independently. |

## 5. Physical Android — not included in web-first candidate

OS mock ON/OFF, Play-installed genuine package versus tampered package, unlocked/rooted or unsupported device, Google provider outage, stale token, mismatched request hash, replay and actor switch all require actual native proof adapter and backend verifier. Report status **NOT RUN / OUT OF SCOPE** for web-first release. Device attestation never certifies actual GPS coordinates.

## 6. Final release gate

P0/P1 faults or unresolved clone, SQL runtime, restore, cross-role, concurrency and ERP compatibility gates => no Go Live. Before any pilot, obtain owner approval for retention (challenge TTL 120s does not itself delete expired records, and rate limiting does not bound necessary lifetime storage), define restricted cleanup and backup/restore, and verify that cleanup preserves chosen exact-retry semantics. Do not delete private historical assessment evidence on rollback. Mere source pattern match, client demo, SQL editor owner output or synthetic fixture cannot establish real deployment or actual UAT. Record actual participant responses separately; do not manufacture UAT/SUS scores. Native-only mock/attestation acceptance stays pending for the web candidate.
