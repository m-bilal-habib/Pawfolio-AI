# Pawfolio AI

One health record per pet, shared by the owner and their vet clinic. Clinics write and verify records; owners see
them live, log doses, book visits and keep their own notes. AI only ever drafts: a person checks and saves.

| Part | Folder | Served at |
| --- | --- | --- |
| Website (landing page, owner sign-in link) | `src/` (Next.js) | `/`, `/owner-login` |
| Owner app (Expo: Expo Go on phones, web build for browsers) | `mobile/` | `/owner` |
| Clinic app (Vite + React) | `clinic-app/` | `/clinic`, `/share/:token` |
| Database, security rules, Edge Functions | `supabase/` | Supabase project |
| Local speech-to-text for the scribe (optional) | `ml-serving/` (FastAPI) | `http://127.0.0.1:8321` on the clinic's computer |

Everything is one Vercel project: `vercel.json` builds the owner app into `public/owner`, the clinic app into
`public/clinic-app`, then the Next.js site. `next.config.ts` routes `/owner/*` and `/clinic/*` to those apps.

## Run it locally

```
npm install
npm --prefix mobile install
npm --prefix clinic-app install
cp .env.example .env.local        # then fill in the Supabase URL, anon key and default clinic id
npm run dev:all -- --rebuild      # site + both apps on http://localhost:3000, Expo for Expo Go, local ML if present
```

## Backend

See [supabase/README.md](supabase/README.md) for migrations, Edge Functions, secrets and demo data
(`node scripts/seed-demo.mjs --reset`).

## Checks before a release

```
npx tsc --noEmit -p .  &&  npx tsc --noEmit -p clinic-app  &&  npx tsc --noEmit -p mobile
npm run lint
npm test                    # unit tests: owner-app scoping (node --test) and clinic matching rules (vitest)
npm run test:integration    # against the linked Supabase project; creates and removes temporary *.test accounts
npm run build
```

Then follow [docs/manual-test-plan.md](docs/manual-test-plan.md).

## Rules the code keeps

- Every table is behind Supabase row-level security; the browser only has the anon key.
- Only a vet can verify a record (`verified_by` is stamped by the database). Staff and the AI produce drafts.
- Owners can delete only what they added; records the clinic wrote stay with the clinic.
- No secrets in the code or in `NEXT_PUBLIC_*` / `VITE_*` / `EXPO_PUBLIC_*` variables. Model weights, Python
  environments and `.env*` files are never committed.
