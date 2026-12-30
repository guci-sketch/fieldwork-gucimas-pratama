# RUN-AJ · UI & customer correctness evidence
29 Desember 2026 · whitebox only

## Perubahan scoped
- AJ-04: Admin accent-fill dark on-color changed to semantic inverse; customer service/status KPI badges and selected chips use semantic tones; warning, map/customer and focus styles corrected. Setting theme copy no longer names external reference. Palette/typography stays Fieldwork.
- AJ-05: `readCustomerPin` is the sole finite/range/non-(0,0) predicate for customer pin, directory profile, manual form, scheduling parser, table/card/detail/KPI/filter/export and project map. One zero axis is valid; absent/invalid pair never mixes coordinates across sources. Existing tracking predicate delegates to the equivalent implementation; no attendance scoring/permission behavior changed.
- AJ-07: effective card/table state follows measured customer content width, preserving user preference and accurately exposing aria-pressed; narrow width disables unavailable table mode, controls 44px high. Active directory editor freezes fields/map/GPS while save in flight or result uncertain; prevents duplicate submission and stale coordinate callback.
- AJ-08: customer KPI/labels represent currently selected active/archive population before filters, exports are filtered current population, labels/loading/error/filtered-empty/archive-empty distinct. No synthetic zero counts while loading.
- AJ-09: risk threshold label is "Ambang jumlah foto untuk skoring risiko"; explanatory copy distinguishes scoring from AF's 6 work photos + 2 internal attendance photos. Scoring unchanged.
- AJ-10: observed same-name different-location legacy rows split into independent read-model identities, no rewriting ERP. Master view has stable profile-ID key. Existing normal legacy name keys retained for checklist compatibility; master merges legacy history only with normalized matching, nonempty address. Distinct or uncertain same-name locations remain visible separately; name-based edit/adopt/checklists disabled when a site identity is ambiguous. Ambiguous history resolution deliberately conservative: historical aliases with missing/different address are retained separately for reconciliation, not dropped or guessed. Legacy name-only checklist attribution across multiple same-name sites is not automatic; source remains intact. No data deletes/migrations.

## Whitebox evidence
Command: node --import tsx --test src/pages/customers/customerIdentity.test.ts src/pages/customers/customerListPresentation.test.ts src/shared/utils/customerPin.test.ts src/pages/customers/customerDirectoryModel.test.ts src/pages/customers/customerWorkStatus.test.ts src/shared/api/trackingEvidence.test.ts
Result: 32 passed, 0 failed (9 new behavioral tests covering identity, table/card effective mode, load/error state, valid pair/ranges/sentinel/atomic fallback and tracking equivalence).
Command: node --import tsx --test tests/run-ai-directory-contract.test.ts
Result: 3 passed, 0 failed (existing directory contract).

Contrast calculation from declared CSS (WCAG relative luminance, no actual rendered pixel check):
- Dark accent button inverse text #101613 on #4B9B70 = 5.43:1 (white previously 3.38:1).
- Light selected service info #FFF / #2D6285 = 6.57:1; warning #FFF / #86520B = 6.51:1.
- Light subtle warning #86520B / #FFF4DF = 5.97:1; info #2D6285 / #EEF5FA = 5.97:1; success #1F6F43 / #ECF6F0 = 5.57:1.
- Dark tinted background composited over #1A211D: info = 7.45:1, success = 8.25:1, warning = 8.45:1.

## Remaining staging evidence (not claimed PASS)
1. Verify dark/light at 320/375/768/1024/1440/1920, keyboard Tab and visible focus; no clipped actions or wrong pressed mode.
2. Verify archive/restore, master add/rename, active/archive count and export consistency, loading/error/no matching rows, GPS map picker and form update race.
3. Verify dummy profiles on distinct locations with identical names, old aliases and checklists, and project map counts on valid zero-axis/absent pin. SQL-backed identity/resolution still requires role runtime.
4. UI role runtime, actual mutation and ERP regression evidence pending the authorized deployment/SQL rollout.
