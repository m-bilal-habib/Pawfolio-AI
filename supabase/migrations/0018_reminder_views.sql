-- 0018: keep the clinic reminders added in 0017 (care_items of type vaccine_due / follow_up) out of the care lists
-- of the share page and the calendar feed. Those already show vaccine due dates and follow-up visits from
-- health_entries and visits, so listing the reminders too would show each one twice. Bodies are otherwise unchanged.

CREATE OR REPLACE FUNCTION public.shared_pet_view(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l share_links;
begin
  select * into l from share_links where token = p_token and kind in ('share', 'handoff') and expires_at > now();
  if l.id is null then return null; end if;
  return jsonb_build_object(
    'kind', l.kind,
    'claimable', l.claimable,
    'expiresAt', l.expires_at,
    'pet', (select to_jsonb(p) - 'created_by' - 'clinic_id' from pets p where p.id = l.pet_id),
    'visit', (select to_jsonb(v) - 'created_by' from visits v where v.id = l.visit_id),
    'entries', (select coalesce(jsonb_agg(to_jsonb(e) - 'created_by' order by e.occurred_on desc), '[]'::jsonb)
                from health_entries e where e.pet_id = l.pet_id),
    'care', (select coalesce(jsonb_agg(to_jsonb(c) - 'created_by'), '[]'::jsonb)
             from care_items c where c.pet_id = l.pet_id and c.active and c.type not in ('vaccine_due', 'follow_up')),
    'weights', (select coalesce(jsonb_agg(to_jsonb(w) - 'id' order by w.date), '[]'::jsonb)
                from weights w where w.pet_id = l.pet_id)
  );
end $function$;

CREATE OR REPLACE FUNCTION public.calendar_feed(p_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare l share_links;
begin
  select * into l from share_links where token = p_token and kind = 'calendar' and expires_at > now();
  if l.id is null then return null; end if;
  return jsonb_build_object(
    'petName', (select name from pets where id = l.pet_id),
    'care', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'title', c.title, 'dose', c.dose,
                       'rule', c.rule, 'active', c.active, 'remind', c.remind, 'stoppedOn', c.stopped_on)), '[]'::jsonb)
             from care_items c where c.pet_id = l.pet_id and c.active and c.remind and c.type not in ('vaccine_due', 'follow_up')),
    'visits', (select coalesce(jsonb_agg(jsonb_build_object('id', v.id, 'reason', v.reason,
                       'confirmedFor', v.confirmed_for, 'nextVisitOn', v.summary ->> 'nextVisitOn')), '[]'::jsonb)
               from visits v where v.pet_id = l.pet_id and v.status <> 'cancelled'),
    'vaccines', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'title', e.title, 'dueOn', e.due_on)), '[]'::jsonb)
                 from health_entries e where e.pet_id = l.pet_id and e.kind = 'vaccine' and e.due_on is not null)
  );
end $function$;
