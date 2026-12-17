// Усі текстури малюються кодом (правило проєкту: без зовнішніх спрайтів).
import { COLORS } from './config/style.js';
import { makeRng, wobble, ink, inkRect, inkEllipse, inkLine, groundShadow } from './art.js';

// Лист (видовжена форма) — використовується і в текстурах, і в орнаменті
export function leafPoints(cx, cy, len, wid, angle, steps = 10) {
  const pts = [];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = t * len;
    const y = Math.sin(Math.PI * t) * wid * 0.5;
    pts.push({ x: cx + x * c - y * s, y: cy + x * s + y * c });
  }
  for (let i = steps - 1; i > 0; i--) {
    const t = i / steps;
    const x = t * len;
    const y = -Math.sin(Math.PI * t) * wid * 0.5;
    pts.push({ x: cx + x * c - y * s, y: cy + x * s + y * c });
  }
  return pts;
}

function radial(scene, key, size, stops) {
  const tex = scene.textures.createCanvas(key, size, size);
  const ctx = tex.getContext();
  const r = size / 2;
  const grd = ctx.createRadialGradient(r, r, 0, r, r, r);
  stops.forEach(([p, c]) => grd.addColorStop(p, c));
  ctx.fillStyle = grd;
  ctx.fillRect(0, 0, size, size);
  tex.refresh();
}

export function makeTextures(scene) {
  // Світло: рівне в центрі й довгий м'який спад до краю (безпечна межа ≈ 80 % радіуса)
  radial(scene, 'light', 512, [
    [0, 'rgba(255,255,255,1)'],
    [0.5, 'rgba(255,255,255,1)'],
    [0.66, 'rgba(255,255,255,0.9)'],
    [0.8, 'rgba(255,255,255,0.6)'],
    [0.9, 'rgba(255,255,255,0.25)'],
    [1, 'rgba(255,255,255,0)'],
  ]);
  // Теплий ореол
  radial(scene, 'glow', 256, [
    [0, 'rgba(255,255,255,0.9)'],
    [0.5, 'rgba(255,255,255,0.35)'],
    [1, 'rgba(255,255,255,0)'],
  ]);

  const g = scene.make.graphics({ add: false });
  const rng = makeRng(7);

  // Господар хутора спереду (вид 3/4): стриманий образ — лляна сорочка з тонкою вишивкою
  // на комірі й манжетах, темний повстяний капелюх, приглушений пояс, без карикатурних деталей
  const linen = 0xe9e0cc;
  const cloth = 0x4b4038;
  groundShadow(g, 18, 45, 10, 3.2, 0.3);
  inkRect(g, rng, 12.5, 35, 5, 9, cloth, { width: 1.3, amp: 0.2 }); // штани
  inkRect(g, rng, 18.5, 35, 5, 9, cloth, { width: 1.3, amp: 0.2 });
  inkEllipse(g, rng, 15, 44.3, 3.6, 2, 0x2e2118, { width: 1, amp: 0.1 }); // чоботи
  inkEllipse(g, rng, 21, 44.3, 3.6, 2, 0x2e2118, { width: 1, amp: 0.1 });
  // рукави й долоні
  ink(g, wobble([{ x: 10, y: 23 }, { x: 12.5, y: 22.5 }, { x: 11.5, y: 33 }, { x: 8.5, y: 33 }], rng, 0.2, 6), linen, { width: 1.3 });
  ink(g, wobble([{ x: 23.5, y: 22.5 }, { x: 26, y: 23 }, { x: 27.5, y: 33 }, { x: 24.5, y: 33 }], rng, 0.2, 6), linen, { width: 1.3 });
  g.fillStyle(COLORS.red, 0.85).fillRect(8.6, 31, 3, 1).fillRect(24.4, 31, 3, 1); // манжети
  inkEllipse(g, rng, 10, 34.2, 2.1, 2.1, COLORS.skin, { width: 1, amp: 0.1 });
  inkEllipse(g, rng, 26, 34.2, 2.1, 2.1, COLORS.skin, { width: 1, amp: 0.1 });
  // сорочка
  ink(g, wobble([{ x: 12, y: 22 }, { x: 24, y: 22 }, { x: 24.5, y: 36 }, { x: 11.5, y: 36 }], rng, 0.3, 6), linen, { width: 1.4 });
  g.lineStyle(1, 0xcfc4ab, 0.9).lineBetween(18, 24, 18, 32); // розріз сорочки
  g.fillStyle(COLORS.red, 0.85).fillRect(15.5, 22.4, 5, 1.2); // вишитий комір
  g.fillStyle(0x2b2420, 0.8).fillRect(16.5, 23.6, 3, 0.8);
  inkRect(g, rng, 11.5, 32.5, 13, 2.4, 0x6e3a2c, { width: 1, amp: 0.1 }); // пояс
  // голова
  inkEllipse(g, rng, 18, 16.5, 5.3, 5.8, COLORS.skin, { width: 1.3, amp: 0.15 });
  g.fillStyle(0x3d2b1f).fillRect(12.8, 13, 2, 4).fillRect(21.2, 13, 2, 4); // волосся з-під капелюха
  g.fillStyle(COLORS.ink).fillCircle(16, 16, 0.75).fillCircle(20, 16, 0.75);
  // повстяний капелюх з вузькими крисами
  inkEllipse(g, rng, 18, 12, 8.6, 2.4, 0x4a3a2c, { width: 1.3, amp: 0.15 });
  ink(g, wobble([{ x: 13.5, y: 12 }, { x: 14.5, y: 6 }, { x: 21.5, y: 6 }, { x: 22.5, y: 12 }], rng, 0.2, 5), 0x5a4836, { width: 1.3 });
  g.fillStyle(0x2e241b).fillRect(14, 10, 8, 1.3);
  g.generateTexture('player', 36, 48);
  g.clear();

  // Повзун: живий клапоть темряви (дивиться праворуч). Кадри анімації: тіло «дихає»,
  // хвости диму хвилюються, лапи-щупальця перебирають, очі тліють.
  makeCrawlerFrames(g);

  // Сутінь: висока, видовжена, з жовтими очима
  g.fillStyle(COLORS.sutinRim, 0.9).fillEllipse(24, 24, 46, 30);
  g.fillStyle(COLORS.sutin, 1).fillEllipse(24, 24, 40, 24);
  g.fillStyle(COLORS.sutin, 1).fillTriangle(4, 24, 14, 12, 14, 36);
  g.fillStyle(0xffe14a).fillEllipse(37, 18, 6, 4).fillEllipse(37, 30, 6, 4);
  g.fillStyle(0x000000).fillCircle(38, 18, 1).fillCircle(38, 30, 1);
  g.generateTexture('sutin', 48, 48);
  g.clear();

  // Діжка збоку (пузата, з обручами); порожня — темна всередині
  const barrel = (key, full) => {
    const r = makeRng(11);
    groundShadow(g, 17, 36, 14, 4, 0.28);
    const body = [];
    for (let i = 0; i <= 8; i++) {
      const t = i / 8;
      body.push({ x: 16 + (11 + 2.5 * Math.sin(Math.PI * t)), y: 8 + t * 26 });
    }
    for (let i = 8; i >= 0; i--) {
      const t = i / 8;
      body.push({ x: 16 - (11 + 2.5 * Math.sin(Math.PI * t)), y: 8 + t * 26 });
    }
    ink(g, wobble(body, r, 0.3, 6), COLORS.wood, { width: 2 });
    g.lineStyle(1.2, COLORS.woodDark, 0.7);
    [-6, 0, 6].forEach((dx) => g.lineBetween(16 + dx, 11, 16 + dx * 1.15, 33));
    g.fillStyle(COLORS.woodLight, 0.45).fillRect(8, 12, 3, 19);
    inkLine(g, r, 4, 15, 28, 15, 2.6, COLORS.woodDark, 0.3);
    inkLine(g, r, 4, 28, 28, 28, 2.6, COLORS.woodDark, 0.3);
    inkEllipse(g, r, 16, 8, 11, 3.8, full ? COLORS.woodLight : 0x2e1d10, { width: 1.8, amp: 0.2 });
    if (full) g.lineStyle(1, COLORS.woodDark, 0.6).lineBetween(8, 8, 24, 8);
    g.generateTexture(key, 34, 40);
    g.clear();
  };
  barrel('barrel', true);
  barrel('barrelEmpty', false);

  // Жбан (глечик збоку) — для HUD і рук
  g.fillStyle(COLORS.clay).fillEllipse(8, 12, 14, 12);
  g.fillStyle(COLORS.clay).fillRect(5, 2, 6, 6);
  g.fillStyle(COLORS.clayDark).fillRect(4, 1, 8, 2);
  g.lineStyle(2, COLORS.clayDark).strokeCircle(13, 7, 3);
  g.fillStyle(0xf4efe3, 0.8).fillRect(3, 11, 10, 1.5);
  g.generateTexture('jug', 16, 18);
  g.clear();

  // Вулик спереду: дашок, дощечки, льоток, ніжки
  {
    const r = makeRng(5);
    groundShadow(g, 20, 45, 16, 3.5, 0.28);
    inkRect(g, r, 9, 37, 3, 8, COLORS.woodDark, { width: 1.2, amp: 0.2 });
    inkRect(g, r, 28, 37, 3, 8, COLORS.woodDark, { width: 1.2, amp: 0.2 });
    inkRect(g, r, 6, 15, 28, 23, COLORS.hive, { width: 2, amp: 0.4 });
    g.lineStyle(1.3, COLORS.hiveDark, 0.9);
    [21, 27, 33].forEach((y) => g.lineBetween(7, y, 33, y));
    inkRect(g, r, 15, 31, 10, 3, 0x3a2414, { width: 1, amp: 0.1 });
    ink(g, wobble([{ x: 2, y: 16 }, { x: 8, y: 6 }, { x: 32, y: 6 }, { x: 38, y: 16 }], r, 0.4, 6), 0xd29a3c, { width: 2 });
    g.lineStyle(1, COLORS.hiveDark, 0.8).lineBetween(8, 11, 32, 11);
    g.generateTexture('hive', 40, 48);
    g.clear();
  }

  // Мед (стільник)
  const hex = [];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 6 + (i * Math.PI) / 3;
    hex.push({ x: 9 + 8 * Math.cos(a), y: 9 + 8 * Math.sin(a) });
  }
  g.fillStyle(COLORS.honey).fillPoints(hex, true);
  g.lineStyle(1.5, 0xa8762a).strokePoints(hex, true);
  g.fillStyle(0xfff1b8, 0.7).fillCircle(7, 7, 2.2);
  g.generateTexture('honey', 18, 18);
  g.clear();

  // Серце
  const heart = (color, key) => {
    g.fillStyle(color).fillCircle(6, 6, 5).fillCircle(14, 6, 5).fillTriangle(1.2, 8, 18.8, 8, 10, 17);
    g.generateTexture(key, 20, 18);
    g.clear();
  };
  heart(0xd7263d, 'heart');
  heart(0x4a3a3a, 'heartEmpty');

  // Частинки
  g.fillStyle(0xffffff).fillCircle(4, 4, 4);
  g.generateTexture('spark', 8, 8);
  g.clear();

  g.destroy();

  // клапоть диму від тіні — м'який, без чіткого краю
  radial(scene, 'wisp', 32, [
    [0, 'rgba(58,44,84,0.85)'],
    [0.5, 'rgba(40,30,62,0.5)'],
    [1, 'rgba(24,18,36,0)'],
  ]);
}

export const CRAWLER_FRAMES = 6;
const CW = 76;
const CH = 60;

// Хвилястий «мазок» диму: ряд кіл, що тоншають до кінця
function smokeStroke(g, x0, y0, angle, len, r0, phase, amp, color, alpha) {
  const steps = 12;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const side = Math.sin(t * 5 + phase) * amp * t;
    const x = x0 + Math.cos(angle) * len * t - Math.sin(angle) * side;
    const y = y0 + Math.sin(angle) * len * t + Math.cos(angle) * side;
    g.fillStyle(color, alpha * (1 - t * 0.6)).fillCircle(x, y, r0 * (1 - t * 0.8));
  }
}

// Вигнуте щупальце (квадратична крива), що тоншає від r0 до r1
function tendril(g, x0, y0, x1, y1, x2, y2, r0, r1, color, alpha) {
  const steps = 14;
  g.fillStyle(color, alpha);
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    const x = u * u * x0 + 2 * u * t * x1 + t * t * x2;
    const y = u * u * y0 + 2 * u * t * y1 + t * t * y2;
    g.fillCircle(x, y, r0 + (r1 - r0) * t);
  }
}

// Обрис тіні: кругла «голова» спереду (кут 0 — праворуч), позаду рване тіло, що розсипається
function crawlerBody(cx, cy, rx, ry, ph, rag) {
  const pts = [];
  const n = 40;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const back = Math.max(0, -Math.cos(a)); // 0 спереду, 1 ззаду
    const flick = 0.5 + 0.5 * Math.sin(a * 9 + ph * 2) * Math.sin(a * 4 - ph);
    const k = 1 + back * back * (0.55 + rag * flick) + 0.05 * Math.sin(a * 5 + ph);
    pts.push({ x: cx + Math.cos(a) * rx * k, y: cy + Math.sin(a) * ry * (1 - back * 0.15) });
  }
  return pts;
}

function makeCrawlerFrames(g) {
  const cx = 44;
  const cy = CH / 2;
  for (let f = 0; f < CRAWLER_FRAMES; f++) {
    const ph = (f / CRAWLER_FRAMES) * Math.PI * 2;
    const jitter = makeRng(100 + f);
    const breathe = 1 + 0.05 * Math.sin(ph);

    // хвости диму позаду
    [-0.45, 0, 0.45].forEach((spread, i) => {
      smokeStroke(g, cx - 12, cy + spread * 10, Math.PI + spread * 0.7, 26 + i * 4, 6, ph + i * 1.7, 5, 0x2a1f3d, 0.55);
    });
    // лапки-щупальця: зігнуті, тоншають до кінця, перебирають по черзі
    [-1, 1].forEach((side) => {
      [0, 1, 2].forEach((k) => {
        const step = Math.sin(ph + k * 2.1 + (side > 0 ? 0 : Math.PI));
        const bx = cx + 5 - k * 8;
        const by = cy + side * 6;
        const kx = bx + 6 + step * 3 - k * 2;
        const ky = by + side * 12;
        const fx = bx - 5 + step * 5 - k * 3;
        const fy = by + side * (19 - k * 1.5);
        tendril(g, bx, by, kx, ky, fx, fy, 2.3, 0.5, 0x140e1d, 0.9);
      });
    });

    // серпанок, напівпрозорий край, темне ядро з тонким контуром
    g.fillStyle(0x4a3d6b, 0.16).fillPoints(wobble(crawlerBody(cx - 2, cy, 23 * breathe, 19 * breathe, ph, 0.6), jitter, 2, 5), true);
    g.fillStyle(0x4a3d6b, 0.22).fillPoints(wobble(crawlerBody(cx, cy, 18 * breathe, 14 * breathe, ph, 0.5), jitter, 1.4, 5), true);
    g.fillStyle(0x3a2d52, 0.7).fillPoints(wobble(crawlerBody(cx, cy, 15 * breathe, 11.5 * breathe, ph + 0.7, 0.45), jitter, 1, 5), true);
    const core = wobble(crawlerBody(cx + 1, cy, 12 * breathe, 9.5 * breathe, ph + 1.4, 0.35), jitter, 0.6, 5);
    g.fillStyle(0x140e1d, 1).fillPoints(core, true);
    g.lineStyle(1.1, 0x07050b, 0.75).strokePoints(core, true, true);
    // ледь помітні «жилки» на спині
    g.lineStyle(1, 0x4a3d6b, 0.45);
    g.lineBetween(cx - 12, cy - 2, cx - 2, cy - 4).lineBetween(cx - 11, cy + 3, cx - 1, cy + 2);

    // очі: тліюче світло, світла серцевина, зіниця-щілина; в одному кадрі мружиться
    const blink = f === 3 ? 0.3 : 1;
    [-4, 4].forEach((dy) => {
      const ex = cx + 7;
      const ey = cy + dy;
      g.fillStyle(0xff9b3d, 0.25).fillCircle(ex, ey, 4.5);
      g.fillStyle(0xffc96b, 0.95).fillEllipse(ex, ey, 4.6, 3.4 * blink);
      g.fillStyle(0xfff0c2, 1).fillEllipse(ex + 0.5, ey, 2.2, 1.7 * blink);
      g.fillStyle(0x1a0d0d, 1).fillRect(ex + 0.1, ey - 1.4 * blink, 0.9, 2.8 * blink);
    });
    g.generateTexture(`crawler${f}`, CW, CH);
    g.clear();
  }
}
