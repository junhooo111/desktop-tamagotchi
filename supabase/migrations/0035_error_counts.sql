-- 0035: 익명 오류 수집. 앱이 "어떤 종류의 오류가 몇 번 났는지"만 보낸다(사용자가 설정에서 켠 경우에만).
-- 저장하는 것: 날짜 · 앱 버전 · 운영체제 종류 · 오류 종류(고정 형식의 짧은 이름) · 횟수.
-- 저장하지 않는 것: 사용자 id · 이메일 · GitHub 이름 · IP · 오류 메시지 · 경로 · 화면 내용. 누가 보냈는지 알 수 없다.
-- 로그인하지 않은 사용자도 보낼 수 있어서 anon 에게도 실행을 허용한다(대신 한 번에 받는 양을 좁게 제한한다).

create table public.error_counts (
  day      date not null,
  version  text not null,
  platform text not null,
  kind     text not null,
  count    int  not null check (count > 0),
  primary key (day, version, platform, kind)
);
alter table public.error_counts enable row level security;
revoke all on public.error_counts from public, anon, authenticated;

-- p_items: [{"kind": "crash_main", "count": 2}, ...] (최대 20개, 개수 1~500). 받아들인 개수를 돌려준다.
create function public.report_errors(p_version text, p_platform text, p_items jsonb) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_day      date := (now() at time zone 'utc')::date;
  v_version  text := case when p_version ~ '^[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}$' then p_version else 'unknown' end;
  v_platform text := case when p_platform in ('win32', 'darwin', 'linux') then p_platform else 'other' end;
  v_item     jsonb;
  v_kind     text;
  v_count    int;
  v_accepted int := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then return 0; end if;
  for v_item in select * from jsonb_array_elements(p_items) limit 20 loop
    if jsonb_typeof(v_item) is distinct from 'object' or jsonb_typeof(v_item -> 'kind') is distinct from 'string' or jsonb_typeof(v_item -> 'count') is distinct from 'number' then continue; end if;
    v_kind := v_item ->> 'kind';
    if v_kind !~ '^[a-z0-9_:.-]{1,48}$' then continue; end if;
    v_count := least(500, greatest(1, floor((v_item ->> 'count')::numeric)::int));
    insert into public.error_counts (day, version, platform, kind, count) values (v_day, v_version, v_platform, v_kind, v_count)
      on conflict (day, version, platform, kind) do update set count = public.error_counts.count + excluded.count;
    v_accepted := v_accepted + 1;
  end loop;
  return v_accepted;
end $$;

revoke all on function public.report_errors(text, text, jsonb) from public, anon, authenticated;
grant execute on function public.report_errors(text, text, jsonb) to anon, authenticated;
