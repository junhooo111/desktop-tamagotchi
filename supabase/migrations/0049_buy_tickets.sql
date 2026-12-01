-- 0049: 게임머니로 뽑기권을 산다
--
-- 뽑기권 1장 = 100 게임머니. 하루에 살 수 있는 수에는 제한을 두지 않는다(사용자 결정). 한 번에는 1~1,000장까지 산다.
-- 양쪽 재화를 한 트랜잭션에서 바꾸고 원장(ledger)에 'ticket_buy' 로 게임머니 -N×100, 뽑기권 +N 을 함께 적는다(원장과 잔액이 늘 같다).
-- 게임머니가 모자라면 아무것도 바꾸지 않는다.

alter table public.ledger drop constraint ledger_reason_check;
alter table public.ledger add constraint ledger_reason_check
  check (reason in ('welcome', 'learn', 'gacha', 'gacha_cosmetic', 'trade_buy', 'trade_sell', 'evolve', 'daily', 'import',
                    'uptime', 'care', 'level', 'gift', 'update', 'care_coin', 'achievement', 'github', 'friend_reward', 'friend_gift', 'mission',
                    'sitting_reward', 'ticket_buy'));

create function public.buy_tickets(p_count int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_uid     uuid := auth.uid();
  v_price   constant int := 100;
  v_cost    int;
  v_coins   int;
  v_tickets int;
begin
  if v_uid is null then raise exception 'not_authenticated'; end if;
  if p_count is null or p_count < 1 or p_count > 1000 then raise exception 'invalid_count'; end if;
  v_cost := p_count * v_price;

  select coins into v_coins from public.profiles where user_id = v_uid for update;
  if not found then raise exception 'no_profile'; end if;
  if v_coins < v_cost then raise exception 'insufficient_coins'; end if;

  update public.profiles set coins = coins - v_cost, tickets = tickets + p_count
   where user_id = v_uid returning coins, tickets into v_coins, v_tickets;
  insert into public.ledger (user_id, delta, reason, currency) values
    (v_uid, -v_cost, 'ticket_buy', 'coin'),
    (v_uid, p_count, 'ticket_buy', 'ticket');

  return jsonb_build_object('count', p_count, 'cost', v_cost, 'price', v_price, 'coins', v_coins, 'tickets', v_tickets);
end $$;

revoke all on function public.buy_tickets(int) from public, anon, authenticated;
grant execute on function public.buy_tickets(int) to authenticated;
