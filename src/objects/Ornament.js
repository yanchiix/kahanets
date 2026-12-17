// Орнамент у дусі петриківського розпису: стебло, листя, ягоди калини, кучерики.
import { COLORS } from '../config/style.js';
import { leafPoints } from '../textures.js';

const GREEN = 0x3d7a3a;
const GREEN_LIGHT = 0x6aa84f;
const YELLOW = COLORS.honey;
const RED = COLORS.red;

// Горизонтальна стрічка орнаменту шириною width з центром стебла на y
export function drawBand(g, x, y, width, s = 1) {
  const step = 46 * s;
  const amp = 7 * s;
  // хвилясте стебло
  g.lineStyle(2.5 * s, GREEN, 1);
  g.beginPath();
  for (let px = 0; px <= width; px += 4) {
    const py = y + Math.sin((px / step) * Math.PI) * amp;
    if (px === 0) g.moveTo(x + px, py);
    else g.lineTo(x + px, py);
  }
  g.strokePath();

  for (let px = step / 2, i = 0; px < width; px += step, i++) {
    const up = i % 2 === 0 ? -1 : 1;
    const py = y + Math.sin((px / step) * Math.PI) * amp;
    // лист
    g.fillStyle(i % 3 === 0 ? GREEN_LIGHT : GREEN, 1);
    g.fillPoints(leafPoints(x + px, py, 16 * s, 7 * s, up * -0.9 - 0.3), true);
    // ягоди калини
    if (i % 2 === 0) {
      g.fillStyle(RED, 1);
      g.fillCircle(x + px + 6 * s, py + up * 9 * s, 3.2 * s);
      g.fillCircle(x + px + 11 * s, py + up * 6 * s, 3.2 * s);
      g.fillCircle(x + px + 9 * s, py + up * 12 * s, 3.2 * s);
    } else {
      // «зернятко» — мазок петриківського пензля
      g.fillStyle(YELLOW, 1);
      g.fillPoints(leafPoints(x + px - 2 * s, py, 12 * s, 5 * s, up * -1.9), true);
      g.fillStyle(RED, 1).fillCircle(x + px - 2 * s, py, 2.4 * s);
    }
  }
}

// Петриківська квітка: пелюстки по колу
export function drawFlower(g, x, y, r = 22, petals = 8) {
  for (let i = 0; i < petals; i++) {
    const a = (i / petals) * Math.PI * 2;
    g.fillStyle(i % 2 === 0 ? RED : 0xe0533c, 1);
    g.fillPoints(leafPoints(x, y, r, r * 0.42, a), true);
  }
  g.fillStyle(YELLOW, 1).fillCircle(x, y, r * 0.32);
  g.fillStyle(RED, 1).fillCircle(x, y, r * 0.14);
}

// Рамка-панель з орнаментальними куточками
export function drawPanel(g, x, y, w, h, alpha = 0.82) {
  g.fillStyle(COLORS.ui, alpha).fillRoundedRect(x, y, w, h, 10);
  g.lineStyle(2, 0xa8762a, 0.9).strokeRoundedRect(x, y, w, h, 10);
  g.lineStyle(1, RED, 0.8).strokeRoundedRect(x + 4, y + 4, w - 8, h - 8, 8);
}
