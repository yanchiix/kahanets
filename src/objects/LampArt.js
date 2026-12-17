// Великий каганець для меню й кінцевих екранів: малюнок + живе полум'я + тепле світло + іскри.
import { LIGHT } from '../config/style.js';
import { makeRng, flickerNoise, noise1, teardrop } from '../art.js';
import { drawLampIcon } from './Ornament.js';

export default class LampArt {
  constructor(scene, x, y, scale = 3, { lit = true, glow = 1 } = {}) {
    this.scene = scene;
    this.scale = scale;
    this.lit = lit;
    this.glowK = glow;
    this.light = scene.add.image(x, y - 20 * scale, 'glow').setBlendMode('ADD').setTint(LIGHT.glowColor);
    const g = scene.add.graphics().setPosition(x, y).setScale(scale);
    const tip = drawLampIcon(g, makeRng(9));
    this.fx = x + tip.x * scale;
    this.fy = y + tip.y * scale;
    this.halo = scene.add.image(this.fx, this.fy, 'glow').setBlendMode('ADD').setTint(LIGHT.haloColor);
    this.flame = scene.add.graphics();
    this.embers = scene.add.particles(this.fx, this.fy - 20, 'spark', {
      lifespan: { min: 1400, max: 2400 },
      speedY: { min: -70, max: -30 },
      speedX: { min: -18, max: 18 },
      scale: { start: 0.6, end: 0 },
      alpha: { start: 1, end: 0 },
      tint: [0xffd27a, 0xff9a3a],
      blendMode: 'ADD',
      frequency: 160,
      emitting: lit,
    });
  }

  update(time) {
    const t = time / 1000;
    const s = this.scale;
    const g = this.flame;
    g.clear();
    if (!this.lit) {
      const p = 0.5 + 0.5 * Math.sin(t * 3);
      g.fillStyle(0xff4a1a, 0.4 + 0.4 * p).fillCircle(this.fx, this.fy + 2, 2 + p * 1.5);
      this.light.setAlpha(0.06 * p).setScale(1.2);
      this.halo.setAlpha(0);
      return;
    }
    [
      [LIGHT.flameOuter, 0.85, 1, 1],
      [LIGHT.flameMid, 0.95, 0.68, 0.72],
      [LIGHT.flameCore, 1, 0.36, 0.42],
    ].forEach(([color, alpha, kw, kh], k) => {
      const h = LIGHT.flameHeight * s * kh * (0.8 + 0.45 * flickerNoise(t * 2.6, 10 + k * 3));
      const w = LIGHT.flameWidth * s * kw * (0.85 + 0.3 * noise1(t * 7 + k * 11));
      const sway = (flickerNoise(t * 1.4, 20 + k) - 0.5) * 6 * s;
      g.fillStyle(color, alpha).fillPoints(teardrop(this.fx, this.fy + s, w, h, sway), true);
    });
    const n = flickerNoise(t * 3, 5);
    this.halo.setPosition(this.fx, this.fy - LIGHT.flameHeight * s * 0.4).setScale(s * 0.4 * (0.85 + 0.3 * n)).setAlpha(0.6);
    this.light.setScale(s * 1.1 * (0.95 + 0.1 * n)).setAlpha(0.22 * this.glowK);
  }
}
