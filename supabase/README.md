# Supabase setup

Run from the repo root. Nothing here is installed automatically.

1. Create a project at https://supabase.com/dashboard (note the project ref, URL and anon key).
2. `npx supabase login`
3. `npx supabase link --project-ref <ref>`
4. `npx supabase db push`        (applies `migrations/0001`–`0004`)
5. Auth: Dashboard > Authentication > URL Configuration. Set Site URL to your Vercel URL and add
   `http://localhost:5173/**` and `https://<your-domain>/**` to Redirect URLs. Email (magic link) is on by default.
6. Secrets (never put these in a `VITE_*` variable):
   `npx supabase secrets set GEMINI_API_KEY=<your key>`
   optional: `npx supabase secrets set GEMINI_MODEL=<model name>` and `TZ_OFFSET=+05:00`
7. Deploy functions:
   `npx supabase functions deploy capture ask previsit-summary`
   `npx supabase functions deploy calendar --no-verify-jwt`
8. Sign in once through the app, then run `seed.example.sql` in the SQL editor (set your email first).
   Put the printed clinic id into `VITE_DEFAULT_CLINIC_ID`.
9. `.env.local` (and the same names in Vercel > Project > Environment Variables):
   `VITE_DATA_MODE=supabase`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_DEFAULT_CLINIC_ID`.

The AI never saves anything: `capture` returns a draft, a person edits it, and Save & Send calls `save_visit()`.
