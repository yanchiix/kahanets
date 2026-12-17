import Phaser from 'phaser';
import { BALANCE } from '../config/balance.js';
import { FONT, COLORS } from '../config/style.js';
import { TEXTS } from '../config/texts.js';
import { drawBand, drawFlower, drawPanel } from '../objects/Ornament.js';
import LampArt from '../objects/LampArt.js';
import SoundToggle from '../objects/SoundToggle.js';
import { sound } from '../audio.js';
import { AUDIO } from '../config/audio.js';

const W = BALANCE.world.width;
const H = BALANCE.world.height;
const MENU_NIGHT = 0.35; // наскільки «нічна» атмосфера звуку в меню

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
        wordWrap: { width: 1000 },
      })
      .setOrigin(0.5);

    // правила
    const px = 560;
    const pw = 640;
    let py = 250;
    const panel = this.add.graphics();
    const rulesH = 64 + TEXTS.menu.rules.length * 27;
    drawPanel(panel, px, py, pw, rulesH, 0.7);
    this.add
      .text(px + 26, py + 14, TEXTS.menu.rulesTitle, { fontFamily: FONT.title, fontSize: '24px', color: COLORS.uiAccent })
      .setOrigin(0, 0);
    TEXTS.menu.rules.forEach((line, i) => {
      this.add.text(px + 30, py + 52 + i * 27, `•  ${line}`, { fontFamily: FONT.ui, fontSize: '16px', color: COLORS.uiText });
    });

    // керування: клавіша — дія, у два стовпці
    py += rulesH + 12;
    const rows = Math.ceil(TEXTS.menu.controls.length / 2);
    drawPanel(panel, px, py, pw, 52 + rows * 26, 0.7);
    this.add
      .text(px + 26, py + 12, TEXTS.menu.controlsTitle, { fontFamily: FONT.title, fontSize: '22px', color: COLORS.uiAccent })
      .setOrigin(0, 0);
    TEXTS.menu.controls.forEach(([key, action], i) => {
      const cx = px + 30 + (i < rows ? 0 : pw / 2 - 6);
      const cy = py + 48 + (i % rows) * 26;
      const k = this.add.text(cx, cy, key, { fontFamily: FONT.ui, fontSize: '15px', fontStyle: 'bold', color: COLORS.uiAccent });
      this.add.text(cx + k.width + 10, cy, `— ${action}`, { fontFamily: FONT.ui, fontSize: '15px', color: COLORS.uiText });
    });

    this.prompt = this.add
      .text(W / 2, H - 70, TEXTS.menu.startHint, {
        fontFamily: FONT.title,
        fontSize: '28px',
        color: '#f8ecd0',
        stroke: '#2b1d10',
        strokeThickness: 4,
      })
      .setOrigin(0.5);
    this.tweens.add({ targets: this.prompt, alpha: 0.45, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });

    new SoundToggle(this, W - 76, H - 66, 10);

    const start = () => {
      if (this.starting) return;
      this.starting = true;
      sound.click();
      this.cameras.main.fadeOut(500, 0, 0, 0);
      this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start('Game'));
    };
    this.input.keyboard.once('keydown-ENTER', start);
    this.input.keyboard.once('keydown-SPACE', start);
    this.input.once('pointerdown', start);
    this.cameras.main.fadeIn(600, 0, 0, 0);
  }

  update(time, delta) {
    this.lampArt.update(time);
    // меню: потріскує каганець, легкий нічний гул і вітер
    sound.update(delta / 1000, { night: MENU_NIGHT, lampNear: AUDIO.lamp.menu, flame: 1, menu: true });
  }
}
