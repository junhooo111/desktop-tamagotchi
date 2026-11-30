// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const html = fs.readFileSync(path.join(process.cwd(), 'static', 'friends.html'), 'utf8');
const body = /<body>([\s\S]*)<\/body>/.exec(html)![1]!.replace(/<script[\s\S]*?<\/script>/g, '');

const row = (o: Record<string, unknown> = {}) => ({
  friendship_id: 'f1', friend_id: 'u1', login: 'octocat', avatar_url: null, status: 'friend', xp: 30, level: 2, next_xp: 60,
  since: new Date(Date.now() - 3 * 86_400_000).toISOString(), waved_today: false, they_waved_today: false, species_id: 'cat', pet_xp: 5, ...o,
});
const view = (rows: unknown[], tickets = 2) => ({ ok: true, tickets, rows });
const tick = () => new Promise((r) => setTimeout(r, 0));

async function mount(v: unknown, extra: Record<string, unknown> = {}) {
  vi.resetModules();
  document.body.innerHTML = body;
  const api = { get: vi.fn().mockResolvedValue(v), request: vi.fn(), respond: vi.fn(), remove: vi.fn(), wave: vi.fn(), gift: vi.fn(), close: vi.fn(), ...extra };
  (window as unknown as { friendsApi: unknown }).friendsApi = api;
  await import('./friends.js');
  await tick();
  return api;
}

describe('친구 창 화면', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  it('레벨 막대는 지금 레벨 안에서의 비율로 채우고, 마지막 레벨은 꽉 찬다', async () => {
    const { levelProgress, tierOf } = await import('./friends.js');
    expect(levelProgress(30, 2)).toBeCloseTo(0.25);
    expect(levelProgress(5000, 10)).toBe(1);
    expect(tierOf(1)).toBe(1);
    expect(tierOf(10)).toBe(4);
  });

  it('남이 쓴 아이디는 글자로만 보여 주고 친밀도 레벨을 표시한다', async () => {
    await mount(view([row({ login: '<b>x</b>' })]));
    expect(document.querySelector('#friends')!.innerHTML).not.toContain('<b>');
    expect(document.querySelector('.lv')!.textContent).toBe('Lv.2');
    expect(document.querySelector('#wallet')!.textContent).toContain('2');
  });

  it('인사하기는 서버에 부탁하고, 이미 했으면 꺼져 있다', async () => {
    const wave = vi.fn().mockResolvedValue({ ok: true, message: '인사했어요', view: view([row({ waved_today: true })]) });
    await mount(view([row()]), { wave });
    (document.querySelector('.actions button') as HTMLButtonElement).click();
    await tick();
    expect(wave).toHaveBeenCalledWith('f1');
    expect((document.querySelector('.actions button') as HTMLButtonElement).disabled).toBe(true);
    expect(document.querySelector('#note')!.textContent).toBe('인사했어요');
  });

  it('뽑기권이 없으면 선물 버튼이 꺼진다', async () => {
    await mount(view([row()], 0));
    const buttons = document.querySelectorAll('.actions button');
    expect((buttons[1] as HTMLButtonElement).disabled).toBe(true);
  });

  it('뽑기권 선물은 눌러도 바로 보내지 않고, 뽑기권이 사라진다는 동의를 받은 뒤에만 보낸다', async () => {
    const gift = vi.fn().mockResolvedValue({ ok: true, message: '선물했어요', view: view([row()], 1) });
    await mount(view([row()], 2), { gift });
    (document.querySelectorAll('.actions button')[1] as HTMLButtonElement).click();
    await tick();
    expect(gift).not.toHaveBeenCalled();
    const confirm = document.querySelector('.gift-confirm')!;
    expect(confirm.textContent).toContain('내 지갑에서 사라지고');
    expect(confirm.textContent).toContain('2장 → 1장');
    (confirm.querySelectorAll('button')[0] as HTMLButtonElement).click(); // 선물하기
    await tick();
    expect(gift).toHaveBeenCalledWith('f1');
  });

  it('동의 창에서 취소하면 아무것도 보내지 않고 창이 닫힌다', async () => {
    const gift = vi.fn();
    await mount(view([row()], 2), { gift });
    (document.querySelectorAll('.actions button')[1] as HTMLButtonElement).click();
    (document.querySelectorAll('.gift-confirm button')[1] as HTMLButtonElement).click(); // 취소
    expect(document.querySelector('.gift-confirm')).toBeNull();
    expect(gift).not.toHaveBeenCalled();
  });

  describe('펫 맡아주기', () => {
    const NOW = Date.now();
    const sit = (o: Record<string, unknown> = {}) => ({
      id: 's1', status: 'active', role: 'sitter', initiator: 'owner', requested_at: new Date(NOW - 8 * 3_600_000).toISOString(), started_at: new Date(NOW - 7 * 3_600_000).toISOString(), ended_at: null,
      care_count: 3, reward_paid: false, end_reason: null, hunger: 40, happiness: 55, clean: 70, level: 6, owner_login: 'octocat', ...o,
    });
    const withSitting = (list: unknown[], canHandOver = true) => ({ ...view([row()]), sitting: { list, canHandOver } });
    const done = { ok: true, message: '됐어요', view: withSitting([sit()]) };

    it('기능이 꺼져 있으면(sitting 없음) 맡아주기 구역도 단추도 없다', async () => {
      await mount(view([row()]));
      expect((document.querySelector('#sitting-box') as HTMLElement).hidden).toBe(true);
      expect(document.body.textContent).not.toContain('내 펫 맡기기');
    });

    it('돌보는 중이면 레벨·경과·돌봄 횟수와 상태 막대, 돌보기 4단추, 뽑기권 안내가 나온다(이름·종은 없다)', async () => {
      await mount(withSitting([sit()]), { sittingCare: vi.fn() });
      const box = document.querySelector('#sitting-box') as HTMLElement;
      expect(box.hidden).toBe(false);
      expect(box.textContent).toContain('octocat 님의 펫을 돌보는 중');
      expect(box.textContent).toContain('Lv.6');
      expect(box.textContent).toContain('돌봄 3번');
      expect([...box.querySelectorAll('[role=progressbar]')].map((b) => b.getAttribute('aria-valuenow'))).toEqual(['40', '55', '70']);
      expect([...box.querySelectorAll('.actions button')].map((b) => b.textContent)).toEqual(['쓰다듬기', '밥 주기', '놀아주기', '씻기기']);
      expect(box.textContent).toContain('뽑기권을 곧 받아요');
    });

    it('돌보기 단추는 서버에 부탁한다', async () => {
      const sittingCare = vi.fn().mockResolvedValue(done);
      await mount(withSitting([sit()]), { sittingCare });
      (document.querySelectorAll('#sitting .actions button')[1] as HTMLButtonElement).click();
      await tick();
      expect(sittingCare).toHaveBeenCalledWith('s1', 'feed');
    });

    it('받은 요청은 수락·거절하고, 내가 낸 요청은 취소한다', async () => {
      const sittingRespond = vi.fn().mockResolvedValue(done);
      const sittingCancel = vi.fn().mockResolvedValue(done);
      await mount(withSitting([sit({ id: 'in', status: 'requested', initiator: 'owner', role: 'sitter' }), sit({ id: 'out', status: 'requested', initiator: 'sitter', role: 'sitter', owner_login: 'bob' })]), { sittingRespond, sittingCancel });
      const items = document.querySelectorAll('#sitting > li');
      expect(items[0]!.textContent).toContain('펫을 맡아 달라고 부탁했어요');
      (items[0]!.querySelectorAll('button')[0] as HTMLButtonElement).click(); // 수락(돌보미라서 확인창 없음)
      (items[0]!.querySelectorAll('button')[1] as HTMLButtonElement).click(); // 거절
      (items[1]!.querySelector('button') as HTMLButtonElement).click(); // 요청 취소
      await tick();
      expect(sittingRespond.mock.calls).toEqual([['in', true], ['in', false]]);
      expect(sittingCancel).toHaveBeenCalledWith('out');
    });

    it('주인이 돌보미의 제안을 수락할 때는 확인창을 거치고, 취소하면 보내지 않는다', async () => {
      const sittingRespond = vi.fn().mockResolvedValue(done);
      await mount(withSitting([sit({ id: 'p', status: 'requested', initiator: 'sitter', role: 'owner', owner_login: undefined, sitter_login: 'lee' })]), { sittingRespond });
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      (document.querySelectorAll('#sitting > li button')[0] as HTMLButtonElement).click();
      expect(confirm).toHaveBeenCalled();
      expect(sittingRespond).not.toHaveBeenCalled();
      confirm.mockReturnValue(true);
      (document.querySelectorAll('#sitting > li button')[0] as HTMLButtonElement).click();
      await tick();
      expect(sittingRespond).toHaveBeenCalledWith('p', true);
      confirm.mockRestore();
    });

    it('데려오기·그만두기는 확인한 뒤에만 끝낸다', async () => {
      const sittingEnd = vi.fn().mockResolvedValue(done);
      await mount(withSitting([sit({ role: 'sitter' })]), { sittingEnd });
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      (document.querySelector('#sitting .top button') as HTMLButtonElement).click();
      expect(sittingEnd).not.toHaveBeenCalled();
      confirm.mockReturnValue(true);
      (document.querySelector('#sitting .top button') as HTMLButtonElement).click();
      await tick();
      expect(sittingEnd).toHaveBeenCalledWith('s1');
      confirm.mockRestore();
    });

    it('친구 카드에 맡기기·돌봐 줄게요 단추가 있고, 맡길 수 없으면 맡기기가 꺼진다. 맡기기는 동의를 받은 뒤 보낸다', async () => {
      const sittingRequest = vi.fn().mockResolvedValue({ ok: true, message: '됐어요', view: withSitting([], true) });
      await mount(withSitting([], false), { sittingRequest });
      const buttons = [...document.querySelectorAll('#friends .actions button')];
      const handOver = buttons.find((b) => b.textContent === '🏠 내 펫 맡기기') as HTMLButtonElement;
      expect(handOver.disabled).toBe(true);
      await mount(withSitting([], true), { sittingRequest });
      const enabled = [...document.querySelectorAll('#friends .actions button')].find((b) => b.textContent === '🏠 내 펫 맡기기') as HTMLButtonElement;
      enabled.click();
      expect(sittingRequest).not.toHaveBeenCalled();
      expect(document.querySelector('.hand-over-confirm')!.textContent).toContain('여행을 떠나요');
      (document.querySelector('.hand-over-confirm button') as HTMLButtonElement).click();
      await tick();
      expect(sittingRequest).toHaveBeenCalledWith('f1', 'owner');
      const offer = [...document.querySelectorAll('#friends .actions button')].find((b) => b.textContent === '🤝 돌봐 줄게요') as HTMLButtonElement;
      offer.click();
      await tick();
      expect(sittingRequest).toHaveBeenCalledWith('f1', 'sitter');
    });

    it('이미 열려 있는 맡김이 있는 친구에게는 새 요청 단추를 만들지 않는다', async () => {
      await mount(withSitting([sit({ owner_login: 'octocat' })]), { sittingRequest: vi.fn() });
      expect(document.querySelector('#friends')!.textContent).not.toContain('돌봐 줄게요');
    });
  });

  it('받은 요청은 수락·거절하고, 보낸 요청은 취소한다', async () => {
    const respond = vi.fn().mockResolvedValue({ ok: true, message: '친구가 되었어요!', view: view([]) });
    const remove = vi.fn().mockResolvedValue({ ok: true, message: '', view: view([]) });
    await mount(view([row({ friendship_id: 'in1', status: 'incoming' }), row({ friendship_id: 'out1', status: 'outgoing', login: 'bob' })]), { respond, remove });
    expect((document.querySelector('#incoming-box') as HTMLElement).hidden).toBe(false);
    (document.querySelector('#incoming button') as HTMLButtonElement).click();
    await tick();
    expect(respond).toHaveBeenCalledWith('in1', true);
  });

  it('GitHub 아이디를 적어 요청을 보낸다(앞의 @ 는 뗀다)', async () => {
    const request = vi.fn().mockResolvedValue({ ok: true, message: '보냈어요', view: view([]) });
    await mount(view([]), { request });
    (document.querySelector('#login') as HTMLInputElement).value = ' @octocat ';
    (document.querySelector('#add') as HTMLFormElement).dispatchEvent(new Event('submit', { cancelable: true }));
    await tick();
    expect(request).toHaveBeenCalledWith('octocat');
  });

  it('서버에 닿지 않으면 안내만 보여 준다', async () => {
    await mount({ ok: false, message: '로그인하면 친구를 사귈 수 있어요', tickets: 0, rows: [] });
    expect(document.querySelector('#note')!.textContent).toContain('로그인');
    expect(document.querySelector('#friends')!.children).toHaveLength(0);
  });
});
