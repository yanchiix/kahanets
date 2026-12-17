import Phaser from 'phaser';
import { BALANCE } from '../config/balance.js';
import Farm from '../objects/Farm.js';
import Player from '../objects/Player.js';

const M = BALANCE.map;

export default class GameScene extends Phaser.Scene {
  constructor() {
    super('Game');
  }

  create() {
    this.physics.world.setBounds(0, 0, BALANCE.world.width, BALANCE.world.height);
    this.farm = new Farm(this);
    this.player = new Player(this, M.playerStart.x, M.playerStart.y);
    this.physics.add.collider(this.player.sprite, this.farm.colliders);
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,E,SPACE,ESC');
  }

  update(time, deltaMs) {
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.player.update(dt, this.keys);
    this.farm.update(time, false);
  }
}
