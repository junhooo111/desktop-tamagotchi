/** 프로필 카드: 지금 카드를 보고, 배경을 사고 고른다(앱의 꾸미기 창 "프로필 카드 배경"과 같은 서버 함수). 규칙(가격·소유)은 서버가 정한다. */
import { useCallback, useEffect, useState } from 'react';
import { renderCardFromRow, type CardRow } from '@shared/card-endpoint';
import { BACKGROUND_NAMES, CARD_BACKGROUNDS, DEFAULT_BACKGROUND, isCardBackground, type CardBackground } from '@shared/card-scenes';
import { BACKEND, cardMarkdown } from '@shared/backend';
import * as act from './lib/actions';
import { fetchMyCardRow } from './lib/data';
import { Notice, useBusy, useNotice } from './pages-play';

const uri = (svg: string): string => `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;

/** 같은 카드 행에 배경만 바꿔 그린다 */
function withBackground(row: CardRow, bg: CardBackground): string {
  const extras = typeof row.extras === 'object' && row.extras !== null ? (row.extras as Record<string, unknown>) : {};
  return renderCardFromRow({ ...row, extras: { ...extras, background: bg } }).svg;
}

export function MyCard() {
  const [row, setRow] = useState<(CardRow & { github_login?: string }) | null | undefined>(undefined);
  const [state, setState] = useState<act.BackgroundState | null>(null);
  const [error, setError] = useState('');
  const [busy, run] = useBusy();
  const { notice, say } = useNotice();

  const reload = useCallback(async () => {
    const [r, s] = await Promise.all([fetchMyCardRow(), act.fetchBackgrounds()]);
    setRow(r);
    if (s.ok) setState(s.data);
    else setError(s.message);
  }, []);
  useEffect(() => {
    void reload();
  }, [reload]);

  if (row === undefined) return <p className="muted center">불러오는 중…</p>;
  if (!row || !state) return <div className="empty"><p>{error || '프로필 카드를 불러오지 못했어요. 앱에서 한 번 로그인한 계정인지 확인해 주세요.'}</p></div>;

  const owned = new Set<string>([DEFAULT_BACKGROUND, ...state.owned]);
  const selected = isCardBackground(state.selected) ? state.selected : DEFAULT_BACKGROUND;
  const login = row.github_login ?? '';

  const choose = (bg: CardBackground) =>
    run(async () => {
      const r = await act.setBackground(bg);
      if (!r.ok) return say(false, r.message);
      say(true, `${BACKGROUND_NAMES[bg]} 배경으로 바꿨어요`);
      await reload();
    });
  const buy = (bg: CardBackground) =>
    run(async () => {
      if (!window.confirm(`${BACKGROUND_NAMES[bg]} 배경을 ${state.price.toLocaleString()} 게임머니에 살까요?\n(산 뒤에는 되돌릴 수 없어요)`)) return;
      const r = await act.buyBackground(bg);
      if (!r.ok) return say(false, r.message);
      const s = await act.setBackground(bg);
      say(true, s.ok ? `샀어요! ${BACKGROUND_NAMES[bg]} 배경으로 바꿨어요` : `샀어요! 아래에서 골라 쓸 수 있어요`);
      await reload();
    });

  const embed = login ? cardMarkdown(login, BACKEND.url) : '';
  return (
    <>
      <h1>프로필 카드</h1>
      <p className="muted">내 게임머니: {state.coins.toLocaleString()}</p>
      <section className="card">
        <h2>지금 카드</h2>
        <img className="cardimg" alt="내 프로필 카드" src={uri(withBackground(row, selected))} />
        {embed && (
          <>
            <p className="muted">GitHub 프로필 README 에 이 줄을 붙이면 카드가 나와요(배경을 바꾸면 자동으로 따라 바뀌어요).</p>
            <input className="embed" readOnly value={embed} onFocus={(e) => e.currentTarget.select()} aria-label="README 에 붙일 줄" />
          </>
        )}
      </section>
      <section className="card">
        <h2>배경</h2>
        <Notice notice={notice} />
        <div className="bgs">
          {CARD_BACKGROUNDS.map((bg) => {
            const have = owned.has(bg);
            return (
              <div key={bg} className={`bg${bg === selected ? ' on' : ''}`}>
                <img alt={`${BACKGROUND_NAMES[bg]} 배경 미리보기`} src={uri(withBackground(row, bg))} loading="lazy" />
                <div className="bg-foot">
                  <strong>{BACKGROUND_NAMES[bg]}</strong>
                  {bg === selected ? (
                    <span className="muted">사용 중</span>
                  ) : have ? (
                    <button className="btn small" disabled={busy} onClick={() => void choose(bg)}>쓰기</button>
                  ) : (
                    <button className="btn small primary" disabled={busy || state.coins < state.price} onClick={() => void buy(bg)}>🪙 {state.price.toLocaleString()} 사기</button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <p className="muted">밤 마을은 기본(무료)이에요. 산 배경은 계속 쓸 수 있어요.</p>
      </section>
    </>
  );
}
