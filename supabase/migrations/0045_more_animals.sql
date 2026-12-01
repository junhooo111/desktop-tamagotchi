-- 0045: 동물 8종 추가 — 고급 4종(다람쥐·고슴도치·사슴·젖소), 희귀 2종(늑대·말), 특별 2종(코알라·캥거루)
--
-- 종 수가 일반 7 · 고급 7 · 희귀 8 · 특별 8 · 전설 4 · 히든 5 = 39종이 된다. 등급 합계(50·24·15·7·3·1 %)는 그대로이고 같은 등급 안에서 종이 똑같이 나눈다.
-- 가중치를 정수로 맞추려면 종 수의 최소공배수(7·8·4·5 → 280)가 필요해서 모든 가중치를 새 값으로 다시 쓴다:
--   일반 7 × 2000 · 고급 7 × 960 · 희귀 8 × 525 · 특별 8 × 245 · 전설 4 × 210 · 히든 5 × 56 = 28000 (앱의 GRADE_PERCENT 와 같은 비율).
-- 프로필 카드에 보여 줄 동물로도 고를 수 있게 set_card_extras 의 허용 목록에 8종을 넣는다(나머지는 0042 와 같다).
-- 이미 가진 동물·개체는 그대로다. 새 동물은 뽑기와 경매장에서만 나온다.

insert into public.species (id, name, rarity, gacha_weight) values
  ('squirrel', '다람쥐',   'uncommon', 960),
  ('hedgehog', '고슴도치', 'uncommon', 960),
  ('deer',     '사슴',     'uncommon', 960),
  ('cow',      '젖소',     'uncommon', 960),
  ('wolf',     '늑대',     'rare',     525),
  ('horse',    '말',       'rare',     525),
  ('koala',    '코알라',   'special',  245),
  ('kangaroo', '캥거루',   'special',  245);

update public.species set gacha_weight = case rarity
    when 'common' then 2000 when 'uncommon' then 960 when 'rare' then 525
    when 'special' then 245 when 'legend' then 210 else 56 end;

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

  v_variant := case when v ->> 'variant' in ('default', 'pastel', 'deep', 'mono') then v ->> 'variant' else 'default' end;
  v_acc := case when v ->> 'accessory' in ('none', 'ribbon', 'glasses', 'crown', 'wings', 'sprout', 'flower', 'partyhat', 'halo', 'cap', 'witch',
                                           'chef', 'santa', 'headband', 'antenna', 'bunnyears', 'eyepatch', 'monocle', 'star',
                                           'beret', 'beanie', 'bandana', 'cowboy', 'headphones', 'pirate', 'knight', 'devil', 'unicornhorn', 'flamecrown')
                    then v ->> 'accessory' else 'none' end;
  v_neck := case when v ->> 'neck' in ('none', 'bell', 'scarf', 'bowtie', 'pearl', 'starpendant', 'goldchain') then v ->> 'neck' else 'none' end;
  v_effect := case when v ->> 'effect' in ('none', 'sparkles', 'hearts', 'notes', 'snow', 'flameaura') then v ->> 'effect' else 'none' end;
  v_prop := case when v ->> 'prop' in ('none', 'ball', 'bone', 'fish', 'balloon', 'pot', 'butterfly', 'lantern', 'dragonegg', 'yarn', 'kite', 'snowman', 'cloud') then v ->> 'prop' else 'none' end;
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
