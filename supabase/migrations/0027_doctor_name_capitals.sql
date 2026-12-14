-- Doctor names typed in all lower case get capitals again: "salim khan" -> "Dr. Salim Khan" (0026 kept them as typed).
-- Same rule as the apps (report-kit doctorName): a name with any capital letter is kept as written ("Dr. McKay").
create or replace function public.doctor_display_name(p_name text) returns text
language plpgsql immutable as $$
declare v text := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
begin
  if doctor_name_key(v) is null or char_length(v) < 2 or char_length(v) > 60 then
    raise exception 'Enter the doctor''s name (2 to 60 characters).' using errcode = '22023';
  end if;
  v := btrim(regexp_replace(v, '^(dr\.?|doctor)\s*', '', 'i'));
  if v = lower(v) then
    v := initcap(v);
  end if;
  return left('Dr. ' || v, 60);
end $$;
