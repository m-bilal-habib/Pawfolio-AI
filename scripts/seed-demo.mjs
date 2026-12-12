// Demo accounts and data for Pawfolio (two clinics, two vets, one pet owner with three pets).
//
//   node scripts/seed-demo.mjs            create the demo data if it is missing (safe to run again)
//   node scripts/seed-demo.mjs --reset    remove the demo data and create it fresh (dates move to today)
//   node scripts/seed-demo.mjs --remove   remove the demo data only
//   add --yes to skip the Supabase CLI's confirmation prompt
//
// Runs SQL on the Supabase project linked to this folder (`npx supabase link`), so no service key is needed.
// Demo accounts are pre-confirmed (no email is sent) and use reserved .example domains that cannot belong to anyone.
// They are marked in auth with app_metadata.demo = true, which the apps use to show a "Demo account" tag.
// The shared demo password is DEMO_PASSWORD in .env.local; if it is missing, one is generated and saved there.
// Only rows tied to the demo accounts, demo clinics and demo pets are ever removed.
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { appendFileSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import "./load-env.mjs";

const root = resolve(import.meta.dirname, "..");
const args = new Set(process.argv.slice(2));
const mode = args.has("--remove") ? "remove" : args.has("--reset") ? "reset" : "seed";

// ------------------------------------------------------------------ password
let password = process.env.DEMO_PASSWORD;
if (!password && mode !== "remove") {
  password = `Demo-${randomBytes(9).toString("base64url")}`;
  const envFile = join(root, ".env.local");
  const pre = existsSync(envFile) && !readFileSync(envFile, "utf8").endsWith("\n") ? "\n" : "";
  appendFileSync(envFile, `${pre}# Shared password of the demo accounts (scripts/seed-demo.mjs). Public by design when demo sign-in is on.\nDEMO_PASSWORD=${password}\n`);
  console.log("Generated a demo password and saved it as DEMO_PASSWORD in .env.local.");
}
if (password && !/^[A-Za-z0-9._~-]{8,64}$/.test(password)) {
  console.error("DEMO_PASSWORD must be 8-64 characters of letters, digits, . _ ~ -");
  process.exit(1);
}

// ------------------------------------------------------------------ fixed ids
const id = (n) => `00000000-de30-4000-8000-${n.toString(16).padStart(12, "0")}`;
const U = { vetA: id(0xa1), vetB: id(0xa2), owner: id(0xb1) };
const C = { greenPaws: id(0xc1), cityPets: id(0xc2) };
const P = { bruno: id(0xe1), mishi: id(0xe2), sheru: id(0xe3) };
const V = { brunoOld: id(0xf1), brunoRecent: id(0xf2), mishiOld: id(0xf3), sheruOld: id(0xf4), brunoNext: id(0xf5), sheruRequest: id(0xf6) };
const CI = { brunoDrops: id(0x101), brunoTabs: id(0x102), mishiDeworm: id(0x103), sheruJoint: id(0x104) };

export const DEMO_ACCOUNTS = {
  vetA: "dr.ali.raza@greenpaws-vet.example",
  vetB: "dr.sana.malik@citypets-clinic.example",
  owner: "ayesha.kamran@pawfolio-owner.example",
};

const q = (s) => (s === null || s === undefined ? "null" : `'${String(s).replace(/'/g, "''")}'`);
const j = (o) => `${q(JSON.stringify(o))}::jsonb`;
const at = (dayExpr, time) => `((${dayExpr})::date + time '${time}') at time zone 'Asia/Karachi'`;
const actAs = (uid) => `select set_config('request.jwt.claims', ${q(JSON.stringify({ sub: uid, role: "authenticated" }))}, true);`;

// ------------------------------------------------------------------ SQL
const removeSql = `
do $$
declare
  v_users uuid[] := array(select id from auth.users where id = any(array[${Object.values(U).map(q).join(",")}]::uuid[]) or raw_app_meta_data->>'demo' = 'true');
  -- the demo clinics, plus any clinic someone made while signed in as a demo vet (all its members are demo accounts)
  v_clinics uuid[] := array(
    select c.id from public.clinics c
    where c.id = any(array[${Object.values(C).map(q).join(",")}]::uuid[])
       or (exists (select 1 from public.clinic_members m where m.clinic_id = c.id)
           and not exists (select 1 from public.clinic_members m join auth.users u on u.id = m.user_id
                           where m.clinic_id = c.id and coalesce(u.raw_app_meta_data->>'demo', '') <> 'true')));
  v_pets uuid[] := array(select id from public.pets where id = any(array[${Object.values(P).map(q).join(",")}]::uuid[])
                         or created_by = any(array(select id from auth.users where raw_app_meta_data->>'demo' = 'true')));
  r record;
begin
  for r in select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
           where c.table_schema = 'public' and c.column_name = 'pet_id' and t.table_type = 'BASE TABLE' and c.table_name <> 'pets' loop
    execute format('delete from public.%I where pet_id = any($1)', r.table_name) using v_pets;
  end loop;
  for r in select c.table_name from information_schema.columns c join information_schema.tables t using (table_schema, table_name)
           where c.table_schema = 'public' and c.column_name = 'clinic_id' and t.table_type = 'BASE TABLE' and c.table_name not in ('clinics', 'pets') loop
    execute format('delete from public.%I where clinic_id = any($1)', r.table_name) using v_clinics;
  end loop;
  delete from public.notifications where user_id = any(v_users);
  delete from public.pet_members where user_id = any(v_users);
  delete from public.clinic_members where user_id = any(v_users);
  delete from public.pets where id = any(v_pets);
  delete from public.clinics where id = any(v_clinics);
  delete from public.profiles where id = any(v_users);
  delete from auth.users where id = any(v_users);
end $$;`;

const user = (uid, email, name) => `
insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, raw_app_meta_data, raw_user_meta_data,
  created_at, updated_at, confirmation_token, recovery_token, email_change_token_new, email_change)
values ('00000000-0000-0000-0000-000000000000', ${q(uid)}, 'authenticated', 'authenticated', ${q(email)},
  extensions.crypt(${q(password)}, extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"],"demo":true}', ${j({ full_name: name })}, now(), now(), '', '', '', '')
on conflict (id) do update set encrypted_password = excluded.encrypted_password, raw_app_meta_data = excluded.raw_app_meta_data;
insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
values (${q(uid)}, ${q(uid)}, ${j({ sub: uid, email, email_verified: true })}, 'email', now(), now(), now())
on conflict do nothing;
insert into public.profiles (id, display_name, phone) values (${q(uid)}, ${q(name)}, null)
on conflict (id) do update set display_name = excluded.display_name;`;

const summary = (en, homeCare, nextVisitOn, careItemIds = []) => j({ whatHappened: { en }, homeCare, careItemIds, ...(nextVisitOn ? { nextVisitOn } : {}) });

const seedSql = `
-- accounts
${user(U.vetA, DEMO_ACCOUNTS.vetA, "Dr. Ali Raza")}
${user(U.vetB, DEMO_ACCOUNTS.vetB, "Dr. Sana Malik")}
${user(U.owner, DEMO_ACCOUNTS.owner, "Ayesha Kamran")}

-- clinics (each vet is admin of one; the owner has no clinic membership)
insert into public.clinics (id, name, phone, whatsapp, timezone, address_line, city, email, hours) values
  (${q(C.greenPaws)}, 'Green Paws Veterinary Clinic', '+92 42 3500 1122', '+92 300 0001122', 'Asia/Karachi',
   '12 Main Boulevard, Gulberg III', 'Lahore', 'hello@greenpaws-vet.example', 'Mon to Sat, 10 am to 8 pm'),
  (${q(C.cityPets)}, 'City Pets Animal Hospital', '+92 21 3400 7788', '+92 321 0007788', 'Asia/Karachi',
   '45 Shahrah-e-Faisal, PECHS Block 2', 'Karachi', 'care@citypets-clinic.example', 'Daily, 9 am to 9 pm')
on conflict (id) do update set address_line = excluded.address_line, city = excluded.city, email = excluded.email,
  hours = excluded.hours, phone = excluded.phone, whatsapp = excluded.whatsapp;
insert into public.clinic_members (clinic_id, user_id, role, is_admin) values
  (${q(C.greenPaws)}, ${q(U.vetA)}, 'vet', true),
  (${q(C.cityPets)}, ${q(U.vetB)}, 'vet', true)
on conflict do nothing;

-- pets, owned by Ayesha
insert into public.pets (id, name, species, breed, sex, birth_date, weight_kg, allergies, microchip, owner_name, owner_phone, owner_linked,
  clinic_id, created_by, neutered, color_markings, conditions) values
  (${q(P.bruno)}, 'Bruno', 'dog', 'Labrador Retriever', 'male', current_date - 1460, 31.5, array['Chicken'], '985112004563201', 'Ayesha Kamran', '+92 300 5550101', true,
   ${q(C.greenPaws)}, ${q(U.owner)}, true, 'Golden', array['Seasonal skin allergy']),
  (${q(P.mishi)}, 'Mishi', 'cat', 'Persian', 'female', current_date - 900, 4.2, array[]::text[], null, 'Ayesha Kamran', '+92 300 5550101', true,
   ${q(C.greenPaws)}, ${q(U.owner)}, true, 'White with grey patches', array[]::text[]),
  (${q(P.sheru)}, 'Sheru', 'dog', 'German Shepherd', 'male', current_date - 2900, 36.0, array[]::text[], '985112004563377', 'Ayesha Kamran', '+92 300 5550101', true,
   ${q(C.cityPets)}, ${q(U.owner)}, false, 'Black and tan', array['Hip dysplasia (mild)'])
on conflict (id) do nothing;
insert into public.pet_members (pet_id, user_id, role, display_name) values
  (${q(P.bruno)}, ${q(U.owner)}, 'owner', 'Ayesha'),
  (${q(P.mishi)}, ${q(U.owner)}, 'owner', 'Ayesha'),
  (${q(P.sheru)}, ${q(U.owner)}, 'owner', 'Ayesha')
on conflict do nothing;
insert into public.pet_clinic_access (pet_id, clinic_id, source) values
  (${q(P.bruno)}, ${q(C.greenPaws)}, 'clinic_created'),
  (${q(P.mishi)}, ${q(C.greenPaws)}, 'clinic_created'),
  (${q(P.sheru)}, ${q(C.cityPets)}, 'clinic_created'),
  -- Ayesha also shared Bruno's record with City Pets (so Book Visit offers her a choice of clinic for him)
  (${q(P.bruno)}, ${q(C.cityPets)}, 'owner_share')
on conflict do nothing;

insert into public.weights (pet_id, date, kg)
select * from (values
  (${q(P.bruno)}::uuid, current_date - 300, 29.8), (${q(P.bruno)}::uuid, current_date - 120, 30.9), (${q(P.bruno)}::uuid, current_date - 6, 31.5),
  (${q(P.mishi)}::uuid, current_date - 200, 3.9), (${q(P.mishi)}::uuid, current_date - 40, 4.2),
  (${q(P.sheru)}::uuid, current_date - 150, 37.2), (${q(P.sheru)}::uuid, current_date - 30, 36.0)) w(pet_id, date, kg)
where not exists (select 1 from public.weights x where x.pet_id = w.pet_id and x.date = w.date);

-- ---------------------------------------------------------------- Green Paws records (signed as Dr. Ali Raza)
${actAs(U.vetA)}
insert into public.visits (id, pet_id, clinic_id, status, reason, requested_for, confirmed_for, token, token_day, summary, created_by, verification, created_at) values
  (${q(V.brunoOld)}, ${q(P.bruno)}, ${q(C.greenPaws)}, 'done', 'Annual check-up and vaccines', ${at("current_date - 120", "10:30")}, ${at("current_date - 120", "10:30")}, 2, current_date - 120,
   ${summary("Healthy annual check. DHPPi and rabies boosters given. Mild itching on the paws from seasonal allergy.", ["Wipe paws after walks", "Keep chicken out of treats"], null)},
   ${q(U.vetA)}, 'verified', ${at("current_date - 120", "10:30")}),
  (${q(V.brunoRecent)}, ${q(P.bruno)}, ${q(C.greenPaws)}, 'done', 'Ear scratching and head shaking', ${at("current_date - 6", "17:00")}, ${at("current_date - 6", "17:00")}, 4, current_date - 6,
   ${summary("Left ear infection (otitis externa). Ear cleaned at the clinic. Drops twice a day for 7 days and a short course of tablets.", ["Ear drops morning and evening", "Tablet with food at night", "No swimming this week"], "__RECHECK__", [CI.brunoDrops, CI.brunoTabs])},
   ${q(U.vetA)}, 'verified', ${at("current_date - 6", "17:00")}),
  (${q(V.mishiOld)}, ${q(P.mishi)}, ${q(C.greenPaws)}, 'done', 'Vaccination', ${at("current_date - 40", "12:00")}, ${at("current_date - 40", "12:00")}, 1, current_date - 40,
   ${summary("Tricat booster given. Weight 4.2 kg, healthy. Deworming tablet started.", ["One deworming tablet with food"], null, [CI.mishiDeworm])},
   ${q(U.vetA)}, 'verified', ${at("current_date - 40", "12:00")}),
  (${q(V.brunoNext)}, ${q(P.bruno)}, ${q(C.greenPaws)}, 'confirmed', 'Ear recheck', ${at("current_date + 1", "11:00")}, ${at("current_date + 1", "11:00")}, 3, current_date + 1,
   null, ${q(U.owner)}, 'verified', now() - interval '5 days')
on conflict (id) do nothing;
update public.visits set summary = jsonb_set(summary, '{nextVisitOn}', to_jsonb((current_date + 1)::text)) where id = ${q(V.brunoRecent)} and summary->>'nextVisitOn' = '__RECHECK__';
-- Mishi's deworming check in 9 days: shows as a clinic reminder (with Book) on the owner's Today screen (0017).
update public.visits set summary = jsonb_set(summary, '{nextVisitOn}', to_jsonb((current_date + 9)::text)) where id = ${q(V.mishiOld)} and summary->>'nextVisitOn' is null;

insert into public.care_items (id, pet_id, visit_id, type, title, dose, instructions, rule, provenance, active, remind, created_by) values
  (${q(CI.brunoDrops)}, ${q(P.bruno)}, ${q(V.brunoRecent)}, 'medicine', 'Otomax ear drops', '4 drops in the left ear', 'Clean the ear gently first',
   jsonb_build_object('kind', 'scheduled', 'times', jsonb_build_array('08:00', '20:00'), 'startDate', (current_date - 6)::text, 'durationDays', 7), 'clinic_verified', true, true, ${q(U.vetA)}),
  (${q(CI.brunoTabs)}, ${q(P.bruno)}, ${q(V.brunoRecent)}, 'medicine', 'Cephalexin 500 mg', '1 tablet', 'With food',
   jsonb_build_object('kind', 'scheduled', 'times', jsonb_build_array('21:00'), 'startDate', (current_date - 6)::text, 'durationDays', 10), 'clinic_verified', true, true, ${q(U.vetA)}),
  (${q(CI.mishiDeworm)}, ${q(P.mishi)}, ${q(V.mishiOld)}, 'medicine', 'Drontal Cat', '1 tablet', 'Repeat in 3 months',
   jsonb_build_object('kind', 'instruction'), 'clinic_verified', true, false, ${q(U.vetA)})
on conflict (id) do nothing;

insert into public.health_entries (id, pet_id, kind, title, detail, occurred_on, due_on, provenance, visit_id, created_by)
select * from (values
  (${q(id(0x201))}::uuid, ${q(P.bruno)}::uuid, 'visit', 'Annual check-up', 'Healthy. Seasonal skin allergy noted.', current_date - 120, null::date, 'clinic_verified', ${q(V.brunoOld)}::uuid, ${q(U.vetA)}::uuid),
  (${q(id(0x202))}::uuid, ${q(P.bruno)}::uuid, 'vaccine', 'DHPPi', 'Booster', current_date - 120, current_date + 245, 'clinic_verified', ${q(V.brunoOld)}::uuid, ${q(U.vetA)}::uuid),
  (${q(id(0x203))}::uuid, ${q(P.bruno)}::uuid, 'vaccine', 'Rabies', 'Booster', current_date - 120, current_date + 245, 'clinic_verified', ${q(V.brunoOld)}::uuid, ${q(U.vetA)}::uuid),
  (${q(id(0x204))}::uuid, ${q(P.bruno)}::uuid, 'visit', 'Ear infection', 'Left otitis externa. Drops and tablets.', current_date - 6, null::date, 'clinic_verified', ${q(V.brunoRecent)}::uuid, ${q(U.vetA)}::uuid),
  (${q(id(0x205))}::uuid, ${q(P.mishi)}::uuid, 'vaccine', 'Tricat', 'Booster', current_date - 40, current_date + 325, 'clinic_verified', ${q(V.mishiOld)}::uuid, ${q(U.vetA)}::uuid),
  (${q(id(0x206))}::uuid, ${q(P.mishi)}::uuid, 'visit', 'Vaccination visit', 'Healthy, 4.2 kg.', current_date - 40, null::date, 'clinic_verified', ${q(V.mishiOld)}::uuid, ${q(U.vetA)}::uuid)
) h(id, pet_id, kind, title, detail, occurred_on, due_on, provenance, visit_id, created_by)
on conflict (id) do nothing;

-- ---------------------------------------------------------------- City Pets records (signed as Dr. Sana Malik)
${actAs(U.vetB)}
insert into public.visits (id, pet_id, clinic_id, status, reason, requested_for, confirmed_for, token, token_day, summary, created_by, verification, created_at) values
  (${q(V.sheruOld)}, ${q(P.sheru)}, ${q(C.cityPets)}, 'done', 'Stiff back legs after walks', ${at("current_date - 30", "18:00")}, ${at("current_date - 30", "18:00")}, 5, current_date - 30,
   ${summary("Mild hip dysplasia confirmed on X-ray. Joint supplement daily, shorter walks on soft ground, keep weight down.", ["Joint supplement with breakfast", "Two short walks instead of one long walk"], null, [CI.sheruJoint])},
   ${q(U.vetB)}, 'verified', ${at("current_date - 30", "18:00")})
on conflict (id) do nothing;
insert into public.care_items (id, pet_id, visit_id, type, title, dose, instructions, rule, provenance, active, remind, created_by) values
  (${q(CI.sheruJoint)}, ${q(P.sheru)}, ${q(V.sheruOld)}, 'medicine', 'Joint supplement (glucosamine)', '1 chew', 'With breakfast',
   jsonb_build_object('kind', 'scheduled', 'times', jsonb_build_array('09:00'), 'startDate', (current_date - 30)::text), 'clinic_verified', true, true, ${q(U.vetB)})
on conflict (id) do nothing;
insert into public.health_entries (id, pet_id, kind, title, detail, occurred_on, due_on, provenance, visit_id, created_by)
select * from (values
  (${q(id(0x207))}::uuid, ${q(P.sheru)}::uuid, 'visit', 'Hip check', 'Mild hip dysplasia. Joint supplement started.', current_date - 30, null::date, 'clinic_verified', ${q(V.sheruOld)}::uuid, ${q(U.vetB)}::uuid),
  (${q(id(0x208))}::uuid, ${q(P.sheru)}::uuid, 'vaccine', 'Rabies', 'Annual', current_date - 350, current_date + 15, 'clinic_verified', null::uuid, ${q(U.vetB)}::uuid)
) h(id, pet_id, kind, title, detail, occurred_on, due_on, provenance, visit_id, created_by)
on conflict (id) do nothing;

-- ---------------------------------------------------------------- owner activity (as Ayesha)
${actAs(U.owner)}
insert into public.visits (id, pet_id, clinic_id, status, reason, notes_for_doctor, requested_for, created_by) values
  (${q(V.sheruRequest)}, ${q(P.sheru)}, ${q(C.cityPets)}, 'requested', 'Rabies booster due', 'He gets nervous in the waiting room', ${at("current_date + 3", "17:30")}, ${q(U.owner)})
on conflict (id) do nothing;
insert into public.dose_logs (care_item_id, scheduled_for, status, logged_by, logged_by_name, logged_at)
select d.care_item_id, d.scheduled_for, d.status, ${q(U.owner)}, 'Ayesha', d.scheduled_for + interval '10 minutes'
from (
  select ${q(CI.brunoDrops)}::uuid as care_item_id, ${at("current_date - n", "08:00")} as scheduled_for, 'given' as status from generate_series(1, 5) n
  union all select ${q(CI.brunoDrops)}::uuid, ${at("current_date - n", "20:00")}, case when n = 3 then 'skipped' else 'given' end from generate_series(1, 5) n
  union all select ${q(CI.brunoTabs)}::uuid, ${at("current_date - n", "21:00")}, 'given' from generate_series(1, 5) n
  union all select ${q(CI.sheruJoint)}::uuid, ${at("current_date - n", "09:00")}, 'given' from generate_series(1, 7) n
) d
where not exists (select 1 from public.dose_logs x where x.care_item_id = d.care_item_id and x.scheduled_for = d.scheduled_for);

select (select count(*) from auth.users where raw_app_meta_data->>'demo' = 'true') as demo_users,
       (select count(*) from public.pets where id = any(array[${Object.values(P).map(q).join(",")}]::uuid[])) as demo_pets,
       (select count(*) from public.visits where pet_id = any(array[${Object.values(P).map(q).join(",")}]::uuid[])) as demo_visits;`;

const sql = `begin;\n${mode !== "seed" ? removeSql : ""}\n${mode !== "remove" ? seedSql : ""}\ncommit;`;

// ------------------------------------------------------------------ run
const dir = mkdtempSync(join(tmpdir(), "pawfolio-demo-"));
const file = join(dir, "demo.sql");
try {
  writeFileSync(file, sql, { mode: 0o600 });
  console.log(`${mode === "remove" ? "Removing" : mode === "reset" ? "Re-creating" : "Creating"} the Pawfolio demo data on the linked Supabase project...`);
  const win = process.platform === "win32"; // shell mode on Windows: quote the path (it may contain spaces)
  const cli = ["supabase", "db", "query", "--remote", "-f", win ? `"${file}"` : file, ...(args.has("--yes") ? ["--yes"] : [])];
  if (mode !== "seed") {
    // Files uploaded for the demo pets (reports, photos) live in Storage, not in the tables, so they are removed with
    // the Storage API (the CLI uses the linked project's credentials). Nothing to remove is fine.
    for (const pet of Object.values(P)) {
      const path = `ss:///documents/${pet}`;
      spawnSync("npx", ["supabase", "storage", "rm", "-r", win ? `"${path}"` : path, "--experimental", "--remote", ...(args.has("--yes") ? ["--yes"] : [])],
        { cwd: root, stdio: "ignore", shell: win });
    }
  }
  const r = spawnSync("npx", cli, { cwd: root, stdio: ["inherit", "pipe", "inherit"], encoding: "utf8", shell: win });
  const out = r.stdout ?? "";
  if (r.status !== 0) {
    console.error(out.split("\n").filter((l) => /error|message/i.test(l)).join("\n") || "The Supabase CLI failed.");
    process.exit(r.status ?? 1);
  }
  const num = (k) => (new RegExp(`"${k}":\\s*(\\d+)`).exec(out) ?? [])[1];
  if (mode === "remove") console.log("Demo data removed.");
  else {
    console.log(`Done: ${num("demo_users")} demo accounts, ${num("demo_pets")} pets, ${num("demo_visits")} visits.`);
    console.log(`  Vet (Green Paws):  ${DEMO_ACCOUNTS.vetA}`);
    console.log(`  Vet (City Pets):   ${DEMO_ACCOUNTS.vetB}`);
    console.log(`  Pet owner:         ${DEMO_ACCOUNTS.owner}`);
    console.log("  Password:          DEMO_PASSWORD in .env.local");
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
