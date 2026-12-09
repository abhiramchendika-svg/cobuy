# Testing

| Suite | Location | Runs against |
| --- | --- | --- |
| Unit | `tests/unit` | Pure functions |
| Integration | `tests/integration` | Postgres `cobuy_test`, as the app role |
| End-to-end + accessibility | `tests/e2e` | `next build` + `next start`, Chromium at 3 sizes, axe (WCAG 2.0/2.1/2.2 A and AA rules) |

## Brief acceptance criteria covered so far (Phase 1)

| # | Criterion | Tests |
| --- | --- | --- |
| 1 | Create a private group, correct membership states | `groups.test.ts` (owner role, leave rules); e2e "first-run journey", "leaving a group" |
| 3 | No cross-group access via URLs, IDs or API requests | `isolation.test.ts` (DAL, raw SQL as app role, no context, writes); e2e "cannot open another group's pages" |
| 7 | No money collected or routed | No payment code exists; `FEATURE_FLAGS.md` |
| 8 | No approval, return, title or liquidity claims | `copy-lint.test.ts` scans every UI file |
| 9 | Core flows usable on mobile, accessible | e2e runs every journey at 412 px (Pixel 7), 768 px and 1280 px with axe |

Criteria 2, 4, 5, 6 and 10 depend on Phases 2 to 6.

## Latest results (9 Dec 2026, local)

- `npm run check`: lint clean, type check clean, 115 unit and integration tests passed.
- `playwright test`: 27 passed (9 journeys × 3 viewports).
- One flaky accessibility check was seen once on the very first page of a cold run; the helper now waits for
  stylesheets before running axe. Not reproduced in 5 later full runs.
