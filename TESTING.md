# Testing

| Suite | Location | Runs against |
| --- | --- | --- |
| Unit | `tests/unit` | Pure functions |
| Integration | `tests/integration` | Postgres `cobuy_test`, as the app role |
| End-to-end + accessibility | `tests/e2e` | `next build` + `next start`, Chromium at 3 sizes, axe (WCAG 2.0/2.1/2.2 A and AA rules) plus a no-horizontal-scroll check (reflow) |

## Brief acceptance criteria covered so far (Phases 1 to 5)

| # | Criterion | Tests |
| --- | --- | --- |
| 1 | Create a private group, invite members, correct membership states | `groups.test.ts`, `invitations.test.ts` (owner-only, expiry, single use, email-bound, cap of 6, revoke, roles, removal); e2e "first-run journey", "invite by link…", "an emailed invitation…", "owners hand over ownership…", "leaving a group" |
| 2 | Private financial inputs visible only to the member unless shared | `profiles-checklist.test.ts` (own-row RLS, raw SQL as another member, per-field nulling, non-members get nothing); e2e "goals are private until shared, item by item" checks the other member's page text |
| 3 | No cross-group access via URLs, IDs or API requests | `isolation.test.ts` (DAL, raw SQL as app role, no context, writes) plus Phase 2 and 3 tables in `invitations.test.ts`, `profiles-checklist.test.ts` and `planning.test.ts` (scenarios, inputs via composite key, lender notes, handoffs incl. same-group members); e2e "cannot open another group's pages" covers every group subpage, and the planning specs open a scenario and a handoff as someone else |
| 4 | Calculator formulas, inputs, rounding and limits visible and documented | `scenario.test.ts` (EMI against Bajaj Housing Finance's published per-lakh table at 7.25%, all 6 rows exact; Python-decimal reference values; zero rate; a 1-month tenure and the 40-year limit; tiny and ₹1,000-crore amounts; rounding; parsing); e2e "a group builds a scenario…" checks the formula panel and the provenance tags; formulas also in README |
| 5 | Lender policies labelled by lender, source, market and date; never universal | Seed migration quotes each lender's own page with date; `planning.test.ts` (seeded records carry https source and date; market filtering; admin-only writes; retire); e2e checks the dated HDFC and Bank of Baroda entries and that retiring hides a rule |
| 6 | Ownership shares only from confirmed documents; expense tracking never changes them | `ledger.test.ts` ("deed shares are never touched by ledger writes": byte-for-byte comparison of `deed_shares` after expenses; shares must total the whole; append-only records; confirmation only of the current record); e2e "members record deed shares…" records a lopsided expense and checks the deed shares on the deed page and the statement |
| 7 | No money collected or routed | No payment code exists; `FEATURE_FLAGS.md` |
| 8 | No approval, return, title or liquidity claims | `copy-lint.test.ts` scans every UI file |
| 9 | Core flows usable on mobile, accessible | e2e runs every journey at 412 px (Pixel 7), 768 px and 1280 px with axe and the reflow check |

Criterion 10 depends on Phase 6. Brief section 6 (after-purchase tracking) is covered by `ledger.test.ts` (append-only at the database permission level, corrections and cancellations with reasons, split and people checks, idempotent double submit, former members, other groups' entry ids, audited export) and `ledger.spec.ts` (record, validate, correct, repay, export CSV, statement, cancel). Brief section 5 (co-ownership preparation: checklist, template metadata, no ready-to-sign documents, independent advice) is covered by `coownership.test.ts` and `coownership.spec.ts`, which also checks the lawyer brief has no signature or witness wording. Partner handoff consent (brief section 4) is covered by `planning.test.ts` and the second planning e2e journey.

## Defects found and fixed in Phase 2 (each has a regression test)

- A replayed "create invitation" request showed a link that would never work. Now no link is shown on replay (`invitations.test.ts`).
- Invitee email was compared case-sensitively (`invitations.test.ts`, "restricts an emailed invitation…").
- Removed members showed no name to the remaining members (migration 0003, `invitations.test.ts`, "still shows a removed member's name…").
- A validation error cleared the goals form. Forms now keep what was typed (e2e goals test).
- On phones the goals form was wider than the screen, so the page scrolled sideways and the Save button
  could be covered. Fixed with `min-w-0` on fieldsets; every accessibility check now also fails on sideways scrolling.

## Defects found and fixed in Phase 3 (each has a regression test)

- Postgres limits regex repetition to 255, so the first URL checks failed at insert time. Now regex plus a length check (`planning.test.ts` inserts and reads https sources).

## Latest results (9 Dec 2026, local)

- `npm run check`: lint clean, type check clean, 162 unit and integration tests passed.
- `playwright test`: 42 passed (14 journeys × 3 viewports), then 84 of 84 with `--repeat-each=2`.
- Earlier in Phase 2 one tablet run had a single axe "document-title" failure right after a form submission;
  it did not recur in the next 126 test runs. Watch for it.

### Phase 3 run (9 Dec 2026, local)

- `npm run check`: lint clean, type check clean, 245 unit and integration tests passed.
- `playwright test`: 48 passed (16 journeys × 3 viewports), then 96 of 96 with `--repeat-each=2`.
- EMI cross-check gate from the Phase 0 plan: met against Bajaj Housing Finance's published table (stored copy
  retrieved 10 Sep 2026). A second lender's calculator has not been checked.

### Phase 4 run (14 Dec 2026, local)

- `npm run check`: typecheck, ESLint and Vitest clean; 268 tests in 14 files passed (unit plus integration against `cobuy_test`).
- `playwright test`: 54 passed (18 journeys × 3 viewports).
- `next build`: succeeded.

### Phase 5 run (16 Dec 2026, local)

- `npm run check`: ESLint, typecheck and Vitest clean; 298 tests in 16 files passed (unit plus integration against `cobuy_test`).
- `next build`: succeeded.
- `playwright test`: 60 passed (20 journeys × 3 viewports), including the cross-group check for every ledger and deed page and the CSV route.
- Defect found and fixed: the per-person totals table scrolled sideways on phones without being keyboard-focusable (axe `scrollable-region-focusable`); it is now a labelled, focusable region, and `ledger.spec.ts` covers it on all viewports.
