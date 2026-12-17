// Симуляція балансу «Каганця»: node tools/balance-sim.mjs [кількість забігів]
// Бере числа з src/config/balance.js і моделює повний забіг: день (ходки по олію й мед),
// світанок (покращення за мед), ніч (горіння, повзуни, Сутінь, «Спалах»).
// Модель песимістична: гравець не відштовхує тіней тілом і не стоїть на їхньому шляху.
// Два гравці:
//   вправний  — бере все, що встигає за день, уночі ходить по олію до освітлених діжок,
//               тримає 1 мед на «Спалах» і тисне його, щойно тінь от-от дістанеться каганця;
//   звичайний — витрачає на день на 30 % більше часу, уночі не відходить від каганця,
//               купує покращення, щойно є мед, а «Спалах» тисне лише тоді, коли олії вже мало.
// Режими: звичайний і ?fast (фази ×timeScale, горіння ×burnScale, повзунів ×countMult).
// Колонка «без Should» — та сама гра без меду, «Спалаху», покращень і Сутіні, для порівняння.
import {
  BALANCE as B,
  crawlersForNight,
  speedForNight,
  burnForNight,
  sutinsForNight,
} from '../src/config/balance.js';

const runs = Number(process.argv[2] ?? 400);
// --fast-only: лише ?fast (для підбору його параметрів)
const fastOnly = process.argv.includes('--fast-only');
// Перевизначення для підбору: node tools/balance-sim.mjs 300 upgrades.maxLevel=1 lamp.d0=1.3
process.argv
  .filter((x) => /^[a-zA-Z.]+=[-\d.]+$/.test(x))
  .forEach((x) => {
    const [path, value] = x.split('=');
    const keys = path.split('.');
    const last = keys.pop();
    keys.reduce((o, k) => o[k], B)[last] = Number(value);
  });
const S = B.shadows;
const SU = B.sutin;
const L = B.lamp;
const M = B.map;
const UP = B.upgrades;
const FL = B.flash;
const dt = 0.05;
const W = B.world.width;
const H = B.world.height;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lampPos = { x: M.lamp.x, y: M.lamp.y - 6 }; // як Lamp.x / Lamp.y
const hivePos = { x: M.hives[0].x + 18, y: M.hives[0].y + 42 }; // кінець стежки до пасіки
const WALK = 1.35; // стежки не прямі: шлях довший за відстань

function edgePoint() {
  const w = S.edgeWeights;
  const roll = Math.random() * (w.left + w.bottom + w.top + w.right);
  const m = S.edgeMargin;
  if (roll < w.left) return { x: -m, y: 80 + Math.random() * (H - 100) };
  if (roll < w.left + w.bottom) return { x: 20 + Math.random() * (W - 40), y: H + m };
  if (roll < w.left + w.bottom + w.top) return { x: 20 + Math.random() * (W - 40), y: -m };
  return { x: W + m, y: 80 + Math.random() * (H - 100) };
}

function run({ skilled, fast, should }) {
  const ds = fast ? B.fastMode.dayScale : 1;
  const ns = fast ? B.fastMode.nightScale : 1;
  const burnScale = fast ? B.fastMode.burnScale : 1;
  const countMult = fast ? B.fastMode.countMult : 1;
  const dayDur = B.phases.dayDuration * ds;
  const nightDur = B.phases.nightDuration * ns;
  const efficiency = skilled ? 1 : 0.7;

  const barrels = B.barrels.map((b) => ({ ...b, d: dist(b, lampPos) }));
  const levels = { bigLamp: 0, bigJug: 0, fastFeet: 0 };
  let F = L.startOil;
  let carry = 0;
  let honey = should ? B.honey.start : 0;
  const honeyHives = M.hives.filter((h) => h.honey).map(() => true); // як Farm.refill
  const stats = { flashes: 0, upgrades: 0 };
  const log = [];
  const cap = () => B.player.carryCapacity + UP.bigJug * levels.bigJug;
  const speed = () => B.player.speed * (1 + UP.fastFeet * levels.fastFeet);
  const Rmax = () => L.Rmax + UP.bigLamp * levels.bigLamp;
  const radius = (f) => (f > 0 ? L.Rmin + (Rmax() - L.Rmin) * (f / L.Fmax) : 0);

  for (let n = 1; n <= B.nights; n++) {
    if (n > 1) {
      barrels.forEach((b) => (b.jugs = Math.min(b.max, b.jugs + b.refill)));
      honeyHives.forEach((_, i) => {
        if ((n + i) % B.honey.refillEvery === 0) honeyHives[i] = true;
      });
    }
    const order = [...barrels].sort((a, b) => a.d - b.d);
    const take = (k) => {
      let got = 0;
      for (const b of order) {
        const t = Math.min(b.jugs, k - got);
        b.jugs -= t;
        got += t;
        if (got >= k) break;
      }
      return got;
    };

    // ---- день: час обмежений; кожна ходка — дорога туди й назад, підбір і підлив
    let dayLeft = dayDur * efficiency - 4 * ds;
    const trip = (k) => {
      const b = order.find((x) => x.jugs > 0);
      if (!b) return 0;
      const k2 = Math.min(k, b.jugs);
      const cost = (2 * b.d * WALK) / speed() + k2 * (B.player.pickupInterval + L.pourInterval);
      if (cost > dayLeft) return 0;
      dayLeft -= cost;
      b.jugs -= k2;
      return k2;
    };
    let needPour = Math.max(0, Math.floor((L.Fmax - F) / L.J + 0.34));
    while (needPour > 0) {
      const got = trip(Math.min(cap(), needPour));
      if (!got) break;
      F = Math.min(L.Fmax, F + got * L.J);
      needPour -= got;
    }
    while (carry < cap()) {
      const got = trip(cap() - carry);
      if (!got) break;
      carry += got;
    }
    // мед: ходка на пасіку, якщо лишився час (обидва вулики за раз)
    const hiveTrip = (2 * dist(hivePos, lampPos) * WALK) / speed() + 1;
    const ready = honeyHives.filter(Boolean).length;
    if (should && ready > 0 && dayLeft >= hiveTrip) {
      dayLeft -= hiveTrip;
      honey += B.honey.perHive * ready;
      honeyHives.fill(false);
    }

    // ---- ніч
    const sched = [];
    const total = Math.max(S.packSize, Math.round(crawlersForNight(n) * countMult));
    const packs = Math.ceil(total / S.packSize);
    const gap = (nightDur * S.spawnWindow) / packs;
    let left = total;
    for (let i = 0; i < packs; i++) {
      const size = Math.min(S.packSize, left);
      left -= size;
      sched.push({ at: Math.max(0, i * gap + (Math.random() * 2 - 1) * S.spawnJitter * gap), size, kind: 'crawler' });
    }
    const sutins = should ? sutinsForNight(n) : 0;
    for (let i = 0; i < sutins; i++) {
      const k = sutins === 1 ? 0.5 : i / (sutins - 1);
      sched.push({ at: nightDur * (SU.spawnFrom + (SU.spawnTo - SU.spawnFrom) * k), size: 1, kind: 'sutin' });
    }
    sched.sort((a, b) => a.at - b.at);

    const shadows = [];
    const v = speedForNight(n);
    const burn = burnForNight(n) * burnScale;
    let lit = F > 0;
    let out = 0;
    let stolen = 0;
    let minF = F;
    let pourCd = 0;
    let fetch = -1;
    let flashT = 0;
    let lost = false;
    for (let t = 0; t < nightDur; t += dt) {
      while (sched.length && sched[0].at <= t) {
        const e = sched.shift();
        const p = edgePoint();
        for (let i = 0; i < e.size; i++) {
          const x = p.x + (e.kind === 'crawler' ? (Math.random() * 2 - 1) * S.packSpread : 0);
          const y = p.y + (e.kind === 'crawler' ? (Math.random() * 2 - 1) * S.packSpread : 0);
          shadows.push({
            kind: e.kind,
            x,
            y,
            hp: e.kind === 'sutin' ? SU.hp : S.hp,
            phase: Math.random() * Math.PI * 2,
            heading: Math.atan2(lampPos.y - y, lampPos.x - x),
            state: 'approach',
            widest: 0,
          });
        }
      }
      if (lit) {
        F -= burn * dt;
        if (F <= 0) {
          F = 0;
          lit = false;
        }
      } else out += dt;
      flashT = Math.max(0, flashT - dt);

      // підлив, коли є місце під цілий жбан або світло слабне
      pourCd -= dt;
      if (carry > 0 && pourCd <= 0 && (F <= L.Fmax - L.J || F / L.Fmax < L.lowOil)) {
        F = Math.min(L.Fmax, F + L.J);
        carry--;
        pourCd = L.pourInterval;
        lit = true;
        out = 0;
      }
      const baseR = lit ? radius(F) : 0;
      const R = flashT > 0 ? baseR * FL.radiusMult : baseR;

      // вилазка по олію до ближньої освітленої діжки (лише вправний)
      if (skilled && carry === 0 && fetch < 0) {
        const b = order.find((x) => x.jugs > 0 && x.d + 20 < R);
        if (b) fetch = 3 + b.d / speed();
      }
      if (fetch >= 0) {
        fetch -= dt;
        if (fetch < 0) carry += take(cap());
      }

      // «Спалах»: вправний — коли тінь от-от дістанеться каганця, звичайний — коли олії вже мало
      if (should && honey >= FL.cost && lit && flashT <= 0) {
        const threat = shadows.some((s) => {
          const d = dist(s, lampPos);
          if (s.kind === 'sutin') return s.state === 'dash' && d < R + 40;
          return d < R && d < 70 && s.hp > 0.25;
        });
        const want = skilled ? threat : threat && F / L.Fmax < 0.35;
        if (want) {
          honey -= FL.cost;
          stats.flashes++;
          flashT = FL.duration;
          const killR = baseR * FL.radiusMult;
          for (let i = shadows.length - 1; i >= 0; i--) if (dist(shadows[i], lampPos) < killR) shadows.splice(i, 1);
        }
      }

      for (let i = shadows.length - 1; i >= 0; i--) {
        const s = shadows[i];
        const d = dist(s, lampPos);
        if (lit && d < R) s.hp -= S.tau * dt;
        if (s.hp <= 0) {
          shadows.splice(i, 1);
          continue;
        }
        if (s.kind === 'crawler') {
          // рух як у Shadows.js: хвилясте наближення з поривами
          const want = Math.atan2(lampPos.y - s.y, lampPos.x - s.x) + Math.sin(t * S.weaveFreq * Math.PI * 2 + s.phase) * S.weave;
          const diff = Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading));
          s.heading += Math.max(-S.turnRate * dt, Math.min(S.turnRate * dt, diff));
          const surge = 1 - S.surge + S.surge * (0.5 + 0.5 * Math.sin(t * S.surgeFreq * Math.PI * 2 + s.phase));
          s.x += Math.cos(s.heading) * v * surge * dt;
          s.y += Math.sin(s.heading) * v * surge * dt;
        } else {
          // Сутінь: підкрадається до краю, чекає, кидається
          const edge = R + SU.waitOffset;
          if (s.state === 'approach' && d <= edge + 4) {
            s.state = 'wait';
            s.widest = R;
          }
          if (s.state === 'wait') {
            s.widest = Math.max(s.widest, baseR);
            if (!lit || F / L.Fmax < L.lowOil || s.widest - baseR >= SU.shrinkTrigger) s.state = 'dash';
          }
          const sv = v * SU.speedMult * (s.state === 'dash' ? SU.dashMult : 1);
          // чекає — тримає відстань edge (світло росте — відступає), інакше — до каганця
          const gapToTarget = d - (s.state === 'wait' ? edge : 0);
          const step = Math.sign(gapToTarget) * Math.min(Math.abs(gapToTarget), sv * dt);
          s.x += ((lampPos.x - s.x) / d) * step;
          s.y += ((lampPos.y - s.y) / d) * step;
        }
        if (dist(s, lampPos) < S.reachRadius) {
          const h = s.kind === 'sutin' ? SU.steal : S.h;
          F = Math.max(0, F - h);
          if (F === 0) lit = false;
          stolen += h;
          shadows.splice(i, 1);
        }
      }
      minF = Math.min(minF, F);
      if (out >= L.Tg) {
        lost = true;
        break;
      }
    }
    log.push({ n, lost, end: F, minF, stolen });
    if (lost) return { log, survived: n - 1, stats };

    // ---- світанок: одне покращення за мед
    if (should && n < B.nights && honey >= UP.cost) {
      const reserve = skilled ? FL.cost : 0; // вправний тримає мед на «Спалах»
      if (honey - UP.cost >= reserve) {
        const key = ['bigLamp', 'bigJug', 'fastFeet'].find((k) => levels[k] < UP.maxLevel);
        if (key) {
          levels[key]++;
          honey -= UP.cost;
          stats.upgrades++;
        }
      }
    }
  }
  return { log, survived: B.nights, stats };
}

function evaluate(cfg) {
  const perNight = Array.from({ length: B.nights }, () => ({ reached: 0, lost: 0, minF: 0, stolen: 0 }));
  let wins = 0;
  let flashes = 0;
  let upgrades = 0;
  for (let i = 0; i < runs; i++) {
    const r = run(cfg);
    if (r.survived === B.nights) wins++;
    flashes += r.stats.flashes;
    upgrades += r.stats.upgrades;
    r.log.forEach((l) => {
      const p = perNight[l.n - 1];
      p.reached++;
      if (l.lost) p.lost++;
      p.minF += l.minF;
      p.stolen += l.stolen;
    });
  }
  return { win: (wins / runs) * 100, perNight, flashes: flashes / runs, upgrades: upgrades / runs };
}

const pct = (x) => `${x.toFixed(0).padStart(3)}%`;
console.log(`Забігів на кожен рядок: ${runs}`);
console.log('Режим     Гравець    | перемог | без Should | спалахів | покращень | програші по ночах 1..5 | мін. олія по ночах');
for (const fast of fastOnly ? [true] : [false, true]) {
  for (const skilled of [true, false]) {
    const r = evaluate({ skilled, fast, should: true });
    const base = evaluate({ skilled, fast, should: false });
    const losses = r.perNight.map((p) => pct(p.reached ? (p.lost / p.reached) * 100 : 0)).join(' ');
    const minF = r.perNight.map((p) => pct(p.reached ? p.minF / p.reached : 0)).join(' ');
    console.log(
      `${(fast ? '?fast' : 'звичайний').padEnd(9)} ${(skilled ? 'вправний' : 'звичайний').padEnd(10)} | ${pct(r.win).padStart(7)} | ${pct(base.win).padStart(10)} | ${r.flashes.toFixed(1).padStart(8)} | ${r.upgrades.toFixed(1).padStart(9)} | ${losses} | ${minF}`
    );
  }
}
