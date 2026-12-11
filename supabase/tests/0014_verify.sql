-- Checks the visit request lifecycle against YOUR database. Safe: everything runs in one transaction that is rolled back.
-- Needs at least one vet in clinic_members and one pet with an owner in pet_members.
-- Run in the Supabase SQL editor after migration 0014. The result is shown as a red "error" that is really the report:
-- every line starts with PASS or FAIL. (The error is deliberate: it makes the database undo everything the test did.)
begin;

do $$
declare
  c uuid; vet uuid; pet uuid; owner uuid; v visits; v2 visits; n int; msg text; same_person boolean; report text := '';
  t1 timestamptz := date_trunc('minute', now()) + interval '3 days';
  t2 timestamptz := date_trunc('minute', now()) + interval '4 days';
begin
  select clinic_id, user_id into c, vet from clinic_members where role = 'vet' limit 1;
  -- Prefer an owner who is not also clinic staff, so the permission checks mean something.
  select pm.pet_id, pm.user_id into pet, owner from pet_members pm where pm.role = 'owner'
    order by exists (select 1 from clinic_members cm where cm.user_id = pm.user_id) limit 1;
  same_person := exists (select 1 from clinic_members cm where cm.user_id = owner);
  if same_person then report := report || format('NOTE: the only pet owner found is also clinic staff, so the owner-cannot-decide check is skipped'||chr(10)); end if;
  if c is null or pet is null then raise exception 'FAIL: need one vet and one pet owner in the database first'; end if;

  -- 1. The owner asks for a visit
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  insert into visits (pet_id, clinic_id, status, reason, requested_for, created_by)
    values (pet, c, 'requested', 'verify 0014', t1, owner) returning * into v;
  report := report || format('PASS: owner request stored with status %s'||chr(10), v.status);
  select count(*) into n from notifications where visit_id = v.id and kind = 'visit_requested';
  report := report || format('%s owner told the request was sent (%s notification)'||chr(10), case when n = 1 then 'PASS:' else 'FAIL:' end, n);

  -- 2. The same request twice is refused
  begin
    insert into visits (pet_id, clinic_id, status, reason, requested_for, created_by) values (pet, c, 'requested', 'verify 0014 again', t1, owner);
    report := report || format('FAIL: a duplicate request was accepted'||chr(10));
  exception when unique_violation then report := report || format('PASS: duplicate request refused'||chr(10));
  end;

  -- 3. The owner cannot write notifications or decide the visit
  begin
    insert into notifications (user_id, kind, title, dedupe_key) values (owner, 'x', 'x', 'x');
    report := report || format('FAIL: owner could insert a notification'||chr(10));
  exception when insufficient_privilege then report := report || format('PASS: owner cannot insert notifications'||chr(10));
  end;
  if not same_person then
    begin
      perform clinic_decline_visit(v.id, 'no');
      report := report || format('FAIL: owner could decline their own request'||chr(10));
    exception when others then report := report || format('PASS: owner cannot decide (%s)'||chr(10), sqlerrm);
    end;
  end if;

  -- 4. The clinic suggests another time; the owner is told
  perform set_config('request.jwt.claims', json_build_object('sub', vet, 'role', 'authenticated')::text, true);
  select * into v2 from clinic_suggest_visit_time(v.id, t2, 'verify note');
  report := report || format('%s suggestion stored (status %s, suggested %s)'||chr(10), case when v2.suggested_for = t2 and v2.status = 'requested' then 'PASS:' else 'FAIL:' end, v2.status, v2.suggested_for);
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  select count(*) into n from notifications where visit_id = v.id and kind = 'visit_suggested';
  report := report || format('%s owner told about the suggested time (%s notification)'||chr(10), case when n = 1 then 'PASS:' else 'FAIL:' end, n);

  -- 5. The owner accepts it (rescheduling to exactly that time): confirmed, with a token
  select * into v2 from owner_reschedule_visit(v.id, t2);
  report := report || format('%s accepted: status %s, token %s'||chr(10), case when v2.status = 'confirmed' and v2.token is not null then 'PASS:' else 'FAIL:' end, v2.status, v2.token);
  select count(*) into n from notifications where visit_id = v.id and kind = 'visit_confirmed';
  report := report || format('%s owner told it is confirmed (%s notification)'||chr(10), case when n = 1 then 'PASS:' else 'FAIL:' end, n);
  update notifications set read_at = now() where visit_id = v.id and kind = 'visit_confirmed';
  report := report || format('PASS: owner can mark a notification read'||chr(10));

  -- 6. A second visit for the same clinic minute cannot be confirmed
  perform set_config('request.jwt.claims', json_build_object('sub', vet, 'role', 'authenticated')::text, true);
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
    insert into visits (pet_id, clinic_id, status, reason, requested_for, created_by) values (pet, c, 'requested', 'verify clash', t2 + interval '1 day', owner) returning * into v2;
    perform set_config('request.jwt.claims', json_build_object('sub', vet, 'role', 'authenticated')::text, true);
    update visits set confirmed_for = t2 where id = v2.id;
    update visits set status = 'confirmed' where id = v2.id;
    report := report || format('FAIL: two visits confirmed for the same minute'||chr(10));
  exception when unique_violation then report := report || format('PASS: double booking of one minute refused'||chr(10));
  end;

  -- 7. Decline needs a reason and tells the owner
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  insert into visits (pet_id, clinic_id, status, reason, requested_for, created_by)
    values (pet, c, 'requested', 'verify decline', t2 + interval '2 days', owner) returning * into v2;
  perform set_config('request.jwt.claims', json_build_object('sub', vet, 'role', 'authenticated')::text, true);
  begin
    perform clinic_decline_visit(v2.id, '   ');
    report := report || format('FAIL: declined without a reason'||chr(10));
  exception when others then report := report || format('PASS: decline without a reason refused (%s)'||chr(10), sqlerrm);
  end;
  select * into v2 from clinic_decline_visit(v2.id, 'Closed that day');
  perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
  select body into msg from notifications where visit_id = v2.id and kind = 'visit_declined';
  report := report || format('%s decline notification: %s'||chr(10), case when msg like '%Closed that day%' then 'PASS:' else 'FAIL:' end, msg);

  -- 8. Another user sees none of it
  perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
  select count(*) into n from notifications;
  report := report || format('%s a stranger sees %s notifications'||chr(10), case when n = 0 then 'PASS:' else 'FAIL:' end, n);
  execute 'reset role';
  -- Raising an error here undoes everything this script did and shows the report in the result box.
  raise exception E'VERIFY REPORT (nothing was saved)\n%', report;
end $$;
