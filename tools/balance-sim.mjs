// Симуляція балансу «Каганця»: node tools/balance-sim.mjs [кількість забігів]
// Бере числа з src/config/balance.js. Модель песимістична: гравець не відштовхує тіней,
// уночі лише підливає й ходить по олію до ближніх діжок, коли вони освітлені.
import {
  BALANCE as B,
  crawlersForNight,
  speedForNight,
  burnForNight,
} from '../src/config/balance.js';

const runs = Number(process.argv[2] ?? 400);
// casual — гравець витрачає на день більше часу (efficiency) і вночі не ходить по олію
const casual = process.argv.includes('casual');
const efficiency = casual ? 0.7 : 1;
const S = B.shadows;
const L = B.lamp;
const M = B.map;
const dt = 0.05;
const W = B.world.width;
const H = B.world.height;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const lampPos = { x: M.lamp.x, y: M.lamp.y - 6 }; // як Lamp.x / Lamp.y
// радіус змінюється плавно (як smoothR), тут — миттєво: модель трохи суворіша
const radius = (F) => (F > 0 ? L.Rmin + (L.Rmax - L.Rmin) * (F / L.Fmax) : 0);

function edgePoint() {
  const w = S.edgeWeights;
  const roll = Math.random() * (w.left + w.bottom + w.top + w.right);
  const m = S.edgeMargin;
  if (roll < w.left) return { x: -m, y: 80 + Math.random() * (H - 100) };
  if (roll < w.left + w.bottom) return { x: 20 + Math.random() * (W - 40), y: H + m };
  if (roll < w.left + w.bottom + w.top) return { x: 20 + Math.random() * (W - 40), y: -m };
  return { x: W + m, y: 80 + Math.random() * (H - 100) };
}

function run() {
  const barrels = B.barrels.map((b) => ({ ...b, d: dist(b, lampPos) }));
  const near = barrels.filter((b) => b.d < 220);
  let F = L.startOil;
  let carry = 0;
  const cap = B.player.carryCapacity;
  const log = [];
  for (let n = 1; n <= B.nights; n++) {
    if (n > 1) barrels.forEach((b) => (b.jugs = Math.min(b.max, b.jugs + b.refill)));
    // день: долити каганець до повного й узяти повні руки (з найближчих діжок спершу)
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
    // час дня обмежений: кожна ходка — дорога туди й назад, підбір і підлив
    let dayLeft = B.phases.dayDuration * efficiency - 4;
    const trip = (k) => {
      const b = order.find((x) => x.jugs > 0);
      if (!b) return 0;
      const k2 = Math.min(k, b.jugs);
      const cost = (2 * b.d * 1.35) / B.player.speed + k2 * (B.player.pickupInterval + L.pourInterval);
      if (cost > dayLeft) return 0;
      dayLeft -= cost;
      b.jugs -= k2;
      return k2;
    };
    let needPour = Math.max(0, Math.floor((L.Fmax - F) / L.J + 0.34));
    while (needPour > 0) {
      const got = trip(Math.min(cap, needPour));
      if (!got) break;
      F = Math.min(L.Fmax, F + got * L.J);
      needPour -= got;
    }
    while (carry < cap) {
      const got = trip(cap - carry);
      if (!got) break;
      carry += got;
    }

    // ніч
    const total = crawlersForNight(n);
    const packs = Math.ceil(total / S.packSize);
    const window = B.phases.nightDuration * S.spawnWindow;
    const gap = window / packs;
    const sched = [];
    let left = total;
    for (let i = 0; i < packs; i++) {
      const size = Math.min(S.packSize, left);
      left -= size;
      sched.push({ at: Math.max(0, i * gap + (Math.random() * 2 - 1) * S.spawnJitter * gap), size });
    }
    sched.sort((a, b) => a.at - b.at);
    const shadows = [];
    const v = speedForNight(n);
    const burn = burnForNight(n);
    let lit = F > 0;
    let out = 0;
    let stolen = 0;
    let minF = F;
    let pourCd = 0;
    let fetch = -1;
    let lost = false;
    for (let t = 0; t < B.phases.nightDuration; t += dt) {
      while (sched.length && sched[0].at <= t) {
        const p = edgePoint();
        const size = sched.shift().size;
        for (let i = 0; i < size; i++) {
          const x = p.x + (Math.random() * 2 - 1) * S.packSpread;
          const y = p.y + (Math.random() * 2 - 1) * S.packSpread;
          shadows.push({ x, y, hp: S.hp, phase: Math.random() * Math.PI * 2, heading: Math.atan2(lampPos.y - y, lampPos.x - x) });
        }
      }
      if (lit) {
        F -= burn * dt;
        if (F <= 0) {
          F = 0;
          lit = false;
        }
      } else out += dt;
      // підлив, коли є місце під цілий жбан або світло слабне
      pourCd -= dt;
      if (carry > 0 && pourCd <= 0 && (F <= L.Fmax - L.J || F / L.Fmax < L.lowOil)) {
        F = Math.min(L.Fmax, F + L.J);
        carry--;
        pourCd = L.pourInterval;
        lit = true;
        out = 0;
      }
      // вилазка по олію до ближньої діжки, поки вона освітлена
      const R = lit ? radius(F) : 0;
      if (!casual && carry === 0 && fetch < 0) {
        const b = near.find((x) => x.jugs > 0 && x.d + 20 < R);
        if (b) fetch = 3 + b.d / B.player.speed;
      }
      if (fetch >= 0) {
        fetch -= dt;
        if (fetch < 0) carry += take(cap);
      }
      for (let i = shadows.length - 1; i >= 0; i--) {
        const s = shadows[i];
        const d = dist(s, lampPos);
        if (lit && d < R) s.hp -= S.tau * dt;
        if (s.hp <= 0) {
          shadows.splice(i, 1);
          continue;
        }
        // рух як у Shadows.js: хвилясте наближення з поривами
        const want = Math.atan2(lampPos.y - s.y, lampPos.x - s.x) + Math.sin(t * S.weaveFreq * Math.PI * 2 + s.phase) * S.weave;
        let diff = Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading));
        s.heading += Math.max(-S.turnRate * dt, Math.min(S.turnRate * dt, diff));
        const surge = 1 - S.surge + S.surge * (0.5 + 0.5 * Math.sin(t * S.surgeFreq * Math.PI * 2 + s.phase));
        s.x += Math.cos(s.heading) * v * surge * dt;
        s.y += Math.sin(s.heading) * v * surge * dt;
        if (d < S.reachRadius) {
          F = Math.max(0, F - S.h);
          if (F === 0) lit = false;
          stolen += S.h;
          shadows.splice(i, 1);
        }
      }
      minF = Math.min(minF, F);
      if (out >= L.Tg) {
        lost = true;
        break;
      }
    }
    log.push({ n, lost, end: F, minF, stolen, carry });
    if (lost) return { log, survived: n - 1 };
  }
  return { log, survived: B.nights };
}

const perNight = Array.from({ length: B.nights }, () => ({ reached: 0, lost: 0, end: 0, minF: 0, stolen: 0 }));
let wins = 0;
for (let i = 0; i < runs; i++) {
  const r = run();
  if (r.survived === B.nights) wins++;
  r.log.forEach((l) => {
    const p = perNight[l.n - 1];
    p.reached++;
    if (l.lost) p.lost++;
    p.end += l.end;
    p.minF += l.minF;
    p.stolen += l.stolen;
  });
}
console.log(`Гравець: ${casual ? 'звичайний' : 'вправний'}. Забігів: ${runs}, перемог: ${((wins / runs) * 100).toFixed(1)}%`);
console.log('Ніч | дійшли | програли | олія на світанку | мін. олія | вкрадено');
perNight.forEach((p, i) => {
  const k = p.reached || 1;
  console.log(
    `${i + 1}   | ${String(p.reached).padStart(6)} | ${((p.lost / k) * 100).toFixed(1).padStart(7)}% | ${(p.end / k).toFixed(0).padStart(15)}% | ${(p.minF / k).toFixed(0).padStart(8)}% | ${(p.stolen / k).toFixed(0).padStart(7)}`
  );
});
