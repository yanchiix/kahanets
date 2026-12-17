// Господар хутора (гравець): рух, жбани в руках, здоров'я.
import { BALANCE } from '../config/balance.js';
import { DEPTH } from '../config/style.js';
import { ySortDepth } from '../art.js';

const P = BALANCE.player;

export default class Player {
  constructor(scene, x, y) {
    this.scene = scene;
    this.sprite = scene.physics.add.image(x, y, 'player');
    // коло зіткнень біля ніг (текстура 36×48, ноги ≈ y 36)
    this.sprite.body.setCircle(P.bodyRadius, 18 - P.bodyRadius, 36 - P.bodyRadius);
    this.walkT = 0;
    this.sprite.setCollideWorldBounds(true);

    this.hp = P.hp;
    this.jugs = 0;
    this.honey = BALANCE.honey.start;
    this.capacity = P.carryCapacity;
    this.speed = P.speed;
    this.levels = { bigLamp: 0, bigJug: 0, fastFeet: 0 }; // куплені покращення
    this.invuln = 0;
    this.jugIcons = [];
  }

  get x() {
    return this.sprite.x;
  }

  get y() {
    return this.sprite.y;
  }

  update(dt, keys) {
    let vx = 0;
    let vy = 0;
    if (keys.A.isDown || keys.LEFT.isDown) vx -= 1;
    if (keys.D.isDown || keys.RIGHT.isDown) vx += 1;
    if (keys.W.isDown || keys.UP.isDown) vy -= 1;
    if (keys.S.isDown || keys.DOWN.isDown) vy += 1;
    const len = Math.hypot(vx, vy) || 1;
    this.sprite.setVelocity((vx / len) * this.speed, (vy / len) * this.speed);
    // вид спереду: віддзеркалюємо в бік руху і злегка похитуємо під час ходьби
    if (vx) this.sprite.setFlipX(vx < 0);
    if (vx || vy) {
      this.walkT += dt * 14;
      this.sprite.setAngle(Math.sin(this.walkT) * 4);
    } else {
      this.walkT = 0;
      this.sprite.setAngle(0);
    }
    this.sprite.setDepth(ySortDepth(DEPTH.objects, this.y + 12));

    if (this.invuln > 0) {
      this.invuln -= dt;
      this.sprite.setAlpha(Math.floor(this.invuln * 12) % 2 ? 0.35 : 1);
      if (this.invuln <= 0) this.sprite.setAlpha(1).clearTint();
    }
    this.updateJugIcons();
  }

  stop() {
    this.sprite.setVelocity(0, 0);
  }

  // Жбани в руках показуються над головою
  updateJugIcons() {
    while (this.jugIcons.length < this.jugs) {
      this.jugIcons.push(this.scene.add.image(0, 0, 'jug').setScale(0.85));
    }
    while (this.jugIcons.length > this.jugs) this.jugIcons.pop().destroy();
    const n = this.jugIcons.length;
    const d = this.sprite.depth + 0.001;
    this.jugIcons.forEach((img, i) => img.setPosition(this.x - (n - 1) * 7 + i * 14, this.y - 34).setDepth(d));
  }

  hit() {
    if (this.invuln > 0 || this.hp <= 0) return false;
    this.hp -= 1;
    this.invuln = P.invulnTime;
    this.sprite.setTint(0xff6060);
    this.scene.cameras.main.shake(180, 0.008);
    return true;
  }
}
