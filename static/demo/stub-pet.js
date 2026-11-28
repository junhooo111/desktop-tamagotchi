// 테스트 사이트용: 메인 프로세스 대신 가짜 통로를 둔다. 허브 페이지(hub.html)가 __emit / __say 로 조작한다.
const base = { speciesId: 'cat', stage: 'adult', level: 6, mood: 'happy', mode: 'idle', surface: 'floor', dir: 'right', play: 'hop', since: Date.now(), bubbleShift: 0, scale: 2, variant: 'default', accessory: 'none', prop: 'ball', companion: { speciesId: 'fox', stage: 'adult' } };
let cb = () => {};
let sayCb = () => {};
window.__view = base;
window.__emit = (patch) => {
  window.__view = { ...window.__view, ...patch };
  cb(window.__view);
};
window.__say = (t) => sayCb(t);
window.petApi = {
  getView: async () => base, act: async () => true, setInteractive() {}, drag() {}, contextMenu() {}, tipConfirm() {}, openNotice() {},
  onNotice() {}, onView: (c) => { cb = c; }, onSay: (c) => { sayCb = c; }, onStatus() {}, onTip() {}, lang: async () => 'ko', onLang() {},
};
