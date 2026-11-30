/**
 * 서버에서 일어난 일을 펫이 말해 주는 알림 모음(5분마다 main 이 부른다): 펫 판매·꾸미기 판매·받은 꾸미기 선물·친구 소식.
 * main.ts 의 전역 상태에 기대지 않도록 필요한 것은 모두 deps 로 받는다(그래서 따로 시험할 수 있다).
 */
import { cosmeticName } from '../shared/cosmetic-names.js';
import type { CosmeticKind } from '../shared/cosmetics.js';
import { nameEn } from '../shared/en-text.js';
import type { GameEvent, ServerGame } from './server-game.js';
import type { SeenStore } from './seen-store.js';

export interface NotifierDeps {
  game: () => ServerGame | null | undefined;
  userId: () => string | undefined;
  serverOn: () => boolean;
  say: (text: string) => void;
  /** 한/영 중 지금 언어의 글을 고른다 */
  L: (ko: string, en: string) => string;
  seen: SeenStore;
  /**
   * 서버 상태를 다시 읽은 뒤 앱 상태(컬렉션 등)에 반영한다. 꾸미기가 오갔으면 입고 있던 것이 사라질 수 있다(cosmetics: true).
   */
  applyServerState: (opts: { cosmetics: boolean }) => void;
  /**
   * 친구가 뽑기권을 선물했을 때(보낸 사람 이름, 장당 한 개). 주면 펫이 선물 상자를 들고 와서 알려 준다.
   * 안 주면 말풍선으로만 알린다.
   */
  onTicketGift?: (froms: string[]) => void;
}

/** 한글 이름 뒤에만 조사 '(을)를' 을 붙인다 */
const josa = (name: string): string => (/[가-힣]/.test(name) ? '(을)를' : '');

export function createNotifier(d: NotifierDeps) {
  const ready = (): { game: ServerGame; uid: string } | null => {
    const game = d.game();
    const uid = d.userId();
    return d.serverOn() && game && uid ? { game, uid } : null;
  };

  /** 내 펫이 경매장에서 팔렸는지 */
  async function checkSales(): Promise<void> {
    const r = ready();
    if (!r) return;
    const since = d.seen.startOrGet(r.uid);
    if (!since) return;
    const rows = await r.game.mySales(since);
    if (!rows || rows.length === 0) return;
    d.seen.mark(r.uid, rows[rows.length - 1]!.sold_at);
    await r.game.refresh(); // 게임머니와 가진 동물을 서버 기준으로 다시 읽는다(판 펫은 사라진다)
    d.applyServerState({ cosmetics: false });
    const total = rows.reduce((n, x) => n + x.price, 0);
    const first = rows[0]!;
    d.say(
      rows.length === 1
        ? d.L(`💰 ${first.buyer_login} 님이 ${first.species_name} Lv.${first.level} 을(를) ${first.price} 게임머니에 샀어요!`, `💰 ${first.buyer_login} bought your ${nameEn(first.species_name)} Lv.${first.level} for ${first.price} game money!`)
        : d.L(`💰 경매장에서 펫 ${rows.length}마리가 팔렸어요! 게임머니 +${total}`, `💰 ${rows.length} pets sold in the auction house! Game money +${total}`),
    );
  }

  /** 내 꾸미기가 팔렸는지, 친구가 꾸미기를 선물했는지 */
  async function checkCosmeticTrades(): Promise<void> {
    const r = ready();
    if (!r) return;
    const salesKey = `${r.uid}:cos`;
    const giftKey = `${r.uid}:gift`;
    const ticketKey = `${r.uid}:tgift`;
    const salesSince = d.seen.startOrGet(salesKey);
    const giftSince = d.seen.startOrGet(giftKey);
    const sales = salesSince ? await r.game.cosmeticSales(salesSince) : null;
    const gifts = giftSince ? await r.game.cosmeticGifts(giftSince) : null;
    const ticketSince = d.seen.startOrGet(ticketKey);
    const ticketGifts = ticketSince ? await r.game.ticketGifts(ticketSince) : null;
    if (ticketGifts && ticketGifts.length > 0) d.seen.mark(ticketKey, ticketGifts[ticketGifts.length - 1]!.created_at);
    if (sales && sales.length > 0) d.seen.mark(salesKey, sales[sales.length - 1]!.sold_at);
    if (gifts && gifts.length > 0) d.seen.mark(giftKey, gifts[gifts.length - 1]!.created_at);
    if ((sales?.length ?? 0) === 0 && (gifts?.length ?? 0) === 0 && (ticketGifts?.length ?? 0) === 0) return;
    await r.game.refresh();
    d.applyServerState({ cosmetics: true });
    if (ticketGifts && ticketGifts.length > 0 && d.onTicketGift) {
      d.onTicketGift(ticketGifts.map((g) => g.from_login));
    } else if (ticketGifts && ticketGifts.length > 0) {
      const t = ticketGifts[0]!;
      d.say(
        ticketGifts.length === 1
          ? d.L(`🎟️ ${t.from_login} 님이 뽑기권 1장을 선물했어요!`, `🎟️ ${t.from_login} gifted you 1 ticket!`)
          : d.L(`🎟️ 친구들이 뽑기권 ${ticketGifts.length}장을 선물했어요!`, `🎟️ Friends gifted you ${ticketGifts.length} tickets!`),
      );
    }
    if (sales && sales.length > 0) {
      const first = sales[0]!;
      const name = cosmeticName(first.kind as CosmeticKind, first.item_id);
      const total = sales.reduce((n, x) => n + x.price, 0);
      d.say(
        sales.length === 1
          ? d.L(`💰 ${first.buyer_login} 님이 ${name}${josa(name)} ${first.price} 게임머니에 샀어요!`, `💰 ${first.buyer_login} bought your ${nameEn(name)} for ${first.price} game money!`)
          : d.L(`💰 경매장에서 꾸미기 ${sales.length}개가 팔렸어요! 게임머니 +${total}`, `💰 ${sales.length} cosmetics sold! Game money +${total}`),
      );
    }
    if (gifts && gifts.length > 0) {
      const g = gifts[0]!;
      const name = cosmeticName(g.kind as CosmeticKind, g.item_id);
      d.say(
        gifts.length === 1
          ? d.L(`🎁 ${g.from_login} 님이 ${name}${josa(name)} 선물했어요!`, `🎁 ${g.from_login} gifted you ${nameEn(name)}!`)
          : d.L(`🎁 친구가 꾸미기 ${gifts.length}개를 선물했어요!`, `🎁 Friends gifted you ${gifts.length} cosmetics!`),
      );
    }
  }

  /** 친구가 전설·히든 동물이나 꾸미기를 새로 얻었는지(동물 종 이름은 비밀이라 등급만 알린다) */
  async function checkFriendHighlights(): Promise<void> {
    const r = ready();
    if (!r) return;
    const key = `${r.uid}:fr`;
    const since = d.seen.startOrGet(key);
    if (!since) return;
    const rows = await r.game.friendHighlights(since);
    if (!rows || rows.length === 0) return;
    d.seen.mark(key, rows[0]!.at);
    const first = rows[0]!;
    const grade = first.rarity === 'hidden' ? d.L('히든', 'Hidden') : d.L('전설', 'Legendary');
    let text: string;
    if (first.kind === 'pet') {
      text = d.L(`${first.login} 님이 ${grade} 동물을 얻었어요!`, `${first.login} got a ${grade} animal!`);
    } else {
      const name = cosmeticName(first.kind as CosmeticKind, first.item_id);
      text = d.L(`${first.login} 님이 ${grade} 꾸미기 '${name}'(을)를 얻었어요!`, `${first.login} got the ${grade} cosmetic '${nameEn(name)}'!`);
    }
    const more = rows.length > 1 ? d.L(` (외 ${rows.length - 1}건)`, ` (+${rows.length - 1} more)`) : '';
    d.say(`🎉 ${text}${more}`);
  }

  /** 열려 있는 이벤트를 읽고, 처음 보는 이벤트는 한 번 알린다. 메뉴에 보여 줄 목록을 돌려준다. */
  async function checkEvents(): Promise<GameEvent[]> {
    const r = ready();
    if (!r) return [];
    const list = await r.game.activeEvents();
    if (!list) return [];
    for (const e of list) {
      const key = `${r.uid}:evt:${e.id}`;
      if (d.seen.get(key)) continue;
      d.seen.mark(key, new Date().toISOString());
      const bits: string[] = [];
      if (e.mission_bonus > 0) bits.push(d.L(`미션 보상 +${e.mission_bonus}장`, `mission reward +${e.mission_bonus}`));
      if (e.companion_mult > 1) bits.push(d.L(`동행 보너스 ${e.companion_mult}배`, `companion bonus x${e.companion_mult}`));
      d.say(`🎉 ${d.L(e.title_ko, e.title_en)}${bits.length > 0 ? ` — ${bits.join(', ')}` : ''}`);
    }
    return list;
  }

  return { checkSales, checkCosmeticTrades, checkFriendHighlights, checkEvents };
}
