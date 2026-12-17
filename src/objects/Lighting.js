// Атмосфера: кольорова градація сцени, темрява з м'яким колом світла каганця, тепла пляма на землі.
import { BALANCE } from '../config/balance.js';
import { DEPTH, LIGHT } from '../config/style.js';

const W = BALANCE.world.width;
const H = BALANCE.world.height;
const LIGHT_TEX = 256; // половина розміру текстури 'light'
const GLOW_TEX = 128; // половина розміру текстури 'glow'

export default class Lighting {
  constructor(scene) {
    this.scene = scene;
    // множення кольору: тепла золота година, холодна ніч, рожевий світанок
    this.grade = scene.add
      .rectangle(0, 0, W, H, LIGHT.gradeDay)
      .setOrigin(0)
      .setBlendMode('MULTIPLY')
      .setDepth(DEPTH.grade);
    // тепле світло на землі навколо каганця
    this.glow = scene.add.image(0, 0, 'glow').setBlendMode('ADD').setTint(LIGHT.glowColor).setDepth(DEPTH.glow).setAlpha(0);
    // темрява: щокадру заливаємо й «витираємо» м'яке коло світла
    this.dark = scene.add.renderTexture(0, 0, W, H).setOrigin(0).setDepth(DEPTH.darkness);
    this.eraser = scene.make.image({ key: 'light', add: false });
    // межа безпеки
    this.ring = scene.add.graphics().setDepth(DEPTH.lightRing);
    this.darkMult = 1; // нічна подія «Повня» робить темряву світлішою
  }

  update(level, gradeColor, lamp, player, time) {
    const t = time / 1000;
    this.grade.setFillStyle(gradeColor);
    this.grade.setVisible(gradeColor !== LIGHT.gradeDay);

    const lightR = lamp.visualR * BALANCE.lamp.softEdge;

    // темрява
    if (level < 0.005) {
      this.dark.setVisible(false);
    } else {
      this.dark.setVisible(true);
      this.dark.clear();
      this.dark.fill(LIGHT.darkness, level * BALANCE.phases.nightAlpha * this.darkMult);
      if (lightR > 1) {
        this.eraser.setPosition(lamp.x, lamp.y).setScale(lightR / LIGHT_TEX).setAlpha(1);
        this.dark.erase(this.eraser);
      }
      // ледь помітне світло навколо гравця — щоб бачити себе в темряві (не захищає)
      // з'являється лише в глибокі сутінки й уночі
      const P = BALANCE.player;
      const auraK = Math.max(0, Math.min(1, (level - 0.45) / 0.4));
      if (auraK > 0) {
        this.eraser.setPosition(player.x, player.y + 4).setScale(P.aura / LIGHT_TEX).setAlpha(P.auraAlpha * auraK);
        this.dark.erase(this.eraser);
      }
    }

    // тепла пляма (сильніша, коли темно)
    if (lightR > 1) {
      this.glow
        .setVisible(true)
        .setPosition(lamp.x, lamp.y)
        .setScale((lightR * 0.8) / GLOW_TEX) // лишається всередині кола, без «ореолу» на темряві
        .setAlpha(LIGHT.glowAlpha * Math.min(1, level * 1.4) * (0.92 + 0.16 * (lamp.flick ?? 0)));
    } else {
      this.glow.setVisible(false);
    }

    // межа безпеки: тепла й ледь помітна; при малій олії — пульсує червоним (GDD 5.2)
    const g = this.ring;
    g.clear();
    const R = lamp.visualR;
    if (R > 8 && level > 0.3) {
      if (lamp.lowOil) {
        const p = 0.5 + 0.5 * Math.sin(t * 6);
        g.lineStyle(14, LIGHT.dangerColor, 0.04 + 0.06 * p).strokeCircle(lamp.x, lamp.y, R);
        g.lineStyle(6, LIGHT.dangerColor, 0.08 + 0.12 * p).strokeCircle(lamp.x, lamp.y, R);
        g.lineStyle(1.5, LIGHT.dangerColor, 0.12 + 0.25 * p).strokeCircle(lamp.x, lamp.y, R);
      } else {
        g.lineStyle(6, LIGHT.ringColor, LIGHT.ringAlpha * 0.5).strokeCircle(lamp.x, lamp.y, R);
        g.lineStyle(1.5, LIGHT.ringColor, LIGHT.ringAlpha).strokeCircle(lamp.x, lamp.y, R);
      }
    }
  }
}
