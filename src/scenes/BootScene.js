import Phaser from 'phaser';
import { makeTextures } from '../textures.js';

// Генерує всі текстури кодом і переходить далі
export default class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    makeTextures(this);
    this.scene.start('Game');
  }
}
