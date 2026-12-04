// 뽑기·컬렉션 창이 쓸 수 있는 통로만 좁게 열어 준다.
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('collectionApi', {
  // 지금 쓸 언어('ko' | 'en'). 메인이 설정과 PC 언어·지역으로 정한다.
  lang: () => ipcRenderer.invoke('lang:get'),
  get: () => ipcRenderer.invoke('collection:get'),
  pullSpecies: (pack) => ipcRenderer.invoke('collection:pull-species', pack),
  pullCosmetic: (pack) => ipcRenderer.invoke('collection:pull-cosmetic', pack),
  // 어떤 동물이든 메인 프로세스가 가진 동물인지 다시 검증한다.
  switchTo: (id) => ipcRenderer.invoke('collection:switch', id),
  setLocked: (id, locked) => ipcRenderer.invoke('collection:set-locked', id, locked),
  rename: (id, name) => ipcRenderer.invoke('collection:rename', id, name),
  fusionGet: () => ipcRenderer.invoke('fusion:get'),
  fusePets: (ids) => ipcRenderer.invoke('fusion:pets', ids),
  fuseCosmetics: (items) => ipcRenderer.invoke('fusion:cosmetics', items),
  feed: (target, foods) => ipcRenderer.invoke('fusion:feed', target, foods),
  useCoupon: (target, count) => ipcRenderer.invoke('fusion:coupon', target, count),
  onRefresh: (callback) => ipcRenderer.on('collection:refresh', () => callback()),
  close: () => ipcRenderer.send('collection:close'),
});
