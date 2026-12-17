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

  // Повзун: клапоть темряви з червоними очима (дивиться праворуч)
  const blob = [
    [20, 20, 13],
    [13, 15, 8],
    [13, 26, 8],
    [27, 18, 8],
    [27, 23, 7],
    [8, 20, 6],
  ];
  g.fillStyle(COLORS.shadowRim, 0.9);
  blob.forEach(([x, y, r]) => g.fillCircle(x, y, r + 2));
  g.fillStyle(COLORS.shadow, 1);
  blob.forEach(([x, y, r]) => g.fillCircle(x, y, r));
  g.fillStyle(0xff5a3c).fillCircle(29, 16, 2.6).fillCircle(29, 24, 2.6);
  g.fillStyle(0xffd0c0).fillCircle(29.6, 16, 1).fillCircle(29.6, 24, 1);
  g.generateTexture('crawler', 40, 40);
  g.clear();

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
  g.fillStyle(COLORS.shadowRim).fillCircle(5, 5, 5);
  g.generateTexture('wisp', 10, 10);
  g.clear();

  g.destroy();
}
