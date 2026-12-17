import Phaser from 'phaser';
import { BALANCE } from '../config/balance.js';
import { FONT, COLORS } from '../config/style.js';
import { TEXTS } from '../config/texts.js';
import { drawBand, drawPanel } from '../objects/Ornament.js';
import LampArt from '../objects/LampArt.js';
import SoundToggle from '../objects/SoundToggle.js';
import { sound } from '../audio.js';
import { AUDIO } from '../config/audio.js';

const W = BALANCE.world.width;
const H = BALANCE.world.height;

// Підсумок: «Світанок над хутором» або «Темрява над хутором», статистика забігу
export default class EndScene extends Phaser.Scene {
  constructor() {
    super('End');
  }

  create(data) {
    const win = !!data.win;
    this.win = win;
    const bg = this.add.graphics();
    if (win) {
      bg.fillGradientStyle(0xffe3b3, 0xffe3b3, 0xd9826a, 0xd9826a, 1).fillRect(0, 0, W, H);
      // сонце, що сходить
      const sun = this.add.graphics();
      sun.fillStyle(0xfff3d0, 0.35).fillCircle(W / 2, H + 40, 260);
      sun.fillStyle(0xffd27a, 0.9).fillCircle(W / 2, H + 40, 170);
      this.tweens.add({ targets: sun, y: -30, duration: 4000, ease: 'Sine.out' });
    } else {
      bg.fillGradientStyle(0x0d0b16, 0x0d0b16, 0x1b1020, 0x1b1020, 1).fillRect(0, 0, W, H);
    }
    const orn = this.add.graphics().setAlpha(win ? 1 : 0.55);
    drawBand(orn, 40, 34, W - 80, 1);
    drawBand(orn, 40, H - 34, W - 80, 1);

    this.lampArt = new LampArt(this, 250, 470, 3.6, { lit: win, glow: win ? 0.6 : 0 });

    const titleColor = win ? '#5a2a14' : '#f0d9c0';
    this.add
      .text(W / 2 + 90, 150, win ? TEXTS.victoryTitle : TEXTS.defeatTitle, {
        fontFamily: FONT.title,
        fontSize: '60px',
        color: titleColor,
        stroke: win ? '#fff1d6' : '#000000',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    const sub = win ? TEXTS.victorySub : TEXTS.reasons[data.reason] ?? '';
    this.add
      .text(W / 2 + 90, 220, sub, {
        fontFamily: FONT.ui,
        fontSize: '21px',
        color: win ? '#6b3a20' : '#d0c2ad',
        align: 'center',
        wordWrap: { width: 720 },
      })
      .setOrigin(0.5);

    // статистика
    const px = W / 2 - 150;
    const py = 290;
    const panel = this.add.graphics();
    drawPanel(panel, px, py, 480, 262, 0.78);
    const E = TEXTS.end;
    [
      E.nights(data.nights ?? 0, BALANCE.nights),
      E.melted(data.melted ?? 0),
      E.poured(data.poured ?? 0),
      E.stolen(Math.round(data.stolen ?? 0)),
      E.flashes(data.flashes ?? 0),
      E.time(data.time ?? 0),
    ].forEach((line, i) => {
      this.add.text(px + 34, py + 24 + i * 38, line, { fontFamily: FONT.ui, fontSize: '20px', color: COLORS.uiText });
    });

    this.add
      .text(W / 2 + 90, H - 100, `${E.again}     ·     ${E.menu}`, {
        fontFamily: FONT.title,
        fontSize: '26px',
        color: win ? '#5a2a14' : '#f8ecd0',
      })
      .setOrigin(0.5);

    const go = (key) => {
      if (this.leaving) return;
      this.leaving = true;
      sound.click();
      this.cameras.main.fadeOut(450, 0, 0, 0);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(key));
    };
    this.input.keyboard.once('keydown-ENTER', () => go('Game'));
    this.input.keyboard.once('keydown-M', () => go('Menu'));
    new SoundToggle(this, W - 76, H - 66, 10, win);
    this.cameras.main.fadeIn(win ? 1200 : 700, win ? 255 : 0, win ? 236 : 0, win ? 200 : 0);
  }

  update(time, delta) {
    this.lampArt.update(time);
    // перемога — ранок із птахами й каганцем, поразка — темрява й гул
    sound.update(delta / 1000, this.win ? { night: 0, lampNear: AUDIO.lamp.menu * 0.6, flame: 1 } : { night: 0.8, lampNear: 0 });
  }
}
