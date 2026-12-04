-- 0060: 업데이트 선물 상한을 5장으로(꾸미기 사라짐 제보 감사 선물: 이 버전만 기본 2장 + 3장).
-- 앱은 평소 2장만 보내고(UPDATE_GIFT_TICKETS), 보너스 버전(BONUS_UPDATE_VERSION)에서만 5장을 보낸다. 열쇠(버전)마다 한 번은 그대로다.
do $$
declare
  d text := pg_get_functiondef('public.grant_tickets(text,integer,text)'::regprocedure);
  n text;
begin
  n := replace(d, '(''update'', null, 2)', '(''update'', null, 5)');
  if n = d then raise exception 'grant_tickets: update row not found'; end if;
  execute n;
end $$;
