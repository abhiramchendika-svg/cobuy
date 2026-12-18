# Launch checklist

The app has been built and tested locally, phase by phase. It has **not** been deployed, reviewed by a lawyer, or
checked by any lender, and nothing here should be read as saying it is legally compliant or that members can get a
loan. This list says what has to be true before inviting the first pilot group, and what stays switched off.

## A. Answers needed from qualified people (from the Phase 0 plan)

| # | Question | Who answers | Blocks | Status |
| --- | --- | --- | --- | --- |
| 1 | Are we a Data Fiduciary; which DPDP duties apply before May 2027; notice wording, consent purposes, grievance officer | Privacy counsel | **Pilot** | Open |
| 2 | Retention periods for group, ledger, deed and audit data, and for deleted accounts | Privacy counsel | Retention job (nothing is deleted until answered) | Open |
| 3 | Does a free partner directory make us a real estate agent under RERA s. 2(zm)? | Real estate counsel (Telangana) | `FLAG_PARTNER_DIRECTORY_PUBLIC` | Open |
| 4 | Telangana RERA agent registration, if needed | Real estate counsel | `FLAG_PARTNER_REFERRAL_FEES` | Open |
| 5 | Would a lender handoff make us a Lending Service Provider under the RBI Directions? | Banking counsel, lender partner | `FLAG_LENDER_DATA_HANDOFF` | Open |
| 6 | Telangana stamp duty, transfer duty and registration fee, with the official source | Telangana lawyer or the Registration and Stamps Department | `FLAG_JURISDICTION_COSTS` | Open |
| 7 | Co-ownership checklist wording and any template; reviewer's enrolment and date | Telangana-enrolled lawyer | `FLAG_LEGAL_TEMPLATES` | Open |
| 8 | Terms of service and disclaimers (not a lender, broker, law firm, title verifier, escrow or adviser) | Counsel | **Pilot** | Open: notices are drafts |
| 9 | Each seeded lender rule confirmed with the lender, especially for unrelated co-buyers | Lender contacts | "Lender-confirmed" labels | Open: quotes are from the lenders' public pages, dated 8 and 9 Dec 2026 |
| 10 | Hosting location and processors (email, error tracking) and their data-processing terms | Privacy counsel | **Production setup** | Open |

The Phase 0 gate for launch is items 1, 8 and 10 answered, with no open critical defects.

## B. Feature flags that must stay off

| Flag | Stays off until |
| --- | --- |
| `FLAG_PARTNER_DIRECTORY_PUBLIC` | Item 3 answered and partners checked and recorded by staff |
| `FLAG_PARTNER_REFERRAL_FEES` | Items 3 and 4 answered, and any fee disclosed on each partner |
| `FLAG_LENDER_DATA_HANDOFF` | Item 5 answered and a signed lender agreement exists |
| `FLAG_LEGAL_TEMPLATES` | Item 7: a Telangana-enrolled lawyer has approved a template |
| `FLAG_JURISDICTION_COSTS` | Item 6 answered with an official source |
| `FLAG_DEMO_SEED` | Always off in production (the app refuses to start with it on) |

## C. Product decisions still open

- [x] Product name: CoNest (chosen 18 Dec 2026). Check trademark availability before launch.
- [ ] Email provider for sign-in links (none chosen; sign-in can't work in production without one).
- [ ] Privacy and grievance contact shown in the privacy notice.
- [ ] Who is staff for the pilot (granted only with `npm run admin`).

## D. Technical checks before the first invitation

- [ ] Deployment guide followed (`docs/DEPLOYMENT.md`), including roles, TLS and the India region.
- [ ] `FIELD_ENCRYPTION_KEY` generated for production and stored in the password manager.
- [ ] Automated backups with point-in-time recovery on; restore drill run against a restored copy (`docs/OPERATIONS.md`).
- [ ] Uptime monitor on `/api/health`; log alerts set up.
- [ ] Housekeeping cron runs and returns `ok`.
- [ ] `npm run check` and `npm run test:e2e` pass on the release commit (latest local results: `TESTING.md`).
- [ ] `npm audit --omit=dev` shows no high or critical issues.

## E. Known gaps that are acceptable for a small private pilot

- No receipts or file uploads; ledger notes are text only.
- Account deletion is recorded and audited but not carried out until retention rules exist (item 2).
- Former members can't download their own period of the ledger themselves; staff would handle it on request.
- Rate limits use the database (fine for a pilot; revisit with real traffic).
- No error-tracking service; JSON logs only.
