// Симуляція балансу «Каганця»: node tools/balance-sim.mjs [кількість забігів] [шлях=значення …] [--fast-only]
// Бере числа з src/config/balance.js і моделює повний забіг:
//   день     — ходки до діжок; скільки в них олії, гравець не бачить, а пам'ятає (поповнення — непомітні);
//   ніч      — сила полум'я (тліє / горить / палає), хвилі з випадкових боків, нічна подія, Сутінь,
//              вилазки в темряву по олію й по мед (мед є лише вночі), «Спалах»;
//   світанок — покращення за мед.
// Модель песимістична: гравець не відштовхує тіней тілом. Два гравці:
//   вправний  — пам'ятає діжки, притишує полум'я, коли тихо, розпалює, коли тіні близько,
//               виходить у темряву в затишшя, тримає 1 мед на «Спалах»;
//   звичайний — на 30 % повільніший удень і гірше пам'ятає діжки, притишує полум'я лише коли зовсім тихо,
//               по олію вночі йде лише тоді, коли її вже мало, ухиляється гірше.
// Режими: звичайний і ?fast (фази ×dayScale/nightScale, горіння ×burnScale, повзунів ×countMult).
// --normal-only / --fast-only — лише один режим. FLOW=1 — розклад олії по ночах (старт, згоріло,
// вкрали, принесли вночі, час на кожній силі полум'я, скільки лишилось у діжках).
import {
  BALANCE as B,
  crawlersForNight,
  speedForNight,
  burnForNight,
  sutinsForNight,
} from '../src/config/balance.js';

const runs = Number(process.argv[2] ?? 400);
const fastOnly = process.argv.includes('--fast-only');
const normalOnly = process.argv.includes('--normal-only');
process.argv
  .filter((x) => /^[a-zA-Z.\d]+=[-\d.]+$/.test(x))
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
const WV = B.waves;
const LV = B.flame.levels;
const dt = 0.05;
const W = B.world.width;
const H = B.world.height;
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const rnd = (a, b) => a + Math.random() * (b - a);
const irnd = (a, b) => Math.floor(rnd(a, b + 1));
const lampPos = { x: M.lamp.x, y: M.lamp.y - 6 };
const hivePos = { x: M.hives[0].x + 18, y: M.hives[0].y + 42 };
const WALK = 1.35; // стежки не прямі: шлях довший за відстань

// Хвилі, як Shadows.startNight
function schedule(n, nightDur, countMult, quiet, burstMult) {
  const total = Math.max(S.packSize, Math.round(crawlersForNight(n) * countMult));
  const maxSize = n === 1 ? WV.firstSizeMax : WV.sizeMax;
  const sizes = [];
  let left = total;
  while (left > 0) {
    let size = Math.min(left, irnd(WV.sizeMin, maxSize));
    if (left - size === 1) size += 1;
    sizes.push(size);
    left -= size;
  }
  if (quiet > 0 && sizes.length > 1) sizes.unshift(Math.round((sizes.shift() + sizes.shift()) * (burstMult / 2)));
  const start = quiet > 0 ? quiet : n === 1 ? WV.firstAtNight1 : WV.firstAt;
  const end = nightDur * S.spawnWindow;
  const weights = sizes.map(() => 1 + WV.gapRandom * (Math.random() * 2 - 1));
  const sum = weights.reduce((a, b) => a + b, 0) - weights[weights.length - 1];
  let acc = 0;
  const sched = sizes.map((size, i) => {
    const at = sizes.length === 1 ? start : start + ((end - start) * acc) / sum;
    acc += weights[i];
    const double = (n >= WV.doubleFrom && size >= 4 && Math.random() < WV.doubleChance) || (quiet > 0 && i === 0);
    return { at, size, sides: double ? 2 : 1, kind: 'crawler' };
  });
  const sutins = sutinsForNight(n);
  for (let i = 0; i < sutins; i++) {
    const k = sutins === 1 ? 0.5 : i / (sutins - 1);
    sched.push({ at: nightDur * (SU.spawnFrom + (SU.spawnTo - SU.spawnFrom) * k), size: 1, sides: 1, kind: 'sutin' });
  }
  return sched.sort((a, b) => a.at - b.at);
}

function edgeSpot() {
  const w = S.edgeWeights;
  const inset = WV.eyesInset;
  const top = M.hud + inset;
  const roll = Math.random() * (w.left + w.bottom + w.top + w.right);
  if (roll < w.left) return { x: inset, y: rnd(top + 20, H - 40) };
  if (roll < w.left + w.bottom) return { x: rnd(40, W - 40), y: H - inset };
  if (roll < w.left + w.bottom + w.top) return { x: rnd(40, W - 40), y: top };
  return { x: W - inset, y: rnd(top + 20, H - 40) };
}

function run({ skilled, fast }) {
  const ds = fast ? B.fastMode.dayScale : 1;
  const ns = fast ? B.fastMode.nightScale : 1;
  const burnScale = fast ? B.fastMode.burnScale : 1;
  const countMult = fast ? B.fastMode.countMult : 1;
  const dayDur = B.phases.dayDuration * ds;
  const nightDur = B.phases.nightDuration * ns;
  const efficiency = skilled ? 1 : 0.7;
  const dodge = skilled ? 0.5 : 0.2; // шанс ухилитись від дотику

  const barrels = B.barrels.map((b) => ({ ...b, d: dist(b, lampPos), belief: b.jugs }));
  const hives = M.hives.filter((h) => h.honey).map(() => false);
  const levels = { bigLamp: 0, bigJug: 0, fastFeet: 0 };
  let F = L.startOil;
  let carry = 0;
  let honey = B.honey.start;
  let hp = B.player.hp;
  const stats = { flashes: 0, upgrades: 0, outings: 0, hits: 0, lowShare: 0, nightTime: 0 };
  const log = [];
  const usedEvents = [];
  const cap = () => B.player.carryCapacity + UP.bigJug * levels.bigJug;
  const speed = () => B.player.speed * (1 + UP.fastFeet * levels.fastFeet);
  const Rmax = () => L.Rmax + UP.bigLamp * levels.bigLamp;
  const baseRadius = (f) => (f > 0 ? L.Rmin + (Rmax() - L.Rmin) * (f / L.Fmax) : 0);

  // ходка до діжки, яку гравець вважає непорожньою (найближчої); повертає { cost, got }
  const pickBarrel = () => [...barrels].filter((b) => b.belief > 0).sort((a, b) => a.d - b.d)[0];
  const visit = (b, k) => {
    const got = Math.min(b.jugs, k);
    b.jugs -= got;
    b.belief = b.jugs; // заглянув — тепер знає
    return got;
  };

  for (let n = 1; n <= B.nights; n++) {
    if (n > 1) {
      // світанок: непомітне поповнення кількох діжок
      const R = B.barrelRefill;
      const shuffled = [...barrels].sort(() => Math.random() - 0.5);
      shuffled.slice(0, irnd(R.count[0], R.count[1])).forEach((b) => (b.jugs = Math.min(b.max, b.jugs + irnd(R.jugs[0], R.jugs[1]))));
      // порожні діжки могли поповнити — гравець їх перевірить (марна ходка, якщо ні);
      // звичайний ще й частину діжок «забуває» й вважає повними
      barrels.forEach((b) => {
        if (b.belief === 0) b.belief = 1;
        if (!skilled && Math.random() < 0.4) b.belief = b.max;
      });
    }

    // ---- день
    let dayLeft = dayDur * efficiency - 3 * ds;
    const trip = (k) => {
      const b = pickBarrel();
      if (!b) return -1;
      const walk = (2 * b.d * WALK) / speed();
      if (walk > dayLeft) return -1;
      const got = visit(b, k);
      dayLeft -= walk + got * (B.player.pickupInterval + L.pourInterval);
      return got;
    };
    for (let guard = 0; guard < 12; guard++) {
      const room = Math.floor((L.Fmax - F) / L.J + 0.34);
      const want = Math.min(cap() - carry + Math.min(room, cap()), cap());
      if (room <= 0 && carry >= cap()) break;
      const got = trip(want);
      if (got < 0) break;
      const pour = Math.min(got, room);
      F = Math.min(L.Fmax, F + pour * L.J);
      carry = Math.min(cap(), carry + got - pour);
    }

    // ---- ніч
    const EV = B.events;
    const pool = Object.keys(EV.list).filter((k) => !usedEvents.includes(k));
    const ev = n >= EV.fromNight && pool.length ? pool[irnd(0, pool.length - 1)] : null;
    if (ev) usedEvents.push(ev);
    const e = ev ? EV.list[ev] : {};
    const mods = { radius: e.radius ?? 1, burn: e.burn ?? 1, speed: e.speed ?? 1 };
    if (B.honey.nights.includes(n)) {
      const empty = hives.map((h, i) => (h ? -1 : i)).filter((i) => i >= 0);
      if (empty.length) hives[empty[irnd(0, empty.length - 1)]] = true;
    }
    const sched = schedule(n, nightDur, countMult, (e.quiet ?? 0) * ns, e.burstMult ?? 1);
    const shadows = [];
    const eyes = []; // хвилі, про які вже попередили
    const v = speedForNight(n) * mods.speed;
    const burn = burnForNight(n) * burnScale * mods.burn;
    let lit = F > 0;
    let out = 0;
    let stolen = 0;
    let minF = F;
    let pourCd = 0;
    let flashT = 0;
    let level = B.flame.start;
    let lost = null;
    let R = 0;
    let burned = 0;
    let fetched = 0;
    const startOil = F + carry * L.J;
    const lvlTime = [0, 0, 0];
    // гравець: біля каганця або на вилазці (шлях туди й назад)
    const player = { x: lampPos.x, y: lampPos.y, task: null };

    for (let t = 0; t < nightDur; t += dt) {
      // попередження: за telegraph с до хвилі на краю світяться очі
      sched.forEach((w) => {
        if (!w.warned && w.at - WV.telegraph <= t) {
          w.warned = true;
          eyes.push(w);
        }
      });
      while (sched.length && sched[0].at <= t) {
        const w = sched.shift();
        eyes.splice(eyes.indexOf(w), 1);
        for (let side = 0; side < w.sides; side++) {
          const p = edgeSpot();
          const count = Math.ceil(w.size / w.sides);
          for (let i = 0; i < count; i++) {
            const x = p.x + (w.kind === 'crawler' ? rnd(-1, 1) * S.packSpread : 0);
            const y = p.y + (w.kind === 'crawler' ? rnd(-1, 1) * S.packSpread : 0);
            shadows.push({ kind: w.kind, x, y, hp: w.kind === 'sutin' ? SU.hp : S.hp, phase: rnd(0, 7), heading: Math.atan2(lampPos.y - y, lampPos.x - x), state: 'approach', widest: 0 });
          }
        }
      }

      // горіння
      if (lit) {
        F -= burn * LV[level].burn * dt;
        burned += burn * LV[level].burn * dt;
        if (F <= 0) {
          F = 0;
          lit = false;
        }
      } else out += dt;
      flashT = Math.max(0, flashT - dt);
      const atLamp = !player.task;

      // підлив (лише коли гравець біля каганця)
      pourCd -= dt;
      if (atLamp && carry > 0 && pourCd <= 0 && (F <= L.Fmax - L.J || F / L.Fmax < L.lowOil)) {
        F = Math.min(L.Fmax, F + L.J);
        carry--;
        pourCd = L.pourInterval;
        lit = true;
        out = 0;
      }
      const lightR = lit ? baseRadius(F) * mods.radius : 0;

      // сила полум'я
      const near = shadows.filter((s) => s.kind === 'crawler' && dist(s, lampPos) < lightR * LV[2].radius + 60).length;
      const sutinWaiting = shadows.some((s) => s.kind === 'sutin');
      if (skilled) {
        if (near >= 2 || (near > 0 && F / L.Fmax < 0.5)) level = 2;
        else if (near > 0 || sutinWaiting || eyes.length) level = 1;
        else level = 0;
      } else if (near >= 4) level = 2;
      else if (shadows.length === 0 && eyes.length === 0) level = 0; // тихо — притишує
      else level = 1;
      stats.lowShare += level === 0 ? dt : 0;
      lvlTime[level] += dt;
      stats.nightTime += dt;

      R = lightR * LV[level].radius;
      if (flashT > 0) R *= FL.radiusMult;

      // вилазки в темряву: по олію (у віру діжку) або по мед
      if (atLamp) {
        // затишшя: немає попереджень, усі повзуни вже в світлі й тануть, Сутіні немає
        const calm = eyes.length === 0 && shadows.every((sh) => sh.kind === 'crawler' && dist(sh, lampPos) < R * 0.8);
        const nightLeft = nightDur - t;
        const need = burn * nightLeft * (skilled ? 0.7 : 1) > F + carry * L.J;
        const hiveIdx = hives.findIndex(Boolean);
        const b = pickBarrel();
        let target = null;
        if (calm && hiveIdx >= 0 && honey < 2 && F > (skilled ? 35 : 55) && !sutinWaiting) target = { kind: 'honey', pos: hivePos, idx: hiveIdx };
        // ризикована вилазка: олії мало, а попереджень немає — йде, навіть якщо тіні ще є
        const desperate = eyes.length === 0 && F / L.Fmax < 0.4 && F + carry * L.J < burn * nightLeft;
        if (!target && b && carry === 0 && (skilled ? (calm && need) || desperate : (calm && F / L.Fmax < 0.35) || (desperate && F / L.Fmax < 0.25))) target = { kind: 'oil', pos: b, barrel: b };
        if (target) {
          stats.outings++;
          const d = dist(target.pos, lampPos) * WALK;
          player.task = { ...target, d, s: 0, pick: target.kind === 'oil' ? 1.2 : 1, back: false };
        }
      } else {
        // рух по прямій (шлях подовжено WALK через швидкість)
        const task = player.task;
        const step = (speed() / WALK) * dt;
        if (!task.back) {
          const dd = dist(player, task.pos);
          if (dd > step) {
            player.x += ((task.pos.x - player.x) / dd) * step;
            player.y += ((task.pos.y - player.y) / dd) * step;
          } else {
            task.pick -= dt;
            if (task.pick <= 0) {
              if (task.kind === 'oil') {
                const got = visit(task.barrel, cap());
                carry += got;
                fetched += got;
              }
              else if (hives[task.idx]) {
                hives[task.idx] = false;
                honey += B.honey.perHive;
              }
              task.back = true;
            }
          }
        } else {
          const dd = dist(player, lampPos);
          if (dd > step) {
            player.x += ((lampPos.x - player.x) / dd) * step;
            player.y += ((lampPos.y - player.y) / dd) * step;
          } else {
            player.x = lampPos.x;
            player.y = lampPos.y;
            player.task = null;
          }
        }
      }
      const playerInLight = dist(player, lampPos) < R;

      // «Спалах»: вправний — коли тінь от-от дістанеться каганця, звичайний — коли олії вже мало
      if (honey >= FL.cost && lit && flashT <= 0 && atLamp) {
        const threat = shadows.some((s) => {
          const d = dist(s, lampPos);
          if (s.kind === 'sutin') return s.state === 'dash' && d < R + 40;
          return d < R && d < 70 && s.hp > 0.25;
        });
        const many = shadows.filter((s) => dist(s, lampPos) < R * FL.radiusMult).length >= 4;
        const want = skilled ? threat && (many || F / L.Fmax < 0.3) : threat && F / L.Fmax < 0.35;
        if (want) {
          honey -= FL.cost;
          stats.flashes++;
          flashT = FL.duration;
          const killR = lightR * LV[level].radius * FL.radiusMult;
          for (let i = shadows.length - 1; i >= 0; i--) if (dist(shadows[i], lampPos) < killR) shadows.splice(i, 1);
        }
      }

      for (let i = shadows.length - 1; i >= 0; i--) {
        const s = shadows[i];
        const d = dist(s, lampPos);
        if (lit && d < R) s.hp -= S.tau * LV[level].melt * dt;
        if (s.hp <= 0) {
          shadows.splice(i, 1);
          continue;
        }
        const dP = dist(s, player);
        const chase = !playerInLight && dP < (s.kind === 'sutin' ? SU.aggroRadius : S.aggroRadius);
        const target = chase ? player : lampPos;
        if (s.kind === 'crawler') {
          const want = Math.atan2(target.y - s.y, target.x - s.x) + Math.sin(t * S.weaveFreq * Math.PI * 2 + s.phase) * S.weave;
          const diff = Math.atan2(Math.sin(want - s.heading), Math.cos(want - s.heading));
          s.heading += Math.max(-S.turnRate * dt, Math.min(S.turnRate * dt, diff));
          const surge = 1 - S.surge + S.surge * (0.5 + 0.5 * Math.sin(t * S.surgeFreq * Math.PI * 2 + s.phase));
          const sv = v * surge * (chase ? S.aggroSpeedMult : 1);
          s.x += Math.cos(s.heading) * sv * dt;
          s.y += Math.sin(s.heading) * sv * dt;
        } else {
          const edge = R + SU.waitOffset;
          if (chase) s.state = 'dash';
          if (s.state === 'approach' && d <= edge + 4) {
            s.state = 'wait';
            s.widest = R;
          }
          if (s.state === 'wait') {
            s.widest = Math.max(s.widest, R);
            if (!lit || F / L.Fmax < L.lowOil || s.widest - R >= SU.shrinkTrigger) s.state = 'dash';
          }
          const sv = v * SU.speedMult * (s.state === 'dash' ? SU.dashMult : 1);
          const dt2 = dist(s, target);
          const gap = dt2 - (s.state === 'wait' ? edge : 0);
          const step = Math.sign(gap) * Math.min(Math.abs(gap), sv * dt);
          s.x += ((target.x - s.x) / dt2) * step;
          s.y += ((target.y - s.y) / dt2) * step;
        }
        if (!playerInLight && dist(s, player) < S.touchRadius) {
          shadows.splice(i, 1);
          if (Math.random() > dodge) {
            hp--;
            stats.hits++;
            if (hp <= 0) lost = 'hp';
          }
          continue;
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
      if (out >= L.Tg) lost = 'oil';
      if (lost) break;
    }
    log.push({ n, lost, minF, stolen, ev, startOil, burned, fetched, lvl: lvlTime, barrelsLeft: barrels.reduce((a, b) => a + b.jugs, 0) });
    if (lost) return { log, survived: n - 1, stats, lost };

    // ---- світанок: одне покращення за мед
    if (n < B.nights && honey >= UP.cost) {
      const reserve = skilled ? FL.cost : 0;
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
  return { log, survived: B.nights, stats, lost: null };
}

function evaluate(cfg) {
  const perNight = Array.from({ length: B.nights }, () => ({ reached: 0, lost: 0, minF: 0, stolen: 0 }));
  let wins = 0;
  const sum = { flashes: 0, upgrades: 0, outings: 0, hits: 0, low: 0 };
  const why = { oil: 0, hp: 0 };
  for (let i = 0; i < runs; i++) {
    const r = run(cfg);
    if (r.survived === B.nights) wins++;
    else why[r.lost]++;
    sum.flashes += r.stats.flashes;
    sum.upgrades += r.stats.upgrades;
    sum.outings += r.stats.outings;
    sum.hits += r.stats.hits;
    sum.low += r.stats.lowShare / Math.max(1, r.stats.nightTime);
    r.log.forEach((l) => {
      const p = perNight[l.n - 1];
      p.reached++;
      if (l.lost) p.lost++;
      p.minF += l.minF;
      p.stolen += l.stolen;
    });
  }
  Object.keys(sum).forEach((k) => (sum[k] /= runs));
  if (process.env.FLOW) {
    const acc = Array.from({ length: B.nights }, () => ({ k: 0, start: 0, burned: 0, stolen: 0, fetched: 0, l0: 0, l1: 0, l2: 0, left: 0 }));
    for (let i = 0; i < 200; i++) {
      run(cfg).log.forEach((l) => {
        const a = acc[l.n - 1];
        a.k++;
        a.start += l.startOil;
        a.burned += l.burned;
        a.stolen += l.stolen;
        a.fetched += l.fetched;
        a.l0 += l.lvl[0];
        a.l1 += l.lvl[1];
        a.l2 += l.lvl[2];
        a.left += l.barrelsLeft;
      });
    }
    acc.forEach((a, i) => {
      const f = (x) => (x / Math.max(1, a.k)).toFixed(0).padStart(4);
      console.log(`   ніч ${i + 1}: n=${a.k} старт ${f(a.start)} згоріло ${f(a.burned)} вкрали ${f(a.stolen)} принесли жбанів ${f(a.fetched)} | тліє/горить/палає с ${f(a.l0)} ${f(a.l1)} ${f(a.l2)} | у діжках ${f(a.left)}`);
    });
  }
  return { win: (wins / runs) * 100, perNight, sum, why };
}

const pct = (x) => `${x.toFixed(0).padStart(3)}%`;
const cycle = (fast) => {
  const ds = fast ? B.fastMode.dayScale : 1;
  const ns = fast ? B.fastMode.nightScale : 1;
  const P = B.phases;
  return (P.dayDuration * ds + P.nightDuration * ns + P.dawnDuration * ns + 4) * B.nights;
};
console.log(`Забігів на кожен рядок: ${runs}`);
console.log('Режим     Гравець    | перемог | спалах | покращ | вилазок | ударів | тліє | програші 1..5 (олія/hp) | мін. олія 1..5');
for (const fast of fastOnly ? [true] : normalOnly ? [false] : [false, true]) {
  for (const skilled of [true, false]) {
    const r = evaluate({ skilled, fast });
    const losses = r.perNight.map((p) => pct(p.reached ? (p.lost / p.reached) * 100 : 0)).join(' ');
    const minF = r.perNight.map((p) => pct(p.reached ? p.minF / p.reached : 0)).join(' ');
    const s = r.sum;
    console.log(
      `${(fast ? '?fast' : 'звичайний').padEnd(9)} ${(skilled ? 'вправний' : 'звичайний').padEnd(10)} | ${pct(r.win).padStart(7)} | ${s.flashes.toFixed(1).padStart(6)} | ${s.upgrades.toFixed(1).padStart(6)} | ${s.outings.toFixed(1).padStart(7)} | ${s.hits.toFixed(1).padStart(6)} | ${pct(s.low * 100)} | ${losses} (${r.why.oil}/${r.why.hp}) | ${minF}`
    );
  }
  console.log(`  тривалість забігу ≈ ${(cycle(fast) / 60).toFixed(1)} хв`);
}
