// README·소개 글에 쓰는 움직이는 그림(GIF)을 앱의 실제 도트 그림에서 그대로 만든다(의존성 없음: GIF 인코더가 이 파일 안에 있다).
// 사용: npm run build 한 뒤  node scripts/make-readme-gifs.mjs   →   docs/images/gif/*.gif
//   inspect.gif  문제를 찾으면 달려가 알리고, 고치면 좋아한다(앱의 핵심 동작을 그림으로 설명한 장면. 실제 화면 녹화가 아니다)
//   growth.gif   알 → 새끼 → 성체 → 전설
//   wardrobe.gif 꾸미기(머리 장식·목 장식·효과·색)를 하나씩 입는다
//   gacha.gif    뽑기 룰렛이 돌다가 멈춘다
//   zoo.gif      동물들이 숨 쉬는 모습(히든 동물은 이름·모습을 숨겨 두므로 넣지 않는다)
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.cwd();
const load = (p) => import(pathToFileURL(path.join(root, 'dist', p)).href);
const { SPECIES, spriteSet } = await load('shared/species.js');
const out = path.join(root, 'docs', 'images', 'gif');
fs.mkdirSync(out, { recursive: true });

// ---------------------------------------------------------------- 그리기 도구
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

class Canvas {
  constructor(w, h, bg) {
    this.w = w;
    this.h = h;
    this.px = new Uint8Array(w * h * 3);
    this.fill(bg);
  }
  fill(c) {
    const [r, g, b] = hex(c);
    for (let i = 0; i < this.w * this.h; i++) {
      this.px[i * 3] = r;
      this.px[i * 3 + 1] = g;
      this.px[i * 3 + 2] = b;
    }
  }
  rect(x, y, w, h, c) {
    const [r, g, b] = hex(c);
    for (let yy = Math.max(0, y); yy < Math.min(this.h, y + h); yy++) {
      for (let xx = Math.max(0, x); xx < Math.min(this.w, x + w); xx++) {
        const i = (yy * this.w + xx) * 3;
        this.px[i] = r;
        this.px[i + 1] = g;
        this.px[i + 2] = b;
      }
    }
  }
  frame(x, y, w, h, c, t = 2) {
    this.rect(x, y, w, t, c);
    this.rect(x, y + h - t, w, t, c);
    this.rect(x, y, t, h, c);
    this.rect(x + w - t, y, t, h, c);
  }
  /** 문자 그림(rows)을 palette 색으로 scale 배로 그린다. flip 이면 좌우로 뒤집는다. */
  sprite(rows, palette, x, y, scale, flip = false) {
    rows.forEach((row, ry) => {
      for (let rx = 0; rx < row.length; rx++) {
        const col = palette[row[flip ? row.length - 1 - rx : rx]];
        if (col && col.startsWith('#')) this.rect(x + rx * scale, y + ry * scale, scale, scale, col);
      }
    });
  }
  text(str, x, y, c, scale = 2) {
    let cx = x;
    for (const ch of str.toUpperCase()) {
      const g = FONT[ch] ?? FONT[' '];
      g.split('/').forEach((line, ly) => {
        for (let lx = 0; lx < 3; lx++) if (line[lx] === '#') this.rect(cx + lx * scale, y + ly * scale, scale, scale, c);
      });
      cx += 4 * scale;
    }
  }
  textWidth(str, scale = 2) {
    return str.length * 4 * scale - scale;
  }
}

/** 3x5 글꼴(영문 대문자·숫자·몇 가지 기호) */
const FONT = {
  A: '.#./#.#/###/#.#/#.#', B: '##./#.#/##./#.#/##.', C: '.##/#../#../#../.##', D: '##./#.#/#.#/#.#/##.', E: '###/#../##./#../###',
  F: '###/#../##./#../#..', G: '.##/#../#.#/#.#/.##', H: '#.#/#.#/###/#.#/#.#', I: '###/.#./.#./.#./###', J: '..#/..#/..#/#.#/.#.',
  K: '#.#/#.#/##./#.#/#.#', L: '#../#../#../#../###', M: '#.#/###/###/#.#/#.#', N: '##./#.#/#.#/#.#/#.#', O: '.#./#.#/#.#/#.#/.#.',
  P: '##./#.#/##./#../#..', Q: '.#./#.#/#.#/##./.##', R: '##./#.#/##./#.#/#.#', S: '.##/#../.#./..#/##.', T: '###/.#./.#./.#./.#.',
  U: '#.#/#.#/#.#/#.#/###', V: '#.#/#.#/#.#/#.#/.#.', W: '#.#/#.#/###/###/#.#', X: '#.#/#.#/.#./#.#/#.#', Y: '#.#/#.#/.#./.#./.#.',
  Z: '###/..#/.#./#../###', 0: '###/#.#/#.#/#.#/###', 1: '.#./##./.#./.#./###', 2: '##./..#/.#./#../###', 3: '##./..#/.##/..#/##.',
  4: '#.#/#.#/###/..#/..#', 5: '###/#../##./..#/##.', 6: '.##/#../###/#.#/###', 7: '###/..#/.#./.#./.#.', 8: '###/#.#/###/#.#/###',
  9: '###/#.#/###/..#/##.', '!': '.#./.#./.#./.../.#.', '.': '.../.../.../.../.#.', '+': '.../.#./###/.#./...', '-': '.../.../###/.../...',
  ':': '.../.#./.../.#./...', '?': '##./..#/.#./.../.#.', ' ': '.../.../.../.../...',
};

// ---------------------------------------------------------------- GIF 인코더(GIF89a, 전체 팔레트 하나)
function quantize(frames) {
  const counts = new Map();
  for (const f of frames) {
    for (let i = 0; i < f.length; i += 3) {
      const k = (f[i] << 16) | (f[i + 1] << 8) | f[i + 2];
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  let palette = [...counts.keys()];
  const map = new Map();
  if (palette.length > 256) {
    // 색이 너무 많으면 자주 쓴 255색만 남기고 나머지는 가장 가까운 색으로 바꾼다
    palette = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 255).map(([k]) => k);
    const nearest = (k) => {
      const r = k >> 16, g = (k >> 8) & 255, b = k & 255;
      let best = 0, bd = Infinity;
      palette.forEach((p, i) => {
        const d = (r - (p >> 16)) ** 2 + (g - ((p >> 8) & 255)) ** 2 + (b - (p & 255)) ** 2;
        if (d < bd) { bd = d; best = i; }
      });
      return best;
    };
    for (const k of counts.keys()) map.set(k, nearest(k));
  } else {
    palette.forEach((k, i) => map.set(k, i));
  }
  return { palette, indexOf: (k) => map.get(k) };
}

function lzw(minCode, indices) {
  const clear = 1 << minCode;
  const eoi = clear + 1;
  let next = eoi + 1;
  let size = minCode + 1;
  let table = new Map();
  const bytes = [];
  let cur = 0, shift = 0;
  const emit = (code) => {
    cur |= code << shift;
    shift += size;
    while (shift >= 8) { bytes.push(cur & 255); cur >>>= 8; shift -= 8; }
  };
  emit(clear);
  let prefix = indices[0];
  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const hit = table.get(key);
    if (hit === undefined) {
      emit(prefix);
      if (next === 4096) {
        emit(clear);
        next = eoi + 1;
        size = minCode + 1;
        table = new Map();
      } else {
        if (next >= 1 << size) size++;
        table.set(key, next++);
      }
      prefix = k;
    } else prefix = hit;
  }
  emit(prefix);
  emit(eoi);
  if (shift > 0) bytes.push(cur & 255);
  return bytes;
}

/** frames: [{ canvas, ms }] */
function encodeGif(w, h, frames) {
  const { palette, indexOf } = quantize(frames.map((f) => f.canvas.px));
  const bits = Math.max(2, Math.ceil(Math.log2(Math.max(2, palette.length))));
  const buf = [];
  const u16 = (n) => buf.push(n & 255, (n >> 8) & 255);
  buf.push(...Buffer.from('GIF89a'));
  u16(w); u16(h);
  buf.push(0x80 | ((bits - 1) << 4) | (bits - 1), 0, 0);
  for (let i = 0; i < 1 << bits; i++) {
    const p = palette[i] ?? 0;
    buf.push(p >> 16, (p >> 8) & 255, p & 255);
  }
  buf.push(0x21, 0xff, 0x0b, ...Buffer.from('NETSCAPE2.0'), 0x03, 0x01, 0, 0, 0); // 무한 반복
  for (const f of frames) {
    buf.push(0x21, 0xf9, 0x04, 0x04);
    u16(Math.max(2, Math.round(f.ms / 10)));
    buf.push(0, 0);
    buf.push(0x2c);
    u16(0); u16(0); u16(w); u16(h);
    buf.push(0);
    const idx = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const k = (f.canvas.px[i * 3] << 16) | (f.canvas.px[i * 3 + 1] << 8) | f.canvas.px[i * 3 + 2];
      idx[i] = indexOf(k);
    }
    const minCode = Math.max(2, bits);
    buf.push(minCode);
    const data = lzw(minCode, idx);
    for (let i = 0; i < data.length; i += 255) {
      const chunk = data.slice(i, i + 255);
      buf.push(chunk.length, ...chunk);
    }
    buf.push(0);
  }
  buf.push(0x3b);
  return Buffer.from(buf);
}

/** 확인용: DEBUG_DIR 가 있으면 몇 장을 한 줄로 이어 붙인 PNG 를 거기에 쓴다(저장소에는 넣지 않는다). */
import zlib from 'node:zlib';
function debugStrip(name, w, h, frames) {
  const dir = process.env.DEBUG_DIR;
  if (!dir) return;
  const pick = [0, 0.25, 0.5, 0.75, 1].map((t) => frames[Math.min(frames.length - 1, Math.round(t * (frames.length - 1)))]);
  const W = w * pick.length, raw = Buffer.alloc((W * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (W * 3 + 1)] = 0;
    pick.forEach((f, i) => Buffer.from(f.canvas.px.buffer, f.canvas.px.byteOffset + y * w * 3, w * 3).copy(raw, y * (W * 3 + 1) + 1 + i * w * 3));
  }
  const T = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (b) => { let c = 0xffffffff; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(W, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  fs.writeFileSync(path.join(dir, name + '.png'), Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}

const save = (name, w, h, frames) => {
  const file = path.join(out, name);
  fs.writeFileSync(file, encodeGif(w, h, frames));
  debugStrip(name.replace('.gif', ''), w, h, frames);
  console.log(`${name}: ${frames.length}장, ${(fs.statSync(file).size / 1024).toFixed(0)}KB`);
};

// ---------------------------------------------------------------- 장면 공통
const NAVY = '#232640';
const INK = '#ffffff';
const GOLD = '#ffd166';
const GROUND = '#2f3358';
const sprites = (id, stage, style) => spriteSet(id, stage, style);
const frame = (set, name) => set.frames[name];

// ---------------------------------------------------------------- 1) inspect: 문제를 찾아 알리고, 고치면 좋아한다
{
  const W = 400, H = 220, S = 4, FLOOR = 170;
  const set = sprites('cat', 'adult');
  const page = (c, fixed) => {
    c.rect(210, 30, 170, 130, '#f4f1ea');
    c.rect(210, 30, 170, 14, '#c9c2b0');
    c.rect(216, 34, 6, 6, '#e5484d'); c.rect(226, 34, 6, 6, '#ffd166'); c.rect(236, 34, 6, 6, '#6fcf6a');
    c.rect(222, 54, 70, 6, '#9aa0b8'); c.rect(222, 66, 120, 4, '#c9c2b0'); c.rect(222, 74, 100, 4, '#c9c2b0');
    // 그림(이미지) 자리: 문제가 있으면 빨간 점선 틀, 고치면 초록 틀
    c.rect(222, 88, 70, 52, '#bcd6f0');
    c.rect(240, 100, 34, 28, '#7fb2e0');
    c.frame(220, 86, 74, 56, fixed ? '#6fcf6a' : '#e5484d', 2);
    c.text(fixed ? 'ALT OK' : 'NO ALT', 222, 146, fixed ? '#2f9a45' : '#e5484d', 2);
  };
  const base = (fixed) => {
    const c = new Canvas(W, H, NAVY);
    c.rect(0, FLOOR, W, H - FLOOR, GROUND);
    page(c, fixed);
    return c;
  };
  const frames = [];
  // 1) 한가롭게 서 있다
  for (let i = 0; i < 6; i++) {
    const c = base(false);
    c.sprite(frame(set, i % 2 ? 'idleB' : 'idleA'), set.palette, 20, FLOOR - 32 * S + 4, S);
    frames.push({ canvas: c, ms: 450 });
  }
  // 2) 문제를 발견하고 달려간다
  const runs = ['run1', 'run2', 'run3', 'run4'];
  let x = 20;
  for (let i = 0; x < 90; i++) {
    const c = base(false);
    c.sprite(frame(set, runs[i % 4]), set.palette, x, FLOOR - 32 * S + 4, S);
    frames.push({ canvas: c, ms: 90 });
    x += 14;
  }
  // 3) 알린다: 물음표 대신 느낌표 말풍선
  for (let i = 0; i < 8; i++) {
    const c = base(false);
    c.sprite(frame(set, i % 2 ? 'alertB' : 'alertA'), set.palette, 90, FLOOR - 32 * S + 4, S);
    c.rect(100, 14, 200, 48, '#fff8e8');
    c.frame(100, 14, 200, 48, GOLD, 3);
    c.text('! IMG HAS NO ALT', 112, 22, '#3b2f2f', 2);
    c.text('ADD ALT TEXT.', 112, 40, '#9a5a28', 2);
    frames.push({ canvas: c, ms: 300 });
  }
  // 4) 고치면 좋아한다(+XP)
  for (let i = 0; i < 8; i++) {
    const c = base(true);
    c.sprite(frame(set, i % 2 ? 'happyB' : 'happyA'), set.palette, 90, FLOOR - 32 * S + 4, S);
    c.rect(100, 14, 200, 30, '#fff8e8');
    c.frame(100, 14, 200, 30, '#6fcf6a', 3);
    c.text('FIXED! +20 XP', 112, 22, '#2f9a45', 2);
    frames.push({ canvas: c, ms: 300 });
  }
  save('inspect.gif', W, H, frames);
}

// ---------------------------------------------------------------- 2) growth: 알 → 새끼 → 성체 → 전설
{
  const W = 520, H = 220, S = 3, CELL = 120;
  const sets = [
    { label: 'EGG', set: sprites('dragon', 'egg') },
    { label: 'BABY', set: sprites('dragon', 'baby') },
    { label: 'ADULT', set: sprites('dragon', 'adult') },
    { label: 'LEGEND', set: sprites('dragon', 'legend') },
  ];
  const frames = [];
  for (let shown = 1; shown <= 4; shown++) {
    for (let t = 0; t < (shown === 4 ? 8 : 4); t++) {
      const c = new Canvas(W, H, NAVY);
      for (let i = 0; i < shown; i++) {
        const x = 10 + i * CELL;
        const s = sets[i].set;
        c.rect(x + 6, 40, 96, 120, '#2b2f55');
        c.sprite(s.frames[t % 2 ? 'idleB' : 'idleA'], s.palette, x + 6, 56, S);
        const w = c.textWidth(sets[i].label, 2);
        c.text(sets[i].label, x + 6 + Math.round((96 - w) / 2), 176, i === 3 ? GOLD : INK, 2);
        if (i < 3 && i + 1 < shown) {
          const ax = x + 106, ay = 96;
          c.rect(ax, ay, 8, 6, '#b8a77a'); c.rect(ax + 8, ay - 3, 3, 12, '#b8a77a'); c.rect(ax + 11, ay, 3, 6, '#b8a77a');
        }
      }
      c.text('LV 5 BECOMES AN ADULT. LV 10 LEGEND.', 10, 10, '#9aa0c8', 2);
      frames.push({ canvas: c, ms: shown === 4 ? 500 : 450 });
    }
  }
  save('growth.gif', W, H, frames);
}

// ---------------------------------------------------------------- 3) wardrobe: 꾸미기를 하나씩 입는다
{
  const W = 360, H = 240, S = 5;
  const items = [
    ['TOP HAT', { accessory: 'tophat' }], ['LAUREL', { accessory: 'laurel' }], ['SUNBURST CROWN', { accessory: 'sunburst' }], ['VIKING', { accessory: 'viking' }],
    ['MEDAL', { neck: 'medal' }], ['RAINBOW SCARF', { neck: 'rainbowscarf' }], ['DIAMOND', { neck: 'diamond' }],
    ['STARLIGHT AURA', { effect: 'starlight' }], ['BUBBLES', { effect: 'bubbles' }], ['PETALS', { effect: 'petals' }], ['ELECTRIC', { effect: 'electric' }],
    ['SAKURA COLOR', { variant: 'sakura' }], ['OCEAN COLOR', { variant: 'ocean' }], ['GOLD COLOR', { variant: 'gold' }],
  ];
  const frames = [];
  for (const [label, style] of items) {
    for (let t = 0; t < 4; t++) {
      const phase = t % 2;
      const set = sprites('cat', 'adult', { variant: 'default', accessory: 'none', ...style, effectPhase: phase });
      const c = new Canvas(W, H, NAVY);
      c.rect(0, 196, W, H - 196, GROUND);
      c.sprite(set.frames[phase ? 'idleB' : 'idleA'], set.palette, Math.round((W - 32 * S) / 2), 196 - 32 * S + 6, S);
      const w = c.textWidth(label, 3);
      c.text(label, Math.round((W - w) / 2), 12, GOLD, 3);
      frames.push({ canvas: c, ms: 450 });
    }
  }
  save('wardrobe.gif', W, H, frames);
}

// ---------------------------------------------------------------- 4) gacha: 룰렛
{
  const W = 400, H = 200, S = 3, CELL = 100;
  const pool = SPECIES.filter((s) => s.rarity !== 'hidden');
  const target = pool.find((s) => s.id === 'unicorn') ?? pool[pool.length - 1];
  const colors = { common: '#ffffff', uncommon: '#5fd16a', rare: '#4a9bff', special: '#b36bff', legend: '#ff9b2e' };
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  const strip = Array.from({ length: 38 }, () => pool[Math.floor(rnd() * pool.length)]);
  const stopAt = 34;
  strip[stopAt] = target;
  const cache = new Map();
  const spriteOf = (id) => cache.get(id) ?? (cache.set(id, sprites(id, 'adult')), cache.get(id));
  const frames = [];
  const total = 40;
  for (let f = 0; f <= total; f++) {
    const t = f / total;
    const pos = stopAt * (1 - (1 - t) ** 3); // 빠르게 돌다가 천천히 멈춘다
    const c = new Canvas(W, H, NAVY);
    c.rect(0, 40, W, 110, '#2b2f55');
    for (let i = 0; i < strip.length; i++) {
      const x = Math.round((i - pos) * CELL) + 100;
      if (x < -CELL || x > W) continue;
      const s = spriteOf(strip[i].id);
      c.sprite(s.frames.idleA, s.palette, x + 2, 52, S);
      c.rect(x + 4, 146, 92, 3, colors[strip[i].rarity]);
    }
    c.frame(98, 38, 104, 114, f === total ? colors.legend : GOLD, 4);
    c.text('GACHA', 14, 10, INK, 3);
    if (f === total) {
      for (let k = 0; k < 8; k++) frames.push({ canvas: c, ms: 350 });
      const c2 = new Canvas(W, H, NAVY);
      c2.px = new Uint8Array(c.px);
      c2.frame(98, 38, 104, 114, '#ffffff', 4);
      c2.text('LEGEND! UNICORN', 130, 160, colors.legend, 2);
      for (let k = 0; k < 6; k++) frames.push({ canvas: k % 2 ? c2 : c, ms: 300 });
      c.text('LEGEND! UNICORN', 130, 160, colors.legend, 2);
      frames.push({ canvas: c, ms: 1500 });
    } else frames.push({ canvas: c, ms: 60 + Math.round(t * 140) });
  }
  save('gacha.gif', W, H, frames);
}

// ---------------------------------------------------------------- 5) zoo: 동물들이 숨 쉰다
{
  const pool = SPECIES.filter((s) => s.rarity !== 'hidden');
  const cols = 9, S = 2, CELL = 64;
  const rows = Math.ceil(pool.length / cols);
  const W = cols * CELL + 16, H = rows * CELL + 16;
  const frames = [];
  for (let t = 0; t < 2; t++) {
    const c = new Canvas(W, H, NAVY);
    pool.forEach((s, i) => {
      const set = sprites(s.id, 'adult');
      c.sprite(set.frames[t ? 'idleB' : 'idleA'], set.palette, 8 + (i % cols) * CELL, 8 + Math.floor(i / cols) * CELL, S);
    });
    frames.push({ canvas: c, ms: 600 });
  }
  save('zoo.gif', W, H, frames);
}
