# Feature flags

All flags are read on the server (`src/server/flags.ts`) and default to `false`. Turning one on in
production requires the approval listed here to be recorded first (numbers refer to the compliance
checklist in the Phase 0 plan).

| Env var | Controls | Needs before enabling |
| --- | --- | --- |
| `FLAG_PARTNER_DIRECTORY_PUBLIC` | Members can see the partner directory and prepare handoffs. Off: staff-only preview | Items 3 and 8 |
| `FLAG_PARTNER_REFERRAL_FEES` | Staff can write a payment disclosure. Off: every record shows the fixed “no payment or referral relationship” text | Items 3 and 4, signed partner agreements |
| `FLAG_LENDER_DATA_HANDOFF` | Handoffs to banks and housing finance companies may include the member's details or a scenario. Off: contact details only | Item 5, lender agreement |
| `FLAG_LEGAL_TEMPLATES` | Members see approved templates for their state on the co-ownership page. Off: checklist and lawyer brief only | Item 7, Telangana-enrolled reviewer |
| `FLAG_JURISDICTION_COSTS` | Stamp duty and registration figures (not built; members type their own estimate) | Item 6, verified official source stored |
| `FLAG_DEMO_SEED` | Staff may mark partner records “Demo data” | Never in production (enforced in `env.ts`) |

Not built at all, and not to be built without business documentation and compliance sign-off: live bank
APIs, credit bureau access, payments or pooled funds, e-signature.
