/* ===== Утилиты ===== */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
function h(tag, attrs, ...kids) {
  const el = document.createElement(tag);
  if (attrs) for (const k in attrs) {
    const v = attrs[k];
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'text') el.textContent = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') { for (const sk in v) { if (sk.startsWith('--')) el.style.setProperty(sk, v[sk]); else el.style[sk] = v[sk]; } }
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const kid of kids.flat()) if (kid != null && kid !== false) el.append(kid.nodeType ? kid : document.createTextNode(kid));
  return el;
}
function mulberry32(a) {
  return function () {
    a |= 0; a = a + 0x6D2B79F5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
function shuffle(arr, rnd) {
  for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [arr[i], arr[j]] = [arr[j], arr[i]]; }
  return arr;
}
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ===== Иконки ===== */
const ICON = {
  bt: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10-5 4V3l5 4L7 17"/></svg>',
  btOk: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7"/></svg>',
  phones: '<svg viewBox="0 0 24 24"><rect x="2.5" y="5" width="8" height="15" rx="2"/><rect x="13.5" y="4" width="8" height="15" rx="2"/><path d="M6.5 17h.01M17.5 16h.01"/></svg>',
  phone: '<svg viewBox="0 0 24 24"><rect x="7" y="2.5" width="10" height="19" rx="2.5"/><path d="M12 18h.01"/></svg>',
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4z"/><path d="M15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  mute: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13L7.5 14.5H4z"/><path d="M16 9.5l5 5M21 9.5l-5 5"/></svg>'
};

/* ===== Звук ===== */
const Sfx = (() => {
  let ctx = null;
  function ac() { if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { } } return ctx; }
  function tone(f, d, type = 'sine', vol = .18, when = 0, slide) {
    const c = ac(); if (!c) return;
    const t = c.currentTime + when;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + .012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(c.destination); o.start(t); o.stop(t + d + .02);
  }
  const fx = {
    tap: () => tone(660, .07, 'triangle', .12),
    place: () => { tone(420, .09, 'triangle', .16); tone(840, .06, 'sine', .06, .02); },
    peer: () => tone(520, .1, 'sine', .14, 0, 700),
    good: () => { tone(660, .1, 'triangle', .14); tone(990, .14, 'triangle', .14, .08); },
    bad: () => tone(220, .22, 'sawtooth', .08, 0, 140),
    flip: () => tone(900, .05, 'square', .05),
    win: () => [523, 659, 784, 1046].forEach((f, i) => tone(f, .22, 'triangle', .16, i * .1)),
    lose: () => [392, 330, 262].forEach((f, i) => tone(f, .28, 'sine', .14, i * .14)),
    connect: () => { tone(500, .1, 'sine', .14); tone(750, .1, 'sine', .14, .1); tone(1000, .16, 'sine', .14, .2); }
  };
  return {
    play(name) { if (!App.settings.sound) return; const f = fx[name]; if (f) try { f(); } catch (e) { } },
    unlock() { const c = ac(); if (c && c.state === 'suspended') c.resume(); }
  };
})();

/* ===== Цвета игр ===== */
const PALETTE = {
  ttt: 'blue', hangman: 'red', words: 'yellow', sea: 'blue', reversi: 'green',
  checkers: 'red', c4: 'yellow', dots: 'violet', rps: 'green', reaction: 'violet'
};
const DEFAULT_TINT = ['var(--blue)', 'var(--blue)'];
function tint(c) { const r = document.documentElement.style; r.setProperty('--g1', c[0]); r.setProperty('--g2', c[1]); }
const pal = id => { const v = 'var(--' + (PALETTE[id] || 'blue') + ')'; return [v, v]; };

/* ===== Конфетти ===== */
function confetti() {
  const box = h('div', { class: 'confetti' });
  const colors = ['var(--blue)', 'var(--red)', 'var(--yellow)', 'var(--green)', 'var(--violet)', 'var(--paper-2)'];
  for (let i = 0; i < 70; i++) {
    box.append(h('i', { style: {
      left: Math.random() * 100 + '%', background: colors[i % colors.length],
      animationDuration: (1.8 + Math.random() * 1.8) + 's', animationDelay: (Math.random() * .4) + 's',
      '--dx': (Math.random() * 160 - 80) + 'px', '--rot': (Math.random() * 900 - 450) + 'deg',
      width: (6 + Math.random() * 6) + 'px', height: (10 + Math.random() * 8) + 'px', borderRadius: Math.random() < .3 ? '50%' : '2px'
    } }));
  }
  document.body.append(box);
  setTimeout(() => box.parentNode && box.parentNode.removeChild(box), 4200);
}

/* ===== Реестр игр ===== */
const Games = {
  list: [],
  byId: {},
  register(def) { this.list.push(def); this.byId[def.id] = def; }
};

/* ===== Приложение ===== */
const App = {
  settings: { sound: true, vibro: true, theme: 'light' },
  screen: 'home',
  session: null,
  scores: {},
  filter: 'all',
  _lastStartSent: 0,

  init() {
    try { Object.assign(this.settings, JSON.parse(localStorage.getItem('vdvoem.settings') || '{}')); } catch (e) { }
    // новый дизайн рассчитан на «бумажную» светлую тему — один раз переключаем на неё
    if (this.settings.design !== 3) { this.settings.design = 3; this.settings.theme = 'light'; this.save(); }
    this.applyTheme();
    tint(DEFAULT_TINT);
    $('#gameCount').textContent = Games.list.length;
    this.renderHome();
    this.bindUI();
    this.bindBT();
    this.updateLink();
    document.addEventListener('pointerdown', () => Sfx.unlock(), { once: true });
    // Закрыть клавиатуру/лист при свайпе назад в браузере
    window.addEventListener('popstate', () => { });
  },

  save() { try { localStorage.setItem('vdvoem.settings', JSON.stringify(this.settings)); } catch (e) { } },

  applyTheme() {
    document.documentElement.dataset.theme = this.settings.theme;
    BT.setBars(this.settings.theme === 'dark' ? '#13120F' : '#F4EDE1', this.settings.theme !== 'dark');
    $$('#themeSwitch button').forEach(b => {
      const on = b.dataset.t === this.settings.theme;
      b.innerHTML = b.dataset.t === 'dark' ? ICON.moon : ICON.sun;
      b.classList.toggle('on', on); b.setAttribute('aria-pressed', on);
    });
    const sb = $('#btnSound');
    sb.innerHTML = this.settings.sound ? ICON.sound : ICON.mute;
    sb.classList.toggle('off', !this.settings.sound);
  },

  vibrate(ms) { if (this.settings.vibro) BT.vibrate(ms); },

  bindUI() {
    $$('#themeSwitch button').forEach(b => b.onclick = () => {
      if (this.settings.theme === b.dataset.t) return;
      this.settings.theme = b.dataset.t; this.save(); this.applyTheme(); Sfx.play('tap'); this.vibrate(15);
    });
    $('#btnSound').onclick = () => {
      const s = this.settings;
      s.sound = !s.sound; s.vibro = s.sound; this.save(); this.applyTheme();
      this.toast(s.sound ? 'Звук и вибрация включены' : 'Звук и вибрация выключены');
      Sfx.play('tap'); this.vibrate(20);
    };
    $('#linkCard').onclick = () => { Sfx.play('tap'); this.openConnect(); };
    $$('[data-back]').forEach(b => b.onclick = () => this.back());
    $('#sheetBg').onclick = () => { if (!this._sheetLocked) this.closeSheet(); };
    $('#btnRules').onclick = () => this.showRules();
    $$('#filters .chip').forEach(c => c.onclick = () => {
      this.filter = c.dataset.f;
      $$('#filters .chip').forEach(x => x.classList.toggle('on', x === c));
      this.renderHome();
    });
    Connect.bind();
  },

  /* ---------- навигация ---------- */
  show(id) {
    const cur = $('.screen.active');
    if (cur && cur.id !== id) { cur.classList.remove('active'); }
    const el = $('#' + id);
    el.classList.add('active');
    this.screen = id;
  },

  back() {
    if ($('#sheet').classList.contains('on')) {
      if (!this._sheetLocked) this.closeSheet();
      return true;
    }
    if (this.session && this.session.cover) return true;
    if (this.screen === 'game') { this.leaveGame(true); return true; }
    if (this.screen === 'connect') { Connect.leave(); this.show('home'); return true; }
    return false;
  },

  /* ---------- главная ---------- */
  renderHome() {
    const box = $('#games');
    box.innerHTML = '';
    let i = 0;
    Games.list.forEach(g => {
      const hasBT = g.modes.includes('bt'), hasLocal = g.modes.includes('local');
      if (this.filter === 'bt' && !hasBT) return;
      if (this.filter === 'local' && !hasLocal) return;
      const tags = [];
      tags.push(h('span', { class: 'tag' + (hasBT ? '' : ' solo'), text: hasLocal && hasBT ? '1–2 телефона' : hasBT ? '2 телефона' : '1 телефон' }));
      const [c1, c2] = pal(g.id);
      const card = h('button', { class: 'card' + (g.wide ? ' wide' : ''), style: { animationDelay: (i++ * 45) + 'ms', '--c1': c1, '--c2': c2 }, onclick: () => { Sfx.play('tap'); this.openMode(g); } },
        h('div', { class: 'art', html: g.art }),
        h('div', { class: 'info' },
          h('h3', { text: g.title }),
          h('p', { text: g.desc }),
          h('div', { class: 'tags' }, tags)
        ),
        g.badge ? h('span', { class: 'new', text: g.badge }) : null
      );
      box.append(card);
    });
  },

  updateLink() {
    const st = BT.state;
    const card = $('#linkCard');
    card.classList.toggle('connected', st.connected);
    $('#linkIco').innerHTML = st.connected ? ICON.phones : ICON.bt;
    $('#linkTitle').textContent = st.connected ? 'Соединено: ' + st.peer : 'Подключить второй телефон';
    $('#linkSub').textContent = st.connected ? 'Выберите игру — она откроется у обоих' : 'Нажмите, чтобы соединиться по Bluetooth';
    $('#plMode').innerHTML = this.session && this.session.mode === 'bt' ? ICON.bt : ICON.phone;
  },

  /* ---------- выбор режима ---------- */
  openMode(def) {
    const opts = {};
    (def.options || []).forEach(o => opts[o.key] = (this.settings['opt.' + def.id + '.' + o.key]) || o.choices[0].v);
    const optEls = (def.options || []).map(o => [
      h('div', { class: 'opt-label', text: o.label }),
      h('div', { class: 'seg' }, o.choices.map(c => h('button', {
        class: opts[o.key] === c.v ? 'on' : '', text: c.l,
        onclick: e => {
          opts[o.key] = c.v; this.settings['opt.' + def.id + '.' + o.key] = c.v; this.save();
          $$('button', e.target.parentNode).forEach(b => b.classList.toggle('on', b === e.target)); Sfx.play('tap');
        }
      })))
    ]);
    const connected = BT.state.connected;
    const btns = [];
    if (def.modes.includes('local')) btns.push(h('button', { class: 'mode-btn' + (connected && def.modes.includes('bt') ? '' : ' primary'), onclick: () => { this.closeSheet(); this.startGame(def, 'local', opts); } },
      h('span', { class: 'mi', html: ICON.phone }), h('span', {}, h('b', { text: 'На одном телефоне' }), h('small', { text: 'Передавайте телефон друг другу' }))));
    if (def.modes.includes('bt')) btns.push(h('button', {
      class: 'mode-btn' + (connected || !def.modes.includes('local') ? ' primary' : ''), onclick: () => {
        this.closeSheet();
        if (BT.state.connected) this.startBT(def, opts);
        else { this.pendingGame = { def, opts }; this.openConnect(); }
      }
    }, h('span', { class: 'mi', html: ICON.phones }), h('span', {}, h('b', { text: connected ? 'Играть с ' + BT.state.peer : 'На двух телефонах' }), h('small', { text: connected ? 'Откроется на обоих телефонах' : 'Соединиться по Bluetooth' }))));
    const [c1, c2] = pal(def.id);
    this.openSheet([
      h('div', { class: 'sheet-hero', style: { '--c1': c1, '--c2': c2 } },
        h('div', { class: 'art', html: def.art }),
        h('div', {}, h('h3', { text: def.title }), h('p', { text: def.desc }))),
      optEls,
      h('div', { class: 'mode-btns' }, btns)
    ]);
  },

  openConnect() { Connect.open(); this.show('connect'); },

  /* ---------- листы ---------- */
  openSheet(content, locked) {
    const s = $('#sheet');
    s.innerHTML = '';
    [content].flat(3).forEach(c => c && s.append(c));
    s.scrollTop = 0;
    s.classList.add('on'); $('#sheetBg').classList.add('on');
    const hero = s.querySelector('.sheet-hero');
    if (hero) { s.style.setProperty('--c1', hero.style.getPropertyValue('--c1')); s.style.setProperty('--c2', hero.style.getPropertyValue('--c2')); }
    else { s.style.removeProperty('--c1'); s.style.removeProperty('--c2'); }
    this._sheetLocked = !!locked;
  },
  closeSheet() {
    $('#sheet').classList.remove('on'); $('#sheetBg').classList.remove('on');
    this._sheetLocked = false;
    if (this._onSheetClose) { const f = this._onSheetClose; this._onSheetClose = null; f(); }
  },
  /** Диалог с кнопками. buttons: [{text, cls, value}] → Promise(value) */
  dialog(title, text, buttons, locked = true) {
    return new Promise(res => {
      const done = v => { this._onSheetClose = null; this.closeSheet(); res(v); };
      this.openSheet([
        h('h3', { text: title }),
        text ? h('p', { class: 'sub', html: text }) : null,
        h('div', { class: 'row' }, buttons.map(b => h('button', { class: 'btn big ' + (b.cls || ''), text: b.text, onclick: () => done(b.value) })))
      ], locked);
      this._onSheetClose = () => res(null);
    });
  },

  toast(text, ms = 2200) {
    const t = $('#toast');
    t.textContent = text; t.classList.add('on');
    clearTimeout(this._toastT);
    this._toastT = setTimeout(() => t.classList.remove('on'), ms);
  },

  showRules() {
    const s = this.session; if (!s) return;
    this.openSheet([h('h3', { text: 'Как играть' }), h('div', { class: 'rules', html: s.def.rules || '' }), h('div', { style: { height: '14px' } }), h('button', { class: 'btn big', text: 'Понятно', onclick: () => this.closeSheet() })]);
  },

  /* ---------- Bluetooth ---------- */
  bindBT() {
    BT.on('connected', d => {
      Sfx.play('connect'); this.vibrate(60);
      this.updateLink(); Connect.onConnected(d);
      this.toast('Соединено с ' + BT.state.peer);
      if (this.pendingGame && BT.state.connected) {
        const { def, opts } = this.pendingGame; this.pendingGame = null;
        setTimeout(() => this.startBT(def, opts), 500);
      }
    });
    BT.on('disconnected', () => {
      this.updateLink(); Connect.onDisconnected();
      if (this.session && this.session.mode === 'bt' && this.screen === 'game') {
        Sfx.play('bad'); this.vibrate(200);
        this.session.dead = true;
        this.dialog('Связь потеряна', 'Второй телефон отключился. Подключитесь снова и начните новую игру.', [{ text: 'В меню', cls: 'primary', value: 1 }]).then(() => this.leaveGame(false));
      } else this.toast('Bluetooth отключён');
    });
    BT.on('error', d => { Connect.onError(d.message); });
    BT.on('found', d => Connect.onFound(d));
    BT.on('scanEnd', () => Connect.onScanEnd());
    BT.on('hosting', () => Connect.onHosting());
    BT.on('state', d => { if (!d.on) this.updateLink(); });
    BT.on('message', m => this.onMessage(m));
  },

  onMessage(m) {
    if (m.t === 'start') {
      // одновременный выбор игры: побеждает выбор хоста
      if (Date.now() - this._lastStartSent < 1500 && BT.state.role === 'host') return;
      const def = Games.byId[m.id]; if (!def) return;
      this.closeSheet();
      Sfx.play('peer'); this.vibrate(40);
      this.startGame(def, 'bt', m.opts || {}, m.seed, m.first);
    } else if (m.t === 'g') {
      const s = this.session;
      if (!s || s.mode !== 'bt' || s.seed !== m.sid || !s.ctx) return;
      if (s.ctx.onMessage) s.ctx.onMessage(m.d);
    } else if (m.t === 'leave') {
      if (this.session && this.session.mode === 'bt' && this.screen === 'game') {
        this.closeSheet();
        this.toast(BT.state.peer + ' вышел из игры');
        this.leaveGame(false);
      }
    }
  },

  startBT(def, opts, first) {
    const seed = (Math.random() * 2 ** 31) | 0;
    if (first == null) first = Math.random() < .5 ? 0 : 1;
    this._lastStartSent = Date.now();
    BT.send({ t: 'start', id: def.id, opts, seed, first });
    this.startGame(def, 'bt', opts, seed, first);
  },

  /* ---------- игровая сессия ---------- */
  startGame(def, mode, opts, seed, first) {
    this.destroySession();
    this.closeSheet();
    if (seed == null) seed = (Math.random() * 2 ** 31) | 0;
    const key = def.id + ':' + mode + ':' + (mode === 'bt' ? BT.state.peer : '');
    if (!this.scores[key]) this.scores[key] = [0, 0];
    if (first == null) {
      const prev = this.lastFirst && this.lastFirst[key];
      first = prev == null ? (Math.random() < .5 ? 0 : 1) : 1 - prev;
    }
    this.lastFirst = this.lastFirst || {};
    this.lastFirst[key] = first;

    const me = mode === 'bt' ? (BT.state.role === 'host' ? 0 : 1) : null;
    const names = mode === 'bt'
      ? (me === 0 ? ['Вы', BT.state.peer || 'Соперник'] : [BT.state.peer || 'Соперник', 'Вы'])
      : (def.names || ['Игрок 1', 'Игрок 2']);
    const s = { def, mode, opts, seed, first, me, names, key, finished: false };
    this.session = s;

    tint(pal(def.id));
    $('#gTitle').textContent = def.title;
    const body = $('#gBody');
    body.innerHTML = ''; body.scrollTop = 0;
    $$('#players .pl').forEach(pl => { pl.querySelector('.pl-name').textContent = names[+pl.dataset.p]; pl.classList.remove('turn'); });
    $('#players').style.display = def.noPlayers ? 'none' : '';
    this.updateScores();
    this.updateLink();
    this.setStatus('');
    this.show('game');

    const app = this;
    const ctx = {
      mode, me, first, opts, names,
      local: mode === 'local',
      rng: mulberry32(seed),
      root: body,
      onMessage: null,
      mine(p) { return mode === 'local' || p === me; },
      send(d) { if (mode === 'bt' && !s.dead) BT.send({ t: 'g', sid: seed, d }); },
      status(html) { if (app.session === s) app.setStatus(html); },
      turn(p) { if (app.session !== s) return; $$('#players .pl').forEach(pl => pl.classList.toggle('turn', +pl.dataset.p === p)); },
      who(p) { return `<span class="c${p}">${esc(names[p])}</span>`; },
      /** «Ваш ход» / «Ход: Игрок 1» */
      turnText(p, verb = 'Ход') {
        if (mode === 'bt') return p === me ? '<span class="c' + p + '">Ваш ход</span>' : 'Ходит ' + this.who(p) + '…';
        return verb + ': ' + this.who(p);
      },
      sfx: n => Sfx.play(n),
      vib: ms => app.vibrate(ms),
      toast: t => app.toast(t),
      dialog: (...a) => app.dialog(...a),
      alive: () => app.session === s,
      /** Закрыть экран перед передачей телефона (локальный режим со скрытой информацией) */
      cover(title, text, btn = 'Я готов') {
        return new Promise(res => {
          const el = h('div', { class: 'cover' },
            h('div', { class: 'big-ico', text: '🤝' }),
            h('h3', { html: title }),
            text ? h('p', { class: 'muted', html: text }) : null,
            h('button', { class: 'btn primary big', style: { maxWidth: '320px' }, text: btn, onclick: () => { el.remove(); s.cover = null; Sfx.play('tap'); res(); } }));
          document.body.append(el); s.cover = el;
        });
      },
      /** Конец партии. winner: 0|1|null(ничья) */
      finish(winner, sub) { app.finish(s, winner, sub); }
    };
    s.ctx = ctx;
    try { s.inst = def.start(ctx) || {}; } catch (e) { console.error(e); this.toast('Ошибка игры: ' + e.message); }
  },

  setStatus(html) { $('#status').innerHTML = html; },

  updateScores() {
    const s = this.session; if (!s) return;
    const sc = this.scores[s.key];
    $$('#players .pl').forEach(pl => pl.querySelector('.pl-score').textContent = sc[+pl.dataset.p]);
  },

  finish(s, winner, sub) {
    if (s.finished || this.session !== s) return;
    s.finished = true;
    if (winner === 0 || winner === 1) this.scores[s.key][winner]++;
    this.updateScores();
    s.ctx.turn(null);
    let ico, title;
    if (winner == null) { ico = '🤝'; title = 'Ничья'; Sfx.play('good'); }
    else if (s.mode === 'bt') {
      const mine = winner === s.me;
      ico = mine ? '🏆' : '😔'; title = mine ? 'Победа!' : 'Поражение';
      if (mine) confetti();
      Sfx.play(mine ? 'win' : 'lose'); this.vibrate(mine ? 120 : 300);
    } else { ico = '🏆'; title = 'Победа: ' + s.names[winner]; Sfx.play('win'); this.vibrate(120); confetti(); }
    this.setStatus(winner == null ? 'Ничья' : (s.mode === 'bt' ? title : s.ctx.who(winner) + ' побеждает!'));
    const sc = this.scores[s.key];
    setTimeout(() => {
      if (this.session !== s) return;
      this.openSheet([
        h('div', { class: 'result-ico', text: ico }),
        h('div', { class: 'result-title', text: title }),
        h('div', { class: 'result-sub', html: (sub ? sub + '<br>' : '') + `Счёт серии: <b class="c0">${sc[0]}</b> : <b class="c1">${sc[1]}</b>` }),
        h('div', { class: 'row' },
          h('button', { class: 'btn big', text: 'В меню', onclick: () => { this.closeSheet(); this.leaveGame(true); } }),
          h('button', { class: 'btn big primary', text: 'Ещё раз', onclick: () => { this.closeSheet(); this.rematch(); } }))
      ]);
    }, s.def.resultDelay != null ? s.def.resultDelay : 900);
  },

  rematch() {
    const s = this.session; if (!s) return;
    const first = 1 - s.first;
    if (s.mode === 'bt') {
      if (!BT.state.connected) { this.toast('Нет соединения'); return; }
      this.startBT(s.def, s.opts, first);
    } else {
      this.lastFirst[s.key] = s.first;
      this.startGame(s.def, 'local', s.opts, null, first);
    }
  },

  destroySession() {
    const s = this.session;
    if (!s) return;
    if (s.cover) { s.cover.remove(); s.cover = null; }
    try { s.inst && s.inst.destroy && s.inst.destroy(); } catch (e) { }
    this.session = null;
  },

  leaveGame(notify) {
    const s = this.session;
    if (s && s.mode === 'bt' && notify && BT.state.connected) BT.send({ t: 'leave' });
    this.destroySession();
    this.closeSheet();
    tint(DEFAULT_TINT);
    this.show('home');
    this.updateLink();
  }
};

/* ===== Экран подключения ===== */
const Connect = {
  mode: null, // null | 'host' | 'scan' | 'connecting'
  found: {},
  bind() {
    $('#btnHost').onclick = () => this.startHost();
    $('#btnScan').onclick = () => this.startScan();
    $('#btnCancel').onclick = () => this.cancel();
    $('#btnDisconnect').onclick = () => { BT.disconnect(); };
    $('#btnBtSettings').onclick = () => BT.openSettings();
  },
  open() { this.render(); },
  leave() {
    if (this.mode === 'host') BT.stopHost();
    if (this.mode === 'scan') BT.stopScan();
    this.mode = null;
    if (!BT.state.connected) App.pendingGame = null;
  },
  render() {
    const c = BT.state.connected;
    $('#radar').classList.toggle('on', !c && (this.mode === 'host' || this.mode === 'scan' || this.mode === 'connecting'));
    $('#radar').classList.toggle('ok', c);
    $('#radarIco').innerHTML = c ? ICON.phones : ICON.bt;
    $('#connectedBox').hidden = !c;
    $('#cActions').hidden = c || !!this.mode;
    $('#btnCancel').hidden = c || !this.mode;
    $('#devBlock').hidden = c || this.mode !== 'scan';
    const t = $('#cTitle'), p = $('#cText');
    if (c) { t.textContent = 'Телефоны соединены'; p.textContent = ''; $('#peerName').textContent = BT.state.peer; }
    else if (this.mode === 'host') { t.textContent = 'Ждём второй телефон…'; p.innerHTML = 'На втором телефоне откройте «Bluetooth» → «Найти телефон» и выберите <b>' + esc(BT.status().name || 'этот телефон') + '</b>.'; }
    else if (this.mode === 'scan') { t.textContent = 'Ищем телефоны рядом'; p.textContent = 'Выберите телефон, на котором нажали «Создать игру».'; }
    else if (this.mode === 'connecting') { t.textContent = 'Подключаемся…'; p.textContent = 'Если появится запрос на сопряжение — подтвердите его на обоих телефонах.'; }
    else { t.textContent = 'Соедините два телефона'; p.textContent = 'На одном нажмите «Создать игру», на другом — «Найти телефон».'; }
  },
  async startHost() {
    Sfx.play('tap');
    try { await BT.prepare(); } catch (e) { App.toast(e.message, 3200); return; }
    this.mode = 'host'; this.render();
    BT.host();
  },
  async startScan() {
    Sfx.play('tap');
    try { await BT.prepare(); } catch (e) { App.toast(e.message, 3200); return; }
    this.mode = 'scan'; this.found = {};
    $('#devFound').innerHTML = '<div class="dev-empty">Поиск…</div>';
    const paired = BT.paired();
    const pl = $('#devPaired'); pl.innerHTML = '';
    paired.sort((a, b) => (b.phone ? 1 : 0) - (a.phone ? 1 : 0)).forEach(d => pl.append(this.devEl(d)));
    if (!paired.length) pl.innerHTML = '<div class="dev-empty">Нет сопряжённых устройств</div>';
    $('#scanSpin').classList.remove('off');
    this.render();
    BT.startScan();
  },
  devEl(d) {
    return h('button', { class: 'dev' + (d.phone ? ' phone' : ''), onclick: () => this.connectTo(d) },
      h('span', { class: 'd-ico', text: d.phone ? '📱' : '◦' }),
      h('span', {}, h('b', { text: d.name || 'Без имени' }), h('small', { text: d.address })),
      h('span', { class: 'd-go', text: 'Подключить' }));
  },
  onFound(d) {
    if (this.mode !== 'scan' || this.found[d.address]) return;
    if (!d.name && !d.phone) return; // безымянные устройства — обычно не телефоны (но телефон без имени покажем)
    if (!d.name) d.name = 'Телефон';
    this.found[d.address] = d;
    const list = $('#devFound');
    if (list.querySelector('.dev-empty')) list.innerHTML = '';
    const el = this.devEl(d);
    if (d.phone) list.prepend(el); else list.append(el);
  },
  onScanEnd() {
    $('#scanSpin').classList.add('off');
    const list = $('#devFound');
    if (this.mode === 'scan' && !Object.keys(this.found).length) {
      list.innerHTML = '';
      list.append(h('div', { class: 'dev-empty' }, 'Ничего не найдено. ', h('button', { class: 'btn small', text: 'Искать ещё', onclick: () => this.startScan() })));
    } else if (this.mode === 'scan') {
      list.append(h('button', { class: 'btn small', style: { alignSelf: 'center', marginTop: '6px' }, text: 'Искать ещё раз', onclick: () => this.startScan() }));
    }
  },
  connectTo(d) {
    Sfx.play('tap');
    BT.stopScan();
    this.mode = 'connecting'; this.render();
    BT.connect(d.address);
  },
  onHosting() { if (this.mode === 'host') this.render(); },
  onConnected() { this.mode = null; this.render(); },
  onDisconnected() { this.mode = null; this.render(); },
  onError(msg) {
    App.toast(msg, 4000);
    if (this.mode === 'connecting') { this.mode = 'scan'; this.render(); $('#scanSpin').classList.add('off'); }
    else if (this.mode === 'host') { this.mode = null; this.render(); }
  },
  cancel() { this.leave(); this.render(); }
};
