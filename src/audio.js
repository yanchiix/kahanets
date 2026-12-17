// Звук «Каганця»: усе синтезовано через WebAudio, без звукових файлів.
// Атмосфера (гул ночі, вітер, полум'я) — постійні вузли, гучність яких плавно змінюється в update();
// ефекти (жбан, підлив, мед, тіні, «Спалах») — короткі одноразові звуки.
// Вимкнення звуку — клавіша N або іконка динаміка; стан зберігається в localStorage.
import { AUDIO } from './config/audio.js';

const STORE_KEY = 'kahanets.muted';
const rand = (a, b) => a + Math.random() * (b - a);

class Sound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    try {
      this.muted = window.localStorage.getItem(STORE_KEY) === '1';
    } catch {
      // приватний режим — без збереження
    }
    this.listeners = new Set();
    this.timers = { crackle: 0, cricket: 1, bird: 2, heart: 0, melt: 0 };
    this.targets = new Map(); // останні цільові значення параметрів атмосфери
    this.last = null; // останній стан атмосфери (для паузи)
  }

  // Слухачі жестів: браузер дозволяє звук лише після взаємодії
  init() {
    const unlock = () => {
      this.ensure();
      if (this.ctx && this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume();
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('keydown', (e) => {
      unlock();
      if (e.code === 'KeyN' && !e.repeat) this.toggle();
    });
    // прихована вкладка — тиша (Phaser теж зупиняє гру)
    document.addEventListener('visibilitychange', () => {
      if (!this.ctx) return;
      if (document.hidden) this.ctx.suspend();
      else this.ctx.resume();
    });
  }

  ensure() {
    if (this.ctx) return this.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    const ctx = new AC();
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.connect(ctx.destination);
    this.master = ctx.createGain();
    this.master.gain.value = this.muted ? 0 : AUDIO.master;
    this.master.connect(comp);
    this.sfxBus = this.gain(AUDIO.sfx, this.master);
    this.ambBus = this.gain(AUDIO.ambient, this.master);
    this.noise = this.makeNoise(2, false);
    this.brown = this.makeNoise(4, true);
    this.buildAmbient();
    return ctx;
  }

  get on() {
    return !!this.ctx && this.ctx.state === 'running' && !this.muted;
  }

  toggle() {
    this.muted = !this.muted;
    try {
      window.localStorage.setItem(STORE_KEY, this.muted ? '1' : '0');
    } catch {
      // без збереження
    }
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : AUDIO.master, this.ctx.currentTime, 0.05);
    this.listeners.forEach((fn) => fn(this.muted));
    return this.muted;
  }

  onChange(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  // ---------- будівельні блоки ----------

  gain(value, dest) {
    const g = this.ctx.createGain();
    g.gain.value = value;
    if (dest) g.connect(dest);
    return g;
  }

  makeNoise(seconds, brown) {
    const ctx = this.ctx;
    const buf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1;
      if (brown) {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else d[i] = w;
    }
    return buf;
  }

  loopNoise(buf) {
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.start(0, Math.random() * buf.duration);
    return src;
  }

  filter(type, freq, q = 1) {
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    return f;
  }

  // Вихід ефекту з панорамою (-1 ліворуч … 1 праворуч)
  out(pan = 0, dest = this.sfxBus) {
    if (this.ctx.createStereoPanner) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.max(-1, Math.min(1, pan));
      p.connect(dest);
      return p;
    }
    return dest;
  }

  // Огинаюча: швидкий наступ і експоненційне згасання
  env(g, t, peak, attack, decay) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  }

  tone(type, freq, { t = this.ctx.currentTime, peak = 0.3, attack = 0.005, decay = 0.3, to = null, dest, filter } = {}) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    const g = this.ctx.createGain();
    this.env(g, t, peak, attack, decay);
    if (filter) {
      o.connect(filter);
      filter.connect(g);
    } else o.connect(g);
    g.connect(dest || this.sfxBus);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
    return o;
  }

  burst({ t = this.ctx.currentTime, type = 'bandpass', freq = 1000, to = null, q = 1, peak = 0.3, attack = 0.005, decay = 0.2, dest, brown = false }) {
    const src = this.ctx.createBufferSource();
    src.buffer = brown ? this.brown : this.noise;
    const f = this.filter(type, freq, q);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + attack + decay);
    const g = this.ctx.createGain();
    this.env(g, t, peak, attack, decay);
    src.connect(f);
    f.connect(g);
    g.connect(dest || this.sfxBus);
    src.start(t, Math.random() * (src.buffer.duration - 1));
    src.stop(t + attack + decay + 0.05);
  }

  // ---------- атмосфера ----------

  buildAmbient() {
    const ctx = this.ctx;
    // нічний гул: два розстроєні трикутники й квінта, крізь повільно «дихаючий» фільтр
    this.droneGain = this.gain(0, this.ambBus);
    const droneF = this.filter('lowpass', 320, 2);
    droneF.connect(this.droneGain);
    [
      ['triangle', 55, 0.5],
      ['triangle', 55.4, 0.5],
      ['sine', 82.6, 0.25],
      ['sine', 58.3, 0.18], // мала секунда вгорі — тривога
    ].forEach(([type, f, v]) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const g = this.gain(v, droneF);
      o.connect(g);
      o.start();
    });
    this.lfo(0.06, 140, droneF.frequency);

    // вітер: коричневий шум крізь смугу, що гуляє
    this.windGain = this.gain(0, this.ambBus);
    const windF = this.filter('bandpass', 520, 0.8);
    this.loopNoise(this.brown).connect(windF);
    windF.connect(this.windGain);
    this.lfo(0.09, 320, windF.frequency);
    this.lfo(0.17, 0.35, this.windGain.gain, true);

    // полум'я: тихе шипіння біля каганця
    this.lampGain = this.gain(0, this.ambBus);
    const lampF = this.filter('lowpass', 700, 0.7);
    this.loopNoise(this.noise).connect(lampF);
    lampF.connect(this.lampGain);
  }

  // Повільна модуляція параметра (rel — відносна глибина для гучності)
  lfo(freq, depth, param, rel = false) {
    const o = this.ctx.createOscillator();
    o.frequency.value = freq;
    const g = this.gain(rel ? depth * 0.05 : depth);
    o.connect(g);
    g.connect(param);
    o.start();
  }

  // Плавно до нового значення (лише якщо воно помітно змінилось — без зайвих подій автоматизації)
  set(param, value) {
    const prev = this.targets.get(param);
    if (prev !== undefined && Math.abs(prev - value) < 0.0005) return;
    this.targets.set(param, value);
    param.setTargetAtTime(value, this.ctx.currentTime, AUDIO.fade / 3);
  }

  // Пауза: атмосфера тихішає, ефекти й потріскування зупиняються
  pause(on) {
    this.update(0, { ...(this.last || {}), paused: on });
  }

  // Щокадрове оновлення атмосфери.
  // st: night 0..1, lampNear 0..1 (близькість і яскравість полум'я), flame 0..2, wind — множник,
  //     lowOil, lit, paused, menu (меню — лише каганець і легкий вітер)
  update(dt, st) {
    if (!this.ctx || this.ctx.state !== 'running') return;
    if (!st.paused) this.last = st;
    const A = AUDIO;
    const duck = st.paused ? A.pauseDuck : 1;
    const night = st.night ?? 0;
    this.set(this.droneGain.gain, A.night.drone * night * duck);
    const wind = (A.night.windDay + (A.night.wind - A.night.windDay) * night) * (st.wind ?? 1);
    this.set(this.windGain.gain, wind * duck);
    const lampK = st.lampNear ?? 0;
    this.set(this.lampGain.gain, A.lamp.bed * lampK * duck);
    if (st.paused) return;

    // потріскування ґнота: частіше, коли полум'я сильніше
    if (lampK > 0.02) {
      this.timers.crackle -= dt;
      if (this.timers.crackle <= 0) {
        const rate = A.lamp.crackleRate * (0.45 + 0.45 * (st.flame ?? 1)) * (st.wind > 1 ? 1.5 : 1);
        this.timers.crackle = rand(0.3, 1.7) / rate;
        this.crackle(lampK);
      }
    }
    // цвіркуни вночі, птахи вдень
    if (night > 0.6) {
      this.timers.cricket -= dt;
      if (this.timers.cricket <= 0) {
        this.timers.cricket = rand(...A.night.crickets);
        this.cricket();
      }
    } else if (night < 0.15 && !st.menu) {
      this.timers.bird -= dt;
      if (this.timers.bird <= 0) {
        this.timers.bird = rand(...A.day.birds);
        this.bird();
      }
    }
    // серце б'ється, коли олії мало
    if (st.lowOil) {
      this.timers.heart -= dt;
      if (this.timers.heart <= 0) {
        this.timers.heart = A.heartbeat;
        this.heartbeat();
      }
    } else this.timers.heart = 0;
    this.timers.melt -= dt;
  }

  // ---------- ефекти ----------

  crackle(k) {
    const t = this.ctx.currentTime;
    const pop = Math.random() < AUDIO.lamp.popChance;
    const out = this.out(rand(-0.2, 0.2));
    this.burst({ t, type: 'bandpass', freq: pop ? rand(700, 1200) : rand(1800, 5200), q: pop ? 1.5 : 3, peak: (pop ? 0.5 : 0.22) * k, attack: 0.001, decay: pop ? 0.05 : rand(0.01, 0.025), dest: out });
    if (pop && Math.random() < 0.5) this.burst({ t: t + rand(0.03, 0.08), freq: rand(2500, 4500), q: 3, peak: 0.15 * k, attack: 0.001, decay: 0.015, dest: out });
  }

  cricket() {
    const t = this.ctx.currentTime;
    const out = this.out(rand(-0.9, 0.9), this.ambBus);
    const f = rand(4200, 4800);
    for (let i = 0; i < 3; i++) this.tone('sine', f, { t: t + i * 0.055, peak: 0.035, attack: 0.008, decay: 0.03, dest: out });
  }

  bird() {
    const t = this.ctx.currentTime;
    const out = this.out(rand(-0.8, 0.8), this.ambBus);
    const n = Math.floor(rand(2, 5));
    const base = rand(2200, 3200);
    for (let i = 0; i < n; i++) {
      const f = base * rand(0.9, 1.15);
      this.tone('sine', f, { t: t + i * rand(0.09, 0.14), peak: 0.05, attack: 0.01, decay: 0.07, to: f * rand(1.2, 1.5), dest: out });
    }
  }

  heartbeat() {
    const t = this.ctx.currentTime;
    [0, 0.2].forEach((d, i) => this.tone('sine', 70, { t: t + d, peak: i ? 0.22 : 0.32, attack: 0.01, decay: 0.16, to: 42 }));
  }

  // Жбан узяли: глухий керамічний стук
  pickup() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    this.tone('sine', 230, { t, peak: 0.35, attack: 0.003, decay: 0.12, to: 140 });
    this.tone('triangle', 720 * rand(0.95, 1.05), { t, peak: 0.08, attack: 0.002, decay: 0.05 });
    this.burst({ t, type: 'lowpass', freq: 500, peak: 0.2, attack: 0.002, decay: 0.04 });
  }

  // Порожня діжка: два гулкі стуки
  knock() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    [0, 0.12].forEach((d) => {
      this.tone('sine', 120, { t: t + d, peak: 0.3, attack: 0.002, decay: 0.18, to: 95 });
      this.burst({ t: t + d, type: 'bandpass', freq: 350, q: 4, peak: 0.25, attack: 0.002, decay: 0.08 });
    });
  }

  // Підлив: булькання олії й спалах полум'я
  pour() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    const f = this.filter('lowpass', 1600, 1);
    f.connect(this.sfxBus);
    for (let i = 0; i < 5; i++) {
      const s = rand(280, 620);
      this.tone('sine', s, { t: t + i * rand(0.05, 0.08), peak: 0.16, attack: 0.004, decay: 0.05, to: s * 1.45, dest: f });
    }
    this.burst({ t: t + 0.18, type: 'bandpass', freq: 400, to: 1400, q: 0.8, peak: 0.16, attack: 0.08, decay: 0.3 });
  }

  // Мед: дзвінкий акорд і коротке дзижчання бджіл
  honey() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    [660, 990, 1320].forEach((f, i) => this.tone('sine', f, { t: t + i * 0.06, peak: 0.12, attack: 0.005, decay: 0.7 }));
    const bz = this.filter('bandpass', 900, 3);
    bz.connect(this.sfxBus);
    this.tone('sawtooth', 210, { t, peak: 0.06, attack: 0.05, decay: 0.4, to: 240, dest: bz });
  }

  // Сила полум'я: розпалити — свист угору, притишити — униз
  flame(up) {
    if (!this.on) return;
    this.burst({ type: 'bandpass', freq: up ? 350 : 1600, to: up ? 2200 : 300, q: 1.2, peak: up ? 0.3 : 0.2, attack: 0.03, decay: 0.35 });
    if (up) this.crackle(0.9);
  }

  // «Спалах»: удар, світлий акорд і порив
  flash() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    this.tone('sine', 90, { t, peak: 0.5, attack: 0.005, decay: 0.6, to: 40 });
    this.burst({ t, type: 'highpass', freq: 600, to: 4000, q: 0.7, peak: 0.35, attack: 0.02, decay: 0.7 });
    [523, 784, 1046, 1568].forEach((f, i) => this.tone('triangle', f, { t: t + 0.02 * i, peak: 0.09, attack: 0.01, decay: 1.3 }));
  }

  // Попередження про хвилю: шепіт і дисонанс з того боку, звідки прийдуть тіні
  warning(pan) {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    const out = this.out(pan);
    this.burst({ t, type: 'bandpass', freq: 700, to: 450, q: 5, peak: 0.35, attack: 0.6, decay: 1.4, dest: out, brown: false });
    [196, 207.7].forEach((f) => this.tone('triangle', f, { t, peak: 0.07, attack: 0.7, decay: 1.6, dest: out, filter: this.filter('lowpass', 900) }));
  }

  // Сутінь з'явилась: низький видих
  sutinAppear(pan) {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    const out = this.out(pan);
    this.tone('sawtooth', 62, { t, peak: 0.12, attack: 0.8, decay: 1.6, to: 48, dest: out, filter: this.filter('lowpass', 260, 4) });
    this.burst({ t, type: 'lowpass', freq: 300, peak: 0.25, attack: 0.9, decay: 1.2, dest: out, brown: true });
  }

  // Сутінь кидається: низхідне виття
  sutinDash(pan) {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    const out = this.out(pan);
    this.tone('sawtooth', 560, { t, peak: 0.14, attack: 0.04, decay: 0.75, to: 150, dest: out, filter: this.filter('bandpass', 700, 3) });
    this.burst({ t, type: 'bandpass', freq: 1800, to: 300, q: 2, peak: 0.25, attack: 0.02, decay: 0.6, dest: out });
  }

  // Тінь розтанула: тихе шипіння (не частіше за meltGap)
  melt(pan) {
    if (!this.on || this.timers.melt > 0) return;
    this.timers.melt = AUDIO.meltGap;
    this.burst({ type: 'highpass', freq: 2500, to: 6000, peak: 0.1, attack: 0.01, decay: 0.3, dest: this.out(pan) });
  }

  // Тінь дісталась каганця: всмоктування й сплеск полум'я
  stolen() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    this.burst({ t, type: 'lowpass', freq: 3000, to: 200, q: 2, peak: 0.4, attack: 0.01, decay: 0.45 });
    this.tone('sine', 300, { t, peak: 0.15, attack: 0.01, decay: 0.35, to: 110 });
  }

  // Тінь зачепила господаря
  hit() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    this.tone('sine', 110, { t, peak: 0.55, attack: 0.003, decay: 0.3, to: 45 });
    this.burst({ t, type: 'lowpass', freq: 1200, to: 200, peak: 0.4, attack: 0.002, decay: 0.25 });
    this.tone('square', 233, { t, peak: 0.05, attack: 0.003, decay: 0.2, to: 220, filter: this.filter('lowpass', 1200) });
  }

  // Каганець згасає: тікання відліку
  tick() {
    if (!this.on) return;
    this.tone('triangle', 880, { peak: 0.12, attack: 0.002, decay: 0.08 });
  }

  // Настала ніч: далекий низький дзвін
  nightfall() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    [98, 146.8, 196.9].forEach((f, i) => this.tone('sine', f, { t, peak: [0.22, 0.1, 0.05][i], attack: 0.02, decay: 3.2 }));
  }

  // Світанок: світлий висхідний акорд
  dawn() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    [392, 494, 587, 784].forEach((f, i) => this.tone('sine', f, { t: t + i * 0.18, peak: 0.08, attack: 0.05, decay: 1.6 }));
  }

  victory() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    [262, 330, 392, 523, 659, 784].forEach((f, i) => this.tone('triangle', f, { t: t + i * 0.14, peak: 0.1, attack: 0.02, decay: 2 }));
  }

  defeat() {
    if (!this.on) return;
    const t = this.ctx.currentTime;
    [220, 185, 147, 110].forEach((f, i) => this.tone('triangle', f, { t: t + i * 0.35, peak: 0.12, attack: 0.03, decay: 1.6, filter: this.filter('lowpass', 900) }));
    this.burst({ t, type: 'lowpass', freq: 400, peak: 0.3, attack: 1, decay: 2.5, brown: true });
  }

  // Клацання інтерфейсу
  click() {
    if (!this.on) return;
    this.tone('triangle', 520, { peak: 0.12, attack: 0.002, decay: 0.06, to: 380 });
  }
}

export const sound = new Sound();
