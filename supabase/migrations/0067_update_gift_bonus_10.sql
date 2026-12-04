-- 0067: 업데이트 선물 상한을 10장으로(v0.39.0 바다 팩 대형 업데이트 기념: 이 버전만 10장).
-- 앱은 평소 2장만 보내고, 보너스 버전(BONUS_UPDATE_VERSION = 0.39.0)에서만 10장을 보낸다. 열쇠(버전)마다 한 번은 그대로다.
do $$
declare
  d text := pg_get_functiondef('public.grant_tickets(text,integer,text)'::regprocedure);
  n text;
begin
  n := replace(d, '(''update'', null, 5)', '(''update'', null, 10)');
  if n = d then raise exception 'grant_tickets: update row not found'; end if;
  execute n;
end $$;
