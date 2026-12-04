/** 꾸미기 선물: 뽑기로만 얻는 꾸미기를 친구에게 준다(하루 3번, 친구가 이미 가진 것은 못 줘요). 규칙은 서버가 정한다. */
import { useState } from 'react';
import { cosmeticName } from '@shared/cosmetic-names';
import type { CosmeticKind } from '@shared/cosmetics';
import * as act from './lib/actions';

export function GiftCosmetic({ friendshipId, login, onDone }: { friendshipId: string; login: string; onDone: (ok: boolean, text: string) => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<act.MyCosmetic[] | null>(null);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);

  const start = async () => {
    setOpen(true);
    const r = await act.fetchMyCosmetics();
    if (!r.ok) return onDone(false, r.message), setOpen(false);
    const list = r.data.filter((c) => c.tradable && !c.listing_id);
    setItems(list);
    setPick(list[0] ? `${list[0].kind}:${list[0].item_id}` : '');
  };
  const send = async () => {
    const [kind, ...rest] = pick.split(':');
    const item = rest.join(':');
    if (!kind || !item) return;
    if (!window.confirm(`${login} 님에게 ${cosmeticName(kind as CosmeticKind, item)}을(를) 선물할까요? 내 것은 사라져요.`)) return;
    setBusy(true);
    const r = await act.giftCosmetic(friendshipId, kind, item);
    setBusy(false);
    setOpen(false);
    setItems(null);
    onDone(r.ok, r.ok ? `🎁 ${cosmeticName(kind as CosmeticKind, item)}을(를) 선물했어요${r.data?.granted ? ` (친밀도 +${r.data.granted})` : ''}` : r.message);
  };

  if (!open) return <button className="btn small" onClick={() => void start()}>🎁 꾸미기 선물</button>;
  if (!items) return <span className="muted">불러오는 중…</span>;
  if (items.length === 0) return <span className="muted">선물할 수 있는 꾸미기가 없어요 <button className="btn small" onClick={() => setOpen(false)}>닫기</button></span>;
  return (
    <span className="sellbox">
      <select value={pick} onChange={(e) => setPick(e.target.value)} aria-label="선물할 꾸미기">
        {items.map((c) => <option key={`${c.kind}:${c.item_id}`} value={`${c.kind}:${c.item_id}`}>{cosmeticName(c.kind as CosmeticKind, c.item_id)}</option>)}
      </select>
      <button className="btn small primary" disabled={busy} onClick={() => void send()}>보내기</button>
      <button className="btn small" onClick={() => { setOpen(false); setItems(null); }}>닫기</button>
    </span>
  );
}
