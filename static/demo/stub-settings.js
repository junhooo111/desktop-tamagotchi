// 테스트 사이트용 설정(저장은 이 페이지 안에서만)
let cur = { petScale: 1, inspectEnabled: true, scanSeconds: 10, tipMinutes: 20, autoUpdate: true, showNews: true, showCompanion: true, disabledRules: [], ignored: [], language: 'auto' };
window.settingsApi = { lang: async () => 'ko', get: async () => cur, set: async (p) => (cur = { ...cur, ...p }), version: async () => 'demo', checkUpdate: async () => {}, onUpdateStatus() {}, close() {} };
