/**
 * 일일 미션: 쓰다듬기 3 · 돌봄 5 · 지식 1 · 친구와 함께 1 을 모두 채우면 뽑기권(연속이면 보너스).
 * 진행은 서버(mission_report)가 세고 보상도 서버가 정한다. 여기서는 현황을 기억해 두고 메뉴에 보여 준다.
 * main.ts 의 전역에 기대지 않도록 필요한 것은 deps 로 받는다.
 */
import type { MissionKind, MissionState, ServerGame } from './server-game.js';

export interface MissionDeps {
  game: () => ServerGame | null | undefined;
  serverOn: () => boolean;
  say: (text: string) => void;
  L: (ko: string, en: string) => string;
  /** 보상으로 뽑기권이 늘었을 때 서버 상태를 읽어 앱에 반영한다 */
  applyServerState: () => void;
}

export interface MissionMenuItem {
  id: string;
  label: string;
  enabled: false;
  hint?: string;
}

export function createMissions(d: MissionDeps) {
  let state: MissionState | null = null;

  /** 진행을 한 번 올린다(로그인했을 때만). 다 채워 보상을 받으면 펫이 알려 준다. */
  function report(kind: MissionKind): Promise<void> {
    const game = d.game();
    if (!d.serverOn() || !game) return Promise.resolve();
    return game.missionReport(kind).then(async (m) => {
      if (!m) return;
      state = m;
      if (m.reward > 0) {
        await game.refresh();
        d.applyServerState();
        d.say(d.L(`📋 오늘의 미션 완료! 뽑기권 +${m.reward}장 (연속 ${m.streak}일)`, `📋 Daily missions done! +${m.reward} ticket(s) (${m.streak}-day streak)`));
      }
    });
  }

  /** 서버의 오늘 현황을 다시 읽는다(날짜가 바뀌면 새 미션이 된다). */
  async function load(): Promise<void> {
    const game = d.game();
    if (!d.serverOn() || !game) return;
    state = await game.missionState();
  }

  /** 채운 미션 수(0~4). 아직 모르면 null. */
  function doneCount(): number | null {
    const m = state;
    if (!m) return null;
    return [m.pet >= m.goals.pet, m.care >= m.goals.care, m.learn >= m.goals.learn, m.social >= m.goals.social].filter(Boolean).length;
  }

  /** 우클릭 메뉴에 보여 줄 목록(서버를 못 읽었으면 안내 한 줄) */
  function menuItems(): MissionMenuItem[] {
    const m = state;
    if (!m) return [{ id: 'mission:none', label: d.L('아직 불러오지 못했어요', 'Not loaded yet'), enabled: false }];
    const row = (id: string, ko: string, en: string, n: number, goal: number): MissionMenuItem => ({ id: `mission:${id}`, label: d.L(ko, en), enabled: false, hint: n >= goal ? '✓' : `${n}/${goal}` });
    return [
      row('pet', '쓰다듬기', 'Pet it', m.pet, m.goals.pet),
      row('care', '돌봄(먹이·놀기·씻기·산책)', 'Care (feed, play, wash, stroll)', m.care, m.goals.care),
      row('learn', 'FE 지식 읽기', 'Read an FE tip', m.learn, m.goals.learn),
      row('social', '친구와 함께(인사·선물·동행)', 'With a friend (wave, gift, walk)', m.social, m.goals.social),
      { id: 'mission:streak', label: d.L(`연속 ${m.streak}일 · 3일째 +1, 7일째 +2장`, `${m.streak}-day streak · +1 at 3, +2 at 7`), enabled: false },
    ];
  }

  return { report, load, doneCount, menuItems };
}
