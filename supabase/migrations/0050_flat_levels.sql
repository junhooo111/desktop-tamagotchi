-- 0050: 10레벨 이후에는 레벨마다 같은 경험치만 모으면 오른다(앱의 pet.ts levelOf 와 같은 식).
--
-- 레벨 10 까지: 레벨 L 은 경험치 10×(L-1)² 부터(레벨 10 = 810). 10레벨 이후: 한 레벨에 190(= 9→10 레벨 때 필요한 양)씩.
--   예) 경험치 1,000 → 레벨 11(예전과 같음), 2,000 → 레벨 16(예전 15), 8,410 → 레벨 50(예전 29), 24,010 → 레벨 132(예전 50).
-- 이미 가진 동물의 레벨은 경험치에서 다시 계산되어 한꺼번에 오를 수 있다(경험치는 그대로).
-- 레벨 보상 뽑기권은 마리마다 "받은 가장 높은 레벨" 다음부터 주고, 하루 받는 양에 상한이 있다(grant_tickets 의 level 종류).
-- pets.level 은 경험치에서 계산되는 열이라 지우고 새 식으로 다시 만든다(저장 열이라 모든 행이 다시 계산된다).

create function public.level_of(p_xp int) returns int
language sql immutable set search_path = '' as $$
  select case
    when coalesce(p_xp, 0) < 810 then 1 + floor(sqrt(greatest(coalesce(p_xp, 0), 0) / 10.0))::int
    else 10 + (p_xp - 810) / 190
  end
$$;
revoke all on function public.level_of(int) from public, anon, authenticated;
grant execute on function public.level_of(int) to authenticated;

alter table public.pets drop column level;
alter table public.pets add column level int generated always as (public.level_of(xp)) stored;

create or replace function public._sitting_view(s public.pet_sittings, p_viewer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_role  text := case when s.owner_id = p_viewer then 'owner' else 'sitter' end;
  v_state jsonb;
  v_xp    int;
  r       jsonb;
begin
  r := jsonb_build_object(
    'id', s.id, 'status', s.status, 'role', v_role, 'initiator', s.initiator,
    'requested_at', s.requested_at, 'started_at', s.started_at, 'ended_at', s.ended_at,
    'care_count', s.care_count, 'reward_paid', s.reward_paid, 'end_reason', s.end_reason
  );
  if s.state is not null then
    -- 맡기는 중이면 지금 시각까지 줄여서, 끝났으면 끝난 시각의 값 그대로
    v_state := case when s.status = 'active' then public._sitting_decay(s.state, s.as_of) else s.state end;
    v_xp := (v_state ->> 'xp')::int + (v_state ->> 'xp_gained')::int;
    r := r || jsonb_build_object('hunger', v_state -> 'hunger', 'happiness', v_state -> 'happiness', 'clean', v_state -> 'clean',
                                 'level', public.level_of(v_xp::int));
  end if;
  if v_role = 'owner' then
    r := r || jsonb_build_object('sitter_login', (select github_login from public.profiles where user_id = s.sitter_id),
                                 'owner_applied', s.owner_applied);
    if v_state is not null then
      r := r || jsonb_build_object('species_id', v_state -> 'species_id', 'xp', v_xp, 'xp_gained', v_state -> 'xp_gained');
    end if;
  else
    r := r || jsonb_build_object('owner_login', (select github_login from public.profiles where user_id = s.owner_id));
  end if;
  return r;
end $$;
