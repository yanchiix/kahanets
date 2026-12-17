// HUD (GDD 9.2): олія каганця, жбани в руках, здоров'я, номер ночі й таймер фази, підказки.
import { BALANCE } from '../config/balance.js';
import { DEPTH, FONT, HUD, COLORS } from '../config/style.js';
import { TEXTS } from '../config/texts.js';
import { drawPanel } from './Ornament.js';
import { teardrop } from '../art.js';
import SoundToggle from './SoundToggle.js';

const W = BALANCE.world.width;
const TXT = { fontFamily: FONT.ui, color: COLORS.uiText, stroke: '#1b1410', strokeThickness: 3 };

export default class Hud {
  constructor(scene) {
    this.scene = scene;
    const d = DEPTH.hud;
    const { top, pad, leftW, centerW, rightW, panelH } = HUD;

    // панелі
    const panels = scene.add.graphics().setDepth(d);
    drawPanel(panels, pad, top, leftW, panelH);
    this.cx = W / 2;
    drawPanel(panels, this.cx - centerW / 2, top, centerW, panelH);
    drawPanel(panels, W - pad - rightW, top, rightW, panelH - 14);
    // сила полум'я — ліворуч від сердець
    this.flameX = W - pad - rightW - HUD.gap - HUD.flameW;
    drawPanel(panels, this.flameX, top, HUD.flameW, panelH);

    // олія
    scene.add.image(pad + 22, top + 21, 'jug').setDepth(d + 1).setScale(1.2);
    scene.add.text(pad + 38, top + 13, TEXTS.hud.oil, { ...TXT, fontSize: '15px', fontStyle: 'bold' }).setDepth(d + 1);
    this.oilText = scene.add
      .text(pad + leftW - 14, top + 13, '', { ...TXT, fontSize: '15px', fontStyle: 'bold' })
      .setOrigin(1, 0)
      .setDepth(d + 1);
    this.oilBar = scene.add.graphics().setDepth(d + 1);
    this.oilBarX = pad + 82;
    this.oilBarY = top + 15;

    // жбани в руках
    scene.add.text(pad + 14, top + 38, TEXTS.hud.hands, { ...TXT, fontSize: '14px' }).setDepth(d + 1);
    this.jugSlots = [];
    this.jugsX = pad + 92;
    this.jugsY = top + 47;

    // мед (для «Спалаху» й покращень)
    this.honeyIcon = scene.add.image(pad + leftW - 62, top + 46, 'honey').setDepth(d + 1).setScale(1.1);
    this.honeyText = scene.add
      .text(pad + leftW - 50, top + 37, '', { ...TXT, fontSize: '15px', fontStyle: 'bold', color: COLORS.uiAccent })
      .setDepth(d + 1);

    // фаза й таймер
    this.phaseText = scene.add
      .text(this.cx + 10, top + 10, '', { ...TXT, fontFamily: FONT.title, fontSize: '22px' })
      .setOrigin(0.5, 0)
      .setDepth(d + 1);
    this.timerText = scene.add
      .text(this.cx + 10, top + 36, '', { ...TXT, fontSize: '15px', color: COLORS.uiAccent })
      .setOrigin(0.5, 0)
      .setDepth(d + 1);
    this.icon = scene.add.graphics().setDepth(d + 1);
    this.progress = scene.add.graphics().setDepth(d + 1);

    // полум'я: назва режиму, три язички (тліє / горить / палає), клавіші
    const fx = this.flameX;
    scene.add.text(fx + 14, top + 9, TEXTS.hud.flameTitle, { ...TXT, fontSize: '14px' }).setDepth(d + 1);
    this.flameName = scene.add
      .text(fx + HUD.flameW - 14, top + 8, '', { ...TXT, fontSize: '15px', fontStyle: 'bold', color: COLORS.uiAccent })
      .setOrigin(1, 0)
      .setDepth(d + 1);
    this.flamePips = scene.add.graphics().setDepth(d + 1);
    this.flameKeys = scene.add
      .text(fx + HUD.flameW - 14, top + 38, TEXTS.hud.flameKeys, { ...TXT, fontSize: '13px', color: '#b9ad94' })
      .setOrigin(1, 0)
      .setDepth(d + 1);
    this.flameShown = null;
    this.flameBump = 0;

    // серця
    this.hearts = [];
    for (let i = 0; i < BALANCE.player.hp; i++) {
      this.hearts.push(scene.add.image(W - pad - rightW + 30 + i * 36, top + 25, 'heart').setDepth(d + 1).setScale(1.3));
    }

    // підказка дії, сповіщення, попередження
    this.hintBack = scene.add.graphics().setDepth(d);
    this.hint = scene.add
      .text(this.cx, HUD.hintY, '', { ...TXT, fontSize: '17px', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setDepth(d + 1);
    this.toastText = scene.add
      .text(this.cx, HUD.toastY, '', { ...TXT, fontSize: '16px', color: COLORS.uiAccent })
      .setOrigin(0.5)
      .setDepth(d + 1)
      .setAlpha(0);
    this.warn = scene.add
      .text(this.cx, HUD.warnY, '', {
        ...TXT,
        fontFamily: FONT.title,
        fontSize: '34px',
        color: COLORS.uiDanger,
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setVisible(false);
    this.controls = scene.add
      .text(pad, BALANCE.world.height - 10, TEXTS.controls, { ...TXT, fontSize: '13px' })
      .setOrigin(0, 1)
      .setDepth(d + 1)
      .setAlpha(0.75);
    // звук — у правому нижньому куті
    this.soundBtn = new SoundToggle(scene, W - HUD.soundX, BALANCE.world.height - HUD.soundY, d + 1);
  }

  toast(text, color = COLORS.uiAccent, ms = 1100) {
    const t = this.toastText;
    this.scene.tweens.killTweensOf(t);
    t.setText(text).setColor(color).setAlpha(1).setY(HUD.toastY);
    this.scene.tweens.add({ targets: t, alpha: 0, y: HUD.toastY - 16, delay: ms, duration: 600 });
  }

  // Режим полум'я змінився — язичок коротко підстрибує
  flamePulse() {
    this.flameBump = 1;
  }

  // Три язички полум'я: активний — яскравий і більший, решта — тьмяні обриси
  drawFlamePips(level, night, t, dt) {
    const g = this.flamePips;
    g.clear();
    this.flameBump = Math.max(0, this.flameBump - dt * 4);
    const base = HUD.top + 54;
    const sizes = [0.62, 0.82, 1.05];
    sizes.forEach((k, i) => {
      const x = this.flameX + 22 + i * 26;
      const active = i === level;
      const lift = active ? 1 + 0.35 * this.flameBump : 1;
      const breathe = active && night ? 1 + 0.08 * Math.sin(t * 9 + i) : 1;
      const h = 22 * k * lift * breathe;
      const w = 7 * k * lift;
      if (active) {
        const outer = night ? 0xf29a2e : 0x9a7a4a;
        g.fillStyle(outer, 1).fillPoints(teardrop(x, base, w, h, 0), true);
        g.fillStyle(night ? 0xffe08a : 0xcbb48a, 1).fillPoints(teardrop(x, base, w * 0.55, h * 0.6, 0), true);
      } else {
        g.lineStyle(1.5, 0x9a7a4a, 0.6).strokePoints(teardrop(x, base, w, h, 0), true);
      }
    });
  }

  update(st, time) {
    const t = time / 1000;

    // смуга олії; при малій олії — червона й пульсує
    const k = st.F / st.Fmax;
    const g = this.oilBar;
    g.clear();
    g.fillStyle(0x0d0a08, 0.9).fillRoundedRect(this.oilBarX, this.oilBarY, HUD.oilBarW, HUD.oilBarH, 5);
    const pulse = st.lowOil ? 0.65 + 0.35 * Math.sin(t * 8) : 1;
    if (k > 0) {
      g.fillStyle(st.lowOil ? HUD.oilColorLow : HUD.oilColor, pulse);
      g.fillRoundedRect(this.oilBarX + 2, this.oilBarY + 2, Math.max(6, (HUD.oilBarW - 4) * k), HUD.oilBarH - 4, 4);
    }
    g.lineStyle(1, 0xa8762a, 0.9).strokeRoundedRect(this.oilBarX, this.oilBarY, HUD.oilBarW, HUD.oilBarH, 5);
    this.oilText.setText(`${Math.round(k * 100)}%`).setColor(st.lowOil ? COLORS.uiDanger : COLORS.uiText);

    // жбани: заповнені й порожні слоти
    while (this.jugSlots.length < st.capacity) {
      this.jugSlots.push(this.scene.add.image(0, 0, 'jug').setDepth(DEPTH.hud + 1).setScale(1.1));
    }
    this.jugSlots.forEach((img, i) => {
      img.setPosition(this.jugsX + i * 22, this.jugsY).setVisible(i < st.capacity);
      img.setAlpha(i < st.jugs ? 1 : 0.22);
    });

    this.honeyText.setText(`×${st.honey}`);
    this.honeyIcon.setAlpha(st.honey > 0 ? 1 : 0.35);

    // фаза
    const night = st.phase === 'night';
    const label =
      st.phase === 'day' ? TEXTS.hud.day(st.n) : night ? TEXTS.hud.night(st.n, BALANCE.nights) : TEXTS.hud.dawn;
    this.phaseText.setText(label);
    const s = Math.ceil(st.timeLeft);
    const timed = st.phase === 'day' || night;
    const clock = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
    // нічна подія — поруч із таймером
    this.timerText.setText(timed ? (st.event ? `${clock} · ${TEXTS.events[st.event].name}` : clock) : '');

    // сонце або місяць
    const ic = this.icon;
    ic.clear();
    const ix = this.cx - HUD.centerW / 2 + 28;
    const iy = HUD.top + 32;
    if (night) {
      ic.fillStyle(0xe9e4cf).fillCircle(ix, iy, 11);
      ic.fillStyle(COLORS.ui).fillCircle(ix + 6, iy - 4, 10);
    } else {
      ic.fillStyle(0xf2c14e).fillCircle(ix, iy, 8);
      ic.lineStyle(2, 0xf2c14e);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + t * 0.3;
        ic.lineBetween(ix + Math.cos(a) * 11, iy + Math.sin(a) * 11, ix + Math.cos(a) * 15, iy + Math.sin(a) * 15);
      }
    }

    // прогрес фази
    const pg = this.progress;
    pg.clear();
    const bw = HUD.centerW - 70;
    const bx = this.cx - bw / 2 + 18;
    const by = HUD.top + HUD.panelH - 9;
    pg.fillStyle(0x0d0a08, 0.8).fillRect(bx, by, bw, 3);
    pg.fillStyle(night ? 0x8fa0d8 : 0xf2c14e, 0.9).fillRect(bx, by, bw * st.phaseProgress, 3);

    // полум'я (керується лише вночі; вдень панель приглушена)
    const lvl = st.flame ?? 1;
    if (this.flameShown !== lvl) {
      this.flameShown = lvl;
      this.flameName.setText(TEXTS.hud.flameLevels[lvl]);
    }
    this.drawFlamePips(lvl, night, t, st.dt ?? 0.016);
    this.flameName.setAlpha(night ? 1 : 0.5);
    this.flameKeys.setAlpha(night ? 0.9 : 0.4);

    // серця
    this.hearts.forEach((h, i) => h.setTexture(i < st.hp ? 'heart' : 'heartEmpty'));

    // підказка
    this.hint.setText(st.hint || '');
    this.hintBack.clear();
    if (st.hint) {
      const w = this.hint.width + 34;
      drawPanel(this.hintBack, this.cx - w / 2, HUD.hintY - 17, w, 34, 0.75);
    }

    // каганець згасає — відлік до поразки
    if (st.lampOut) {
      const left = Math.max(0, st.Tg - st.outTimer).toFixed(1);
      this.warn.setVisible(true).setText(TEXTS.hints.lampOut(left)).setAlpha(0.65 + 0.35 * Math.sin(t * 10));
    } else {
      this.warn.setVisible(false);
    }

    // підказка керування зникає після першого дня
    if (st.n > 1 && this.controls.alpha > 0) this.controls.setAlpha(Math.max(0, this.controls.alpha - 0.01));
  }
}
