// 테스트 사이트용 우클릭 메뉴(온라인 탭: 이벤트·친구·경매장·오늘의 미션)
const mi = (id, label, hint) => ({ id, label, enabled: false, ...(hint ? { hint } : {}) });
const model = {
  header: { name: '고양이', sub: '성체', level: 6, tierName: '새내기', tierColor: '#4a9bff', bars: [{ label: '배부름', value: 80, level: 'high' }] },
  update: null,
  care: [{ id: 'care:touch', label: '쓰다듬기', icon: 'touch' }, { id: 'care:feed', label: '밥주기', icon: 'feed' }],
  tabs: [{
    id: 'play', label: '온라인', icon: 'shop',
    items: [
      { id: 'event:x', label: '🎉 연말 선물 주간', enabled: false, hint: '2026. 12. 27.까지' },
      { id: 'friends', label: '친구…', icon: 'friends', badge: '1' },
      { id: 'market', label: '경매장…', icon: 'shop' },
      { id: 'missions', label: '오늘의 미션', icon: 'list', badge: '2/4', children: [
        mi('m1', '쓰다듬기', '3/3'), mi('m2', '돌봄(먹이·놀기·씻기·산책)', '5/5'), mi('m3', 'FE 지식 읽기', '0/1'),
        mi('m4', '친구와 함께(인사·선물·동행)', '0/1'), mi('m5', '연속 2일 · 3일째 +1, 7일째 +2장'),
      ] },
      { id: 'ranking', label: '랭킹…', icon: 'trophy' },
    ],
  }],
  tab: 'play', footer: [{ id: 'settings', label: '설정', icon: 'gear' }], text: { back: '뒤로', close: '닫기', empty: '아직 없어요' },
};
window.menuApi = { get: async () => model, ready() {}, resize() {}, tab() {}, click() {}, close() {} };
