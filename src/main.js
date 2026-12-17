import Phaser from 'phaser';
import { BALANCE } from './config/balance.js';
import BootScene from './scenes/BootScene.js';
import MenuScene from './scenes/MenuScene.js';
import GameScene from './scenes/GameScene.js';
import EndScene from './scenes/EndScene.js';
import PauseScene from './scenes/PauseScene.js';
import UpgradeScene from './scenes/UpgradeScene.js';
import { sound } from './audio.js';

const config = {
  type: Phaser.AUTO,
  parent: 'game',
  width: BALANCE.world.width,
  height: BALANCE.world.height,
  backgroundColor: '#14100c',
  physics: { default: 'arcade', arcade: { debug: false } },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, MenuScene, GameScene, EndScene, PauseScene, UpgradeScene],
};

sound.init();
window.__sound = sound; // для налагодження, як і __game
window.__game = new Phaser.Game(config);
