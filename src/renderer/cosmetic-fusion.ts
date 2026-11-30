/**
 * 꾸미기 조합 화면(꾸미기 창에 붙는다). 뽑기로 얻은 같은 등급 꾸미기 3개를 골라 다음 등급을 노린다.
 * 확률·확정·재료 검사는 서버가 하고(supabase/migrations/0043_fusion_feed.sql), 여기는 고르기와 안내만 맡는다.
 * 규칙 값은 shared/fusion.ts 에 있다.
 */
import { COSMETIC_FUSION_TIERS, FUSION_CHANCE, nextRarity, triesUntilSure } from '../shared/fusion.js';
import { RARITY_COLOR, RARITY_NAME, RARITY_NAME_EN, isRarity, type Rarity } from '../shared/rarity.js';
import { currentUiLang } from './dom-i18n.js';

/** 메인이 서버에서 읽어 오는 조합 현황과 재료로 쓸 수 있는 꾸미기 목록 */
export interface FusionData {
  ok: boolean;
  message: string;
  state: Array<{ kind: 'pet' | 'cosmetic'; tier: string; chance: number; fails: number }>;
  cosmetics: Array<{ kind: string; itemId: string; rarity: string; name: string; worn: boolean }>;
}

export interface CosmeticFusionApi {
  fusionGet?(): Promise<FusionData>;
  fuseCosmetics?(items: Array<{ kind: string; itemId: string }>): Promise<{ ok: boolean; message: string; view: FusionData }>;
}

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
const has = (id: string): boolean => document.getElementById(id) !== null;
const key = (c: { kind: string; itemId: string }): string => `${c.kind}:${c.itemId}`;
const gradeName = (r: Rarity): string => (currentUiLang() === 'en' ? RARITY_NAME_EN[r] : RARITY_NAME[r]);

/** 화면의 #cos-list · #cos-info · #cos-fuse · #cos-result 에 붙는다. 해당 칸이 없으면 아무것도 하지 않는다. */
export function mountCosmeticFusion(api: CosmeticFusionApi): { refresh: () => Promise<void> } {
  if (!has('cos-list') || !has('cos-fuse')) return { refresh: async () => {} };
  let fusion: FusionData | null = null;
  let busy = false;
  const picked = new Set<string>();

  const render = (): void => {
    const en = currentUiLang() === 'en';
    const list = $('cos-list');
    list.textContent = '';
    const usable = (fusion?.cosmetics ?? []).filter((c) => (COSMETIC_FUSION_TIERS as readonly string[]).includes(c.rarity));
    for (const c of usable) {
      const label = document.createElement('label');
      label.className = c.worn ? 'worn' : '';
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = picked.has(key(c));
      input.disabled = c.worn || busy;
      input.addEventListener('change', () => {
        if (input.checked) picked.add(key(c));
        else picked.delete(key(c));
        render();
      });
      const name = document.createElement('span');
      name.setAttribute('data-no-translate', '');
      name.textContent = ` ${c.name} `;
      label.append(input, name);
      if (isRarity(c.rarity)) {
        const grade = document.createElement('b');
        grade.textContent = gradeName(c.rarity);
        grade.style.setProperty('color', RARITY_COLOR[c.rarity]);
        grade.setAttribute('data-no-translate', '');
        label.append(grade);
      }
      if (c.worn) label.title = en ? 'You are wearing this' : '지금 입고 있어요';
      list.append(label);
    }
    for (const k of [...picked]) if (!usable.some((c) => key(c) === k)) picked.delete(k);
    const picks = usable.filter((c) => picked.has(key(c)));
    const same = picks.length === 3 && new Set(picks.map((c) => c.rarity)).size === 1;
    const tier = (picks[0]?.rarity ?? '') as Rarity;
    const next = isRarity(tier) ? nextRarity(tier) : null;
    const chance = isRarity(tier) ? FUSION_CHANCE[tier] : undefined;
    const fails = fusion?.state.find((s) => s.kind === 'cosmetic' && s.tier === tier)?.fails ?? 0;
    let info: string;
    if (!fusion?.ok) info = fusion?.message || (en ? 'Log in to use this' : '로그인하면 쓸 수 있어요');
    else if (usable.length === 0) info = en ? 'You have no cosmetics to fuse yet (only ones from gacha, up to Special).' : '조합할 수 있는 꾸미기가 아직 없어요 (뽑기로 얻은 특별 등급 이하)';
    else if (same && next && chance !== undefined) {
      const sure = triesUntilSure(fails);
      info = en
        ? `3 ${gradeName(tier)} → 1 ${gradeName(next)} · ${Math.round(chance * 100)}% (${fails} fail(s) in a row${sure === 1 ? ' · guaranteed this time!' : ` · guaranteed within ${sure} tries`})`
        : `${gradeName(tier)} 3개 → ${gradeName(next)} 1개 · 성공 ${Math.round(chance * 100)}% (연속 실패 ${fails}번${sure === 1 ? ' · 이번엔 확정!' : ` · ${sure}번째 안에 확정`})`;
    } else info = en ? `Pick 3 of the same grade (${picks.length}/3)` : `같은 등급 3개를 골라 주세요 (${picks.length}/3)`;
    $('cos-info').textContent = info;
    $<HTMLButtonElement>('cos-fuse').disabled = busy || !fusion?.ok || !same || !next;
  };

  const refresh = async (): Promise<void> => {
    if (!api.fusionGet) return;
    fusion = await api.fusionGet();
    render();
  };

  const run = async (): Promise<void> => {
    if (!api.fuseCosmetics || busy) return;
    const picks = (fusion?.cosmetics ?? []).filter((c) => picked.has(key(c)));
    if (picks.length !== 3) return;
    const tier = picks[0]!.rarity as Rarity;
    const next = isRarity(tier) ? nextRarity(tier) : null;
    if (!next || !picks.every((c) => c.rarity === tier)) return;
    const en = currentUiLang() === 'en';
    const chance = Math.round((FUSION_CHANCE[tier] ?? 0) * 100);
    const names = picks.map((c) => c.name).join(', ');
    const ask = en
      ? `Fuse these 3 cosmetics?\n${names}\n\nSuccess chance ${chance}% for a ${gradeName(next)} cosmetic. The 3 are gone either way.`
      : `이 꾸미기 3개를 조합할까요?\n${names}\n\n${gradeName(next)} 꾸미기가 나올 확률은 ${chance}% 예요. 성공해도 실패해도 이 3개는 사라져요.`;
    if (!window.confirm(ask)) return;
    busy = true;
    render();
    const r = await api.fuseCosmetics(picks.map((c) => ({ kind: c.kind, itemId: c.itemId })));
    busy = false;
    picked.clear();
    fusion = r.view;
    render();
    if (has('cos-result')) $('cos-result').textContent = r.message;
  };

  $('cos-fuse').addEventListener('click', () => void run());
  void refresh();
  return { refresh };
}
