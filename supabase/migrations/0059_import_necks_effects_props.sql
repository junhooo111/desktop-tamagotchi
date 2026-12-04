-- 0059: 로그인 때 목장식·효과·소품이 사라지던 문제 수정
--
-- 원인: import_local_collection(0041)이 머리 꾸미기(accessory)와 색(variant)만 서버로 가져왔다. 그런데 앱은 "이미 가져온 계정"이면
-- 서버가 모르는 거래 가능 꾸미기를 로컬에서 지운다(mirrorCollection). 그래서 로그인 전에 뽑아 둔 목장식·효과·소품이 서버에 없다는 이유로 지워졌다.
--
-- 1) 가져오기에 neck·effect·prop 를 더한다(함수 본문은 0041 그대로, 꾸미기 가져오기 끝에 한 덩어리만 붙인다).
-- 2) 이미 가져와서 잃어버린 계정 복구: 계정 저장분(account_saves)에 아직 그 꾸미기가 남아 있고, 서버에 그 종류를 하나도 안 가진 사용자만
--    되살린다(팔거나 준 것을 되살리는 일을 피하려고 "그 종류가 0개인 경우"로 좁힌다). 저장분이 이미 줄어든 계정은 되살릴 것이 없다.

do $$
declare
  d text := pg_get_functiondef('public.import_local_collection()'::regprocedure);
  n text;
  marker text := '  insert into public.account_imports (user_id, pets, tickets, cosmetics) values (v_uid, v_pets, v_tickets, v_cos);';
  extra text := $x$
  -- 목장식·효과·소품: 카탈로그에 있는 뽑기 꾸미기만(0059)
  for v_item in select jsonb_array_elements_text(case when jsonb_typeof(v_col -> 'necks') = 'array' then v_col -> 'necks' else '[]'::jsonb end) limit 50 loop
    insert into public.cosmetics (user_id, kind, item_id)
    select v_uid, i.kind, i.item_id from public.cosmetic_items i where i.kind = 'neck' and i.item_id = v_item and i.gacha
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_cos := v_cos + v_rows;
  end loop;
  for v_item in select jsonb_array_elements_text(case when jsonb_typeof(v_col -> 'effects') = 'array' then v_col -> 'effects' else '[]'::jsonb end) limit 50 loop
    insert into public.cosmetics (user_id, kind, item_id)
    select v_uid, i.kind, i.item_id from public.cosmetic_items i where i.kind = 'effect' and i.item_id = v_item and i.gacha
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_cos := v_cos + v_rows;
  end loop;
  for v_item in select jsonb_array_elements_text(case when jsonb_typeof(v_col -> 'props') = 'array' then v_col -> 'props' else '[]'::jsonb end) limit 50 loop
    insert into public.cosmetics (user_id, kind, item_id)
    select v_uid, i.kind, i.item_id from public.cosmetic_items i where i.kind = 'prop' and i.item_id = v_item and i.gacha
    on conflict do nothing;
    get diagnostics v_rows = row_count;
    v_cos := v_cos + v_rows;
  end loop;
$x$;
begin
  n := replace(d, marker, extra || marker);
  if n = d then raise exception 'import_local_collection: marker not found'; end if;
  -- 선언부(pg_get_functiondef 가 다시 쓴 모양)의 BEGIN 앞에 변수 두 개를 더한다
  execute n;
end $$;

-- 이미 가져온 계정 복구
insert into public.cosmetics (user_id, kind, item_id)
select distinct s.user_id, i.kind, i.item_id
  from public.account_imports a
  join public.account_saves s on s.user_id = a.user_id
  cross join (values ('neck', 'necks'), ('effect', 'effects'), ('prop', 'props')) as t(k, f)
  cross join lateral jsonb_array_elements_text(
        case when jsonb_typeof(s.data -> 'files' -> 'collection.json' -> t.f) = 'array' then s.data -> 'files' -> 'collection.json' -> t.f else '[]'::jsonb end) as e(item)
  join public.cosmetic_items i on i.kind = t.k and i.item_id = e.item and i.gacha
 where not exists (select 1 from public.cosmetics c where c.user_id = s.user_id and c.kind = t.k)
on conflict do nothing;
