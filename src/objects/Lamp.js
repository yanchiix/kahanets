// Каганець: рівень олії F, радіус світла R і живе полум'я (GDD 5.2).
import { BALANCE } from '../config/balance.js';
import { DEPTH, LIGHT } from '../config/style.js';
import { flickerNoise, noise1, teardrop } from '../art.js';

const L = BALANCE.lamp;
const M = BALANCE.map;

export default class Lamp {
  constructor(scene, farm) {
    this.scene = scene;
    this.x = M.lamp.x;
    this.y = M.lamp.y - 6; // центр світла — над пеньком
    this.fx = farm.lampTop.x; // кінчик ґнота
    this.fy = farm.lampTop.y;

    this.F = L.startOil;
    this.Fmax = L.Fmax;
    this.Rmax = L.Rmax;
    this.night = false;
    this.lit = false;
    this.ignite = 0; // 0..1 — наскільки розгорілось полум'я
    this.outTimer = 0; // с без світла вночі
    this.flashT = 0; // залишок «Спалаху»
    this.level = BALANCE.flame.start; // сила полум'я: 0 тліє, 1 горить, 2 палає
    this.mods = { radius: 1, burn: 1, flicker: 1 }; // множники нічної події
    this.smoothR = 0; // радіус, що плавно наздоганяє цільовий
    this.visualR = 0; // радіус з мерехтінням (для малювання)

    this.halo = scene.add
      .image(this.fx, this.fy, 'glow')
      .setBlendMode('ADD')
      .setTint(LIGHT.haloColor)
      .setDepth(DEPTH.flame - 1)
      .setAlpha(0);
    this.flame = scene.add.graphics().setDepth(DEPTH.flame);
    this.embers = scene.add
      .particles(this.fx, this.fy - 10, 'spark', {
        lifespan: { min: 900, max: 1500 },
        speedY: { min: -60, max: -28 },
        speedX: { min: -12, max: 12 },
        scale: { start: 0.38, end: 0 },
        alpha: { start: 1, end: 0 },
        tint: [0xffd27a, 0xff9a3a, 0xffb85a],
        blendMode: 'ADD',
        frequency: LIGHT.emberEvery,
        emitting: false,
      })
      .setDepth(DEPTH.flame);
  }

  get fill() {
    return this.F / this.Fmax;
  }

  get lowOil() {
    return this.fill < L.lowOil;
  }

  // R = Rmin + (Rmax − Rmin) · F / Fmax
  get baseRadius() {
    return L.Rmin + (this.Rmax - L.Rmin) * this.fill;
  }

  get flameCfg() {
    return BALANCE.flame.levels[this.level];
  }

  // Радіус з урахуванням сили полум'я й нічної події (без «Спалаху»)
  get lightRadius() {
    return this.baseRadius * this.flameCfg.radius * this.mods.radius;
  }

  // Множник витрати олії від сили полум'я й події
  get burnMult() {
    return this.flameCfg.burn * this.mods.burn;
  }

  get meltMult() {
    return this.flameCfg.melt;
  }

  // Повертає true, якщо сила полум'я змінилась
  setLevel(level) {
    const next = Math.max(0, Math.min(BALANCE.flame.levels.length - 1, level));
    if (next === this.level) return false;
    this.level = next;
    return true;
  }

  get targetRadius() {
    if (!this.lit) return 0;
    return this.flashT > 0 ? this.lightRadius * BALANCE.flash.radiusMult : this.lightRadius;
  }

  // Ігровий радіус безпеки (плавний, без мерехтіння)
  get radius() {
    return this.smoothR;
  }

  startNight() {
    this.night = true;
    this.lit = this.F > 0;
    this.outTimer = 0;
    this.level = BALANCE.flame.start;
  }

  endNight() {
    this.night = false;
    this.lit = false;
    this.outTimer = 0;
    this.flashT = 0;
    this.level = BALANCE.flame.start;
  }

  // Вночі олія горить зі швидкістю rate за секунду; при F = 0 світло гасне
  burn(dt, rate) {
    if (!this.night) return;
    if (this.lit) {
      this.F -= rate * dt;
      if (this.F <= 0) {
        this.F = 0;
        this.lit = false;
      }
    } else {
      this.outTimer += dt;
    }
  }

  // Повертає, скільки олії реально додано (повний каганець не бере більше)
  pour(amount) {
    const before = this.F;
    this.F = Math.min(this.Fmax, this.F + amount);
    if (this.night && this.F > 0 && !this.lit) {
      this.lit = true;
      this.outTimer = 0;
    }
    return this.F - before;
  }

  // «Спалах»: радіус ×radiusMult на duration с
  flash() {
    this.flashT = BALANCE.flash.duration;
  }

  get flashing() {
    return this.flashT > 0;
  }

  steal(amount) {
    this.F = Math.max(0, this.F - amount);
    if (this.F === 0) this.lit = false;
  }

  update(dt, time) {
    const t = time / 1000;
    this.flashT = Math.max(0, this.flashT - dt);
    this.ignite += ((this.lit ? 1 : 0) - this.ignite) * Math.min(1, dt / L.igniteTime * 2.5);
    const lerpK = this.flashT > 0 ? BALANCE.flash.radiusLerp : L.radiusLerp;
    this.smoothR += (this.targetRadius - this.smoothR) * Math.min(1, lerpK * dt);

    // мерехтіння: при малій олії сильніше й нервовіше
    const amp = (this.lowOil ? L.flickerLow : L.flickerNormal) * this.mods.flicker;
    const n = flickerNoise(t * (this.lowOil ? 1.8 : 1), 1) - 0.5;
    this.visualR = this.smoothR * (1 + amp * 2 * n);
    this.flick = n;

    this.drawFlame(t);
  }

  // Полум'я з трьох шарів-крапель, кожен зі своїм шумом: висота, ширина й нахил «дихають»
  drawFlame(t) {
    const g = this.flame;
    g.clear();
    const s =
      this.ignite *
      (LIGHT.flameMinScale + (1 - LIGHT.flameMinScale) * this.fill) *
      (this.night ? this.flameCfg.radius : 1); // тліє — маленьке, палає — високе

    if (s < 0.03) {
      this.halo.setAlpha(0);
      this.embers.stop();
      // вночі без олії ґніт ще тліє
      if (this.night && !this.lit) {
        const p = 0.5 + 0.5 * Math.sin(t * 6);
        g.fillStyle(0xff4a1a, 0.5 + 0.4 * p).fillCircle(this.fx, this.fy + 2, 1.6 + p);
      }
      return;
    }

    const layers = [
      [LIGHT.flameOuter, 0.85, 1, 1],
      [LIGHT.flameMid, 0.95, 0.68, 0.72],
      [LIGHT.flameCore, 1, 0.36, 0.42],
    ];
    const nervous = (this.lowOil ? 1.7 : 1) * (this.mods.flicker > 1 ? 1.4 : 1);
    layers.forEach(([color, alpha, kw, kh], k) => {
      const n1 = flickerNoise(t * 2.6 * nervous, 10 + k * 3);
      const n2 = noise1(t * 7 * nervous + k * 11);
      const h = LIGHT.flameHeight * s * kh * (0.8 + 0.45 * n1);
      const w = LIGHT.flameWidth * s * kw * (0.85 + 0.3 * n2);
      const sway = (flickerNoise(t * 1.4, 20 + k) - 0.5) * 6 * s;
      g.fillStyle(color, alpha).fillPoints(teardrop(this.fx, this.fy + 1, w, h, sway), true);
    });

    const hn = flickerNoise(t * 3, 5);
    this.halo
      .setPosition(this.fx, this.fy - LIGHT.flameHeight * s * 0.35)
      .setScale((LIGHT.haloSize * s * (0.85 + 0.3 * hn)) / 128)
      .setAlpha(LIGHT.haloAlpha * this.ignite);
    this.embers.setPosition(this.fx, this.fy - LIGHT.flameHeight * s * 0.8);
    if (this.lit && !this.embers.emitting) this.embers.start();
    if (!this.lit) this.embers.stop();
  }
}
