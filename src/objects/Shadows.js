// Тіні-повзуни: хвилі з левади, рух до світла, танення у світлі, атака гравця (GDD 5.2, 6.2).
import Phaser from 'phaser';
import { BALANCE, crawlersForNight, speedForNight } from '../config/balance.js';
import { DEPTH } from '../config/style.js';
import { CRAWLER_FRAMES } from '../textures.js';

const S = BALANCE.shadows;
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
    this.stats = { melted: 0, reachedLamp: 0, stolen: 0, hits: 0 };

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

  // Розклад ночі: W(N) повзунів зграями, рівномірно протягом spawnWindow ночі
  startNight(n, duration) {
    this.t = 0;
    this.n = n;
    const total = crawlersForNight(n);
    const packs = Math.ceil(total / S.packSize);
    const window = duration * S.spawnWindow;
    const gap = window / packs;
    this.schedule = [];
    let left = total;
    for (let i = 0; i < packs; i++) {
      const size = Math.min(S.packSize, left);
      left -= size;
      const at = Math.max(0, i * gap + Phaser.Math.FloatBetween(-S.spawnJitter, S.spawnJitter) * gap);
      this.schedule.push({ at, size });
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

  spawnPack(size) {
    const p = this.edgePoint();
    for (let i = 0; i < size; i++) {
      const x = p.x + Phaser.Math.FloatBetween(-S.packSpread, S.packSpread);
      const y = p.y + Phaser.Math.FloatBetween(-S.packSpread, S.packSpread);
      this.spawn(x, y);
    }
  }

  spawn(x, y) {
    const sprite = this.scene.add.sprite(x, y, 'crawler0').setDepth(DEPTH.shadows).setAlpha(0);
    sprite.play({ key: 'crawl', startFrame: Phaser.Math.Between(0, CRAWLER_FRAMES - 1) });
    sprite.anims.timeScale = Phaser.Math.FloatBetween(0.8, 1.2);
    const s = {
      sprite,
      hp: S.hp,
      speed: speedForNight(this.n),
      phase: Math.random() * Math.PI * 2,
      heading: Math.atan2(this.lamp.y - y, this.lamp.x - x),
      push: null,
      wispT: 0,
      born: 0,
    };
    this.list.push(s);
  }

  update(dt) {
    this.t += dt;
    while (this.schedule.length && this.schedule[0].at <= this.t) this.spawnPack(this.schedule.shift().size);

    const lamp = this.lamp;
    const player = this.player;
    const R = lamp.radius;
    const px = player.x;
    const py = player.y + 12; // ноги гравця
    const playerInLight = lamp.lit && Phaser.Math.Distance.Between(px, py, lamp.x, lamp.y) < R;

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
          s.wispT = S.wispEvery;
          this.smoke.emitParticleAt(sp.x + Phaser.Math.Between(-8, 8), sp.y + Phaser.Math.Between(-6, 6), 1);
        }
        if (s.hp <= 0) {
          this.stats.melted++;
          this.kill(i, true);
          continue;
        }
      }

      // ціль: гравець поза світлом поруч — інакше каганець
      const huntPlayer = !playerInLight && dPlayer < S.aggroRadius;
      const tx = huntPlayer ? px : lamp.x;
      const ty = huntPlayer ? py : lamp.y;
      const want = Math.atan2(ty - sp.y, tx - sp.x) + Math.sin(this.t * S.weaveFreq * Math.PI * 2 + s.phase) * S.weave;
      s.heading = Phaser.Math.Angle.RotateTo(s.heading, want, S.turnRate * dt);
      const surge = 1 - S.surge + S.surge * (0.5 + 0.5 * Math.sin(this.t * S.surgeFreq * Math.PI * 2 + s.phase));
      const v = s.speed * surge * (huntPlayer ? S.aggroSpeedMult : 1);

      if (s.push) {
        // відштовхнута гравцем
        sp.x += s.push.vx * dt;
        sp.y += s.push.vy * dt;
        s.push.t -= dt;
        if (s.push.t <= 0) s.push = null;
      } else {
        sp.x += Math.cos(s.heading) * v * dt;
        sp.y += Math.sin(s.heading) * v * dt;
      }
      sp.rotation = s.heading;
      const k = Math.max(0, s.hp / S.hp);
      sp.setAlpha(s.born * (0.35 + 0.65 * k));
      sp.setScale(0.72 + 0.28 * k);

      // торкнулась каганця — забирає олію й розсіюється
      if (dLamp < S.reachRadius) {
        lamp.steal(S.h);
        this.stats.reachedLamp++;
        this.stats.stolen += S.h;
        this.scene.events.emit('lamp-stolen', S.h);
        this.kill(i, false);
        continue;
      }

      // дотик до гравця: поза світлом — шкода, у світлі — гравець її відштовхує
      if (dPlayer < S.touchRadius) {
        if (playerInLight) {
          const a = Math.atan2(sp.y - py, sp.x - px);
          const sp0 = S.knockback / S.knockbackTime;
          s.push = { vx: Math.cos(a) * sp0, vy: Math.sin(a) * sp0, t: S.knockbackTime };
        } else if (player.hit()) {
          this.stats.hits++;
          this.scene.events.emit('player-hit');
          this.kill(i, false);
          continue;
        }
      }
    }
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
