// 허브: 탭 전환과 펫 화면 조작(같은 출처의 iframe 에 __emit / __say 를 부른다)
const PROPS = [['none', '없음'], ['ball', '공'], ['bone', '뼈다귀'], ['fish', '생선'], ['balloon', '풍선'], ['pot', '꽃 화분'], ['butterfly', '나비'], ['lantern', '등불'], ['dragonegg', '용의 알'], ['yarn', '털실뭉치'], ['kite', '연'], ['snowman', '눈사람'], ['cloud', '비구름']];
const PETS = [['', '없음'], ['fox', '여우'], ['cat', '고양이'], ['dog', '강아지'], ['rabbit', '토끼'], ['panda', '판다'], ['dragon', '용'], ['griffin', '그리핀']];
const $ = (id) => document.getElementById(id);
const frame = () => $('petFrame').contentWindow;

function fill(id, list, selected) {
  const el = $(id);
  for (const [v, label] of list) {
    const o = document.createElement('option');
    o.value = v;
    o.textContent = label;
    if (v === selected) o.selected = true;
    el.append(o);
  }
}
fill('prop', PROPS, 'ball');
fill('comp', PETS, 'fox');
fill('cprop', PROPS, 'none');

function apply() {
  const w = frame();
  if (!w || !w.__emit) return;
  const comp = $('comp').value;
  const cprop = $('cprop').value;
  w.__emit({
    prop: $('prop').value,
    mode: $('mode').value,
    dir: $('dir').value,
    surface: $('surface').value,
    scale: Number($('scale').value),
    companion: comp ? { speciesId: comp, stage: 'adult', ...(cprop !== 'none' ? { prop: cprop } : {}) } : undefined,
  });
}
for (const id of ['prop', 'comp', 'cprop', 'mode', 'dir', 'surface', 'scale']) $(id).addEventListener('change', apply);
for (const b of document.querySelectorAll('[data-say]')) b.addEventListener('click', () => frame().__say?.(b.dataset.say));
for (const b of document.querySelectorAll('#tabs button')) {
  b.addEventListener('click', () => {
    for (const t of document.querySelectorAll('#tabs button')) t.setAttribute('aria-selected', String(t === b));
    for (const s of document.querySelectorAll('main > section')) s.hidden = s.id !== b.dataset.tab;
  });
}
