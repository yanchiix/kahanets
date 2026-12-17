// Кнопка звуку: динамік із хвилями (увімкнено) або з хрестиком (вимкнено), клавіша N
import { sound } from '../audio.js';
import { FONT, SOUND_ICON } from '../config/style.js';
import { TEXTS } from '../config/texts.js';

export default class SoundToggle {
  constructor(scene, x, y, depth, light = false) {
    this.scene = scene;
    this.colors = light ? SOUND_ICON.light : SOUND_ICON.dark;
    this.x = x;
    this.y = y;
    this.g = scene.add.graphics().setDepth(depth);
    this.label = scene.add
      .text(x + 22, y, TEXTS.sound.key, { fontFamily: FONT.ui, fontSize: '13px', color: this.colors.label })
      .setOrigin(0, 0.5)
      .setDepth(depth);
    const zone = scene.add.zone(x + 6, y, 44, 30).setInteractive({ useHandCursor: true }).setDepth(depth);
    zone.on('pointerdown', (p, lx, ly, e) => {
      e?.stopPropagation?.();
      sound.ensure();
      sound.toggle();
    });
    this.off = sound.onChange((muted) => {
      this.draw(muted);
      scene.events.emit('sound-toggled', muted);
    });
    scene.events.once('shutdown', () => this.off());
    this.draw(sound.muted);
  }

  draw(muted) {
    const { g, x, y } = this;
    const c = muted ? this.colors.off : this.colors.on;
    g.clear();
    // корпус динаміка
    g.fillStyle(c, 1).fillRect(x - 9, y - 4, 5, 8);
    g.fillTriangle(x - 5, y - 4, x + 2, y - 9, x + 2, y + 9);
    g.fillTriangle(x - 5, y - 4, x - 5, y + 4, x + 2, y + 9);
    if (muted) {
      g.lineStyle(2, SOUND_ICON.cross, 1);
      g.lineBetween(x + 6, y - 5, x + 14, y + 5);
      g.lineBetween(x + 14, y - 5, x + 6, y + 5);
    } else {
      g.lineStyle(1.8, c, 1);
      g.beginPath().arc(x + 3, y, 6, -0.8, 0.8).strokePath();
      g.beginPath().arc(x + 3, y, 10.5, -0.85, 0.85).strokePath();
    }
    this.label.setColor(muted ? this.colors.labelOff : this.colors.label);
  }
}
