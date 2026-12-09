# Testing

| Suite | Location | Runs against |
| --- | --- | --- |
| Unit | `tests/unit` | Pure functions |
| Integration | `tests/integration` | Postgres `cobuy_test`, as the app role |
| End-to-end + accessibility | `tests/e2e` | `next build` + `next start`, Chromium at 3 sizes, axe (WCAG 2.0/2.1/2.2 A and AA rules) plus a no-horizontal-scroll check (reflow) |

## Brief acceptance criteria covered so far (Phases 1 and 2)

| # | Criterion | Tests |
| --- | --- | --- |
| 1 | Create a private group, invite members, correct membership states | `groups.test.ts`, `invitations.test.ts` (owner-only, expiry, single use, email-bound, cap of 6, revoke, roles, removal); e2e "first-run journey", "invite by link…", "an emailed invitation…", "owners hand over ownership…", "leaving a group" |
| 2 | Private financial inputs visible only to the member unless shared | `profiles-checklist.test.ts` (own-row RLS, raw SQL as another member, per-field nulling, non-members get nothing); e2e "goals are private until shared, item by item" checks the other member's page text |
| 3 | No cross-group access via URLs, IDs or API requests | `isolation.test.ts` (DAL, raw SQL as app role, no context, writes) plus Phase 2 tables in `invitations.test.ts` and `profiles-checklist.test.ts`; e2e "cannot open another group's pages" covers every group subpage |
| 7 | No money collected or routed | No payment code exists; `FEATURE_FLAGS.md` |
| 8 | No approval, return, title or liquidity claims | `copy-lint.test.ts` scans every UI file |
| 9 | Core flows usable on mobile, accessible | e2e runs every journey at 412 px (Pixel 7), 768 px and 1280 px with axe and the reflow check |

Criteria 4, 5, 6 and 10 depend on Phases 3 to 6.

## Defects found and fixed in Phase 2 (each has a regression test)

- A replayed "create invitation" request showed a link that would never work. Now no link is shown on replay (`invitations.test.ts`).
- Invitee email was compared case-sensitively (`invitations.test.ts`, "restricts an emailed invitation…").
- Removed members showed no name to the remaining members (migration 0003, `invitations.test.ts`, "still shows a removed member's name…").
- A validation error cleared the goals form. Forms now keep what was typed (e2e goals test).
- On phones the goals form was wider than the screen, so the page scrolled sideways and the Save button
  could be covered. Fixed with `min-w-0` on fieldsets; every accessibility check now also fails on sideways scrolling.

## Latest results (9 Dec 2026, local)

- `npm run check`: lint clean, type check clean, 162 unit and integration tests passed.
- `playwright test`: 42 passed (14 journeys × 3 viewports), then 84 of 84 with `--repeat-each=2`.
- Earlier in Phase 2 one tablet run had a single axe "document-title" failure right after a form submission;
  it did not recur in the next 126 test runs. Watch for it.
