// Тіні (GDD 4.3, 5.2, 6.2): повзуни біжать до світла, Сутінь чекає на його краю й кидається,
// коли світло слабшає. У світлі обидві тануть; поза світлом нападають на гравця.
import Phaser from 'phaser';
import { BALANCE, crawlersForNight, speedForNight, sutinsForNight } from '../config/balance.js';
import { DEPTH } from '../config/style.js';
import { CRAWLER_FRAMES, SUTIN_FRAMES } from '../textures.js';

const S = BALANCE.shadows;
const SU = BALANCE.sutin;
const W = BALANCE.world.width;
const H = BALANCE.world.height;

export default class Shadows {
  constructor(scene, lamp, player) {
    this.scene = scene;
    this.lamp = lamp;
    this.player = player;
    this.list = [];
    this.schedule = [];
    this.t = 0;
    this.stats = { melted: 0, reachedLamp: 0, stolen: 0, hits: 0, flashed: 0 };
    this.eyes = []; // очі попередження на краю
    this.speedMult = 1; // множник нічної події
    this.n = 1;

    // дим, що здіймається з тіні, яка тане, і хмарка, коли вона розсипається
    this.smoke = scene.add
      .particles(0, 0, 'wisp', {
        lifespan: { min: 600, max: 1100 },
        speed: { min: 10, max: 34 },
        angle: { min: 235, max: 305 },
        scale: { start: 0.9, end: 0.2 },
        alpha: { start: 0.75, end: 0 },
        rotate: { min: 0, max: 360 },
        emitting: false,
      })
      .setDepth(DEPTH.shadows + 1);
    // вугілля на місці розтанулої тіні
    this.cinders = scene.add
      .particles(0, 0, 'spark', {
        lifespan: { min: 300, max: 700 },
        speed: { min: 20, max: 70 },
        scale: { start: 0.35, end: 0 },
        alpha: { start: 0.9, end: 0 },
        tint: [0xffb35a, 0xff7a2a],
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(DEPTH.shadows + 2);
  }

  get alive() {
    return this.list.length;
  }

  // Розклад ночі: W(N) повзунів хвилями випадкового розміру з випадкових боків і з нерівними
  // паузами (вкладаються в spawnWindow ночі). Сутіні — між spawnFrom і spawnTo.
  // opts: countMult (?fast), quiet (затишшя: с без хвиль, потім подвійна), speed (множник швидкості)
  startNight(n, duration, { countMult = 1, quiet = 0, burstMult = 1, speed = 1 } = {}) {
    const WV = BALANCE.waves;
    this.t = 0;
    this.n = n;
    this.speedMult = speed;
    this.clearEyes();
    const total = Math.max(S.packSize, Math.round(crawlersForNight(n) * countMult));
    const maxSize = n === 1 ? WV.firstSizeMax : WV.sizeMax;
    const sizes = [];
    let left = total;
    while (left > 0) {
      let size = Math.min(left, Phaser.Math.Between(WV.sizeMin, maxSize));
      if (left - size === 1) size += 1; // без самотньої тіні наприкінці
      sizes.push(size);
      left -= size;
    }
    // затишшя: дві перші хвилі зливаються в одну подвійну після тиші
    if (quiet > 0 && sizes.length > 1) {
      const burst = Math.round((sizes.shift() + sizes.shift()) * (burstMult / 2));
      sizes.unshift(burst);
    }
    const start = quiet > 0 ? quiet : n === 1 ? WV.firstAtNight1 : WV.firstAt;
    const end = duration * S.spawnWindow;
    const weights = sizes.map(() => 1 + WV.gapRandom * (Math.random() * 2 - 1));
    const sum = weights.reduce((a, b) => a + b, 0) - weights[weights.length - 1];
    let acc = 0;
    this.schedule = sizes.map((size, i) => {
      const at = sizes.length === 1 ? start : start + ((end - start) * acc) / sum;
      acc += weights[i];
      const double = (n >= WV.doubleFrom && size >= 4 && Math.random() < WV.doubleChance) || (quiet > 0 && i === 0);
      return { at, size, sides: double ? 2 : 1, kind: 'crawler', warned: false };
    });
    const sutins = sutinsForNight(n);
    for (let i = 0; i < sutins; i++) {
      const k = sutins === 1 ? 0.5 : i / (sutins - 1);
      this.schedule.push({ at: duration * Phaser.Math.Linear(SU.spawnFrom, SU.spawnTo, k), size: 1, kind: 'sutin', warned: true });
    }
    this.schedule.sort((a, b) => a.at - b.at);
  }

  // Точка на краю: бік за вагами (левада — ліворуч і внизу), позиція очей трохи всередині екрана
  edgeSpot() {
    const w = S.edgeWeights;
    const inset = BALANCE.waves.eyesInset;
    const top = BALANCE.map.hud + inset;
    const roll = Math.random() * (w.left + w.bottom + w.top + w.right);
    if (roll < w.left) return { side: 'left', x: inset, y: Phaser.Math.Between(top + 20, H - 40) };
    if (roll < w.left + w.bottom) return { side: 'bottom', x: Phaser.Math.Between(40, W - 40), y: H - inset };
    if (roll < w.left + w.bottom + w.top) return { side: 'top', x: Phaser.Math.Between(40, W - 40), y: top };
    return { side: 'right', x: W - inset, y: Phaser.Math.Between(top + 20, H - 40) };
  }

  // Попередження: на краю, звідки прийде хвиля, загоряються пари очей
  warn(wave) {
    wave.warned = true;
    wave.spots = [];
    const sides = [];
    for (let k = 0; k < wave.sides; k++) {
      let spot = this.edgeSpot();
      for (let tries = 0; tries < 5 && sides.includes(spot.side); tries++) spot = this.edgeSpot();
      sides.push(spot.side);
      this.scene.events.emit('wave-warning', spot.x);
      const count = Math.ceil((wave.size - wave.spots.length) / (wave.sides - k)); // порівну між боками
      for (let i = 0; i < count; i++) {
        const along = spot.side === 'left' || spot.side === 'right';
        const x = Phaser.Math.Clamp(spot.x + (along ? 0 : Phaser.Math.FloatBetween(-S.packSpread, S.packSpread) * 1.4), 20, W - 20);
        const y = Phaser.Math.Clamp(spot.y + (along ? Phaser.Math.FloatBetween(-S.packSpread, S.packSpread) * 1.4 : 0), 20, H - 20);
        const eyes = this.scene.add.image(x, y, 'eyes').setDepth(DEPTH.shadows).setAlpha(0).setScale(BALANCE.waves.eyesScale);
        this.scene.tweens.add({ targets: eyes, alpha: 1, duration: 400, delay: i * 140 });
        // мружаться в різний час
        this.scene.tweens.add({
          targets: eyes,
          scaleY: 0.15,
          duration: 90,
          yoyo: true,
          repeat: -1,
          repeatDelay: Phaser.Math.Between(700, 1500),
          delay: Phaser.Math.Between(300, 900),
        });
        wave.spots.push({ x, y, eyes });
        this.eyes.push(eyes);
      }
    }
    if (!this.warnedOnce) {
      this.warnedOnce = true;
      this.scene.events.emit('first-warning');
    }
  }

  spawnWave(wave) {
    if (wave.kind === 'sutin') {
      const p = this.edgeSpot();
      const out = this.outward(p);
      this.spawnSutin(out.x, out.y);
      return;
    }
    if (!wave.warned) this.warn(wave);
    wave.spots.forEach(({ x, y, eyes }) => {
      if (eyes) {
        this.scene.tweens.killTweensOf(eyes);
        eyes.destroy();
        this.eyes = this.eyes.filter((e) => e !== eyes);
      }
      this.spawn(x, y);
    });
  }

  // Точка трохи за краєм екрана від позиції на краю (Сутінь приходить непомітно)
  outward(p) {
    const m = S.edgeMargin;
    if (p.side === 'left') return { x: -m, y: p.y };
    if (p.side === 'right') return { x: W + m, y: p.y };
    if (p.side === 'top') return { x: p.x, y: -m };
    return { x: p.x, y: H + m };
  }

  clearEyes() {
    (this.eyes || []).forEach((e) => {
      this.scene.tweens.killTweensOf(e);
      e.destroy();
    });
    this.eyes = [];
  }

  spawn(x, y) {
    const sprite = this.scene.add.sprite(x, y, 'crawler0').setDepth(DEPTH.shadows).setAlpha(0);
    sprite.play({ key: 'crawl', startFrame: Phaser.Math.Between(0, CRAWLER_FRAMES - 1) });
    sprite.anims.timeScale = Phaser.Math.FloatBetween(0.8, 1.2);
    this.list.push({
      kind: 'crawler',
      sprite,
      hp: S.hp,
      maxHp: S.hp,
      speed: speedForNight(this.n) * this.speedMult,
      phase: Math.random() * Math.PI * 2,
      heading: Math.atan2(this.lamp.y - y, this.lamp.x - x),
      push: null,
      wispT: 0,
      born: 0,
    });
  }

  spawnSutin(x, y) {
    this.scene.events.emit('sutin-spawn', x);
    const sprite = this.scene.add.sprite(x, y, 'sutin0').setDepth(DEPTH.shadows).setAlpha(0).setOrigin(0.5, 0.8);
    sprite.play({ key: 'sutinDrift', startFrame: Phaser.Math.Between(0, SUTIN_FRAMES - 1) });
    this.list.push({
      kind: 'sutin',
      sprite,
      hp: SU.hp,
      maxHp: SU.hp,
      speed: speedForNight(this.n) * SU.speedMult * this.speedMult,
      phase: Math.random() * Math.PI * 2,
      state: 'approach', // approach → wait → dash; або lunge на гравця
      angle: Math.atan2(y - this.lamp.y, x - this.lamp.x), // кут навколо каганця
      widest: 0, // найширше світло, яке вона бачила, поки чекала
      orbitDir: Math.random() < 0.5 ? -1 : 1,
      push: null,
      wispT: 0,
      born: 0,
    });
  }

  update(dt) {
    this.t += dt;
    const tg = BALANCE.waves.telegraph;
    this.schedule.forEach((w) => {
      if (!w.warned && this.t >= w.at - tg) this.warn(w);
    });
    while (this.schedule.length && this.schedule[0].at <= this.t) this.spawnWave(this.schedule.shift());

    const lamp = this.lamp;
    const player = this.player;
    const R = lamp.radius;
    const px = player.x;
    const py = player.y + 12; // ноги гравця
    const playerInLight = lamp.lit && Phaser.Math.Distance.Between(px, py, lamp.x, lamp.y) < R;
    const ctx = { R, px, py, playerInLight };

    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i];
      const sp = s.sprite;
      s.born = Math.min(1, s.born + dt * 2); // плавно з'являється з темряви

      const dLamp = Phaser.Math.Distance.Between(sp.x, sp.y, lamp.x, lamp.y);
      const dPlayer = Phaser.Math.Distance.Between(sp.x, sp.y, px, py);
      const inLight = lamp.lit && dLamp < R;

      // у світлі тане (GDD: τ за секунду)
      if (inLight) {
        s.hp -= S.tau * lamp.meltMult * dt;
        s.wispT -= dt;
        if (s.wispT <= 0) {
          s.wispT = s.kind === 'sutin' ? SU.wispEvery : S.wispEvery;
          this.smoke.emitParticleAt(sp.x + Phaser.Math.Between(-8, 8), sp.y + Phaser.Math.Between(-6, 6), 1);
        }
        if (s.hp <= 0) {
          this.stats.melted++;
          this.kill(i, true);
          continue;
        }
      }

      if (s.push) {
        // відштовхнута гравцем
        sp.x += s.push.vx * dt;
        sp.y += s.push.vy * dt;
        s.push.t -= dt;
        if (s.push.t <= 0) s.push = null;
      } else if (s.kind === 'sutin') this.moveSutin(s, dt, dLamp, dPlayer, ctx);
      else this.moveCrawler(s, dt, dPlayer, ctx);

      const k = Math.max(0, s.hp / s.maxHp);
      sp.setAlpha(s.born * (0.35 + 0.65 * k));
      if (s.kind === 'crawler') sp.setScale(0.72 + 0.28 * k);
      else sp.setScale(0.8 + 0.2 * k);

      // торкнулась каганця — забирає олію й розсіюється
      if (dLamp < S.reachRadius) {
        const h = s.kind === 'sutin' ? SU.steal : S.h;
        lamp.steal(h);
        this.stats.reachedLamp++;
        this.stats.stolen += h;
        this.scene.events.emit('lamp-stolen', h);
        this.kill(i, false);
        continue;
      }

      // дотик до гравця: поза світлом — шкода, у світлі — гравець її відштовхує
      if (dPlayer < S.touchRadius) {
        if (playerInLight) {
          const a = Math.atan2(sp.y - py, sp.x - px);
          const sp0 = S.knockback / S.knockbackTime;
          s.push = { vx: Math.cos(a) * sp0, vy: Math.sin(a) * sp0, t: S.knockbackTime };
          if (s.kind === 'sutin') s.state = 'approach'; // збита з кидка — знову підкрадається
        } else if (player.hit()) {
          this.stats.hits++;
          this.scene.events.emit('player-hit');
          this.kill(i, false);
          continue;
        }
      }
    }
  }

  // Повзун: звивисто повзе до каганця; гравця поза світлом поруч — переслідує
  moveCrawler(s, dt, dPlayer, { px, py, playerInLight }) {
    const sp = s.sprite;
    const huntPlayer = !playerInLight && dPlayer < S.aggroRadius;
    const tx = huntPlayer ? px : this.lamp.x;
    const ty = huntPlayer ? py : this.lamp.y;
    const want = Math.atan2(ty - sp.y, tx - sp.x) + Math.sin(this.t * S.weaveFreq * Math.PI * 2 + s.phase) * S.weave;
    s.heading = Phaser.Math.Angle.RotateTo(s.heading, want, S.turnRate * dt);
    const surge = 1 - S.surge + S.surge * (0.5 + 0.5 * Math.sin(this.t * S.surgeFreq * Math.PI * 2 + s.phase));
    const v = s.speed * surge * (huntPlayer ? S.aggroSpeedMult : 1);
    sp.x += Math.cos(s.heading) * v * dt;
    sp.y += Math.sin(s.heading) * v * dt;
    sp.rotation = s.heading;
  }

  // Сутінь: підкрадається до краю світла, кружляє за ним і кидається, коли світло зменшилось
  // на shrinkTrigger від найширшого, згасло або олії мало. Гравця поза світлом — атакує одразу.
  moveSutin(s, dt, dLamp, dPlayer, { R, px, py, playerInLight }) {
    const lamp = this.lamp;
    const sp = s.sprite;
    const edge = R + SU.waitOffset;
    const prev = s.state;

    if (!playerInLight && dPlayer < SU.aggroRadius) s.state = 'lunge';
    else if (s.state === 'lunge') s.state = 'approach';

    if (s.state === 'approach' && dLamp <= edge + 4) {
      s.state = 'wait';
      s.widest = R;
      s.angle = Math.atan2(sp.y - lamp.y, sp.x - lamp.x);
    }
    if (s.state === 'wait') {
      s.widest = Math.max(s.widest, R);
      if (!lamp.lit || lamp.lowOil || s.widest - R >= SU.shrinkTrigger) s.state = 'dash';
    }
    if (s.state === 'dash' && prev !== 'dash') this.scene.events.emit('sutin-dash', sp.x);

    let tx;
    let ty;
    let v;
    if (s.state === 'lunge') {
      tx = px;
      ty = py;
      v = s.speed * SU.dashMult;
    } else if (s.state === 'dash') {
      tx = lamp.x;
      ty = lamp.y;
      v = s.speed * SU.dashMult;
    } else if (s.state === 'wait') {
      // тримається за краєм світла й повільно кружляє; світло росте — відступає
      s.angle += SU.orbitSpeed * s.orbitDir * dt;
      tx = lamp.x + Math.cos(s.angle) * edge;
      ty = lamp.y + Math.sin(s.angle) * edge;
      v = s.speed;
    } else {
      tx = lamp.x;
      ty = lamp.y;
      v = s.speed;
    }
    const dx = tx - sp.x;
    const dy = ty - sp.y;
    const d = Math.hypot(dx, dy);
    if (d > 0.5) {
      const step = Math.min(d, v * dt);
      sp.x += (dx / d) * step;
      sp.y += (dy / d) * step;
      sp.setFlipX(dx < 0);
    }
    // ширяє: легке погойдування; у кидку нахиляється вперед
    const lean = s.state === 'dash' || s.state === 'lunge' ? Phaser.Math.Clamp(dx / (d || 1), -1, 1) * 0.35 : 0;
    sp.rotation = Phaser.Math.Linear(sp.rotation, lean + Math.sin(this.t * 1.3 + s.phase) * 0.04, Math.min(1, dt * 6));
  }

  // «Спалах»: знищує всі тіні в радіусі
  flashKill(radius) {
    let n = 0;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const sp = this.list[i].sprite;
      if (Phaser.Math.Distance.Between(sp.x, sp.y, this.lamp.x, this.lamp.y) < radius) {
        this.kill(i, true);
        n++;
      }
    }
    this.stats.melted += n;
    this.stats.flashed += n;
    return n;
  }

  kill(i, melted) {
    const s = this.list[i];
    const { x, y } = s.sprite;
    this.smoke.explode(melted ? 10 : 7, x, y);
    if (melted) {
      this.cinders.explode(6, x, y);
      this.scene.events.emit('shadow-melt', x);
    }
    s.sprite.destroy();
    this.list.splice(i, 1);
  }

  // Світанок: усі тіні розсипаються
  clearAll() {
    for (let i = this.list.length - 1; i >= 0; i--) this.kill(i, true);
    this.schedule = [];
    this.clearEyes();
  }
}
