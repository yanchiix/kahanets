// Усі ігрові числа «Каганця» зібрані тут (GDD, розділ 6.3).
// Змінюйте значення тут, а не в коді сцен чи об'єктів.

export const BALANCE = {
  world: { width: 1280, height: 720 },

  // Перемога: пережити стільки ночей
  nights: 5,

  phases: {
    dayDuration: 60, // с, тривалість дня
    nightDuration: 60, // с, тривалість ночі
    duskWarning: 14, // с до кінця дня, коли починає сутеніти (золота година → сутінки)
    duskAlpha: 0.4, // наскільки темно наприкінці сутінок (частка від повної ночі)
    nightRampIn: 4, // с, за які сутінки переходять у глибоку ніч
    preDawn: 5, // с до кінця ночі, коли небо починає сіріти
    preDawnLevel: 0.8, // темрява перед світанком (частка від повної ночі)
    dawnDuration: 3.5, // с, світанок: темрява розходиться, потім новий день
    nightAlpha: 0.9, // непрозорість темряви вночі
    bannerTime: 3, // с, скільки висить банер «Ніч N»
  },

  player: {
    speed: 170, // px/с
    hp: 3, // серця
    invulnTime: 1.2, // с невразливості після удару
    carryCapacity: 3, // жбанів у руках
    pickupInterval: 0.3, // с між підбором жбанів при утриманні E
    interactRadius: 48, // px, відстань для взаємодії
    bodyRadius: 12, // px, коло зіткнень
    aura: 56, // px, ледь помітне світло навколо гравця (не захищає)
    auraAlpha: 0.35,
  },

  lamp: {
    Fmax: 100, // максимальний рівень олії
    startOil: 50, // олії на початку гри
    J: 15, // олії в одному жбані
    pourInterval: 0.5, // с на один жбан під час підливу
    Rmin: 60, // px, радіус при майже порожньому каганці
    Rmax: 260, // px, радіус при повному каганці
    d0: 1.25, // витрата олії за секунду в ніч 1
    dGrowth: 0.15, // +15 % витрати за кожну наступну ніч
    Tg: 5, // с без світла до поразки
    lowOil: 0.25, // частка олії, нижче якої — тривога
    radiusLerp: 3, // плавність зміни радіуса
    flickerLow: 0.07, // амплітуда мерехтіння радіуса при малій олії
    flickerNormal: 0.02,
    igniteTime: 0.8, // с, за які розгоряється полум'я
    softEdge: 1.25, // світло фізично сягає R·softEdge, безпечна межа — R (посередині м'якого краю)
    bodyRadius: 18, // px, коло зіткнень каганця
  },

  flash: {
    cost: 1, // мед за «Спалах»
    radiusMult: 2, // радіус ×2
    duration: 1.5, // с
    radiusLerp: 14, // як швидко світло розгортається під час «Спалаху»
  },

  shadows: {
    W0: 8, // повзунів у ніч 1
    kw: 4, // + повзунів за кожну ніч
    packSize: 3, // повзуни приходять зграями
    packSpread: 34, // px, розкид зграї
    v0: 50, // px/с, швидкість у ніч 1
    vGrowth: 0.1, // +10 % швидкості за ніч
    tau: 0.38, // здоров'я тіні, що тане за секунду у світлі
    hp: 1,
    h: 8, // олії забирає тінь, що торкнулась каганця
    reachRadius: 26, // px від центру каганця — тінь його «торкнулась»
    aggroRadius: 170, // px, тінь кидається на гравця поза світлом
    aggroSpeedMult: 1.15, // на гравця тінь повзе трохи швидше
    touchRadius: 22, // px, дотик тіні до гравця
    knockback: 90, // px, гравець у світлі відштовхує тінь
    knockbackTime: 0.25, // с
    spawnWindow: 0.7, // частка ночі, протягом якої з'являються зграї
    spawnJitter: 0.35, // випадковий зсув моменту появи (частка інтервалу)
    edgeWeights: { left: 0.35, bottom: 0.35, top: 0.15, right: 0.15 }, // левада — ліворуч і внизу
    edgeMargin: 30, // px за межею екрана
    // «органічний» рух: тінь звивається й повзе поштовхами
    weave: 0.35, // рад, амплітуда звивання
    weaveFreq: 0.9, // Гц
    surge: 0.3, // частка швидкості, на яку вона пульсує
    surgeFreq: 1.6, // Гц
    turnRate: 5, // рад/с, як швидко повертає
    wispEvery: 0.09, // с між клаптями диму, коли тане
  },

  // Сутінь (GDD 4.3): чекає за краєм світла й кидається, коли воно слабшає
  sutin: {
    fromNight: 3, // з'являється з ночі 3
    perNight: 1, // + сутіней за кожну ніч, починаючи з fromNight
    hp: 1.5,
    speedMult: 0.9, // підкрадається повільніше за повзунів
    waitOffset: 30, // px за краєм світла, де вона чекає
    orbitSpeed: 0.22, // рад/с, повільно кружляє
    shrinkTrigger: 30, // px: світло зменшилось на стільки від найширшого — кидок
    dashMult: 3.2, // швидкість кидка
    steal: 12, // олії забирає, якщо дістанеться каганця
    aggroRadius: 150, // px, кидається на гравця поза світлом
    spawnFrom: 0.1, // частка ночі
    spawnTo: 0.55,
    wispEvery: 0.12,
  },

  honey: {
    start: 1,
    perHive: 1, // меду з вулика
    refillEvery: 2, // вулики наповнюються по черзі, кожен раз на 2 дні (≈1 мед на день)
  },

  // Апгрейди на світанку: один за ніч, кожен до maxLevel рівнів
  upgrades: {
    cost: 1, // меду за апгрейд
    maxLevel: 1, // кожне покращення — один раз («невеликі апгрейди», GDD 6.3)
    bigLamp: 25, // +px до Rmax
    bigJug: 1, // +жбан до ємності
    fastFeet: 0.15, // +15 % швидкості
  },

  // Швидкий режим для відео (?fast): день ×dayScale, ніч ×nightScale (день стискається менше,
  // щоб устигнути й по олію, й на пасіку). Щоб складність не зростала, олія горить у burnScale
  // раз швидше (а не ÷nightScale), а повзунів у countMult раз менше. Підібрано tools/balance-sim.mjs.
  fastMode: { dayScale: 0.45, nightScale: 0.28, burnScale: 2.35, countMult: 0.5 },

  // Діжки з олією: ближні мало дають і погано відновлюються, дальні — багатші
  barrels: [
    // refill — скільки жбанів додається на світанку (не більше max)
    { id: 'klunia', label: 'Клуня', x: 480, y: 485, jugs: 2, max: 2, refill: 1 },
    { id: 'komora', label: 'Комора', x: 815, y: 500, jugs: 2, max: 2, refill: 1 },
    { id: 'well', label: 'Колодязь', x: 305, y: 258, jugs: 3, max: 3, refill: 2 },
    { id: 'sad', label: 'Садок', x: 945, y: 602, jugs: 3, max: 3, refill: 1 },
    { id: 'lokh', label: 'Льох', x: 228, y: 606, jugs: 4, max: 4, refill: 2 },
  ],

  // Розкладка хутора
  map: {
    lamp: { x: 640, y: 400 },
    playerStart: { x: 640, y: 470 },
    yardRadius: 150,
    hud: 64, // px зверху під HUD
    buildings: [
      { id: 'hata', label: 'Хата', kind: 'hata', x: 640, y: 250, w: 210, h: 110 },
      { id: 'klunia', label: 'Клуня', kind: 'barn', x: 390, y: 430, w: 130, h: 160 },
      { id: 'komora', label: 'Комора', kind: 'shed', x: 890, y: 420, w: 110, h: 110 },
      { id: 'lokh', label: 'Льох', kind: 'cellar', x: 150, y: 600, w: 92, h: 62 },
    ],
    oven: { x: 790, y: 300, r: 22 },
    well: { x: 250, y: 215, r: 26 },
    trees: [
      { x: 1010, y: 560 },
      { x: 1080, y: 605 },
      { x: 1005, y: 650 },
      { x: 1150, y: 640 },
      { x: 1135, y: 545 },
    ],
    treeR: 30,
    treeTrunk: 12,
    orchardLabel: { x: 1075, y: 462 },
    apiary: { x: 1160, y: 84 },
    hives: [
      { x: 1110, y: 150, honey: true },
      { x: 1200, y: 135, honey: true },
      { x: 1165, y: 215, honey: false },
    ],
    fence: { leftX: 58, bottomY: 668, topY: 74 },
    sunflowers: [
      { x: 520, y: 330 },
      { x: 548, y: 342 },
      { x: 735, y: 338 },
      { x: 762, y: 326 },
    ],
  },
};

// Похідні формули з GDD (розділ 6.2)
export const crawlersForNight = (n) => BALANCE.shadows.W0 + BALANCE.shadows.kw * (n - 1);
export const speedForNight = (n) => BALANCE.shadows.v0 * (1 + BALANCE.shadows.vGrowth * (n - 1));
export const burnForNight = (n) => BALANCE.lamp.d0 * (1 + BALANCE.lamp.dGrowth * (n - 1));
export const sutinsForNight = (n) =>
  n >= BALANCE.sutin.fromNight ? BALANCE.sutin.perNight * (n - BALANCE.sutin.fromNight + 1) : 0;
