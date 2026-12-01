-- 0047: 꾸미기 27종 추가 — 머리 장식 9 · 목 장식 5 · 효과 4 · 소품 5 · 색 4
--
-- 등급별 개수: 일반 3 · 고급 7 · 희귀 7 · 특별 5 · 전설 5. 모두 꾸미기 뽑기 전용이고 거래·선물할 수 있다(업적으로 열 수 없다).
-- 꾸미기 뽑기는 "안 가진 것만" 나오므로 가중치 표는 따로 없다(등급을 먼저 정하고 그 등급의 안 가진 것 중 하나를 고른다).
-- 프로필 카드에 입은 모습이 나오게 set_card_extras 의 허용 목록에도 넣는다(나머지는 0045 와 같다).

insert into public.cosmetic_items (kind, item_id, rarity, gacha, tradable) values
  ('accessory', 'strawhat', 'common', true, true),
  ('accessory', 'nightcap', 'common', true, true),
  ('accessory', 'sailor', 'uncommon', true, true),
  ('accessory', 'graduation', 'uncommon', true, true),
  ('accessory', 'tophat', 'rare', true, true),
  ('accessory', 'viking', 'rare', true, true),
  ('accessory', 'tiara', 'special', true, true),
  ('accessory', 'laurel', 'special', true, true),
  ('accessory', 'sunburst', 'legend', true, true),
  ('neck', 'daisychain', 'common', true, true),
  ('neck', 'necktie', 'uncommon', true, true),
  ('neck', 'medal', 'rare', true, true),
  ('neck', 'rainbowscarf', 'special', true, true),
  ('neck', 'diamond', 'legend', true, true),
  ('effect', 'bubbles', 'uncommon', true, true),
  ('effect', 'petals', 'rare', true, true),
  ('effect', 'electric', 'special', true, true),
  ('effect', 'starlight', 'legend', true, true),
  ('prop', 'lollipop', 'uncommon', true, true),
  ('prop', 'umbrella', 'rare', true, true),
  ('prop', 'mushroom', 'rare', true, true),
  ('prop', 'trophy', 'special', true, true),
  ('prop', 'crystalball', 'legend', true, true),
  ('variant', 'sepia', 'uncommon', true, true),
  ('variant', 'sakura', 'rare', true, true),
  ('variant', 'ocean', 'special', true, true),
  ('variant', 'gold', 'legend', true, true);

create or replace function public.set_card_extras(p_extras jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v         jsonb := coalesce(p_extras, '{}'::jsonb);
  v_today   date := (now() at time zone 'Asia/Seoul')::date;
  v_variant text;
  v_acc     text;
  v_neck    text;
  v_effect  text;
  v_prop    text;
  v_name    text;
  v_stage   text;
  v_species text;
  v_day     date;
  v_out     jsonb;
  num       text;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if jsonb_typeof(v) <> 'object' then raise exception 'invalid_extras'; end if;

  v_variant := case when v ->> 'variant' in ('default', 'pastel', 'deep', 'mono', 'sepia', 'sakura', 'ocean', 'gold') then v ->> 'variant' else 'default' end;
  v_acc := case when v ->> 'accessory' in ('none', 'ribbon', 'glasses', 'crown', 'wings', 'sprout', 'flower', 'partyhat', 'halo', 'cap', 'witch',
                                           'chef', 'santa', 'headband', 'antenna', 'bunnyears', 'eyepatch', 'monocle', 'star',
                                           'beret', 'beanie', 'bandana', 'cowboy', 'headphones', 'pirate', 'knight', 'devil', 'unicornhorn', 'flamecrown',
                                           'strawhat', 'nightcap', 'sailor', 'graduation', 'tophat', 'viking', 'tiara', 'laurel', 'sunburst')
                    then v ->> 'accessory' else 'none' end;
  v_neck := case when v ->> 'neck' in ('none', 'bell', 'scarf', 'bowtie', 'pearl', 'starpendant', 'goldchain', 'daisychain', 'necktie', 'medal', 'rainbowscarf', 'diamond') then v ->> 'neck' else 'none' end;
  v_effect := case when v ->> 'effect' in ('none', 'sparkles', 'hearts', 'notes', 'snow', 'flameaura', 'bubbles', 'petals', 'electric', 'starlight') then v ->> 'effect' else 'none' end;
  v_prop := case when v ->> 'prop' in ('none', 'ball', 'bone', 'fish', 'balloon', 'pot', 'butterfly', 'lantern', 'dragonegg', 'yarn', 'kite', 'snowman', 'cloud', 'lollipop', 'umbrella', 'mushroom', 'trophy', 'crystalball') then v ->> 'prop' else 'none' end;
  v_name := left(btrim(regexp_replace(coalesce(v ->> 'name', ''), '[[:cntrl:]<>&"]', '', 'g')), 12);
  v_stage := case when v ->> 'stage' in ('baby', 'adult', 'legend') then v ->> 'stage' else null end;
  v_species := case when v ->> 'species' in ('rabbit', 'cat', 'dog', 'turtle', 'chick', 'duck', 'fox', 'hamster', 'penguin', 'panda', 'bear',
                                              'pig', 'sheep', 'owl', 'dragon', 'azure', 'whitetiger', 'tortoise', 'phoenix', 'qilin',
                                              'otter', 'alpaca', 'parrot', 'raccoon',
                                              'redpanda', 'arcticfox', 'peacock', 'lion',
                                              'unicorn', 'kumiho', 'griffin',
                                              'squirrel', 'hedgehog', 'deer', 'cow', 'wolf', 'horse', 'koala', 'kangaroo')
                    then v ->> 'species' else null end;

  -- 보낸 날(UTC). 어제~내일 안이 아니면 오늘로 본다(연속일이 얼마나 최신인지 카드가 판단하는 데 쓴다).
  begin
    v_day := (v ->> 'day')::date;
  exception when others then
    v_day := v_today;
  end;
  if v_day is null or v_day < v_today - 1 or v_day > v_today + 1 then v_day := v_today; end if;

  v_out := jsonb_build_object(
    'variant', v_variant,
    'accessory', v_acc,
    'neck', v_neck,
    'effect', v_effect,
    'prop', v_prop,
    'day', v_day::text,
    'streak', 0, 'fixes', 0, 'quiz', 0, 'rules', 0, 'tips', 0, 'badges', 0
  );
  if v_name <> '' then v_out := v_out || jsonb_build_object('name', v_name); end if;
  if v_stage is not null then v_out := v_out || jsonb_build_object('stage', v_stage); end if;
  if v_species is not null then v_out := v_out || jsonb_build_object('species', v_species); end if;

  -- 숫자: 숫자가 아니면 0, 범위를 넘으면 한계값
  for num in select unnest(array['streak', 'fixes', 'quiz', 'rules', 'tips', 'badges']) loop
    if jsonb_typeof(v -> num) = 'number' then
      v_out := jsonb_set(v_out, array[num], to_jsonb(least(case num when 'rules' then 50 when 'tips' then 200 when 'badges' then 50 else 100000 end,
                                                             greatest(0, floor((v ->> num)::numeric)::int))));
    end if;
  end loop;

  update public.profiles set card_extras = v_out where user_id = v_uid;
  if not found then raise exception 'no_profile'; end if;
end $$;

revoke all on function public.set_card_extras(jsonb) from public, anon, authenticated;
grant execute on function public.set_card_extras(jsonb) to authenticated;
