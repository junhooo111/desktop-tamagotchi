/**
 * 펫 시터(맡아주기). 친구의 펫을 대신 돌봐 주는 돌보미 쪽은 웹에서 모두 할 수 있다(요청 수락·돌보기·보상 받기·그만두기, 내가 먼저 "돌봐 줄까요?").
 * 주인이 펫을 맡기거나 돌보미의 제안을 수락하려면 지금 펫의 상태(배부름·기분·청결)를 서버에 보내야 하고, 그 상태는 앱이 알고 있어서 앱에서 한다.
 * 데려오기(끝내기)는 웹에서도 되고, 끝난 결과는 앱이 다음에 켜질 때 펫에 합친다. 규칙(돌봄 계산·제한·보상)은 모두 서버가 정한다.
 */
import { useCallback, useEffect, useState } from 'react';
import { SITTING_REWARD, elapsedText, hoursSince, isIncomingRequest, isOutgoingRequest, rewardReady } from '@shared/sitting';
import { getSpecies, isSpeciesId } from '@shared/species';
import { Pet } from './components/Pet';
import * as act from './lib/actions';
import { fetchFriends, type FriendRow } from './lib/data';
import { StatBar } from './pages-pet';
import { Notice, useBusy, useNotice } from './pages-play';

const CARES: Array<[act.CareKind, string]> = [
  ['touch', '쓰다듬기'],
  ['feed', '밥 주기'],
  ['play', '놀아 주기'],
  ['wash', '씻기기'],
];

export function Sitting() {
  const [list, setList] = useState<act.SittingView[] | null | undefined>(undefined);
  const [friends, setFriends] = useState<FriendRow[]>([]);
  const [pick, setPick] = useState('');
  const [error, setError] = useState('');
  const [now, setNow] = useState(() => Date.now());
  const [busy, run] = useBusy();
  const { notice, say } = useNotice();

  const reload = useCallback(async () => {
    const [r, f] = await Promise.all([act.fetchSittings(), fetchFriends()]);
    if (r.ok) setList(r.data);
    else {
      setList(null);
      setError(r.message);
    }
    setFriends((f ?? []).filter((x) => x.status === 'friend'));
    setNow(Date.now());
  }, []);
  useEffect(() => {
    void reload();
    const again = () => {
      if (document.visibilityState === 'visible') void reload();
    };
    const timer = window.setInterval(again, 30_000);
    document.addEventListener('visibilitychange', again);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', again);
    };
  }, [reload]);

  if (list === undefined) return <p className="muted center">불러오는 중…</p>;
  if (!list) return <div className="empty"><p>{error || '펫 시터 정보를 불러오지 못했어요.'}</p></div>;

  const doIt = (fn: () => Promise<act.Result<unknown>>, ok: string) =>
    run(async () => {
      const r = await fn();
      if (!r.ok) return say(false, r.message);
      say(true, ok);
      await reload();
    });

  const incoming = list.filter(isIncomingRequest);
  const outgoing = list.filter(isOutgoingRequest);
  const sitterActive = list.filter((s) => s.role === 'sitter' && s.status === 'active');
  const ownerActive = list.filter((s) => s.role === 'owner' && s.status === 'active');
  const recent = list.filter((s) => s.status === 'ended');
  const who = (s: act.SittingView): string => (s.role === 'owner' ? s.sitter_login : s.owner_login) ?? '친구';
  // 이미 요청 중이거나 맡는 중인 친구에게는 다시 요청하지 않는다
  const busyWith = new Set(list.filter((s) => s.status === 'requested' || s.status === 'active').map(who));
  const offerable = friends.filter((f) => !busyWith.has(f.login));

  return (
    <>
      <h1>펫 시터</h1>
      <p className="muted">친구가 오래 못 돌볼 때 대신 돌봐 주는 기능이에요. 돌보미는 {SITTING_REWARD.hours}시간 이상 맡아 {SITTING_REWARD.cares}번 이상 돌보면 뽑기권 1장을 받아요. 펫을 맡기거나 친구의 제안을 수락하는 건 펫의 현재 상태가 필요해서 앱에서 해요.</p>
      <Notice notice={notice} />

      {incoming.length > 0 && (
        <section className="card">
          <h2>받은 요청</h2>
          <div className="list">
            {incoming.map((s) => (
              <div key={s.id} className="row static">
                <strong className="row-main">
                  {who(s)} 님{s.role === 'sitter' ? '이 펫을 맡아 달래요' : '이 돌봐 주겠대요'}
                  {s.role === 'owner' && <span className="muted"> · 수락은 앱에서 해 주세요(지금 펫의 상태가 필요해요)</span>}
                </strong>
                {s.role === 'sitter' && <button className="btn small primary" disabled={busy} onClick={() => void doIt(() => act.sittingRespond(s.id, true), '맡기로 했어요! 아래에서 돌봐 주세요')}>수락</button>}
                <button className="btn small" disabled={busy} onClick={() => void doIt(() => act.sittingRespond(s.id, false), '거절했어요')}>거절</button>
              </div>
            ))}
          </div>
        </section>
      )}

      <section className="card">
        <h2>내가 돌보는 펫</h2>
        {sitterActive.length === 0 ? (
          <p className="muted">지금 돌보는 펫이 없어요. 친구가 맡아 달라고 하면 위 "받은 요청"에 나타나요.</p>
        ) : (
          sitterActive.map((s) => {
            const ready = rewardReady(s, now);
            return (
              <div key={s.id} className="sit">
                <h3>{who(s)} 님의 펫 · Lv.{s.level ?? '?'} · {elapsedText(s, now)}</h3>
                <StatBar label="배부름" value={s.hunger ?? 0} tone="food" />
                <StatBar label="기분" value={s.happiness ?? 0} tone="mood" />
                <StatBar label="청결" value={s.clean ?? 0} tone="clean" />
                <div className="actions">
                  {CARES.map(([kind, name]) => (
                    <button key={kind} className="btn small" disabled={busy} onClick={() => void doIt(() => act.sittingCare(s.id, kind), `${name} 했어요`)}>{name}</button>
                  ))}
                </div>
                <p className="muted">
                  돌봄 {s.care_count}번 · {Math.floor(hoursSince(s, now))}시간 맡는 중
                  {s.reward_paid ? ' · 뽑기권을 이미 받았어요' : ready ? ' · 뽑기권을 받을 수 있어요!' : ` · 보상까지 ${SITTING_REWARD.hours}시간 이상, 돌봄 ${SITTING_REWARD.cares}번 이상`}
                </p>
                <div className="actions">
                  {ready && <button className="btn small primary" disabled={busy} onClick={() => void doIt(async () => { const r = await act.sittingRewardClaim(s.id); return r.ok && !r.data?.paid ? { ok: false as const, message: '아직 조건을 채우지 못했어요' } : r; }, '🎟️ 뽑기권을 받았어요')}>🎟️ 뽑기권 받기</button>}
                  <button className="btn small" disabled={busy} onClick={() => { if (window.confirm(`${who(s)} 님의 펫 돌보기를 그만둘까요?`)) void doIt(() => act.sittingEnd(s.id), '돌보기를 마쳤어요'); }}>그만두기</button>
                </div>
              </div>
            );
          })
        )}
      </section>

      {ownerActive.length > 0 && (
        <section className="card">
          <h2>맡겨 둔 내 펫</h2>
          {ownerActive.map((s) => (
            <div key={s.id} className="sit">
              <div className="sit-head">
                {s.species_id && isSpeciesId(s.species_id) && <Pet speciesId={s.species_id} xp={s.xp ?? 0} size={72} />}
                <h3>{s.species_id && isSpeciesId(s.species_id) ? getSpecies(s.species_id).name : '내 펫'} · {who(s)} 님 집에 놀러 갔어요 · {elapsedText(s, now)}</h3>
              </div>
              <StatBar label="배부름" value={s.hunger ?? 0} tone="food" />
              <StatBar label="기분" value={s.happiness ?? 0} tone="mood" />
              <StatBar label="청결" value={s.clean ?? 0} tone="clean" />
              <p className="muted">돌봄 {s.care_count}번{s.xp_gained ? ` · 경험치 +${s.xp_gained}` : ''}. 데려오면 결과가 앱에 합쳐져요(앱을 켜면 알아서 해요).</p>
              <button className="btn small" disabled={busy} onClick={() => { if (window.confirm('펫을 데려올까요?')) void doIt(() => act.sittingEnd(s.id), '데려왔어요. 앱을 켜면 결과가 펫에 반영돼요'); }}>데려오기</button>
            </div>
          ))}
        </section>
      )}

      <section className="card">
        <h2>내가 돌봐 줄게요</h2>
        {offerable.length === 0 ? (
          <p className="muted">제안할 수 있는 친구가 없어요(이미 요청 중이거나 맡는 중인 친구는 빠져요).</p>
        ) : (
          <span className="sellbox">
            <select value={pick || offerable[0]?.friendship_id} onChange={(e) => setPick(e.target.value)} aria-label="친구">
              {offerable.map((f) => <option key={f.friendship_id} value={f.friendship_id}>{f.login}</option>)}
            </select>
            <button className="btn small primary" disabled={busy} onClick={() => void doIt(() => act.sittingOffer(pick || (offerable[0]?.friendship_id ?? '')), '제안을 보냈어요. 친구가 앱에서 수락하면 시작돼요')}>돌봐 줄까요?</button>
          </span>
        )}
        {outgoing.length > 0 && (
          <div className="list">
            {outgoing.map((s) => (
              <div key={s.id} className="row static">
                <strong className="row-main">{who(s)} 님에게 보낸 요청 · 답을 기다려요</strong>
                <button className="btn small" disabled={busy} onClick={() => void doIt(() => act.sittingCancel(s.id), '요청을 취소했어요')}>취소</button>
              </div>
            ))}
          </div>
        )}
      </section>

      {recent.length > 0 && (
        <section className="card">
          <h2>최근에 끝난 맡김</h2>
          <ul className="list">
            {recent.map((s) => (
              <li key={s.id} className="row static">
                <span className="row-main">
                  <strong>{s.role === 'owner' ? `내 펫 → ${who(s)} 님` : `${who(s)} 님의 펫 돌보기`}</strong>
                  <span className="muted">돌봄 {s.care_count}번{s.reward_paid ? ' · 뽑기권 받음' : ''}{s.xp_gained ? ` · 경험치 +${s.xp_gained}` : ''}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
