import Phaser from 'phaser';
import { BALANCE, burnForNight } from '../config/balance.js';
import { DEPTH, FONT, LIGHT } from '../config/style.js';
import { TEXTS } from '../config/texts.js';
import { smooth, lerp, lerpColor } from '../art.js';
import Farm from '../objects/Farm.js';
import Player from '../objects/Player.js';
import Lamp from '../objects/Lamp.js';
import Lighting from '../objects/Lighting.js';

const M = BALANCE.map;
const PH = BALANCE.phases;
const W = BALANCE.world.width;
const BANNER_Y = 104; // під майбутнім HUD, над хатою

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

    this.physics.world.setBounds(0, 0, BALANCE.world.width, BALANCE.world.height);
    this.farm = new Farm(this);
    this.player = new Player(this, M.playerStart.x, M.playerStart.y);
    this.physics.add.collider(this.player.sprite, this.farm.colliders);
    this.lamp = new Lamp(this, this.farm);
    this.lighting = new Lighting(this);
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE,ESC');

    this.createBanner();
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
    const [title, ...rest] = TEXTS.nights[this.n - 1].split('. ');
    this.showBanner(title, rest.join('. '));
  }

  startDawn() {
    this.phase = 'dawn';
    this.t = 0;
    this.lamp.endNight();
    this.showBanner(TEXTS.dawn, '');
  }

  endDawn() {
    if (this.n >= BALANCE.nights) {
      // етап 3: тут буде екран перемоги
      this.phase = 'done';
      this.showBanner(TEXTS.victoryTitle, TEXTS.victorySub, true);
      return;
    }
    this.n += 1;
    this.startDay();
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
      const k = 1 - left / d.dusk; // 0 → 1 за сутінки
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

  showBanner(title, sub, stay = false) {
    this.tweens.killTweensOf([this.bannerTitle, this.bannerSub, this.bannerBack]);
    this.bannerTitle.setText(title).setAlpha(0).setY(BANNER_Y - 10);
    this.bannerSub.setText(sub).setAlpha(0);
    this.bannerBack.setAlpha(0);
    this.tweens.add({ targets: this.bannerBack, alpha: 0.55, duration: 600 });
    this.tweens.add({ targets: this.bannerTitle, alpha: 1, y: BANNER_Y, duration: 600, ease: 'Sine.out' });
    this.tweens.add({ targets: this.bannerSub, alpha: 1, duration: 600, delay: 200 });
    if (!stay) {
      this.tweens.add({
        targets: [this.bannerTitle, this.bannerSub, this.bannerBack],
        alpha: 0,
        duration: 800,
        delay: PH.bannerTime * 1000,
      });
    }
  }

  // ---------- цикл ----------

  update(time, deltaMs) {
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.t += dt;
    this.player.update(dt, this.keys);

    if (this.phase === 'day' && this.t >= this.dur.day) this.startNight();
    else if (this.phase === 'night') {
      this.lamp.burn(dt, burnForNight(this.n) * this.burnScale);
      // світанок перевіряється першим: світанок і поразка в одному кадрі — перемога (GDD 4.4)
      if (this.t >= this.dur.night) this.startDawn();
    } else if (this.phase === 'dawn' && this.t >= this.dur.dawn) this.endDawn();

    const { level, grade } = this.atmosphere();
    this.lamp.update(dt, time);
    this.lighting.update(level, grade, this.lamp, this.player, time);
    this.farm.update(time, level > 0.5);
  }
}
