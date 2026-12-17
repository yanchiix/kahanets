import Phaser from 'phaser';
import { BALANCE, burnForNight } from '../config/balance.js';
import { DEPTH, FONT, LIGHT, COLORS } from '../config/style.js';
import { TEXTS } from '../config/texts.js';
import { smooth, lerp, lerpColor } from '../art.js';
import Farm from '../objects/Farm.js';
import Player from '../objects/Player.js';
import Lamp from '../objects/Lamp.js';
import Lighting from '../objects/Lighting.js';
import Shadows from '../objects/Shadows.js';
import Hud from '../objects/Hud.js';

const M = BALANCE.map;
const PH = BALANCE.phases;
const P = BALANCE.player;
const W = BALANCE.world.width;
const BANNER_Y = 104; // під HUD, над хатою

// Параметри URL: ?fast — короткі фази (для відео), ?night=N — почати з дня N
function readOptions() {
  const q = new URLSearchParams(window.location.search);
  const n = parseInt(q.get('night'), 10);
  return {
    timeScale: q.has('fast') ? BALANCE.fastMode.timeScale : 1,
    startNight: Number.isFinite(n) ? Phaser.Math.Clamp(n, 1, BALANCE.nights) : 1,
  };
}

export default class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create() {
    const opts = readOptions();
    const ts = opts.timeScale;
    this.dur = {
      day: PH.dayDuration * ts,
      night: PH.nightDuration * ts,
      dusk: PH.duskWarning * ts,
      rampIn: PH.nightRampIn * ts,
      preDawn: PH.preDawn * ts,
      dawn: PH.dawnDuration * ts,
    };
    this.burnScale = 1 / ts; // у швидкому режимі олія горить пропорційно швидше
    this.n = opts.startNight; // номер поточного дня/ночі
    this.over = false;
    this.playTime = 0;
    this.nightsSurvived = opts.startNight - 1;
    this.jugsPoured = 0;
    this.pouring = false;
    this.pourT = 0;
    this.pickCd = 0;

    this.physics.world.setBounds(0, 0, BALANCE.world.width, BALANCE.world.height);
    this.farm = new Farm(this);
    this.player = new Player(this, M.playerStart.x, M.playerStart.y);
    this.physics.add.collider(this.player.sprite, this.farm.colliders);
    this.lamp = new Lamp(this, this.farm);
    this.lighting = new Lighting(this);
    this.shadows = new Shadows(this, this.lamp, this.player);
    this.hud = new Hud(this);
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E');

    // відгук на події тіней
    this.events.on('lamp-stolen', (h) => this.floatText(this.lamp.x, this.lamp.y - 40, TEXTS.hud.stolen(h), COLORS.uiDanger));
    this.events.on('player-hit', () => {
      this.cameras.main.flash(160, 90, 20, 30);
      this.hud.toast(TEXTS.hud.hit, COLORS.uiDanger);
    });
    // шина подій сцени переживає перезапуск — знімаємо свої обробники
    this.events.once('shutdown', () => this.events.off('lamp-stolen').off('player-hit'));
    this.pourFx = this.add
      .particles(0, 0, 'spark', {
        lifespan: { min: 300, max: 600 },
        speed: { min: 30, max: 90 },
        angle: { min: 220, max: 320 },
        scale: { start: 0.45, end: 0 },
        tint: [0xffd27a, 0xffb347],
        blendMode: 'ADD',
        emitting: false,
      })
      .setDepth(DEPTH.fx);

    this.createBanner();
    this.cameras.main.fadeIn(500, 0, 0, 0);
    this.startDay();
  }

  // ---------- фази ----------

  startDay() {
    this.phase = 'day';
    this.t = 0;
    if (this.dayStarted) this.farm.refill(); // світанок поповнює діжки й вулики
    this.dayStarted = true;
    this.showBanner(TEXTS.day(this.n), TEXTS.daySub);
  }

  startNight() {
    this.phase = 'night';
    this.t = 0;
    this.lamp.startNight();
    this.shadows.startNight(this.n, this.dur.night);
    const [title, ...rest] = TEXTS.nights[this.n - 1].split('. ');
    this.showBanner(title, rest.join('. '));
  }

  startDawn() {
    this.phase = 'dawn';
    this.t = 0;
    this.nightsSurvived = this.n;
    this.lamp.endNight();
    this.shadows.clearAll();
    if (this.n >= BALANCE.nights) {
      this.endGame(true);
      return;
    }
    this.showBanner(TEXTS.dawn, '');
  }

  endDawn() {
    this.n += 1;
    this.startDay();
  }

  endGame(win, reason) {
    if (this.over) return;
    this.over = true;
    this.player.stop();
    const stats = {
      win,
      reason,
      nights: this.nightsSurvived,
      melted: this.shadows.stats.melted,
      poured: this.jugsPoured,
      stolen: this.shadows.stats.stolen,
      time: this.playTime,
    };
    // перемога — повільний світлий світанок, поразка — темрява поглинає
    const [r, g, b] = win ? [255, 236, 200] : [0, 0, 0];
    this.time.delayedCall(win ? 900 : 600, () => {
      this.cameras.main.fadeOut(win ? 1400 : 1000, r, g, b);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('End', stats));
    });
  }

  get phaseLength() {
    return this.dur[this.phase] ?? Infinity;
  }

  get timeLeft() {
    return Math.max(0, this.phaseLength - this.t);
  }

  // Рівень темряви (0 — день, 1 — глибока ніч) і колір градації для поточного моменту
  atmosphere() {
    const d = this.dur;
    if (this.phase === 'day') {
      const left = this.timeLeft;
      if (left >= d.dusk) return { level: 0, grade: LIGHT.gradeDay };
      const k = 1 - left / d.dusk;
      return {
        level: PH.duskAlpha * smooth(k) ** 1.4,
        grade: lerpColor(LIGHT.gradeDay, LIGHT.gradeDusk, smooth(Math.min(1, k * 1.4))),
      };
    }
    if (this.phase === 'night') {
      const k = smooth(this.t / d.rampIn);
      let level = lerp(PH.duskAlpha, 1, k);
      let grade = lerpColor(LIGHT.gradeDusk, LIGHT.gradeNight, k);
      const left = this.timeLeft;
      if (left < d.preDawn) {
        const p = smooth(1 - left / d.preDawn);
        level = lerp(level, PH.preDawnLevel, p);
        grade = lerpColor(grade, lerpColor(LIGHT.gradeNight, LIGHT.gradeDawn, 0.35), p);
      }
      return { level, grade };
    }
    if (this.phase === 'dawn') {
      const k = smooth(this.t / d.dawn);
      const nightish = lerpColor(LIGHT.gradeNight, LIGHT.gradeDawn, 0.35);
      const grade =
        k < 0.5
          ? lerpColor(nightish, LIGHT.gradeDawn, k * 2)
          : lerpColor(LIGHT.gradeDawn, LIGHT.gradeDay, (k - 0.5) * 2);
      return { level: PH.preDawnLevel * (1 - k), grade };
    }
    return { level: 0, grade: LIGHT.gradeDay };
  }

  // ---------- взаємодія: жбани й підлив ----------

  interact(dt) {
    const p = this.player;
    const lamp = this.lamp;
    const H = TEXTS.hints;
    const feetY = p.y + 12;
    const E = this.keys.E;
    const pressed = Phaser.Input.Keyboard.JustDown(E);
    this.pickCd -= dt;
    let hint = null;

    const nearLamp = Phaser.Math.Distance.Between(p.x, feetY, M.lamp.x, M.lamp.y + 4) < P.interactRadius + 14;

    // підлив: по одному жбану за pourInterval, поки є жбани й місце
    if (this.pouring) {
      if (!nearLamp || p.jugs === 0) this.pouring = false;
      else {
        this.pourT -= dt;
        if (this.pourT <= 0) {
          if (lamp.F >= lamp.Fmax - 0.5) {
            this.pouring = false;
            this.hud.toast(H.lampFull);
          } else {
            lamp.pour(BALANCE.lamp.J);
            p.jugs -= 1;
            this.jugsPoured += 1;
            this.pourT = BALANCE.lamp.pourInterval;
            this.pourFx.explode(8, lamp.fx, lamp.fy - 6);
            this.floatText(lamp.x, lamp.y - 46, TEXTS.hud.poured(BALANCE.lamp.J), COLORS.uiAccent);
          }
        }
      }
    }

    if (nearLamp) {
      if (p.jugs > 0) {
        hint = this.pouring ? H.pouring : H.pour;
        if (pressed && !this.pouring) {
          if (lamp.F >= lamp.Fmax - 0.5) this.hud.toast(H.lampFull);
          else {
            this.pouring = true;
            this.pourT = 0;
          }
        }
      } else if (lamp.F < lamp.Fmax - 0.5) hint = H.needJugs;
    } else {
      const b = this.farm.nearestBarrel(p.x, feetY, P.interactRadius + 6);
      if (b) {
        if (b.jugs === 0) hint = H.empty;
        else if (p.jugs >= p.capacity) hint = H.handsFull;
        else {
          hint = H.take(b.jugs);
          if ((pressed || E.isDown) && this.pickCd <= 0 && this.farm.takeJug(b)) {
            p.jugs += 1;
            this.pickCd = P.pickupInterval;
            this.tweens.add({ targets: b.sprite, scaleY: 0.9, duration: 70, yoyo: true });
          }
        }
      }
    }
    return hint;
  }

  floatText(x, y, text, color) {
    const t = this.add
      .text(x, y, text, { fontFamily: FONT.ui, fontSize: '16px', fontStyle: 'bold', color, stroke: '#1b1410', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(DEPTH.fx);
    this.tweens.add({ targets: t, y: y - 28, alpha: 0, duration: 900, onComplete: () => t.destroy() });
  }

  // ---------- банер «День N / Ніч N» ----------

  createBanner() {
    const style = {
      fontFamily: FONT.title,
      fontSize: '44px',
      color: '#f8ecd0',
      stroke: '#2b1d10',
      strokeThickness: 4,
      shadow: { offsetX: 0, offsetY: 2, color: '#000', blur: 8, fill: true, stroke: true },
    };
    // м'яка темна підкладка, щоб банер читався і вдень, і вночі
    this.bannerBack = this.add
      .image(W / 2, BANNER_Y + 18, 'glow')
      .setTint(0x000000)
      .setScale(5.2, 0.85)
      .setDepth(DEPTH.overlay - 1)
      .setAlpha(0);
    this.bannerTitle = this.add.text(W / 2, BANNER_Y, '', style).setOrigin(0.5).setDepth(DEPTH.overlay).setAlpha(0);
    this.bannerSub = this.add
      .text(W / 2, BANNER_Y + 44, '', { ...style, fontFamily: FONT.ui, fontSize: '20px', strokeThickness: 3 })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setAlpha(0);
  }

  showBanner(title, sub) {
    this.tweens.killTweensOf([this.bannerTitle, this.bannerSub, this.bannerBack]);
    this.bannerTitle.setText(title).setAlpha(0).setY(BANNER_Y - 10);
    this.bannerSub.setText(sub).setAlpha(0);
    this.bannerBack.setAlpha(0);
    this.tweens.add({ targets: this.bannerBack, alpha: 0.55, duration: 600 });
    this.tweens.add({ targets: this.bannerTitle, alpha: 1, y: BANNER_Y, duration: 600, ease: 'Sine.out' });
    this.tweens.add({ targets: this.bannerSub, alpha: 1, duration: 600, delay: 200 });
    this.tweens.add({
      targets: [this.bannerTitle, this.bannerSub, this.bannerBack],
      alpha: 0,
      duration: 800,
      delay: PH.bannerTime * 1000,
    });
  }

  // ---------- цикл ----------

  update(time, deltaMs) {
    const dt = Math.min(deltaMs / 1000, 0.05);
    let hint = null;

    if (!this.over) {
      this.t += dt;
      this.playTime += dt;
      this.player.update(dt, this.keys);
      hint = this.interact(dt);

      if (this.phase === 'day' && this.t >= this.dur.day) this.startNight();
      else if (this.phase === 'night') {
        this.lamp.burn(dt, burnForNight(this.n) * this.burnScale);
        this.shadows.update(dt);
        // світанок перевіряється першим: світанок і поразка в одному кадрі — перемога (GDD 4.4)
        if (this.t >= this.dur.night) this.startDawn();
        else if (this.player.hp <= 0) this.endGame(false, 'hp');
        else if (this.lamp.outTimer >= BALANCE.lamp.Tg) this.endGame(false, 'oil');
      } else if (this.phase === 'dawn' && this.t >= this.dur.dawn) this.endDawn();
    } else if (this.phase === 'dawn') {
      this.t = Math.min(this.dur.dawn, this.t + dt); // після перемоги світанок продовжується
    }

    const { level, grade } = this.atmosphere();
    this.lamp.update(dt, time);
    this.lighting.update(level, grade, this.lamp, this.player, time);
    this.farm.update(time, level > 0.5);
    this.hud.update(
      {
        F: this.lamp.F,
        Fmax: this.lamp.Fmax,
        lowOil: this.lamp.lowOil,
        jugs: this.player.jugs,
        capacity: this.player.capacity,
        hp: this.player.hp,
        phase: this.phase,
        n: this.n,
        timeLeft: this.timeLeft,
        phaseProgress: Math.min(1, this.t / this.phaseLength),
        hint: this.over ? null : hint,
        lampOut: this.phase === 'night' && !this.lamp.lit && !this.over,
        outTimer: this.lamp.outTimer,
        Tg: BALANCE.lamp.Tg,
      },
      time
    );
  }
}
