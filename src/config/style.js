// Палітра, шари й шрифти (не ігровий баланс, а вигляд).
// Тепла приглушена осіння палітра, чорнильні контури.

export const COLORS = {
  ink: 0x3b2a1a,

  grass: 0x8a9b4f,
  grassDark: 0x7a8b44,
  grassLight: 0x9cab5c,
  grassTuft: 0x66773a,
  levada: 0x7b8c45,

  path: 0xcaa26a,
  pathEdge: 0xa9824f,
  pathSpeck: 0xb48e5a,

  straw: 0xe2b85a,
  strawDark: 0xb98a35,
  strawLight: 0xf2d27e,

  wall: 0xf4ead4,
  wallShade: 0xe0d2b4,
  window: 0x4f8fb3,
  windowDark: 0x2f6489,

  wood: 0x8a5a33,
  woodDark: 0x5e3b20,
  woodLight: 0xa8723f,

  stone: 0xb3ada0,
  stoneDark: 0x8a857a,
  water: 0x3e6f8e,

  leaf: 0x9aa43f,
  leafDark: 0x737f2f,
  leafLight: 0xbdbb55,
  apple: 0xc8382c,

  clay: 0xb5653a,
  clayDark: 0x8a4526,
  honey: 0xf2b632,
  hive: 0xe3ad48,
  hiveDark: 0xb07d28,
  red: 0xc23a2b,
  berry: 0xc8402f,
  autumn: 0xd9873a,
  skin: 0xe9bf94,

  night: 0x0a1030,
  flame: 0xffb347,
  flameCore: 0xfff1b8,
  lightEdge: 0xffd27a,
  danger: 0xff3b2f,
  shadow: 0x120a1e,
  shadowRim: 0x2a1840,
  sutin: 0x1d1236,
  sutinRim: 0x3a2a6a,
  ui: 0x1b1410,
  uiText: '#f6ead2',
  uiAccent: '#f2b632',
  uiDanger: '#ff6a5c',
};

// Світові об'єкти (будівлі, дерева, гравець) сортуються за y у діапазоні objects..objects+7.2
export const DEPTH = {
  ground: 0,
  decor: 5,
  objects: 10,
  labels: 19,
  grade: 25,
  glow: 30,
  darkness: 40,
  lightRing: 45,
  shadows: 50,
  flame: 55,
  fx: 60,
  hud: 100,
  overlay: 200,
};

// Освітлення: кольорова градація сцени (множення) і вигляд полум'я
export const LIGHT = {
  gradeDay: 0xffffff, // без змін
  gradeDusk: 0xffc386, // золота година
  gradeNight: 0xaab4dc, // холодна ніч (м'яко: основний холод дає темрява)
  gradeDawn: 0xffd3c0, // рожевуватий світанок
  darkness: 0x0a0f26, // колір темряви — глибока синьо-чорна ніч
  glowColor: 0xffa24a, // тепла пляма світла на землі
  glowAlpha: 0.32,
  haloColor: 0xffc46a, // ореол навколо вогника
  haloAlpha: 0.55,
  haloSize: 70, // px
  ringColor: 0xffd27a,
  ringAlpha: 0.1, // ледь помітна межа безпеки
  dangerColor: 0xff4a36, // пульсація межі при малій олії
  flameOuter: 0xff7a1a,
  flameMid: 0xffb347,
  flameCore: 0xfff3c4,
  flameWidth: 6, // px, при повному каганці
  flameHeight: 17,
  flameMinScale: 0.5, // розмір полум'я при майже порожньому каганці
  emberEvery: 220, // мс між іскрами
};

// Сутінь і «Спалах»
export const SUTIN_ART = {
  core: 0x150d24,
  rim: 0x34265c,
  haze: 0x5a4a8a,
  eyeGlow: 0x8fd6ff,
  eye: 0xdff4ff,
};
export const FLASH = {
  color: 0xfff1c4,
  ringColor: 0xffe08a,
  screenFlash: [255, 236, 190], // rgb спалаху камери
  screenFlashMs: 220,
};

// Розкладка HUD
export const HUD = {
  top: 10,
  pad: 14,
  leftW: 300,
  centerW: 230,
  rightW: 132,
  panelH: 64,
  flameW: 170, // панель сили полум'я
  soundX: 44, // кнопка звуку: відступ від правого краю
  soundY: 18, // і від нижнього
  gap: 12, // між панелями
  oilBarW: 176,
  oilBarH: 14,
  oilColor: 0xf2b632,
  oilColorLow: 0xd9452f,
  hintY: 690,
  warnY: 250,
  toastY: 650,
};

// Кнопка звуку
export const SOUND_ICON = {
  dark: { on: 0xf2e6c8, off: 0x9a8a72, label: '#b9ad94', labelOff: '#8a7d68' }, // на темному тлі
  light: { on: 0x6b3a20, off: 0xa88a6a, label: '#6b3a20', labelOff: '#a88a6a' }, // на світлому (перемога)
  cross: 0xd9452f,
};

export const FONT = {
  title: 'Georgia, "Times New Roman", serif',
  ui: '"Trebuchet MS", "Segoe UI", Arial, sans-serif',
};

// Єдиний стиль підписів локацій
export const LABEL_STYLE = {
  fontFamily: '"Trebuchet MS", "Segoe UI", Arial, sans-serif',
  fontSize: '19px',
  fontStyle: 'bold',
  color: '#f8ecd0',
  stroke: '#3b2a1a',
  strokeThickness: 3,
  shadow: { offsetX: 1, offsetY: 1, color: '#2b1d10', blur: 2, fill: true, stroke: true },
};
