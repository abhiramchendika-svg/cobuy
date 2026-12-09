# Feature flags

All flags are read on the server (`src/server/flags.ts`) and default to `false`. Turning one on in
production requires the approval listed here to be recorded first (numbers refer to the compliance
checklist in the Phase 0 plan).

| Env var | Controls | Needs before enabling |
| --- | --- | --- |
| `FLAG_PARTNER_DIRECTORY_PUBLIC` | Members can see the partner directory | Items 3 and 8 |
| `FLAG_PARTNER_REFERRAL_FEES` | Any fee or referral relationship fields | Items 3 and 4, signed partner agreements |
| `FLAG_LENDER_DATA_HANDOFF` | Sharing member data with a lender | Item 5, lender agreement |
| `FLAG_LEGAL_TEMPLATES` | Showing approved legal templates | Item 7, Telangana-enrolled reviewer |
| `FLAG_JURISDICTION_COSTS` | Stamp duty and registration figures | Item 6, verified official source stored |
| `FLAG_DEMO_SEED` | Clearly labelled demo data | Never in production (enforced in `env.ts`) |

Not built at all, and not to be built without business documentation and compliance sign-off: live bank
APIs, credit bureau access, payments or pooled funds, e-signature.
