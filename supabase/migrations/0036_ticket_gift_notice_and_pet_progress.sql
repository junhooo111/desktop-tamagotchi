-- 0036: (1) 받은 뽑기권 선물 알림용 목록, (2) 앱이 키운 동물의 경험치를 서버에 맞추는 함수.
-- 둘 다 새 함수만 더한다(기존 함수·표는 바꾸지 않는다).

-- ---------------------------------------------------------------
-- 받은 뽑기권 선물(펫 알림용): 친구가 나에게 보낸 선물의 보낸 사람과 시각.
-- 선물 기록(friend_events 의 'gift')의 열쇠가 "날짜:보낸사람id" 라서, 나 말고 상대가 보낸 것만 골라 낸다.
-- ---------------------------------------------------------------
create function public.ticket_gifts_received(p_since timestamptz default now() - interval '30 days') returns table (
  from_login text, created_at timestamptz
)
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return query
    select p.github_login, e.created_at
      from public.friend_events e
      join public.friendships f on f.id = e.friendship_id
      join public.profiles p on p.user_id = split_part(e.key, ':', 2)::uuid
     where e.kind = 'gift'
       and auth.uid() in (f.user_lo, f.user_hi)
       and split_part(e.key, ':', 2)::uuid <> auth.uid()
       and e.created_at > coalesce(p_since, now() - interval '30 days')
     order by e.created_at
     limit 50;
end $$;

-- ---------------------------------------------------------------
-- 동물 경험치 맞추기: { "종 id": 경험치 } 를 받아서, 내가 가진 그 종의 경험치가 더 낮으면 올린다.
-- 경험치는 올라가기만 한다(내려가지 않는다 = 최고 기록). 가진 종·40종·200만까지만 받는다.
-- 레벨(level)은 경험치에서 계산되는 열이라 함께 갱신된다. 올린 개수를 돌려준다.
-- ---------------------------------------------------------------
create function public.report_pet_progress(p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_uid  uuid := auth.uid();
  v_key  text;
  v_val  jsonb;
  v_xp   int;
  v_rows int;
  v_done int := 0;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if jsonb_typeof(p_items) is distinct from 'object' then return 0; end if;
  for v_key, v_val in select key, value from jsonb_each(p_items) limit 40 loop
    if jsonb_typeof(v_val) is distinct from 'number' then continue; end if;
    v_xp := least(greatest(floor((v_val #>> '{}')::numeric), 0), 2000000)::int;
    update public.pets set xp = v_xp where owner_id = v_uid and species_id = v_key and xp < v_xp;
    get diagnostics v_rows = row_count;
    if v_rows > 0 then v_done := v_done + 1; end if;
  end loop;
  return v_done;
end $$;

revoke all on function public.ticket_gifts_received(timestamptz) from public, anon, authenticated;
revoke all on function public.report_pet_progress(jsonb)         from public, anon, authenticated;
grant execute on function public.ticket_gifts_received(timestamptz) to authenticated;
grant execute on function public.report_pet_progress(jsonb)         to authenticated;
