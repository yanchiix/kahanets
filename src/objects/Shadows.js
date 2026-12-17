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

  // Розклад ночі: W(N) повзунів зграями протягом spawnWindow ночі, Сутіні — між spawnFrom і spawnTo.
  // countMult < 1 — менше тіней (швидкий режим для відео)
  startNight(n, duration, countMult = 1) {
    this.t = 0;
    this.n = n;
    const total = Math.max(S.packSize, Math.round(crawlersForNight(n) * countMult));
    const packs = Math.ceil(total / S.packSize);
    const window = duration * S.spawnWindow;
    const gap = window / packs;
    this.schedule = [];
    let left = total;
    for (let i = 0; i < packs; i++) {
      const size = Math.min(S.packSize, left);
      left -= size;
      const at = Math.max(0, i * gap + Phaser.Math.FloatBetween(-S.spawnJitter, S.spawnJitter) * gap);
      this.schedule.push({ at, size, kind: 'crawler' });
    }
    const sutins = sutinsForNight(n);
    for (let i = 0; i < sutins; i++) {
      const k = sutins === 1 ? 0.5 : i / (sutins - 1);
      this.schedule.push({ at: duration * Phaser.Math.Linear(SU.spawnFrom, SU.spawnTo, k), size: 1, kind: 'sutin' });
    }
    this.schedule.sort((a, b) => a.at - b.at);
  }

  edgePoint() {
    const w = S.edgeWeights;
    const m = S.edgeMargin;
    const roll = Math.random() * (w.left + w.bottom + w.top + w.right);
    if (roll < w.left) return { x: -m, y: Phaser.Math.Between(80, H - 20) };
    if (roll < w.left + w.bottom) return { x: Phaser.Math.Between(20, W - 20), y: H + m };
    if (roll < w.left + w.bottom + w.top) return { x: Phaser.Math.Between(20, W - 20), y: -m };
    return { x: W + m, y: Phaser.Math.Between(80, H - 20) };
  }

  spawnPack(entry) {
    const p = this.edgePoint();
    if (entry.kind === 'sutin') {
      this.spawnSutin(p.x, p.y);
      return;
    }
    for (let i = 0; i < entry.size; i++) {
      const x = p.x + Phaser.Math.FloatBetween(-S.packSpread, S.packSpread);
      const y = p.y + Phaser.Math.FloatBetween(-S.packSpread, S.packSpread);
      this.spawn(x, y);
    }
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
      speed: speedForNight(this.n),
      phase: Math.random() * Math.PI * 2,
      heading: Math.atan2(this.lamp.y - y, this.lamp.x - x),
      push: null,
      wispT: 0,
      born: 0,
    });
  }

  spawnSutin(x, y) {
    const sprite = this.scene.add.sprite(x, y, 'sutin0').setDepth(DEPTH.shadows).setAlpha(0).setOrigin(0.5, 0.8);
    sprite.play({ key: 'sutinDrift', startFrame: Phaser.Math.Between(0, SUTIN_FRAMES - 1) });
    this.list.push({
      kind: 'sutin',
      sprite,
      hp: SU.hp,
      maxHp: SU.hp,
      speed: speedForNight(this.n) * SU.speedMult,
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
    while (this.schedule.length && this.schedule[0].at <= this.t) this.spawnPack(this.schedule.shift());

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
        s.hp -= S.tau * dt;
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
    if (s.state === 'dash' && prev !== 'dash') this.scene.events.emit('sutin-dash');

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
    if (melted) this.cinders.explode(6, x, y);
    s.sprite.destroy();
    this.list.splice(i, 1);
  }

  // Світанок: усі тіні розсипаються
  clearAll() {
    for (let i = this.list.length - 1; i >= 0; i--) this.kill(i, true);
    this.schedule = [];
  }
}
