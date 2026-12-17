import Phaser from 'phaser';
import { makeTextures, CRAWLER_FRAMES, SUTIN_FRAMES } from '../textures.js';

// Генерує всі текстури й анімації кодом і переходить у меню
export default class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    makeTextures(this);
    if (!this.anims.exists('crawl')) {
      this.anims.create({
        key: 'crawl',
        frames: Array.from({ length: CRAWLER_FRAMES }, (_, i) => ({ key: `crawler${i}` })),
        frameRate: 9,
        repeat: -1,
      });
    }
    if (!this.anims.exists('sutinDrift')) {
      this.anims.create({
        key: 'sutinDrift',
        frames: Array.from({ length: SUTIN_FRAMES }, (_, i) => ({ key: `sutin${i}` })),
        frameRate: 6,
        repeat: -1,
      });
    }
    // ?play — одразу в гру (для тестів і відео)
    const skipMenu = new URLSearchParams(window.location.search).has('play');
    this.scene.start(skipMenu ? 'Game' : 'Menu');
  }
}
