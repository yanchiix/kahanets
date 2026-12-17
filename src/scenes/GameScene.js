import Phaser from 'phaser';
import { BALANCE, burnForNight } from '../config/balance.js';
import { DEPTH, FONT, LIGHT, COLORS, FLASH } from '../config/style.js';
import { TEXTS } from '../config/texts.js';
import { smooth, lerp, lerpColor } from '../art.js';
import Farm from '../objects/Farm.js';
import Player from '../objects/Player.js';
import Lamp from '../objects/Lamp.js';
import Lighting from '../objects/Lighting.js';
import Shadows from '../objects/Shadows.js';
import Hud from '../objects/Hud.js';
import { sound } from '../audio.js';
import { AUDIO } from '../config/audio.js';

const M = BALANCE.map;
const PH = BALANCE.phases;
const P = BALANCE.player;
const UP = BALANCE.upgrades;
const W = BALANCE.world.width;
const BANNER_Y = 104; // під HUD, над хатою
const TUTORIAL_MS = 3200; // скільки висять навчальні підказки
const pan = (x) => (x / W) * 2 - 1; // панорама звуку за x на мапі

// Параметри URL: ?fast — короткі фази (для відео), ?night=N — почати з дня N
function readOptions() {
  const q = new URLSearchParams(window.location.search);
  const n = parseInt(q.get('night'), 10);
  const fast = q.has('fast');
  return {
    fast,
    dayScale: fast ? BALANCE.fastMode.dayScale : 1,
    nightScale: fast ? BALANCE.fastMode.nightScale : 1,
    startNight: Number.isFinite(n) ? Phaser.Math.Clamp(n, 1, BALANCE.nights) : 1,
  };
}

export default class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create() {
    const opts = readOptions();
    const ds = opts.dayScale;
    const ns = opts.nightScale;
    this.dur = {
      day: PH.dayDuration * ds,
      night: PH.nightDuration * ns,
      dusk: PH.duskWarning * ds,
      rampIn: PH.nightRampIn * ns,
      preDawn: PH.preDawn * ns,
      dawn: PH.dawnDuration * ns,
    };
    // швидкий режим: олія горить швидше, а тіней менше, щоб складність лишалась такою ж
    this.burnScale = opts.fast ? BALANCE.fastMode.burnScale : 1;
    this.countMult = opts.fast ? BALANCE.fastMode.countMult : 1;
    this.n = opts.startNight; // номер поточного дня/ночі
    this.over = false;
    this.playTime = 0;
    this.nightsSurvived = opts.startNight - 1;
    this.jugsPoured = 0;
    this.flashes = 0;
    this.upgradesBought = 0;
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
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE,ESC,P,Q,R');
    // після паузи чи вікна покращень клавіші могли «залипнути»
    this.events.on('resume', () => {
      this.input.keyboard.resetKeys();
      this.pressed = {};
    });
    // Натискання ловимо подіями, а не JustDown: короткий «тап» (keydown і keyup в одному кадрі)
    // JustDown губить. Прапорці споживаються в update.
    this.pressed = {};
    ['E', 'SPACE', 'ESC', 'P', 'Q', 'R'].forEach((k) =>
      this.input.keyboard.on(`keydown-${k}`, (e) => {
        if (!e.repeat) this.pressed[k] = true;
      })
    );

    // відгук на події тіней
    this.events.on('lamp-stolen', (h) => {
      this.floatText(this.lamp.x, this.lamp.y - 40, TEXTS.hud.stolen(h), COLORS.uiDanger);
      sound.stolen();
    });
    this.events.on('player-hit', () => {
      this.cameras.main.flash(160, 90, 20, 30);
      this.hud.toast(TEXTS.hud.hit, COLORS.uiDanger);
      sound.hit();
    });
    this.events.on('sutin-dash', (x) => {
      this.hud.toast(TEXTS.hud.sutin, COLORS.uiDanger);
      sound.sutinDash(pan(x));
    });
    this.events.on('wave-warning', (x) => sound.warning(pan(x)));
    this.events.on('sutin-spawn', (x) => sound.sutinAppear(pan(x)));
    this.events.on('shadow-melt', (x) => sound.melt(pan(x)));
    // коліщатко миші: вгору — розпалити, вниз — притишити
    this.input.on('wheel', (_p, _o, _dx, dy) => {
      if (dy !== 0) this.pressed[dy < 0 ? 'R' : 'Q'] = true;
    });
    // навчальні підказки першої ночі
    this.events.on('first-warning', () => {
      if (this.n === 1) this.hud.toast(TEXTS.tutorial.warning, COLORS.uiAccent, TUTORIAL_MS);
    });
    this.usedEvents = [];
    // шина подій сцени переживає перезапуск — знімаємо свої обробники
    this.events.once('shutdown', () =>
      ['lamp-stolen', 'player-hit', 'sutin-dash', 'resume', 'first-warning', 'wave-warning', 'sutin-spawn', 'shadow-melt'].forEach(
        (e) => this.events.off(e)
      )
    );
    this.lastTick = 0; // відлік згасання — тікання щосекунди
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
    if (this.dayStarted) this.farm.refill(this.n); // світанок поповнює діжки й вулики
    this.dayStarted = true;
    this.showBanner(TEXTS.day(this.n), TEXTS.daySub);
  }

  startNight() {
    this.phase = 'night';
    this.t = 0;
    this.lamp.startNight();
    this.farm.stockHoney(this.n);
    // нічна подія: з ночі events.fromNight, по одній, без повторів
    const EV = BALANCE.events;
    const pool = Object.keys(EV.list).filter((k) => !this.usedEvents.includes(k));
    this.event = this.n >= EV.fromNight && pool.length ? Phaser.Utils.Array.GetRandom(pool) : null;
    const e = this.event ? EV.list[this.event] : {};
    if (this.event) this.usedEvents.push(this.event);
    this.lamp.mods = { radius: e.radius ?? 1, burn: e.burn ?? 1, flicker: e.flicker ?? 1 };
    this.lighting.darkMult = e.darkness ?? 1;
    this.shadows.startNight(this.n, this.dur.night, {
      countMult: this.countMult,
      quiet: (e.quiet ?? 0) * (this.dur.night / PH.nightDuration),
      burstMult: e.burstMult ?? 1,
      speed: e.speed ?? 1,
    });
    const [title, ...rest] = TEXTS.nights[this.n - 1].split('. ');
    const ev = this.event ? TEXTS.events[this.event] : null;
    this.showBanner(title, ev ? `${ev.name}. ${ev.desc}` : rest.join('. '));
    sound.nightfall();
    if (this.n === 1) {
      this.time.delayedCall(600, () => this.hud.toast(TEXTS.tutorial.flame, COLORS.uiAccent, TUTORIAL_MS));
      this.time.delayedCall(this.dur.night * 0.45 * 1000, () => {
        if (this.phase === 'night') this.hud.toast(TEXTS.tutorial.honey, COLORS.uiAccent, TUTORIAL_MS);
      });
    }
  }

  startDawn() {
    this.phase = 'dawn';
    this.t = 0;
    this.nightsSurvived = this.n;
    this.lamp.endNight();
    this.lamp.mods = { radius: 1, burn: 1, flicker: 1 };
    this.lighting.darkMult = 1;
    this.event = null;
    this.shadows.clearAll();
    if (this.n >= BALANCE.nights) {
      this.endGame(true);
      return;
    }
    this.showBanner(TEXTS.dawn, '');
    sound.dawn();
  }

  // Кінець світанку: якщо є мед — вікно покращень (гра на паузі), інакше одразу новий день
  endDawn() {
    const left = this.upgradeOptions().some((o) => o.level < UP.maxLevel);
    const canBuy = left && this.player.honey >= UP.cost;
    if (canBuy) {
      this.phase = 'upgrade';
      this.tweens.killTweensOf([this.bannerTitle, this.bannerSub, this.bannerBack]);
      [this.bannerTitle, this.bannerSub, this.bannerBack].forEach((o) => o.setAlpha(0));
      this.scene.launch('Upgrade', { honey: this.player.honey, options: this.upgradeOptions() });
      this.scene.pause();
      return;
    }
    if (left) this.hud.toast(TEXTS.hints.noUpgradeHoney); // усе куплено — мовчки далі
    this.finishDawn(null);
  }

  upgradeOptions() {
    return ['bigLamp', 'bigJug', 'fastFeet'].map((key) => ({ key, level: this.player.levels[key] }));
  }

  // Викликає сцена покращень: key — обране покращення або null (зберегти мед)
  finishDawn(key) {
    if (key && this.player.honey >= UP.cost && this.player.levels[key] < UP.maxLevel) {
      const p = this.player;
      p.honey -= UP.cost;
      p.levels[key] += 1;
      this.upgradesBought += 1;
      if (key === 'bigLamp') this.lamp.Rmax = BALANCE.lamp.Rmax + UP.bigLamp * p.levels.bigLamp;
      if (key === 'bigJug') p.capacity = P.carryCapacity + UP.bigJug * p.levels.bigJug;
      if (key === 'fastFeet') p.speed = P.speed * (1 + UP.fastFeet * p.levels.fastFeet);
    }
    this.n += 1;
    this.startDay();
  }

  // Сила полум'я: лише вночі, поки каганець горить
  changeFlame(step) {
    if (this.phase !== 'night') return this.hud.toast(TEXTS.hints.flameDay);
    if (!this.lamp.lit) return this.hud.toast(TEXTS.hints.flashNoLight, COLORS.uiDanger);
    if (this.lamp.setLevel(this.lamp.level + step)) {
      this.hud.flamePulse();
      sound.flame(step > 0);
    }
    return null;
  }

  // «Спалах» (GDD 5.2): 1 мед — радіус ×2 на 1,5 с і знищення всіх тіней у ньому
  tryFlash() {
    const H = TEXTS.hints;
    const F = BALANCE.flash;
    if (this.phase !== 'night') return this.hud.toast(H.flashDay);
    if (this.player.honey < F.cost) return this.hud.toast(H.noHoney, COLORS.uiDanger);
    if (!this.lamp.lit) return this.hud.toast(H.flashNoLight, COLORS.uiDanger);
    this.player.honey -= F.cost;
    this.flashes += 1;
    const R = this.lamp.lightRadius * F.radiusMult;
    this.lamp.flash();
    sound.flash();
    this.shadows.flashKill(R);
    this.flashFx(R);
    return null;
  }

  flashFx(R) {
    const [r, g, b] = FLASH.screenFlash;
    this.cameras.main.flash(FLASH.screenFlashMs, r, g, b);
    // хвиля світла, що розходиться від каганця
    const ring = this.add.graphics().setDepth(DEPTH.fx).setBlendMode('ADD');
    const wave = { k: 0 };
    this.tweens.add({
      targets: wave,
      k: 1,
      duration: 650,
      ease: 'Cubic.out',
      onUpdate: () => {
        ring.clear();
        ring.lineStyle(10 * (1 - wave.k) + 2, FLASH.ringColor, 0.8 * (1 - wave.k));
        ring.strokeCircle(this.lamp.x, this.lamp.y, R * wave.k);
        ring.fillStyle(FLASH.color, 0.18 * (1 - wave.k)).fillCircle(this.lamp.x, this.lamp.y, R * wave.k);
      },
      onComplete: () => ring.destroy(),
    });
    this.pourFx.explode(28, this.lamp.fx, this.lamp.fy - 8);
    this.hud.toast(TEXTS.hud.flash);
  }

  endGame(win, reason) {
    if (this.over) return;
    this.over = true;
    this.player.stop();
    if (win) sound.victory();
    else sound.defeat();
    const stats = {
      win,
      reason,
      nights: this.nightsSurvived,
      melted: this.shadows.stats.melted,
      poured: this.jugsPoured,
      stolen: this.shadows.stats.stolen,
      flashes: this.flashes,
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

  // Чи натиснули клавішу з минулого кадру (і скинути прапорець)
  consume(key) {
    const was = !!this.pressed[key];
    this.pressed[key] = false;
    return was;
  }

  // ---------- взаємодія: жбани й підлив ----------

  interact(dt) {
    const p = this.player;
    const lamp = this.lamp;
    const H = TEXTS.hints;
    const feetY = p.y + 12;
    const E = this.keys.E;
    const pressed = this.consume('E');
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
            sound.pour();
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
    } else if (this.farm.nearestHive(p.x, feetY, P.interactRadius + 14)) {
      const h = this.farm.nearestHive(p.x, feetY, P.interactRadius + 14);
      if (this.phase !== 'night') hint = H.honeyDay;
      else if (!h.has) hint = H.hiveEmpty;
      else {
        hint = H.honey;
        if (pressed && this.farm.takeHoney(h)) {
          p.honey += BALANCE.honey.perHive;
          sound.honey();
          this.floatText(h.x, h.y - 50, H.honeyGot, COLORS.uiAccent);
        }
      }
    } else {
      const b = this.farm.nearestBarrel(p.x, feetY, P.interactRadius + 6);
      if (b) {
        if (b.jugs === 0) {
          hint = H.empty;
          if (pressed) sound.knock(); // гулко — порожньо
        }
        else if (p.jugs >= p.capacity) hint = H.handsFull;
        else {
          hint = H.take; // скільки лишилось — не кажемо
          if ((pressed || E.isDown) && this.pickCd <= 0 && this.farm.takeJug(b)) {
            p.jugs += 1;
            this.pickCd = P.pickupInterval;
            sound.pickup();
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

  // Атмосфера звуку: ніч, вітер, полум'я поруч, тривога при малій олії, відлік згасання
  updateSound(dt, level) {
    const lamp = this.lamp;
    const d = Phaser.Math.Distance.Between(this.player.x, this.player.y, lamp.x, lamp.y);
    const near = Math.max(0, 1 - d / AUDIO.lamp.hearRadius) ** 1.3;
    const night = this.phase === 'night';
    sound.update(dt, {
      night: level,
      wind: this.event === 'wind' ? AUDIO.night.windEvent : 1,
      lampNear: lamp.lit ? near * (lamp.ignite ?? 1) * (0.6 + 0.4 * lamp.flameCfg.radius) : 0,
      flame: lamp.level,
      lowOil: night && lamp.lit && lamp.lowOil && !this.over,
    });
    // каганець згас — тікає відлік
    if (night && !lamp.lit && !this.over) {
      const sec = Math.floor(lamp.outTimer);
      if (sec !== this.lastTick) {
        this.lastTick = sec;
        sound.tick();
      }
    } else this.lastTick = -1;
  }

  // ---------- цикл ----------

  update(time, deltaMs) {
    const dt = Math.min(deltaMs / 1000, 0.05);
    let hint = null;

    if (!this.over) {
      this.t += dt;
      this.playTime += dt;
      // P — запасна клавіша паузи: у повноекранному режимі Esc забирає браузер
      const pause = this.consume('ESC') | this.consume('P'); // обидва прапорці скидаються
      if (pause) {
        sound.pause(true);
        this.scene.launch('Pause');
        this.scene.pause();
        return;
      }
      this.player.update(dt, this.keys);
      hint = this.interact(dt);
      if (this.consume('SPACE')) this.tryFlash();
      const down = this.consume('Q');
      const up = this.consume('R');
      if (down || up) this.changeFlame(up ? 1 : -1);

      if (this.phase === 'day' && this.t >= this.dur.day) this.startNight();
      else if (this.phase === 'night') {
        this.lamp.burn(dt, burnForNight(this.n) * this.burnScale * this.lamp.burnMult);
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
    this.updateSound(dt, level);
    this.lighting.update(level, grade, this.lamp, this.player, time);
    this.farm.update(time, level > 0.5);
    this.hud.update(
      {
        F: this.lamp.F,
        Fmax: this.lamp.Fmax,
        lowOil: this.lamp.lowOil,
        jugs: this.player.jugs,
        capacity: this.player.capacity,
        honey: this.player.honey,
        flame: this.lamp.level,
        dt: deltaMs / 1000,
        event: this.phase === 'night' ? this.event : null,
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
