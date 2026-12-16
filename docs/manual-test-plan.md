# Pawfolio AI: manual test plan

Run this before every release, and after changing the database (`supabase/migrations`), the Edge Functions
(`supabase/functions`), the owner app (`mobile/`) or the clinic app (`clinic-app/`). It takes about 45 minutes.
Record results in the table at the end.

**Rules for testing on production**

- Use test accounts on safe domains (`*.example`, `*.test`), never a real person's account. The demo accounts are fine.
- Never change the password on a real account to test with it.
- Delete every test pet, clinic and account afterwards (section 9), then run `node scripts/seed-demo.mjs --reset`.

## 0. Setup

| Where | How |
| --- | --- |
| Website, owner web app, clinic app | `npm run dev:all -- --rebuild`, then open http://localhost:3000 (production: your Vercel URL) |
| Expo Go | Phone on the same Wi-Fi; scan the QR code that `dev:all` prints (Expo on port 8081) |
| Demo buttons | `NEXT_PUBLIC_ENABLE_DEMO_LOGIN=true` and `DEMO_PASSWORD` in `.env.local`, then rebuild. Switch it off again before deploying |
| Demo data | `node scripts/seed-demo.mjs --reset`: Green Paws (Dr. Ali Raza), City Pets (Dr. Sana Malik), owner Ayesha with Bruno, Mishi and Sheru |

Use two windows side by side (owner on the phone, clinic in the browser) for the live-sync steps.

## 1. Website

| # | Step | Expected |
| --- | --- | --- |
| 1.1 | Open `/` | Landing page loads with no console errors. "Clinic Login" and "Pet Owner Login" both work |
| 1.2 | Open `/owner-login`, choose Sign up, enter a test email | "Send verification code" emails a 6-digit code (no link). Pasting it into the six boxes signs in and opens `/owner` |
| 1.3 | Open `/clinic` while signed out | Redirects to `/clinic/login` |
| 1.4 | Open `/share/not-a-real-token` | Friendly "link not found / expired" message, no crash |

## 2. Owner: new account (web `/owner` and Expo Go)

| # | Step | Expected |
| --- | --- | --- |
| 2.1 | Create an account (Sign up with a 6-digit email code) | Lands on the Welcome screen with 0 pets, no sample data |
| 2.2 | Add a first pet | The pet appears. Reload and it is still there (saved to Supabase, not only on the device) |
| 2.3 | Sign in with the same account on the other device | The same pet is shown |
| 2.4 | Change the routine, notes or schedule on one device | The other device updates within a few seconds without a reload |
| 2.5 | Visits → Book: pick a day, time and reason | The clinic picker lists the default clinic plus any clinic "Accepting new patients". The request is sent |
| 2.6 | Try to book a clinic that is not accepting (switch it off in 4.2 first) | That clinic is no longer offered; nothing errors |
| 2.7 | Add a vaccine record yourself, then delete it | It disappears on both devices |
| 2.8 | Upload a photo or PDF of a record, then delete it | Record, timeline entry and file are all gone |
| 2.9 | Create a share link, open it in a private window, then revoke it | The page shows the pet; after revoking, the same link says it is no longer valid |
| 2.10 | More → Pets → remove a pet that has never been to a clinic | The pet is deleted for good, with its files |
| 2.11 | Sign out, then press Back | Signed-out screen, no data visible |

## 3. Owner: demo account (Ayesha)

| # | Step | Expected |
| --- | --- | --- |
| 3.1 | Sign in with the demo owner | Bruno, Mishi and Sheru. Medicines, doses, vaccines and visits are filled in |
| 3.2 | Today: log a dose | It is ticked on both devices |
| 3.3 | Bruno → "From your clinic" reminders | The vaccine due and follow-up reminders show, each with one-tap "Book" (reason and clinic prefilled) |
| 3.4 | Timeline: open a clinic report | Marked "✓ From your clinic". "Open the PDF" works. There is no delete option for clinic records |
| 3.5 | Try to delete a clinic-verified vaccine | It is only hidden for you; the clinic still has it |
| 3.6 | Remove Sheru | "Removed from your account. The clinic keeps its own medical record of this pet." City Pets still sees Sheru |
| 3.7 | Book Bruno | Only Green Paws and City Pets are offered (demo owners never see real clinics) |
| 3.8 | Ask: "Which medicines is Bruno on?" | An answer from his records with a source; no reminder listed as a medicine. If Google is busy: "Try again" within about 100 s |

Then run `node scripts/seed-demo.mjs --reset`.

## 4. Clinic app

| # | Step | Expected |
| --- | --- | --- |
| 4.1 | Sign in with a new test vet and create a clinic | The vet is that clinic's admin. **Accepting new patients** is off |
| 4.2 | Sidebar: switch **Accepting new patients** on, then off | The switch moves and its hint changes. After a reload it keeps the last setting |
| 4.3 | Sign in as a demo vet | The switch is greyed out: "Demo clinics don't take new patients." |
| 4.4 | Clinic switcher: "+ Add a clinic…" and switch between clinics | Every screen reloads for the chosen clinic |
| 4.5 | Queue: a request from 2.5 appears without a reload; confirm it | The owner sees "Confirmed" plus a notification within a few seconds |
| 4.6 | Check in → In room → Done | The owner's token and queue position update live |
| 4.7 | Patients: register a new patient (owner phone) and share the claim code | The owner claims the pet with the code; the pet appears for them |
| 4.8 | Quick Visit: dictate or type a visit, add a medicine and a vaccine with a due date and a next visit date | The AI fills in a draft only. Nothing reaches the owner until a vet verifies it |
| 4.9 | As staff (non-vet): save a draft | The owner does not see it. A vet verifies it, then the owner sees it, marked as verified by the vet |
| 4.10 | Edit the vaccine due date or next visit date and save again | The owner's reminder moves to the new date; there is no duplicate |
| 4.11 | Scribe: record 30 s of a mock consultation | A SOAP draft appears for the vet to edit and verify |
| 4.12 | Open a pet: the pre-visit summary loads | Short bullet points. If Google is busy: "Try again", no endless spinner |
| 4.13 | Feed → Upload report (PDF) | The owner sees it live with "From your clinic" and cannot delete it |
| 4.14 | Follow-ups | Rechecks and vaccines due in the next 30 days, and doses logged in the last 7 days |
| 4.15 | Open a pet → owner contact on the pre-visit card | Call and WhatsApp buttons open the phone or WhatsApp with the owner's number |

## 5. Live sync (owner and clinic open at the same time)

| # | Step | Expected (a few seconds, no reload) |
| --- | --- | --- |
| 5.1 | The owner books | The request appears in the clinic queue |
| 5.2 | The clinic confirms, adds a medicine, or verifies a visit | The owner sees it, plus a notification |
| 5.3 | Lock the phone for 2 minutes, then unlock | The owner app catches up on anything missed |
| 5.4 | Turn Wi-Fi off and on in the browser | The clinic queue catches up after reconnecting |

## 6. Security spot checks (two different test owners, A and B)

| # | Step | Expected |
| --- | --- | --- |
| 6.1 | B opens A's pet URL or id directly | Nothing is shown |
| 6.2 | B opens A's revoked share link | Not valid |
| 6.3 | A clinic that has never seen a pet tries to open it | Not in its patient list or search |
| 6.4 | The owner tries to edit a clinic-written record | Refused: "This record was written by the clinic…" |
| 6.5 | A non-admin staff member flips "Accepting new patients" | Refused: "Only a clinic admin can change this." |

The automated version of these checks lives outside the repo (Stages 1–6 suites, 138 checks); ask for it to be added under `supabase/tests/` if wanted.

## 7. AI features

| Feature | Expected |
| --- | --- |
| Ask (owner and clinic) | Answers only from the pet's records, with sources. Owners never see unverified clinic drafts. Dose or diagnosis questions are referred to the vet |
| Capture (photo or PDF) | Returns a draft for the person to check. Nothing is saved until they press Save |
| Pre-visit summary | Clinic only (owners get "Only the clinic…") |
| Calendar feed (`calendar` function) | No screen creates a calendar link yet; the function is live and tested automatically |
| Scribe | Draft only, verified by a vet |
| Google overloaded | "The AI service could not answer. Try again." within about 100 s. Never a platform error after 150 s |

## 8. Release smoke test (production URL, after deploying)

1. `/`, `/owner-login`, `/owner`, `/clinic/login` each load in under 3 s, with no console errors.
2. A demo owner and a demo vet sign in, but **only** if demo login is meant to be on in production (default: off; the demo buttons must not show).
3. A real test owner books the default clinic; the clinic confirms; the owner sees it live.
4. Ask answers once.
5. Expo Go points at production (`EXPO_PUBLIC_SUPABASE_URL`) and signs in.
6. Supabase → Edge Functions: all 5 are ACTIVE; `calendar` has JWT verification off.
7. Supabase → Database → Advisors: no new security warnings.

## 9. Clean-up after testing

```
node scripts/seed-demo.mjs --reset
```

Then delete your test accounts (Supabase → Authentication → Users: `*.test` / `*.example` accounts you made), their
pets and any test clinic. Check with:

```sql
select (select count(*) from auth.users where email like '%.test') test_users,
       (select count(*) from public.clinics where accepts_new_patients and id::text like '00000000-de30%') demo_clinics_open;
```

Both should be `0`.

## Results

| Date | Build / commit | Tester | Sections passed | Problems (link issues) |
| --- | --- | --- | --- | --- |
| | | | | |
