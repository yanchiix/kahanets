// Хутір: земля, стежки, будівлі, діжки, вулики. Усе малюється кодом у мальованому стилі (вид 3/4).
import Phaser from 'phaser';
import { BALANCE } from '../config/balance.js';
import { COLORS, DEPTH, LABEL_STYLE } from '../config/style.js';
import { leafPoints } from '../textures.js';
import {
  makeRng,
  wobble,
  ink,
  inkRect,
  inkEllipse,
  inkLine,
  blobPts,
  groundShadow,
  ySortDepth,
  INK_SCALE,
} from '../art.js';

const M = BALANCE.map;
const W = BALANCE.world.width;
const H = BALANCE.world.height;
const C = COLORS;

export default class Farm {
  constructor(scene) {
    this.scene = scene;
    this.rng = makeRng(2026);
    this.colliders = scene.physics.add.staticGroup();

    this.baked = []; // статична графіка, яку після малювання «запікаємо» в текстури
    this.buildPaths();
    const ground = this.staticGfx(DEPTH.ground, [0, 0, W, H]);
    this.drawGround(ground);
    this.drawFence();

    M.buildings.forEach((b) => this.drawBuilding(b));
    this.drawWell();
    this.drawOven();
    this.drawTrees();
    this.drawSunflowers();
    this.drawLampStand();
    this.drawDecor();

    this.label(M.well.x, M.well.y - 88, 'Колодязь');
    this.label(M.orchardLabel.x, M.orchardLabel.y, 'Садок');
    this.label(M.apiary.x, M.apiary.y, 'Пасіка');
    this.label(26, H / 2, 'Левада', -90);
    this.label(W / 2 + 200, H - 22, 'Левада');

    this.createBarrels();
    this.createHives();
    this.bees = scene.add.graphics().setDepth(DEPTH.labels - 0.5);
    this.bake();
  }

  // ---------- службове ----------

  // Graphics у WebGL перемальовує всі фігури щокадру, тому статичне малюємо один раз:
  // кожен об'єкт — у власну RenderTexture розміром зі свою рамку box = [x, y, w, h]
  staticGfx(depth, box) {
    const g = this.scene.add.graphics().setDepth(depth);
    this.baked.push({ g, box });
    return g;
  }

  objGfx(baseY, box) {
    return this.staticGfx(ySortDepth(DEPTH.objects, baseY), box);
  }

  bake() {
    this.baked.forEach(({ g, box }) => {
      const [x, y, w, h] = box.map(Math.round);
      const rt = this.scene.add.renderTexture(x, y, w, h).setOrigin(0).setDepth(g.depth);
      rt.draw(g, -x, -y);
      g.destroy();
    });
    this.baked = [];
  }

  label(x, y, text, angle = 0) {
    return this.scene.add.text(x, y, text, LABEL_STYLE).setOrigin(0.5).setDepth(DEPTH.labels).setAngle(angle);
  }

  addCollider(x, y, w, h) {
    const z = this.scene.add.zone(x, y, w, h);
    this.colliders.add(z);
    return z;
  }

  // ---------- земля ----------

  // Вигнуті стежки від подвір'я (квадратичні криві з випадковим вигином)
  buildPaths() {
    const r = this.rng;
    const L = M.lamp;
    const targets = [
      ...BALANCE.barrels.map((b) => ({ x: b.x, y: b.y + 14 })),
      { x: M.well.x + 10, y: M.well.y + 34 },
      { x: M.hives[0].x + 18, y: M.hives[0].y + 42 }, // одна стежка до пасіки
    ];
    this.pathSamples = [];
    this.paths = targets.map((t) => {
      const mx = (L.x + t.x) / 2;
      const my = (L.y + t.y) / 2;
      const len = Math.hypot(t.x - L.x, t.y - L.y);
      const nx = -(t.y - L.y) / len;
      const ny = (t.x - L.x) / len;
      const bend = r.range(-0.18, 0.18) * len;
      const cx = mx + nx * bend;
      const cy = my + ny * bend;
      const pts = [];
      const n = Math.ceil(len / 6);
      for (let i = 0; i <= n; i++) {
        const k = i / n;
        const x = (1 - k) * (1 - k) * L.x + 2 * (1 - k) * k * cx + k * k * t.x;
        const y = (1 - k) * (1 - k) * L.y + 2 * (1 - k) * k * cy + k * k * t.y;
        pts.push({ x, y });
        this.pathSamples.push({ x, y });
      }
      return pts;
    });
  }

  nearPath(x, y, d) {
    return this.pathSamples.some((p) => Math.abs(p.x - x) < d && Math.abs(p.y - y) < d);
  }

  drawGround(g) {
    const r = this.rng;
    g.fillStyle(C.grass).fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      g.fillStyle(r() < 0.5 ? C.grassLight : C.grassDark, 0.35);
      g.fillPoints(blobPts(r.range(0, W), r.range(0, H), r.range(30, 90), r.range(14, 36), r, 0.2, 18), true);
    }

    // Левада за тином — трохи темніша
    const { leftX, bottomY } = M.fence;
    g.fillStyle(C.levada, 0.7).fillRect(0, 0, leftX - 4, H).fillRect(0, bottomY + 4, W, H - bottomY);

    // Подвір'я й стежки: м'який напівпрозорий край, потім заливка — усе зливається в одну форму.
    // Біля подвір'я стежка розширюється (плавний перехід), до кінця звужується, краї хвилясті.
    const L = M.lamp;
    const yard = blobPts(L.x, L.y + 4, M.yardRadius + 8, M.yardRadius * 0.92, r, 0.1, 48);
    const yardOut = yard.map((p) => ({ x: L.x + (p.x - L.x) * 1.04, y: L.y + 4 + (p.y - L.y - 4) * 1.05 }));
    const pathWidth = this.paths.map((pts) => {
      const ph1 = r() * 6;
      const ph2 = r() * 6;
      return pts.map((p, i) => {
        const k = i / (pts.length - 1);
        const d = Math.hypot(p.x - L.x, p.y - L.y);
        const flare = 16 * Math.max(0, Math.min(1, 1 - (d - M.yardRadius) / 90));
        const taper = k > 0.85 ? 1 - (k - 0.85) * 1.6 : 1;
        return (12 + flare) * taper + Math.sin(i * 0.22 + ph1) * 1.4 + Math.sin(i * 0.61 + ph2) * 0.8;
      });
    });
    const stamp = (extra, color, alpha) => {
      g.fillStyle(color, alpha);
      this.paths.forEach((pts, pi) => pts.forEach((p, i) => g.fillCircle(p.x, p.y, pathWidth[pi][i] + extra)));
    };
    g.fillStyle(C.pathEdge, 0.3).fillPoints(yardOut, true);
    stamp(4, C.pathEdge, 0.18);
    stamp(2, C.pathEdge, 0.3);
    g.fillStyle(C.path).fillPoints(yard, true);
    stamp(0, C.path, 1);

    // крапинки й камінці на землі
    for (let i = 0; i < 140; i++) {
      const p = r() < 0.5 ? this.pathSamples[r.int(0, this.pathSamples.length - 1)] : null;
      const a = r() * Math.PI * 2;
      const d = r() * M.yardRadius * 0.9;
      const x = p ? p.x + r.range(-8, 8) : L.x + Math.cos(a) * d;
      const y = p ? p.y + r.range(-8, 8) : L.y + Math.sin(a) * d;
      g.fillStyle(r() < 0.7 ? C.pathSpeck : C.stone, 0.8).fillEllipse(x, y, r.range(2, 5), r.range(1.5, 3));
    }

    // пучки трави (оминаємо стежки й подвір'я)
    for (let i = 0; i < 520; i++) {
      const x = r.range(0, W);
      const y = r.range(0, H);
      // трава заходить на краї стежок — межа виглядає природніше
      if (this.nearPath(x, y, 9) || Math.hypot(x - L.x, y - L.y) < M.yardRadius - 4) continue;
      g.lineStyle(1.4, r() < 0.8 ? C.grassTuft : C.grassLight, 0.9);
      const h = r.range(4, 8);
      g.lineBetween(x, y, x - 3, y - h).lineBetween(x + 2, y, x + 2, y - h - 2).lineBetween(x + 4, y, x + 7, y - h);
    }

    // опале листя
    for (let i = 0; i < 70; i++) {
      const x = r.range(0, W);
      const y = r.range(70, H);
      g.fillStyle([C.autumn, C.honey, 0xc2602e][r.int(0, 2)], 0.9);
      g.fillPoints(leafPoints(x, y, r.range(6, 9), r.range(3, 4.5), r() * Math.PI * 2, 6), true);
    }
  }

  // ---------- тин ----------

  drawFence() {
    const r = this.rng;
    const { leftX, bottomY, topY } = M.fence;

    // лівий тин (видно «згори» — як драбинка)
    const gl = this.staticGfx(DEPTH.decor, [leftX - 20, topY - 20, 40, bottomY - topY + 40]);
    inkLine(gl, r, leftX - 4, topY, leftX - 4, bottomY, 3, C.wood, 1);
    inkLine(gl, r, leftX + 4, topY, leftX + 4, bottomY, 3, C.wood, 1);
    for (let y = topY; y <= bottomY; y += 24) {
      inkRect(gl, r, leftX - 7, y - 3, 14, 5, C.woodLight, { width: 1.5, amp: 0.4 });
    }

    // нижній тин (вид спереду): кілки, дві жердини, лозове плетіння
    const gb = this.objGfx(bottomY + 4, [0, bottomY - 44, W, 60]);
    gb.lineStyle(1.6, C.woodDark, 0.8);
    for (let x = leftX; x < W; x += 7) gb.lineBetween(x, bottomY - 15, x + 4, bottomY - 5);
    inkLine(gb, r, leftX, bottomY - 16, W, bottomY - 16, 4, C.woodLight, 1);
    inkLine(gb, r, leftX, bottomY - 5, W, bottomY - 5, 4, C.wood, 1);
    for (let x = leftX; x <= W; x += 30) {
      const h = r.range(24, 30);
      inkRect(gb, r, x - 3, bottomY + 4 - h, 6, h, C.wood, { width: 1.6, amp: 0.4, seg: 8 });
    }
  }

  // ---------- будівлі ----------

  drawBuilding(b) {
    const x0 = b.x - b.w / 2;
    const x1 = b.x + b.w / 2;
    const y0 = b.y - b.h / 2;
    const y1 = b.y + b.h / 2;
    const g = this.objGfx(y1, [x0 - 40, y0 - 110, x1 - x0 + 80, y1 - y0 + 140]);
    this.addCollider(b.x, b.y, b.w, b.h);
    let top = y0;

    if (b.kind === 'hata') top = this.drawHata(g, x0, x1, y0, y1, b.x);
    else if (b.kind === 'barn') top = this.drawBarn(g, x0, x1, y0, y1, b.x);
    else if (b.kind === 'shed') top = this.drawShed(g, x0, x1, y0, y1, b.x);
    else if (b.kind === 'cellar') top = this.drawCellar(g, b);

    this.label(b.x, top - 14, b.label);
  }

  // Солом'яна стріха: нерівний многокутник, ряди соломи й хвиляста нижня кромка
  thatch(g, outline, yTop, yBot, opts = {}) {
    const r = this.rng;
    ink(g, wobble(outline, r, 1.2, 9), opts.color ?? C.straw, { width: 2.8 });
    const xs = outline.map((p) => p.x);
    const xMin = Math.min(...xs);
    const xMax = Math.max(...xs);
    // ряди соломи
    const rows = opts.rows ?? 4;
    for (let k = 1; k < rows; k++) {
      const y = yTop + ((yBot - yTop) * k) / rows;
      const inset = opts.inset ? opts.inset(y) : 6;
      g.lineStyle(1.6, C.strawDark, 0.55);
      const pts = [];
      for (let x = xMin + inset; x <= xMax - inset; x += 8) pts.push({ x, y: y + Math.sin(x * 0.35) * 1.6 });
      if (pts.length > 1) g.strokePoints(pts, false);
    }
    // окремі соломинки
    for (let i = 0; i < (xMax - xMin) * (yBot - yTop) * 0.045; i++) {
      const y = r.range(yTop + 6, yBot - 6);
      const inset = (opts.inset ? opts.inset(y) : 6) + 3;
      const x = r.range(xMin + inset, xMax - inset);
      const dx = opts.slant ? opts.slant(x) : 0;
      g.lineStyle(1.1, r() < 0.6 ? C.strawDark : C.strawLight, 0.75);
      g.lineBetween(x, y, x + dx, y + r.range(5, 9));
    }
  }

  drawHata(g, x0, x1, y0, y1, cx) {
    const r = this.rng;
    const wallTop = y1 - 62;
    groundShadow(g, cx + 6, y1 + 2, (x1 - x0) / 2 + 14, 9, 0.22);

    // біла стіна з призьбою
    inkRect(g, r, x0, wallTop, x1 - x0, y1 - wallTop, C.wall, { width: 2.6, amp: 1 });
    g.fillStyle(C.wallShade, 0.9).fillRect(x0 + 2, wallTop + 2, x1 - x0 - 4, 9);
    inkRect(g, r, x0 - 2, y1 - 9, x1 - x0 + 4, 9, C.red, { width: 2, amp: 0.5 });

    // вікна з блакитними віконницями
    [x0 + 30, x1 - 64].forEach((wx) => {
      const wy = wallTop + 18;
      inkRect(g, r, wx - 8, wy - 1, 8, 28, C.window, { width: 1.6, amp: 0.3 });
      inkRect(g, r, wx + 34, wy - 1, 8, 28, C.window, { width: 1.6, amp: 0.3 });
      inkRect(g, r, wx, wy, 34, 26, 0xa9d3e6, { width: 2, amp: 0.4 });
      g.fillStyle(C.windowDark, 0.5).fillRect(wx + 2, wy + 2, 14, 10);
      inkLine(g, r, wx + 17, wy, wx + 17, wy + 26, 2.2, C.woodDark, 0.2);
      inkLine(g, r, wx, wy + 13, wx + 34, wy + 13, 2.2, C.woodDark, 0.2);
    });

    // двері
    const dx = cx - 15;
    ink(g, wobble([{ x: dx, y: y1 - 9 }, { x: dx, y: wallTop + 16 }, { x: dx + 15, y: wallTop + 10 }, { x: dx + 30, y: wallTop + 16 }, { x: dx + 30, y: y1 - 9 }], r, 0.5, 8), C.wood, { width: 2.4 });
    g.lineStyle(1.2, C.woodDark, 0.8);
    [8, 15, 22].forEach((o) => g.lineBetween(dx + o, wallTop + 16, dx + o, y1 - 10));
    g.fillStyle(C.honey).fillCircle(dx + 24, (wallTop + y1) / 2 + 2, 2);

    // народний розпис: червоні квіти-тюльпани між вікнами й дверима
    [x0 + 14, x0 + 82, x1 - 82, x1 - 14].forEach((fx) => this.tulip(g, fx, wallTop + 32));

    // стріха (чотирисхила) і комин
    const roofBot = wallTop + 6;
    const roofTop = y0 - 44;
    const outline = [
      { x: x0 - 16, y: roofBot },
      { x: x0 + 26, y: roofTop },
      { x: x1 - 26, y: roofTop },
      { x: x1 + 16, y: roofBot },
    ];
    // хвиляста нижня кромка
    for (let x = x1 + 10; x > x0 - 10; x -= 12) outline.splice(outline.length, 0, { x, y: roofBot + 3 + Math.sin(x * 0.5) * 2 });
    const inset = (y) => 16 + (42 * (roofBot - y)) / (roofBot - roofTop);
    this.thatch(g, outline, roofTop, roofBot, { rows: 4, inset: (y) => inset(y) - 14 });
    // гребінь
    inkRect(g, r, x0 + 22, roofTop - 6, x1 - x0 - 44, 9, C.strawDark, { width: 2.2, amp: 0.6 });
    for (let x = x0 + 30; x < x1 - 26; x += 22) {
      inkLine(g, r, x - 5, roofTop - 12, x + 5, roofTop + 4, 2.4, C.wood, 0.3);
      inkLine(g, r, x + 5, roofTop - 12, x - 5, roofTop + 4, 2.4, C.wood, 0.3);
    }
    inkLine(g, r, x0 + 18, roofTop - 6, x1 - 18, roofTop - 6, 3, C.woodDark, 0.5);
    inkRect(g, r, cx + 44, roofTop - 22, 16, 26, C.wall, { width: 2.2, amp: 0.4 });
    inkRect(g, r, cx + 42, roofTop - 26, 20, 6, C.wallShade, { width: 2, amp: 0.3 });
    return roofTop - 22;
  }

  tulip(g, x, y) {
    g.lineStyle(1.6, 0x4f7a32).lineBetween(x, y + 4, x, y + 16);
    g.fillStyle(0x5f8a3a).fillPoints(leafPoints(x, y + 13, 9, 4, -2.4, 6), true).fillPoints(leafPoints(x, y + 13, 9, 4, -0.7, 6), true);
    g.fillStyle(C.red);
    g.fillPoints(leafPoints(x, y + 5, 10, 5, -Math.PI / 2, 6), true);
    g.fillPoints(leafPoints(x, y + 5, 9, 4.5, -Math.PI / 2 - 0.6, 6), true);
    g.fillPoints(leafPoints(x, y + 5, 9, 4.5, -Math.PI / 2 + 0.6, 6), true);
    g.fillStyle(C.honey).fillCircle(x, y + 1, 1.6);
  }

  drawBarn(g, x0, x1, y0, y1, cx) {
    const r = this.rng;
    const wallTop = y1 - 54;
    groundShadow(g, cx + 6, y1 + 2, (x1 - x0) / 2 + 12, 8, 0.22);
    // дощата стіна з воротами
    inkRect(g, r, x0, wallTop, x1 - x0, y1 - wallTop, C.wood, { width: 2.6, amp: 0.8 });
    g.lineStyle(1.3, C.woodDark, 0.75);
    for (let x = x0 + 10; x < x1; x += 11) g.lineBetween(x, wallTop + 4, x + r.range(-1, 1), y1 - 2);
    inkRect(g, r, cx - 30, wallTop + 12, 60, y1 - wallTop - 12, C.woodLight, { width: 2.2, amp: 0.4 });
    inkLine(g, r, cx, wallTop + 12, cx, y1, 2, C.woodDark, 0.2);
    inkLine(g, r, cx - 30, wallTop + 14, cx, y1, 1.8, C.woodDark, 0.3);
    inkLine(g, r, cx + 30, wallTop + 14, cx, y1, 1.8, C.woodDark, 0.3);
    // двосхила стріха з гребенем по центру
    const roofTop = y0 - 20;
    const roofBot = wallTop + 8;
    const outline = [
      { x: x0 - 18, y: roofBot },
      { x: x0 - 12, y: roofTop + 60 },
      { x: x0 - 2, y: roofTop + 18 },
      { x: x0 + 14, y: roofTop + 4 },
      { x: cx, y: roofTop },
      { x: x1 - 14, y: roofTop + 4 },
      { x: x1 + 2, y: roofTop + 18 },
      { x: x1 + 12, y: roofTop + 60 },
      { x: x1 + 18, y: roofBot },
    ];
    for (let x = x1 + 12; x > x0 - 12; x -= 12) outline.push({ x, y: roofBot + 3 + Math.sin(x * 0.5) * 2.5 });
    this.thatch(g, outline, roofTop + 4, roofBot, {
      rows: 5,
      color: C.straw,
      inset: (y) => (y < roofTop + 20 ? 18 : 2),
      slant: (x) => (x < cx ? -2 : 2),
    });
    inkLine(g, r, cx, roofTop + 2, cx, roofBot - 2, 4, C.strawDark, 0.6);
    inkRect(g, r, cx - 34, roofTop - 6, 68, 9, C.strawDark, { width: 2.2, amp: 0.5 });
    return roofTop - 12;
  }

  drawShed(g, x0, x1, y0, y1, cx) {
    const r = this.rng;
    const wallTop = y1 - 60;
    groundShadow(g, cx + 6, y1 + 2, (x1 - x0) / 2 + 12, 8, 0.22);
    inkRect(g, r, x0, wallTop, x1 - x0, y1 - wallTop, C.woodLight, { width: 2.6, amp: 0.8 });
    g.lineStyle(1.3, C.woodDark, 0.7);
    for (let x = x0 + 11; x < x1; x += 12) g.lineBetween(x, wallTop + 3, x + r.range(-1, 1), y1 - 2);
    // двері з завісами й кільцем
    inkRect(g, r, cx - 17, wallTop + 14, 34, y1 - wallTop - 14, C.wood, { width: 2.2, amp: 0.4 });
    g.lineStyle(1.2, C.woodDark, 0.8).lineBetween(cx - 6, wallTop + 16, cx - 6, y1 - 2).lineBetween(cx + 5, wallTop + 16, cx + 5, y1 - 2);
    inkRect(g, r, cx - 19, wallTop + 22, 22, 4, 0x3a3530, { width: 1, amp: 0.2 });
    inkRect(g, r, cx - 19, y1 - 14, 22, 4, 0x3a3530, { width: 1, amp: 0.2 });
    g.lineStyle(2, C.honey).strokeCircle(cx + 10, (wallTop + y1) / 2 + 6, 3);
    // дощатий дах
    const roofTop = y0 - 12;
    const roofBot = wallTop + 6;
    const roof = [
      { x: x0 - 12, y: roofBot },
      { x: x0 + 2, y: roofTop },
      { x: x1 - 2, y: roofTop },
      { x: x1 + 12, y: roofBot },
    ];
    ink(g, wobble(roof, r, 0.8, 9), 0x7a4c2a, { width: 2.8 });
    g.lineStyle(1.5, C.woodDark, 0.85);
    for (let i = 1; i < 11; i++) {
      const t = i / 11;
      g.lineBetween(x0 + 2 + (x1 - x0 - 4) * t, roofTop + 2, x0 - 12 + (x1 - x0 + 24) * t, roofBot - 2);
    }
    inkRect(g, r, x0 - 2, roofTop - 5, x1 - x0 + 4, 7, C.woodDark, { width: 2, amp: 0.3 });
    return roofTop - 5;
  }

  drawCellar(g, b) {
    const r = this.rng;
    // земляний пагорб: насип землі з нерівною шапкою трави зверху
    const base = b.y + b.h / 2;
    const hw = b.w / 2 + 12;
    const hh = b.h - 4;
    groundShadow(g, b.x + 4, base - 1, hw + 4, 7, 0.24);
    const surf = (t) => base - hh * Math.pow(Math.sin(Math.PI * t), 0.75);
    const mound = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      mound.push({ x: b.x - hw + 2 * hw * t, y: surf(t) + r.range(-1.2, 1.2) });
    }
    mound.push({ x: b.x + hw * 0.6, y: base + 2 }, { x: b.x - hw * 0.6, y: base + 2 });
    ink(g, mound, 0x8f6e45, { width: 2.4 });
    for (let i = 0; i < 26; i++) {
      const t = r.range(0.08, 0.92);
      const y = r.range(surf(t) + 6, base - 2);
      g.fillStyle(r() < 0.6 ? 0x6f5232 : 0xa88658, 0.8).fillEllipse(b.x - hw + 2 * hw * t, y, r.range(2, 4.5), r.range(1.5, 3));
    }
    // трав'яна шапка: верх повторює схил, нижній край нерівний
    const cap = [];
    for (let i = 1; i <= 19; i++) {
      const t = i / 20;
      cap.push({ x: b.x - hw + 2 * hw * t, y: surf(t) - 1 });
    }
    for (let i = 19; i >= 1; i--) {
      const t = i / 20;
      const s = surf(t);
      const drop = Math.min(base - s - 6, 14 + hh * 0.38 * Math.sin(Math.PI * t) + r.range(-4, 5));
      cap.push({ x: b.x - hw + 2 * hw * t, y: s + Math.max(4, drop) });
    }
    g.fillStyle(0x7f9147).fillPoints(cap, true);
    g.fillStyle(0x95a456, 0.8).fillPoints(blobPts(b.x - 14, surf(0.42) + 9, hw * 0.4, 7, r, 0.2, 14), true);
    g.lineStyle(1.2, C.grassTuft, 0.95);
    for (let i = 0; i < 30; i++) {
      const t = r.range(0.1, 0.9);
      const x = b.x - hw + 2 * hw * t;
      const y = surf(t) + r.range(4, 18);
      g.lineBetween(x, y, x - 2, y - 5).lineBetween(x + 2, y, x + 3, y - 6);
    }
    g.lineStyle(Math.max(0.8, 2.4 * INK_SCALE), C.ink).strokePoints(mound.slice(0, 21), false);
    // кам'яна арка з дверима
    const dx = b.x + 8;
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI + (i / 6) * Math.PI;
      inkEllipse(g, r, dx + Math.cos(a) * 18, base - 16 + Math.sin(a) * 20, 6, 5, i % 2 ? C.stone : C.stoneDark, { width: 1.4, amp: 0.3 });
    }
    ink(g, wobble([{ x: dx - 12, y: base }, { x: dx - 12, y: base - 18 }, { x: dx, y: base - 28 }, { x: dx + 12, y: base - 18 }, { x: dx + 12, y: base }], r, 0.4, 6), C.wood, { width: 2 });
    g.lineStyle(1.1, C.woodDark, 0.8).lineBetween(dx - 4, base - 24, dx - 4, base).lineBetween(dx + 4, base - 24, dx + 4, base);
    [-30, -22, 28, 34].forEach((o, i) => inkEllipse(g, r, dx + o, base - 2 - (i % 2) * 2, 5, 3.5, C.stone, { width: 1.3, amp: 0.3 }));
    return b.y - b.h / 2 - 16;
  }

  // ---------- колодязь, піч, дерева, соняшники ----------

  drawWell() {
    const r = this.rng;
    const { x, y, r: R } = M.well;
    this.addCollider(x, y, R * 2, R * 2);
    const g = this.objGfx(y + R, [x - 64, y - 100, 140, 150]);
    groundShadow(g, x + 4, y + R, R + 8, 7, 0.24);
    // стовпи
    inkRect(g, r, x - R - 1, y - 58, 6, 58, C.wood, { width: 2, amp: 0.4 });
    inkRect(g, r, x + R - 5, y - 58, 6, 58, C.wood, { width: 2, amp: 0.4 });
    // кам'яний зруб
    inkRect(g, r, x - R, y - 6, R * 2, R + 6, C.stone, { width: 2.4, amp: 0.6 });
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < 4; k++) {
        const sx = x - R + 2 + k * 13 + (row % 2) * 6;
        if (sx > x + R - 8) continue;
        inkRect(g, r, sx, y - 3 + row * 9, 11, 7, row % 2 ? C.stone : 0xa39d90, { width: 1, amp: 0.3 });
      }
    }
    inkEllipse(g, r, x, y - 6, R + 1, 8, C.stoneDark, { width: 2.2, amp: 0.4 });
    g.fillStyle(C.water).fillEllipse(x, y - 5, R * 1.5, 9);
    // вал з мотузкою і відро
    inkRect(g, r, x - R + 2, y - 40, R * 2 - 4, 7, C.woodLight, { width: 1.8, amp: 0.3 });
    g.lineStyle(1.4, 0xe2c88a).lineBetween(x - 4, y - 36, x - 4, y - 22);
    inkRect(g, r, x - 10, y - 24, 12, 10, C.wood, { width: 1.6, amp: 0.3 });
    inkLine(g, r, x + R + 1, y - 37, x + R + 10, y - 30, 2.4, C.woodDark, 0.2);
    // дашок
    const roof = [
      { x: x - R - 12, y: y - 52 },
      { x: x - R + 2, y: y - 74 },
      { x: x + R - 2, y: y - 74 },
      { x: x + R + 12, y: y - 52 },
    ];
    ink(g, wobble(roof, r, 0.6, 8), 0x7a4c2a, { width: 2.6 });
    g.lineStyle(1.3, C.woodDark, 0.8);
    for (let i = 1; i < 7; i++) {
      const t = i / 7;
      g.lineBetween(x - R + 2 + (R * 2 - 4) * t, y - 72, x - R - 12 + (R * 2 + 24) * t, y - 54);
    }
  }

  drawOven() {
    const r = this.rng;
    const { x, y, r: R } = M.oven;
    this.addCollider(x, y, R * 2, R * 2);
    const base = y + R;
    const g = this.objGfx(base, [x - 44, y - 70, 92, 110]);
    groundShadow(g, x + 4, base, R + 6, 6, 0.24);
    const dome = [];
    for (let i = 0; i <= 16; i++) {
      const a = Math.PI + (i / 16) * Math.PI;
      dome.push({ x: x + Math.cos(a) * (R + 2), y: base - 4 + Math.sin(a) * (R * 1.7) });
    }
    ink(g, wobble(dome, r, 0.6, 7), C.wall, { width: 2.6 });
    inkRect(g, r, x - R - 4, base - 6, R * 2 + 8, 7, C.wallShade, { width: 2, amp: 0.4 });
    ink(g, wobble([{ x: x - 11, y: base - 6 }, { x: x - 11, y: base - 16 }, { x: x, y: base - 22 }, { x: x + 11, y: base - 16 }, { x: x + 11, y: base - 6 }], r, 0.3, 5), 0x2a2420, { width: 1.8 });
    inkRect(g, r, x + 8, base - R * 1.7 - 12, 9, 14, C.wall, { width: 1.8, amp: 0.3 });
    this.tulip(g, x - 1, base - 36);
  }

  drawTrees() {
    const r = this.rng;
    M.trees.forEach(({ x, y }) => {
      this.addCollider(x, y, M.treeTrunk * 2, M.treeTrunk * 2);
      const g = this.objGfx(y + 6, [x - 56, y - 100, 112, 124]);
      const R = M.treeR;
      groundShadow(g, x + 4, y + 6, R * 0.85, 7, 0.26);
      // стовбур і гілки
      ink(g, wobble([{ x: x - 7, y: y + 6 }, { x: x - 4, y: y - 30 }, { x: x + 4, y: y - 30 }, { x: x + 7, y: y + 6 }], r, 0.6, 6), C.woodDark, { width: 2.2 });
      inkLine(g, r, x, y - 20, x - 14, y - 36, 3, C.woodDark, 0.4);
      inkLine(g, r, x, y - 22, x + 13, y - 38, 3, C.woodDark, 0.4);
      // крона з купок листя: нерівний край, тінь знизу, світло зверху
      const cy = y - 46;
      const clumps = [];
      for (let i = 0; i < 13; i++) {
        const a = (i / 13) * Math.PI * 2 + r.range(-0.2, 0.2);
        const d = r.range(0.45, 0.8);
        clumps.push({ x: x + Math.cos(a) * (R + 4) * d, y: cy + Math.sin(a) * (R - 2) * d, s: r.range(10, 15) });
      }
      clumps.push({ x, y: cy, s: R * 0.7 });
      const clumpPts = (c, grow) => blobPts(c.x, c.y, c.s + grow, (c.s + grow) * 0.88, r, 0.22, 14);
      g.fillStyle(C.ink, 0.85);
      clumps.forEach((c) => g.fillPoints(clumpPts(c, 1.6), true)); // спільний контур
      g.fillStyle(C.leafDark);
      clumps.forEach((c) => g.fillPoints(clumpPts(c, 0), true));
      g.fillStyle(C.leaf);
      clumps.forEach((c) => {
        if (c.y < cy + 8) g.fillPoints(blobPts(c.x - 2, c.y - 3, c.s * 0.75, c.s * 0.62, r, 0.25, 12), true);
      });
      g.fillStyle(C.leafLight, 0.7);
      clumps.forEach((c) => {
        if (c.y < cy - 6 && c.x < x + 6) g.fillPoints(blobPts(c.x - 3, c.y - 4, c.s * 0.38, c.s * 0.3, r, 0.3, 10), true);
      });
      for (let i = 0; i < 9; i++) {
        const ax = x + r.range(-R + 6, R - 6);
        const ay = cy + r.range(-R + 8, R - 6);
        g.fillStyle(C.apple).fillCircle(ax, ay, 3.2);
        g.lineStyle(1, C.ink, 0.8).strokeCircle(ax, ay, 3.2);
        g.fillStyle(0xffffff, 0.6).fillCircle(ax - 1, ay - 1, 0.9);
      }
    });
  }

  drawSunflowers() {
    const r = this.rng;
    M.sunflowers.forEach(({ x, y }) => {
      const g = this.objGfx(y + 18, [x - 24, y - 24, 48, 50]);
      inkLine(g, r, x, y + 18, x, y, 2.4, 0x4f7a32, 0.4);
      g.fillStyle(0x5f8a3a).fillPoints(leafPoints(x, y + 12, 10, 5, -0.4, 6), true).fillPoints(leafPoints(x, y + 8, 10, 5, Math.PI + 0.4, 6), true);
      for (let i = 0; i < 12; i++) {
        g.fillStyle(i % 2 ? 0xf5c518 : 0xe8a917).fillPoints(leafPoints(x, y - 2, 9, 4.5, (i / 12) * Math.PI * 2, 6), true);
      }
      inkEllipse(g, r, x, y - 2, 4.5, 4.5, 0x5a3a1a, { width: 1.4, amp: 0.2 });
    });
  }

  // Каганець на пеньку (вогонь і світло з'являться на етапі 2)
  drawLampStand() {
    const r = this.rng;
    const { x, y } = M.lamp;
    this.addCollider(x, y + 4, 34, 22);
    const g = this.objGfx(y + 14, [x - 44, y - 44, 92, 72]);
    groundShadow(g, x + 3, y + 14, 24, 6, 0.26);
    inkRect(g, r, x - 18, y - 6, 36, 20, C.wood, { width: 2.4, amp: 0.5 });
    g.lineStyle(1.2, C.woodDark, 0.8).lineBetween(x - 8, y - 2, x - 9, y + 12).lineBetween(x + 7, y - 3, x + 8, y + 12);
    inkEllipse(g, r, x, y - 6, 18, 6, C.woodLight, { width: 2.2, amp: 0.3 });
    g.lineStyle(1, C.woodDark, 0.6).strokeEllipse(x, y - 6, 20, 6).strokeEllipse(x, y - 6, 9, 3);
    // глиняний каганець з носиком і червоним пояском
    g.lineStyle(3, C.ink).strokeCircle(x - 15, y - 13, 4.5); // вушко
    g.lineStyle(1.6, C.clayDark).strokeCircle(x - 15, y - 13, 4.5);
    const bowl = [
      { x: x - 14, y: y - 18 },
      { x: x + 9, y: y - 18 },
      { x: x + 13, y: y - 16 },
      { x: x + 23, y: y - 23 },
      { x: x + 24, y: y - 19 },
      { x: x + 14, y: y - 9 },
      { x: x + 7, y: y - 6 },
      { x: x - 9, y: y - 6 },
      { x: x - 14, y: y - 11 },
    ];
    ink(g, wobble(bowl, r, 0.25, 5), C.clay, { width: 2.2 });
    inkEllipse(g, r, x - 2, y - 18, 12, 3.4, 0x6a3a1c, { width: 1.6, amp: 0.15 });
    g.fillStyle(C.red).fillRect(x - 12, y - 14, 22, 2.2);
    g.fillStyle(C.wall);
    for (let i = 0; i < 5; i++) g.fillCircle(x - 10 + i * 4.5, y - 10, 1.1);
    g.lineStyle(1.8, 0x3a2414).lineBetween(x + 23, y - 22, x + 24, y - 26); // ґніт
    this.lampTop = { x: x + 24, y: y - 27 };
  }

  // ---------- рослинність ----------

  freeSpot(x, y, pad) {
    const L = M.lamp;
    if (Math.hypot(x - L.x, y - L.y) < M.yardRadius + pad) return false;
    if (this.nearPath(x, y, 18 + pad / 2)) return false;
    const blocked = [
      ...M.buildings.map((b) => ({ x: b.x, y: b.y - 40, w: b.w + 60, h: b.h + 150 })),
      { x: M.well.x, y: M.well.y - 25, w: 90, h: 120 },
      { x: M.oven.x, y: M.oven.y - 10, w: 70, h: 80 },
      ...M.trees.map((t) => ({ x: t.x, y: t.y - 40, w: 80, h: 110 })),
      ...M.hives.map((h) => ({ x: h.x, y: h.y - 15, w: 60, h: 70 })),
      ...BALANCE.barrels.map((b) => ({ x: b.x + 10, y: b.y, w: 70, h: 50 })),
      { x: M.apiary.x, y: M.apiary.y, w: 130, h: 50 },
      { x: M.orchardLabel.x, y: M.orchardLabel.y + 20, w: 140, h: 100 },
      { x: M.well.x, y: M.well.y - 88, w: 130, h: 50 },
    ];
    return !blocked.some((b) => Math.abs(x - b.x) < b.w / 2 && Math.abs(y - b.y) < b.h / 2);
  }

  drawDecor() {
    const r = this.rng;
    const { leftX, bottomY } = M.fence;
    let bushes = 0;
    let weeds = 0;
    for (let tries = 0; tries < 600 && (bushes < 13 || weeds < 24); tries++) {
      const x = r.range(leftX + 30, W - 30);
      const y = r.range(96, bottomY - 34);
      if (bushes < 13 && this.freeSpot(x, y, 30)) {
        this.kalyna(x, y);
        bushes++;
      } else if (weeds < 24 && this.freeSpot(x, y, 10)) {
        this.weed(x, y);
        weeds++;
      }
    }
  }

  // кущ калини: гілочки, осіннє листя, червоні грона
  kalyna(x, y) {
    const r = this.rng;
    const g = this.objGfx(y, [x - 42, y - 44, 84, 56]);
    groundShadow(g, x + 2, y, 16, 4, 0.18);
    const tips = [];
    for (let i = 0; i < 6; i++) {
      const a = -Math.PI / 2 + r.range(-0.9, 0.9);
      const len = r.range(16, 28);
      const tx = x + Math.cos(a) * len;
      const ty = y + Math.sin(a) * len;
      inkLine(g, r, x, y, tx, ty, 1.8, 0x6e3f22, 0.8);
      tips.push({ x: tx, y: ty });
      // листочки вздовж гілки
      for (let k = 1; k <= 2; k++) {
        const t = k / 3;
        g.fillStyle(k % 2 ? 0x8f8a36 : C.autumn, 0.95);
        g.fillPoints(leafPoints(x + (tx - x) * t, y + (ty - y) * t, 7, 3.5, a + (k % 2 ? 0.9 : -0.9), 6), true);
      }
    }
    tips.forEach((t, i) => {
      g.fillStyle(i % 2 ? C.autumn : 0x9b8a3a).fillPoints(leafPoints(t.x, t.y, 8, 4, r() * Math.PI * 2, 6), true);
      if (i % 2 === 0) {
        g.fillStyle(C.berry);
        for (let k = 0; k < 4; k++) g.fillCircle(t.x + r.range(-4, 4), t.y + r.range(-3, 4), 2.3);
      }
    });
  }

  // жовтий бур'ян / золотарник
  weed(x, y) {
    const r = this.rng;
    const g = this.objGfx(y, [x - 16, y - 26, 32, 32]);
    for (let i = 0; i < 4; i++) {
      const tx = x + r.range(-7, 7);
      const ty = y - r.range(10, 18);
      g.lineStyle(1.3, 0x6f7d30).lineBetween(x, y, tx, ty);
      g.fillStyle(i % 2 ? C.honey : 0xe8c24a).fillCircle(tx, ty, 2.2).fillCircle(tx + 2, ty + 3, 1.6);
    }
  }

  // ---------- діжки й вулики ----------

  createBarrels() {
    const s = this.scene;
    this.barrels = BALANCE.barrels.map((cfg) => {
      const b = { ...cfg };
      // низ діжки на рівні низу колайдера (y + 12)
      b.sprite = s.add.image(b.x, b.y, 'barrel').setOrigin(0.5, 0.6).setDepth(ySortDepth(DEPTH.objects, b.y + 12));
      b.text = s.add
        .text(b.x + 17, b.y - 2, '', { ...LABEL_STYLE, fontSize: '17px' })
        .setOrigin(0, 0.5)
        .setDepth(DEPTH.labels);
      this.addCollider(b.x, b.y, 24, 24);
      this.refreshBarrel(b);
      return b;
    });
  }

  refreshBarrel(b) {
    b.sprite.setTexture(b.jugs > 0 ? 'barrel' : 'barrelEmpty');
    b.text.setText(`×${b.jugs}`);
    b.text.setColor(b.jugs > 0 ? LABEL_STYLE.color : '#c9b08c');
  }

  createHives() {
    const s = this.scene;
    this.hives = M.hives.map((h) => {
      const hive = { ...h, has: h.honey };
      s.add.image(h.x, h.y + 11, 'hive').setOrigin(0.5, 0.94).setDepth(ySortDepth(DEPTH.objects, h.y + 11));
      this.addCollider(h.x, h.y, 26, 22);
      hive.icon = s.add.image(h.x, h.y - 44, 'honey').setDepth(DEPTH.labels).setVisible(hive.has);
      return hive;
    });
  }

  nearestBarrel(x, y, radius) {
    return this.nearest(this.barrels, x, y, radius);
  }

  nearestHive(x, y, radius) {
    return this.nearest(
      this.hives.filter((h) => h.honey),
      x,
      y,
      radius
    );
  }

  nearest(list, x, y, radius) {
    let best = null;
    let bestD = radius;
    list.forEach((o) => {
      const d = Phaser.Math.Distance.Between(x, y, o.x, o.y);
      if (d <= bestD) {
        best = o;
        bestD = d;
      }
    });
    return best;
  }

  takeJug(b) {
    if (b.jugs <= 0) return false;
    b.jugs -= 1;
    this.refreshBarrel(b);
    return true;
  }

  takeHoney(h) {
    if (!h.has) return false;
    h.has = false;
    h.icon.setVisible(false);
    return true;
  }

  // Світанок: ближні діжки відновлюються частково, дальні — більше
  // Вулики з медом наповнюються по черзі: кожен — раз на honey.refillEvery днів
  refill(day) {
    this.barrels.forEach((b) => {
      b.jugs = Math.min(b.max, b.jugs + b.refill);
      this.refreshBarrel(b);
    });
    this.hives
      .filter((h) => h.honey)
      .forEach((h, i) => {
        if ((day + i) % BALANCE.honey.refillEvery !== 0) return;
        h.has = true;
        h.icon.setVisible(true);
      });
  }

  // Бджоли кружляють над вуликами вдень
  update(time, isNight) {
    const g = this.bees;
    g.clear();
    if (isNight) return;
    const t = time / 1000;
    this.hives.forEach((h, hi) => {
      for (let i = 0; i < 4; i++) {
        const a = t * (2 + i * 0.4) + i * 1.7 + hi;
        const rr = 16 + 8 * Math.sin(t * 1.3 + i);
        const bx = h.x + Math.cos(a) * rr;
        const by = h.y - 22 + Math.sin(a * 1.4) * rr * 0.5;
        g.fillStyle(0xf5c518).fillCircle(bx, by, 2);
        g.fillStyle(0x2a2010).fillCircle(bx + 0.8, by, 1);
      }
    });
  }
}
