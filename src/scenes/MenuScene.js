import Phaser from 'phaser';
import { BALANCE } from '../config/balance.js';
import { FONT, COLORS } from '../config/style.js';
import { TEXTS } from '../config/texts.js';
import { drawBand, drawFlower, drawPanel } from '../objects/Ornament.js';
import LampArt from '../objects/LampArt.js';

const W = BALANCE.world.width;
const H = BALANCE.world.height;

// Головне меню: назва, логлайн, живий каганець, короткі правила
export default class MenuScene extends Phaser.Scene {
  constructor() {
    super('Menu');
  }

  create() {
    const bg = this.add.graphics();
    bg.fillGradientStyle(0x1d1526, 0x1d1526, 0x0a0910, 0x0a0910, 1).fillRect(0, 0, W, H);

    const orn = this.add.graphics();
    drawBand(orn, 40, 34, W - 80, 1);
    drawBand(orn, 40, H - 34, W - 80, 1);
    drawFlower(orn, 34, 34, 18);
    drawFlower(orn, W - 34, 34, 18);
    drawFlower(orn, 34, H - 34, 18);
    drawFlower(orn, W - 34, H - 34, 18);

    this.lampArt = new LampArt(this, 330, 500, 4.2);

    this.add
      .text(W / 2, 128, TEXTS.title, {
        fontFamily: FONT.title,
        fontSize: '92px',
        color: '#f8ecd0',
        stroke: '#2b1d10',
        strokeThickness: 6,
        shadow: { offsetX: 0, offsetY: 0, color: '#ff9a3a', blur: 24, fill: true, stroke: false },
      })
      .setOrigin(0.5);
    this.add
      .text(W / 2, 210, TEXTS.logline, {
        fontFamily: FONT.ui,
        fontSize: '20px',
        color: '#d9cdb4',
        align: 'center',
        wordWrap: { width: 760 },
      })
      .setOrigin(0.5);

    // правила
    const px = 600;
    const py = 290;
    const pw = 560;
    const ph = 250;
    const panel = this.add.graphics();
    drawPanel(panel, px, py, pw, ph, 0.7);
    this.add
      .text(px + 26, py + 18, TEXTS.menu.rulesTitle, { fontFamily: FONT.title, fontSize: '26px', color: COLORS.uiAccent })
      .setOrigin(0, 0);
    TEXTS.menu.rules.forEach((line, i) => {
      this.add.text(px + 30, py + 60 + i * 31, `•  ${line}`, {
        fontFamily: FONT.ui,
        fontSize: '17px',
        color: COLORS.uiText,
        wordWrap: { width: pw - 60 },
      });
    });
    this.add
      .text(px + pw / 2, py + ph + 26, TEXTS.controls, { fontFamily: FONT.ui, fontSize: '16px', color: '#b9ad94' })
      .setOrigin(0.5);

    this.prompt = this.add
      .text(W / 2, H - 92, TEXTS.menu.startHint, {
        fontFamily: FONT.title,
        fontSize: '28px',
        color: '#f8ecd0',
        stroke: '#2b1d10',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: this.prompt, alpha: 0.45, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    const start = () => {
      if (this.starting) return;
      this.starting = true;
      this.cameras.main.fadeOut(500, 0, 0, 0);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Game'));
    };
    this.input.keyboard.once('keydown-ENTER', start);
    this.input.keyboard.once('keydown-SPACE', start);
    this.input.once('pointerdown', start);
    this.cameras.main.fadeIn(600, 0, 0, 0);
  }

  update(time) {
    this.lampArt.update(time);
  }
}
