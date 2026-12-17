import Phaser from 'phaser';
import { BALANCE } from '../config/balance.js';
import { FONT, COLORS, DEPTH } from '../config/style.js';
import { TEXTS } from '../config/texts.js';
import { drawPanel, drawBand } from '../objects/Ornament.js';
import SoundToggle from '../objects/SoundToggle.js';
import { sound } from '../audio.js';

const W = BALANCE.world.width;
const H = BALANCE.world.height;

// Пауза поверх гри: продовжити або вийти в меню
export default class PauseScene extends Phaser.Scene {
  constructor() {
    super('Pause');
  }

  create() {
    const T = TEXTS.pause;
    this.add.rectangle(0, 0, W, H, 0x0a0710, 0.6).setOrigin(0).setDepth(DEPTH.overlay);
    const pw = 440;
    const ph = 290;
    const px = (W - pw) / 2;
    const py = (H - ph) / 2;
    const g = this.add.graphics().setDepth(DEPTH.overlay);
    drawPanel(g, px, py, pw, ph, 0.92);
    drawBand(g, px + 30, py + 78, pw - 60, 0.7);
    this.add
      .text(W / 2, py + 40, T.title, { fontFamily: FONT.title, fontSize: '40px', color: COLORS.uiText })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    new SoundToggle(this, W / 2 - 12, py + ph - 22, DEPTH.overlay);

    const resume = () => {
      sound.pause(false);
      this.scene.stop();
      this.scene.resume('Game');
    };
    const toMenu = () => {
      this.scene.stop('Game');
      this.scene.start('Menu');
    };
    this.button(W / 2, py + 132, `${T.resume}  ·  ${T.resumeKey}`, resume);
    this.button(W / 2, py + 196, `${T.menu}  ·  ${T.menuKey}`, toMenu);
    this.add
      .text(W / 2, py + 240, T.note, { fontFamily: FONT.ui, fontSize: '14px', color: '#b9ad94' })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    this.input.keyboard.on('keydown-ESC', resume);
    this.input.keyboard.on('keydown-P', resume);
    this.input.keyboard.on('keydown-ENTER', resume);
    this.input.keyboard.on('keydown-M', toMenu);
  }

  button(x, y, label, onClick) {
    const t = this.add
      .text(x, y, label, {
        fontFamily: FONT.title,
        fontSize: '24px',
        color: COLORS.uiText,
        backgroundColor: '#2a1d14',
        padding: { x: 22, y: 8 },
      })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setInteractive({ useHandCursor: true });
    t.on('pointerover', () => t.setColor(COLORS.uiAccent));
    t.on('pointerout', () => t.setColor(COLORS.uiText));
    t.on('pointerdown', onClick);
    return t;
  }
}
