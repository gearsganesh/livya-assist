# LIVYA Assist

Patient coordination and concierge operations for LIVYA's GCC centers: case pipeline from enquiry to follow-up, hospital referrals and quotations, travel itineraries, concierge delivery, hospital commission billing, coordinator–patient chat, a hospital partner portal and a patient view. English and Arabic (RTL). Installable as a PWA.

## Stack

- **Frontend:** React 18 + Vite + TypeScript (`src/`), deployed on Vercel from `main`.
- **Backend:** Supabase project `jvuwgfqywrildzkxgpfp` — Postgres with Row Level Security, workflow functions, Storage, email one-time-code sign-in.

The browser only holds the publishable key. Row Level Security decides what each signed-in user can read; protected writes (stage changes, quotation acceptance, invoices, users) go through `SECURITY DEFINER` functions that check the caller's role themselves.

## How the app talks to Supabase

Pages call REST-style routes such as `api('/cases/12')`. `src/data/server.ts` serves every route from Supabase: reads go to tables (already scoped by RLS), protected writes call the functions below. This kept the screens unchanged from the original prototype.

| Function | What it enforces |
|---|---|
| `create_case` | Case number `LV-<CENTER>-<YEAR>-<seq>`, center scoping, opening event |
| `transition_case` | Allowed stage flow; hospital users may only admit / discharge |
| `add_quotation`, `set_quotation_status` | Hospital quotes arrive as SENT; acceptance moves the case to ACCEPTED, sets hospital and value, rejects competing quotes |
| `save_itinerary` | Saving a departure date on an ACCEPTED case moves it to TRAVEL_PLANNED |
| `create_concierge`, `update_concierge` | Patients cannot set price/vendor/agent; vendor cost defaults to 70% of price; DELIVERED raises one CONCIERGE / ANCILLARY invoice |
| `create_commission_invoice`, `commission_slabs` | Quarterly slab per hospital: 1–5 → 25%, 6–10 → 30%, 11+ → 35%; flat 25% without exclusivity |
| `record_payment` | PARTIAL / PAID status |
| `save_profile`, `grant_patient_access`, `update_me`, `whoami` | User management and sign-in linking |

Staff-only data lives in separate tables so RLS can hide it completely: `case_private` (internal case notes) and `concierge_private` (vendor cost).

## Roles

| Role | Sees |
|---|---|
| Super Admin | Everything in every center, plus the admin controls below |
| Center Manager | Own center; manages its staff and hospital partner logins |
| Coordinator | Own center's patients, cases, quotations, itineraries, billing, tasks |
| Concierge Agent | Own center's cases and concierge board |
| Hospital user | Cases referred to their hospital; quotations, appointments, admission/discharge, commission settlements |
| Patient | Own journey, shared documents, concierge requests, chat, own invoices |

## Super Admin controls

Only a Super Admin sees these; each is enforced again in the database (`supabase/migrations/20261205130000_super_admin_controls.sql`) and written to the **Team → Audit log**.

- **Logins (Team → Users):** last sign-in and open sessions per user; *Sign out* on every device; *Disable* (access ends at once, sessions are ended) / *Enable*; *Delete* the login entirely; change a user's sign-in email. You cannot disable, delete or demote yourself, and the last active Super Admin is protected.
- **Delete:** whole cases and whole patients (typed confirmation; documents are removed from storage too), and single quotations, appointments, concierge requests, invoices, tasks, messages and timeline entries. Centers, hospitals, vendors and referral members can be deleted only when nothing uses them; otherwise mark them inactive.
- **Correct:** void an invoice with a reason, move a case (and its patient) to another center, set a case to any stage, edit any patient (including their center).

## Sign-in and users

Everyone signs in with a one-time code emailed by Supabase. There are no passwords.

- Add staff and hospital partners under **Team → Add user** (email + role). They become active the first time they sign in with that email.
- Give patients the app from **Patients** ("Give this patient app access", needs the patient's email).
- An email with no LIVYA profile can complete the code step but sees "no LIVYA access" and can read nothing.

The first Super Admin is seeded in `supabase/migrations/20261205090100_seed_masters.sql`.

## Database

Migrations in `supabase/migrations/` are the source of truth:

1. `20261205090000_livya_core_schema.sql` — tables, RLS, triggers, workflow functions, `case-documents` storage bucket
2. `20261205090100_seed_masters.sql` — centers, partner hospitals, concierge vendors, referral partners, first Super Admin
3. `20261205100000_harden_helpers.sql` — security-advisor fixes
4. `20261205110000_review_fixes.sql` — payment locking, conversion date for commission volume, scoped people lookups
5. `20261205130000_super_admin_controls.sql` — Super Admin login controls, deletes, voids, case moves, audit log

```bash
supabase link --project-ref jvuwgfqywrildzkxgpfp
supabase db push
```

## Develop

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + production build
```

`VITE_SUPABASE_URL` / `VITE_SUPABASE_PUBLISHABLE_KEY` are optional (see `.env.example`); the app defaults to the LIVYA project. Never commit secret / service-role keys or patient data.

## Supabase settings to keep in step

- **Auth → URL configuration:** Site URL `https://assist.livyagcc.com`; redirect URLs include `https://assist.livyagcc.com/**` and `http://localhost:5173/**`.
- **Auth → Email templates → Magic link:** include `{{ .Token }}` so the email carries the 6-digit code as well as the link.
- **Auth → SMTP:** the built-in sender only delivers to your Supabase team's own addresses and is rate-limited. Configure a custom SMTP sender before inviting staff, hospitals or patients.
