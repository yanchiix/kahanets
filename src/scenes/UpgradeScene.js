import Phaser from 'phaser';
import { sound } from '../audio.js';
import { BALANCE } from '../config/balance.js';
import { FONT, COLORS, DEPTH } from '../config/style.js';
import { TEXTS } from '../config/texts.js';
import { makeRng, ink, inkLine } from '../art.js';
import { drawPanel, drawLampIcon, drawFlower } from '../objects/Ornament.js';

const W = BALANCE.world.width;
const H = BALANCE.world.height;
const UP = BALANCE.upgrades;
const KEYS = ['ONE', 'TWO', 'THREE'];

// Світанок між ночами: обміняти мед на одне покращення або зберегти його (GDD 6.3)
export default class UpgradeScene extends Phaser.Scene {
  constructor() {
    super('Upgrade');
  }

  create(data) {
    const T = TEXTS.upgrades;
    this.done = false;
    this.add.rectangle(0, 0, W, H, 0x2a1408, 0.45).setOrigin(0).setDepth(DEPTH.overlay);
    const g = this.add.graphics().setDepth(DEPTH.overlay);
    drawPanel(g, 150, 120, W - 300, 470, 0.9);
    drawFlower(g, 180, 150, 14);
    drawFlower(g, W - 180, 150, 14);
    this.add
      .text(W / 2, 168, T.title, { fontFamily: FONT.title, fontSize: '44px', color: COLORS.uiText })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);
    this.add
      .text(W / 2, 218, T.sub(data.honey), { fontFamily: FONT.ui, fontSize: '19px', color: COLORS.uiAccent })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay);

    data.options.forEach((o, i) => this.card(i, o, data.honey));

    this.add
      .text(W / 2, 548, T.skip, { fontFamily: FONT.title, fontSize: '22px', color: COLORS.uiText })
      .setOrigin(0.5)
      .setDepth(DEPTH.overlay)
      .setInteractive({ useHandCursor: true })
      .on('pointerdown', () => this.choose(null));
    this.input.keyboard.on('keydown-ENTER', () => this.choose(null));
  }

  card(i, o, honey) {
    const T = TEXTS.upgrades;
    const item = T.items[o.key];
    const cw = 270;
    const ch = 260;
    const x = W / 2 + (i - 1) * (cw + 30);
    const y = 385;
    const maxed = o.level >= UP.maxLevel;
    const ok = !maxed && honey >= UP.cost;

    const bg = this.add.graphics().setDepth(DEPTH.overlay);
    const drawBg = (hover) => {
      bg.clear();
      bg.fillStyle(hover && ok ? 0x4a3220 : 0x2a1d14, ok ? 0.95 : 0.6).fillRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 12);
      bg.lineStyle(2, hover && ok ? 0xf2b632 : 0xa8762a, ok ? 1 : 0.4).strokeRoundedRect(x - cw / 2, y - ch / 2, cw, ch, 12);
    };
    drawBg(false);

    const icon = this.add.graphics().setDepth(DEPTH.overlay).setAlpha(ok ? 1 : 0.4);
    this.drawIcon(icon, o.key, x, y - 50);

    const txt = (ty, s, size, color, font = FONT.ui) =>
      this.add
        .text(x, ty, s, { fontFamily: font, fontSize: size, color, align: 'center' })
        .setOrigin(0.5)
        .setDepth(DEPTH.overlay)
        .setAlpha(ok ? 1 : 0.5);
    txt(y + 22, item.name, '23px', COLORS.uiText, FONT.title);
    txt(y + 52, item.desc, '16px', '#d9cdb4');
    txt(y + 80, maxed ? T.maxed : T.level(o.level, UP.maxLevel), '14px', '#b9ad94');
    txt(y + 108, `${T.keyHint(i + 1)}  ${T.cost(UP.cost)}`, '16px', COLORS.uiAccent);

    if (!ok) return;
    const zone = this.add.zone(x, y, cw, ch).setInteractive({ useHandCursor: true }).setDepth(DEPTH.overlay);
    zone.on('pointerover', () => drawBg(true));
    zone.on('pointerout', () => drawBg(false));
    zone.on('pointerdown', () => this.choose(o.key));
    this.input.keyboard.on(`keydown-${KEYS[i]}`, () => this.choose(o.key));
  }

  drawIcon(g, key, x, y) {
    const r = makeRng(41);
    if (key === 'bigLamp') {
      const lamp = this.add.graphics().setDepth(DEPTH.overlay).setPosition(x - 4, y + 18).setScale(1.7);
      drawLampIcon(lamp, r);
      g.fillStyle(0xffc46a, 0.25).fillCircle(x + 36, y - 30, 30);
      g.fillStyle(0xffe08a, 0.9).fillCircle(x + 36, y - 30, 7);
      return;
    }
    if (key === 'bigJug') {
      this.add.image(x - 18, y, 'jug').setScale(3).setDepth(DEPTH.overlay);
      this.add.image(x + 22, y + 4, 'jug').setScale(2.6).setDepth(DEPTH.overlay);
      g.lineStyle(3, 0xf2b632).lineBetween(x + 48, y - 26, x + 48, y - 10).lineBetween(x + 40, y - 18, x + 56, y - 18);
      return;
    }
    // Швидкі ноги: чобіт і лінії руху
    const boot = [
      { x: x - 14, y: y - 30 },
      { x: x + 6, y: y - 30 },
      { x: x + 6, y: y + 2 },
      { x: x + 28, y: y + 8 },
      { x: x + 30, y: y + 22 },
      { x: x - 16, y: y + 22 },
    ];
    ink(g, boot, 0x6b3f22, { width: 2.4 });
    g.fillStyle(0x3b2a1a).fillRect(x - 16, y + 18, 46, 4);
    g.fillStyle(0xc23a2b).fillRect(x - 14, y - 26, 20, 3);
    inkLine(g, r, x - 46, y - 14, x - 24, y - 14, 2, 0xf6ead2);
    inkLine(g, r, x - 52, y - 2, x - 24, y - 2, 2, 0xf6ead2);
    inkLine(g, r, x - 44, y + 10, x - 24, y + 10, 2, 0xf6ead2);
  }

  choose(key) {
    sound.click();
    if (this.done) return;
    this.done = true;
    const game = this.scene.get('Game');
    this.scene.stop();
    this.scene.resume('Game');
    game.finishDawn(key);
  }
}
