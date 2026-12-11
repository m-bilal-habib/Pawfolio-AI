# Supabase

Everything the backend needs lives here: `migrations/` (database, RLS, RPCs), `functions/` (Edge Functions) and
`tests/` (SQL checks). Run every command from the repo root.

## First-time setup

1. `npx supabase login`, then `npx supabase link --project-ref <ref>`.
2. `npx supabase db push`: applies `migrations/0001` onwards.
3. Auth (Dashboard → Authentication → URL Configuration): Site URL = your Vercel URL; add
   `https://<your-domain>/**`, `http://localhost:3000/**` and `http://localhost:8081/**` to Redirect URLs.
4. Edge Function secrets (never in a `NEXT_PUBLIC_*` / `VITE_*` / `EXPO_PUBLIC_*` variable):
   ```
   npx supabase secrets set --remote GEMINI_API_KEYS="key1,key2"
   npx supabase secrets set --remote TZ_OFFSET=+05:00
   ```
   Optional: `GEMINI_MODELS` adds models after the built-in order (`_shared/keys.ts`).
5. Deploy the functions (below).
6. Make one clinic the default: sign in to `/clinic`, create the clinic, switch on **Accepting new patients** in the
   sidebar, and put its id in `NEXT_PUBLIC_DEFAULT_CLINIC_ID`.

## Edge Functions

| Function | Who calls it | Auth |
| --- | --- | --- |
| `ask` | owner app and clinic app (questions about one pet) | signed in, pet member or its clinic |
| `capture` | photo / PDF → draft record (never saved by the AI) | signed in, pet member or its clinic |
| `previsit-summary` | clinic app, before a visit | signed in, the pet's clinic only |
| `scribe-process` | clinic app, consultation audio → SOAP draft | signed in, clinic member (RLS) |
| `calendar` | calendar apps (iCal feed from a share link token) | public, token only |

Deploy:

```
npx supabase functions deploy ask previsit-summary capture scribe-process --remote --yes
npx supabase functions deploy calendar --no-verify-jwt --remote --yes
```

Type-check (Deno; `--node-modules-dir=none` because the repo root has its own `node_modules`):

```
cd supabase/functions
npx --yes deno check --no-lock --node-modules-dir=none ask/index.ts previsit-summary/index.ts capture/index.ts calendar/index.ts
npx --yes deno check --no-lock --node-modules-dir=none --config scribe-process/deno.json scribe-process/index.ts
```

## Demo data

`node scripts/seed-demo.mjs` creates the demo clinics, vets, owner and pets (password from `DEMO_PASSWORD` in
`.env.local`); `--reset` puts them back to the starting state, `--remove` deletes them. Demo clinics never accept
new patients, and demo accounts cannot change that.
