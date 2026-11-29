/*
 * Сквозной тест Bluetooth-игры на двух «телефонах».
 *
 * Два изолированных браузера (Chromium) загружают настоящий интерфейс из app/src/main/assets/www.
 * Вместо Java-класса BluetoothBridge в каждый подставляется фейковый window.AndroidBT
 * с тем же набором методов и событий (status/requestPermissions/enable/host/startScan/connect/send/...
 * → BT._native(type, data)). Между ними — «радиоканал» в Node:
 *   - сообщения режутся по строкам, как readLine() в Java;
 *   - задержка со случайным разбросом, но порядок сохраняется (как в RFCOMM-сокете);
 *   - можно оборвать связь посреди игры.
 *
 * Запуск:  node tests/bt-e2e.js           (нужен пакет playwright и Chromium)
 * Опции:   SEED=123  LAT_MIN=10 LAT_MAX=150  HEADED=1
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
let chromium;
try { ({ chromium } = require('playwright')); } catch (e) {
  console.error('Нужен playwright: npm i playwright && npx playwright install chromium'); process.exit(2);
}

const ROOT = path.join(__dirname, '..', 'app', 'src', 'main', 'assets', 'www');
const LAT_MIN = +(process.env.LAT_MIN || 10), LAT_MAX = +(process.env.LAT_MAX || 150);
let seed = +(process.env.SEED || Date.now() % 100000);
const rnd = (() => { let a = seed; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; })();
const pick = arr => arr[Math.floor(rnd() * arr.length)];
const sleep = ms => new Promise(r => setTimeout(r, ms));

/* ---------- отчёт ---------- */
const results = [];
let current = null;
function check(cond, msg) {
  if (!cond) { const e = new Error(msg); e.isCheck = true; throw e; }
}
async function test(name, fn) {
  current = name;
  const t0 = Date.now();
  try {
    await fn();
    results.push({ name, ok: true, ms: Date.now() - t0 });
    console.log(`  ✓ ${name}  (${((Date.now() - t0) / 1000).toFixed(1)} c)`);
  } catch (e) {
    results.push({ name, ok: false, ms: Date.now() - t0, err: e.message });
    console.log(`  ✗ ${name}\n      ${e.message.split('\n')[0]}`);
  }
}

/* ---------- статический сервер ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.woff2': 'font/woff2' };
function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, resp) => {
      const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { resp.writeHead(404); resp.end(); return; }
      resp.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(resp);
    });
    srv.listen(0, '127.0.0.1', () => res(srv));
  });
}

/* ---------- фейковый нативный мост (повторяет BluetoothBridge.java) ---------- */
const FAKE_NATIVE = `
window.AndroidBT = {
  _st: { permitted: false, enabled: false, connected: false, hosting: false, peer: '', peerAddress: '' },
  status() { const s = this._st; return JSON.stringify({ supported: true, permitted: s.permitted, enabled: s.enabled, name: window.__phoneName, connected: s.connected, hosting: s.hosting, peer: s.peer, peerAddress: s.peerAddress }); },
  requestPermissions() { window.__radio('perm'); },
  enable() { window.__radio('enable'); },
  paired() { return '[]'; },
  startScan() { window.__radio('scan'); },
  stopScan() { window.__radio('stopScan'); },
  host() { window.__radio('host'); },
  stopHost() { window.__radio('stopHost'); },
  connect(a) { window.__radio('connect', a); },
  send(t) { if (!this._st.connected) return false; window.__radio('send', String(t).replace(/\\n/g, ' ') + '\\n'); return true; },
  disconnect() { window.__radio('disconnect'); },
  vibrate() {}, openBluetoothSettings() {}, setSystemBars() {}
};`;

class Radio {
  constructor() { this.phones = {}; this.link = null; this.stats = { lines: 0, bytes: 0 }; }
  async addPhone(browser, base, id, name, address) {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    ctx.setDefaultTimeout(5000);
    const page = await ctx.newPage();
    const ph = { id, name, address, page, ctx, errors: [], hosting: false, buf: '', lastAt: 0 };
    page.on('pageerror', e => ph.errors.push(e.message));
    page.on('console', m => { if (m.type() === 'error') ph.errors.push(m.text()); });
    await page.exposeBinding('__radio', (src, cmd, arg) => this.onCall(ph, cmd, arg));
    await page.addInitScript(`window.__phoneName = ${JSON.stringify(name)};` + FAKE_NATIVE);
    await page.goto(base + '/index.html');
    await page.waitForFunction(() => typeof App !== 'undefined' && App.screen === 'home');
    this.phones[id] = ph;
    return ph;
  }
  other(ph) { return Object.values(this.phones).find(p => p !== ph); }
  // событие в страницу — как BluetoothBridge.emit()
  async emit(ph, type, data, st) {
    await ph.page.evaluate(([t, d, s]) => { if (s) Object.assign(window.AndroidBT._st, s); window.BT && BT._native(t, d); }, [type, data || {}, st || null]).catch(() => { });
  }
  later(fn, ms) { setTimeout(fn, ms == null ? 30 + rnd() * 60 : ms); }
  onCall(ph, cmd, arg) {
    switch (cmd) {
      case 'perm': this.later(() => this.emit(ph, 'perm', { granted: true }, { permitted: true })); break;
      case 'enable': this.later(() => this.emit(ph, 'enabled', { ok: true }, { enabled: true })); break;
      case 'host': ph.hosting = true; this.later(() => this.emit(ph, 'hosting', {}, { hosting: true })); break;
      case 'stopHost': ph.hosting = false; this.later(() => this.emit(ph, 'hostStopped', {}, { hosting: false })); break;
      case 'scan': {
        const hosts = Object.values(this.phones).filter(p => p !== ph && p.hosting);
        hosts.forEach(h => this.later(() => this.emit(ph, 'found', { name: h.name, address: h.address, paired: false, phone: true }), 150));
        // посторонние устройства рядом, как в жизни
        this.later(() => this.emit(ph, 'found', { name: 'Наушники JBL', address: 'AA:BB:CC:00:11:22', paired: false, phone: false }), 100);
        this.later(() => this.emit(ph, 'scanEnd', {}), 600);
        break;
      }
      case 'connect': {
        const target = Object.values(this.phones).find(p => p.address === arg);
        if (!target || !target.hosting) { this.later(() => this.emit(ph, 'error', { message: 'Не удалось подключиться. На втором телефоне нажмите «Создать игру» и попробуйте снова.' }), 400); break; }
        target.hosting = false;
        this.link = { a: target, b: ph };
        ph.buf = target.buf = ''; ph.lastAt = target.lastAt = 0;
        this.later(() => {
          this.emit(target, 'connected', { role: 'host', peer: ph.name, address: ph.address }, { connected: true, hosting: false, peer: ph.name, peerAddress: ph.address });
          this.emit(ph, 'connected', { role: 'guest', peer: target.name, address: target.address }, { connected: true, peer: target.name, peerAddress: target.address });
        }, 300);
        break;
      }
      case 'send': {
        if (!this.link) return;
        const to = this.other(ph);
        to.buf += arg;
        this.stats.bytes += Buffer.byteLength(arg);
        // режем поток на строки — как BufferedReader.readLine() в Java
        let i;
        while ((i = to.buf.indexOf('\n')) >= 0) {
          const line = to.buf.slice(0, i); to.buf = to.buf.slice(i + 1);
          if (!line) continue;
          this.stats.lines++;
          const at = Math.max(Date.now() + LAT_MIN + rnd() * (LAT_MAX - LAT_MIN), to.lastAt + 1); // порядок сохраняется
          to.lastAt = at;
          const link = this.link;
          setTimeout(() => { if (this.link === link) this.emit(to, 'data', { text: line }); }, at - Date.now());
        }
        break;
      }
      case 'disconnect': this.drop(); break;
    }
  }
  /** Обрыв связи: обе стороны получают disconnected (как IOException в потоке чтения) */
  drop() {
    if (!this.link) return;
    const { a, b } = this.link; this.link = null;
    for (const p of [a, b]) this.emit(p, 'disconnected', {}, { connected: false, peer: '' });
  }
}

/* ---------- помощники ---------- */
async function waitFor(page, fn, arg, timeout = 5000, what = 'условие') {
  try { await page.waitForFunction(fn, arg, { timeout, polling: 30 }); }
  catch (e) { throw new Error(`Не дождались: ${what}`); }
}
const ev = (ph, fn, arg) => ph.page.evaluate(fn, arg);
async function settle(A, B, fpFn, transform = x => x, what = 'синхронизация досок') {
  const t0 = Date.now();
  let a, b;
  while (Date.now() - t0 < 4000) {
    a = await ev(A, fpFn); b = transform(await ev(B, fpFn));
    if (a === b) return a;
    await sleep(40);
  }
  throw new Error(`${what}: состояния разошлись\n A: ${a}\n B: ${b}`);
}
const myRole = ph => ev(ph, () => (BT.state.role === 'host' ? 0 : 1));
const turnOf = ph => ev(ph, () => { const t = document.querySelector('#players .pl.turn'); return t ? +t.dataset.p : null; });
async function activePhone(A, B) {
  for (let k = 0; k < 150; k++) {
    for (const ph of [A, B]) {
      const t = await turnOf(ph), r = await myRole(ph);
      if (t !== null && t === r) return ph;
    }
    await sleep(30);
  }
  return null;
}
async function closeSheets(...phs) { for (const p of phs) await ev(p, () => App.closeSheet()); }

/** Подключение через интерфейс: A — «Создать игру», B — «Найти телефон» → выбрать A */
async function connectViaUI(A, B) {
  for (const p of [A, B]) { await ev(p, () => { if (App.screen !== 'home') App.back(); }); }
  await A.page.click('#linkCard');
  await A.page.click('#btnHost');
  await waitFor(A.page, () => /Ждём/.test(document.querySelector('#cTitle').textContent), null, 3000, 'A ждёт подключения');
  await B.page.click('#linkCard');
  await B.page.click('#btnScan');
  await waitFor(B.page, n => [...document.querySelectorAll('#devFound .dev b')].some(b => b.textContent === n), A.name, 3000, 'B нашёл телефон A');
  await B.page.locator('#devFound .dev', { hasText: A.name }).click();
  await waitFor(A.page, () => BT.state.connected && !document.querySelector('#connectedBox').hidden, null, 4000, 'A: соединено');
  await waitFor(B.page, () => BT.state.connected && !document.querySelector('#connectedBox').hidden, null, 4000, 'B: соединено');
  for (const p of [A, B]) { await p.page.click('#connectedBox .btn.primary'); }
}

/** Выбор игры на телефоне X через карточку → «Играть с …». Второй телефон должен открыть её сам. */
async function startFromUI(X, Y, title) {
  await ev(X, () => { if (App.screen !== 'home') App.leaveGame(false); App.closeSheet(); });
  await ev(Y, () => App.closeSheet());
  await X.page.locator('.card', { hasText: title }).first().click();
  await X.page.click('#sheet .mode-btn.primary');
  for (const p of [X, Y]) await waitFor(p.page, t => App.screen === 'game' && App.session && App.session.def.title === t, title, 4000, `${p.id}: открылась игра «${title}»`);
  const sa = await ev(X, () => App.session.seed), sb = await ev(Y, () => App.session.seed);
  check(sa === sb, 'У телефонов разные seed партии');
}

async function expectResult(A, B, what) {
  for (const p of [A, B]) await waitFor(p.page, () => !!document.querySelector('#sheet.on .result-title'), null, 5000, `${p.id}: окно результата (${what})`);
  const ta = await ev(A, () => document.querySelector('.result-title').textContent);
  const tb = await ev(B, () => document.querySelector('.result-title').textContent);
  const ok = (ta === 'Победа!' && tb === 'Поражение') || (ta === 'Поражение' && tb === 'Победа!') || (ta === 'Ничья' && tb === 'Ничья');
  check(ok, `Итоги не сходятся: A «${ta}», B «${tb}»`);
  const sa = await ev(A, () => JSON.stringify(App.scores[App.session.key]));
  const sb = await ev(B, () => JSON.stringify(App.scores[App.session.key]));
  check(sa === sb, `Счёт серии разный: A ${sa}, B ${sb}`);
  return { ta, tb };
}

/* ---------- отпечатки состояния ---------- */
const FP = {
  ttt: () => [...document.querySelectorAll('#gBody .cell')].map(c => c.querySelector('.mk0') ? 'x' : c.querySelector('.mk1') ? 'o' : '.').join(''),
  discs: () => [...document.querySelectorAll('#gBody .cell')].map(c => c.querySelector('.d0') ? '0' : c.querySelector('.d1') ? '1' : '.').join(''),
  checkers: () => [...document.querySelectorAll('#gBody .cell')].map(c => { const d = c.querySelector('.disc'); return !d ? '.' : (d.classList.contains('d0') ? 'w' : 'b') + (d.classList.contains('king') ? 'K' : ''); }).join(','),
  dots: () => [...document.querySelectorAll('#gBody .ln, #gBody .bx')].map(c => c.classList.contains('o0') ? '0' : c.classList.contains('o1') ? '1' : '.').join(''),
  words: () => [...document.querySelectorAll('#gBody .wb .cell')].map(c => { const t = c.querySelector('.tile:not(.pend)'); return t ? t.firstChild.textContent : '.'; }).join('') + '|' + document.querySelector('.w-info').textContent,
  seaTarget: () => [...document.querySelectorAll('#gBody .sea.target .cell')].map(c => c.classList.contains('sunk') ? 'S' : c.classList.contains('hit') ? 'H' : c.classList.contains('miss') ? 'm' : '.').join(''),
  seaMine: () => [...document.querySelectorAll('#gBody .sea.small .cell')].map(c => c.classList.contains('sunk') ? 'S' : c.classList.contains('hit') ? 'H' : c.classList.contains('miss') ? 'm' : '.').join('')
};
const revCsv = s => s.split(',').reverse().join(',');

/* ================================================================ */
(async () => {
  console.log(`Тест Bluetooth на двух телефонах · seed=${seed} · задержка ${LAT_MIN}–${LAT_MAX} мс\n`);
  const srv = await serve();
  const base = `http://127.0.0.1:${srv.address().port}`;
  const browser = await chromium.launch({ headless: !process.env.HEADED });
  const radio = new Radio();
  const A = await radio.addPhone(browser, base, 'A', 'Телефон Маши «Pixel 7»', '00:11:22:33:44:AA');
  const B = await radio.addPhone(browser, base, 'B', 'Galaxy Пети', '00:11:22:33:44:BB');

  console.log('Подключение');
  await test('Подключение к телефону, который не ждёт, даёт понятную ошибку', async () => {
    await B.page.click('#linkCard'); await B.page.click('#btnScan');
    await waitFor(B.page, () => document.querySelectorAll('#devFound .dev').length > 0, null, 3000, 'список устройств');
    const names = await ev(B, () => [...document.querySelectorAll('#devFound .dev b')].map(b => b.textContent));
    check(!names.includes(A.name), 'Телефон A виден, хотя он не создавал игру');
    await B.page.locator('#devFound .dev').first().click(); // наушники
    await waitFor(B.page, () => /Не удалось подключиться/.test(document.querySelector('#toast').textContent), null, 3000, 'сообщение об ошибке');
    check(!(await ev(B, () => BT.state.connected)), 'B считает себя подключённым');
    await ev(B, () => { Connect.cancel(); App.back(); });
  });
  await test('Разрешения → включение Bluetooth → «Создать игру» / «Найти телефон» → соединение', async () => {
    await connectViaUI(A, B);
    const a = await ev(A, () => [BT.state.role, BT.state.peer]), b = await ev(B, () => [BT.state.role, BT.state.peer]);
    check(a[0] === 'host' && b[0] === 'guest', `роли: A=${a[0]}, B=${b[0]}`);
    check(a[1] === B.name && b[1] === A.name, `имена (кириллица/кавычки) переданы неверно: ${a[1]} / ${b[1]}`);
    const lt = await ev(A, () => document.querySelector('#linkTitle').textContent);
    check(lt.includes(B.name), 'на главной не видно, с кем соединены');
  });

  console.log('\nПолные партии по Bluetooth');
  await test('Крестики-нолики 3×3: партия до победы, доски совпадают после каждого хода', async () => {
    await startFromUI(A, B, 'Крестики-нолики');
    for (let k = 0; k < 9; k++) {
      if (await ev(A, () => !!document.querySelector('#sheet.on .result-title')) ) break;
      const act = await activePhone(A, B); if (!act) break;
      const free = await ev(act, () => [...document.querySelectorAll('#gBody .cell')].map((c, i) => c.innerHTML ? -1 : i).filter(i => i >= 0));
      if (!free.length) break;
      await act.page.locator('#gBody .cell').nth(pick(free)).click();
      await settle(A, B, FP.ttt);
      await sleep(60);
    }
    await expectResult(A, B, 'крестики-нолики');
  });

  await test('«Ещё раз» с телефона B: новая партия у обоих, первый ход переходит', async () => {
    const f0 = await ev(A, () => App.session.first);
    await B.page.click('#sheet .btn.primary');
    await waitFor(A.page, f => App.session && App.session.first === 1 - f && !App.session.finished, f0, 3000, 'A начал новую партию');
    const fa = await ev(A, () => App.session.first), fb = await ev(B, () => App.session.first);
    check(fa === fb && fa === 1 - f0, `первый ход: было ${f0}, стало A=${fa} B=${fb}`);
    await settle(A, B, FP.ttt);
  });

  await test('4 в ряд: полная партия', async () => {
    await startFromUI(B, A, '4 в ряд');
    for (let k = 0; k < 42; k++) {
      if (await ev(A, () => !!document.querySelector('#sheet.on .result-title'))) break;
      const act = await activePhone(A, B); if (!act) break;
      const cols = await ev(act, () => [0, 1, 2, 3, 4, 5, 6].filter(c => !document.querySelectorAll('#gBody .cell')[c].querySelector('.disc')));
      if (!cols.length) break;
      await act.page.locator('#gBody .cell').nth(pick(cols)).click();
      await settle(A, B, FP.discs);
    }
    await expectResult(A, B, '4 в ряд');
  });

  await test('Отелло: партия до конца (с пропусками ходов), доски совпадают', async () => {
    await startFromUI(A, B, 'Отелло');
    let moves = 0;
    for (; moves < 80; moves++) {
      if (await ev(A, () => !!document.querySelector('#sheet.on .result-title'))) break;
      const act = await activePhone(A, B); if (!act) break;
      const hints = await ev(act, () => [...document.querySelectorAll('#gBody .cell')].map((c, i) => c.querySelector('.hint-dot') ? i : -1).filter(i => i >= 0));
      if (!hints.length) { await sleep(100); continue; }
      await act.page.locator('#gBody .cell').nth(pick(hints)).click();
      await settle(A, B, FP.discs);
    }
    check(moves > 10, 'слишком короткая партия');
    await expectResult(A, B, 'отелло');
  });

  await test('Шашки: случайная партия с обязательными взятиями и сериями, у B доска перевёрнута', async () => {
    await startFromUI(A, B, 'Шашки');
    let steps = 0;
    for (; steps < 400; steps++) {
      if (await ev(A, () => !!document.querySelector('#sheet.on .result-title'))) break;
      const act = await activePhone(A, B); if (!act) break;
      // если идёт серия взятий — цели уже подсвечены
      let targets = await ev(act, () => [...document.querySelectorAll('#gBody .cell.can')].length);
      if (!targets) {
        const mine = await ev(act, () => { const cls = BT.state.role === 'host' ? 'd0' : 'd1'; const must = [...document.querySelectorAll('#gBody .cell.must')]; const pool = must.length ? must : [...document.querySelectorAll('#gBody .cell')].filter(c => c.querySelector('.' + cls)); return pool.map(c => [...document.querySelectorAll('#gBody .cell')].indexOf(c)); });
        for (const i of mine.sort(() => rnd() - .5)) {
          await act.page.locator('#gBody .cell').nth(i).click();
          targets = await ev(act, () => document.querySelectorAll('#gBody .cell.can').length);
          if (targets) break;
        }
      }
      if (!targets) { await sleep(80); continue; }
      const cans = await ev(act, () => [...document.querySelectorAll('#gBody .cell')].map((c, i) => c.classList.contains('can') ? i : -1).filter(i => i >= 0));
      await act.page.locator('#gBody .cell').nth(pick(cans)).click();
      await settle(A, B, FP.checkers, revCsv, 'шашки');
    }
    const over = await ev(A, () => !!document.querySelector('#sheet.on .result-title'));
    if (over) await expectResult(A, B, 'шашки');
    else { console.log(`      (партия не закончилась за ${steps} шагов — состояние совпадает, это допустимо)`); }
  });

  await test('Точки и квадраты: все линии, доп. ход за квадрат', async () => {
    await startFromUI(B, A, 'Точки и квадраты');
    for (let k = 0; k < 120; k++) {
      if (await ev(A, () => !!document.querySelector('#sheet.on .result-title'))) break;
      const act = await activePhone(A, B); if (!act) break;
      const free = await ev(act, () => [...document.querySelectorAll('#gBody .ln')].map((c, i) => c.classList.contains('o0') || c.classList.contains('o1') ? -1 : i).filter(i => i >= 0));
      if (!free.length) break;
      await act.page.locator('#gBody .ln').nth(pick(free)).click();
      await settle(A, B, FP.dots);
    }
    await expectResult(A, B, 'точки');
  });

  await test('Виселица: загадывание слова с «Ё», угадывание по буквам', async () => {
    await startFromUI(A, B, 'Виселица');
    const setter = await ev(A, () => !!document.querySelector('#gBody input.field')) ? A : B;
    const guesser = setter === A ? B : A;
    await waitFor(guesser.page, () => /загадывает/.test(document.querySelector('#status').textContent), null, 3000, 'отгадчик ждёт слово');
    await setter.page.fill('#gBody input.field', 'Ёлочка');
    await setter.page.click('#gBody .btn.primary');
    await waitFor(guesser.page, () => document.querySelectorAll('.hang-word span').length === 6, null, 3000, 'слово пришло отгадчику');
    const setterSees = await ev(setter, () => [...document.querySelectorAll('.hang-word span')].map(s => s.textContent).join(''));
    check(setterSees === 'ЕЛОЧКА', 'загадавший должен видеть своё слово, видит: ' + setterSees);
    const guesserSees = await ev(guesser, () => [...document.querySelectorAll('.hang-word span')].map(s => s.textContent).join(''));
    check(guesserSees === '', 'отгадчик видит буквы до угадывания: ' + guesserSees);
    for (const ch of ['Ж', 'Е', 'Л', 'О', 'Ч', 'К', 'А']) {
      await guesser.page.click(`.key[data-ch="${ch}"]`);
      await waitFor(setter.page, c => document.querySelector(`.key[data-ch="${c}"]`).classList.contains('yes') || document.querySelector(`.key[data-ch="${c}"]`).classList.contains('no'), ch, 3000, 'буква дошла до загадавшего');
    }
    const errs = await ev(setter, () => document.querySelector('.hang-hint').textContent);
    check(/Ошибок: 1/.test(errs), 'ошибок должно быть 1: ' + errs);
    const { ta } = await expectResult(A, B, 'виселица');
    check((ta === 'Победа!') === (guesser === A), 'победить должен отгадчик');
  });

  await test('Камень, ножницы, бумага: тайный выбор, раунды до 3 побед', async () => {
    await startFromUI(B, A, 'Камень, ножницы, бумага');
    for (let r = 0; r < 25; r++) {
      if (await ev(A, () => !!document.querySelector('#sheet.on .result-title'))) break;
      await waitFor(A.page, () => !document.querySelector('.rps-pick').disabled, null, 4000, 'A может выбирать');
      await waitFor(B.page, () => !document.querySelector('.rps-pick').disabled, null, 4000, 'B может выбирать');
      await A.page.locator('.rps-pick').nth(Math.floor(rnd() * 3)).click();
      const hidden = await ev(B, () => document.querySelectorAll('.rps-hand')[0].textContent);
      check(hidden !== '✊' && hidden !== '✌️' && hidden !== '✋', 'B видит выбор A до своего хода');
      await B.page.locator('.rps-pick').nth(Math.floor(rnd() * 3)).click();
      // ждём конца анимации «раз-два-три» на обоих (у дальнего телефона она начинается позже)
      const revealed = () => !document.querySelector('.rps-hand.shake') && [...document.querySelectorAll('.rps-hand')].every(h => /✊|✌️|✋/.test(h.textContent)) && !!document.querySelector('.rps-pick:disabled');
      for (const p of [A, B]) await waitFor(p.page, revealed, null, 4000, `${p.id}: раскрытие`);
      const ha = await ev(A, () => [...document.querySelectorAll('.rps-hand')].map(h => h.textContent).join(''));
      const hb = await ev(B, () => [...document.querySelectorAll('.rps-hand')].map(h => h.textContent).join(''));
      check(ha === hb, `разные руки после раскрытия: ${ha} / ${hb}`);
      await sleep(1900 + LAT_MAX);
    }
    await expectResult(A, B, 'кнб');
  });

  await test('Морской бой: расстановка, выстрелы, «попал — ходишь ещё», потопление', async () => {
    await startFromUI(A, B, 'Морской бой');
    await A.page.click('#gBody .btn.primary');
    await waitFor(B.page, () => /уже готов/.test(document.body.textContent), null, 3000, 'B узнал, что A готов');
    await B.page.click('#gBody .btn.primary');
    await waitFor(A.page, () => !!document.querySelector('.sea.target'), null, 3000, 'начало боя');
    let shots = 0, again = 0;
    for (; shots < 220; shots++) {
      if (await ev(A, () => !!document.querySelector('#sheet.on .result-title'))) break;
      const act = await activePhone(A, B); if (!act) break;
      const free = await ev(act, () => [...document.querySelectorAll('.sea.target .cell')].map((c, i) => /hit|miss|sunk/.test(c.className) ? -1 : i).filter(i => i >= 0));
      const before = await ev(act, () => document.querySelectorAll('.sea.target .cell.hit, .sea.target .cell.sunk').length);
      const marks = await ev(act, () => document.querySelectorAll('.sea.target .cell:is(.hit,.sunk,.miss)').length);
      await act.page.locator('.sea.target .cell').nth(pick(free)).click();
      await waitFor(act.page, n => !document.querySelector('.sea.target') || document.querySelectorAll('.sea.target .cell:is(.hit,.sunk,.miss)').length > n, marks, 3000, 'ответ на выстрел');
      await sleep(30);
      const other = act === A ? B : A;
      const t =await ev(act, () => document.querySelector('.sea.target') ? [...document.querySelectorAll('.sea.target .cell')].map(c => c.classList.contains('sunk') ? 'S' : c.classList.contains('hit') ? 'H' : c.classList.contains('miss') ? 'm' : '.').join('') : null);
      if (!t) break;
      const m = await ev(other, () => document.querySelector('.sea.small') ? [...document.querySelectorAll('.sea.small .cell')].map(c => c.classList.contains('sunk') ? 'S' : c.classList.contains('hit') ? 'H' : c.classList.contains('miss') ? 'm' : '.').join('') : null);
      if (m) check(t === m, `поле стреляющего и флот соперника разошлись\n ${t}\n ${m}`);
      const after = await ev(act, () => document.querySelectorAll('.sea.target .cell.hit, .sea.target .cell.sunk').length);
      if (after > before && (await activePhone(A, B)) === act) again++;
    }
    check(again > 0, 'не было ни одного повторного выстрела после попадания');
    await expectResult(A, B, 'морской бой');
  });

  await test('Эрудит: слово → «Принять», слово → «Не слово», пас, обмен, конец игры', async () => {
    await startFromUI(B, A, 'Эрудит');
    const place = async (act, cells) => {
      for (const c of cells) { await act.page.locator('.rack .tile').first().click(); await act.page.locator('.wb .cell').nth(c).click(); }
      await act.page.click('.w-actions .btn.primary');
    };
    // ход 1: через центр — принят
    let act = await activePhone(A, B), other = act === A ? B : A;
    await place(act, [112, 113]);
    await waitFor(other.page, () => !!document.querySelector('#sheet.on .btn.good'), null, 3000, 'соперник видит предложение');
    await other.page.click('#sheet .btn.good');
    await settle(A, B, FP.words);
    check(await ev(A, () => !!document.querySelectorAll('.wb .cell')[112].querySelector('.tile')), 'слово не легло на поле');
    // ход 2: вниз от центра — принят
    act = await activePhone(A, B); other = act === A ? B : A;
    await place(act, [127, 142]);
    await waitFor(other.page, () => !!document.querySelector('#sheet.on .btn.good'), null, 3000, 'предложение 2');
    await other.page.click('#sheet .btn.good');
    await settle(A, B, FP.words);
    // ход 3: отклонён — фишки возвращаются, ход переходит
    act = await activePhone(A, B); other = act === A ? B : A;
    const bagBefore = await ev(A, () => document.querySelector('.w-info b').textContent);
    await place(act, [157]);
    await waitFor(other.page, () => !!document.querySelector('#sheet.on .btn.danger'), null, 3000, 'предложение 3');
    await other.page.click('#sheet .btn.danger');
    await settle(A, B, FP.words);
    check(!(await ev(A, () => !!document.querySelectorAll('.wb .cell')[157].querySelector('.tile'))), 'отклонённая фишка осталась на поле');
    check(bagBefore === await ev(A, () => document.querySelector('.w-info b').textContent), 'мешок изменился после отклонения');
    check((await activePhone(A, B)) === other, 'после «Не слово» ход не перешёл');
    // обмен + три паса = 4 пропуска подряд → конец
    act = await activePhone(A, B); await act.page.click('.w-actions + .row .btn:nth-child(2)'); await settle(A, B, FP.words);
    for (let k = 0; k < 3; k++) { act = await activePhone(A, B); if (!act) break; await act.page.click('.w-actions + .row .btn:nth-child(1)'); await sleep(80); }
    await expectResult(A, B, 'эрудит');
    const fa = await ev(A, () => document.querySelector('.result-sub').innerHTML), fb = await ev(B, () => document.querySelector('.result-sub').innerHTML);
    check(fa === fb, `итоговые очки разные: ${fa} / ${fb}`);
  });

  console.log('\nСбои и особые случаи');
  await test('Оба одновременно выбрали разные игры → у обоих одна игра (выбор хоста)', async () => {
    await closeSheets(A, B);
    await Promise.all([
      ev(A, () => App.startBT(Games.byId.c4, {})),
      ev(B, () => App.startBT(Games.byId.ttt, { size: '3' }))
    ]);
    await sleep(LAT_MAX + 600);
    const ia = await ev(A, () => App.session.def.id + ':' + App.session.seed);
    const ib = await ev(B, () => App.session.def.id + ':' + App.session.seed);
    check(ia === ib, `разные партии: A ${ia}, B ${ib}`);
  });
  await test('Соперник вышел в меню → второй телефон тоже возвращается', async () => {
    await ev(B, () => App.back());
    await waitFor(A.page, () => App.screen === 'home', null, 3000, 'A вернулся на главную');
    check(await ev(A, () => BT.state.connected), 'выход из игры не должен рвать соединение');
  });
  await test('Обрыв связи посреди партии → «Связь потеряна» на обоих', async () => {
    await startFromUI(A, B, 'Отелло');
    radio.drop();
    for (const p of [A, B]) await waitFor(p.page, () => /Связь потеряна/.test(document.querySelector('#sheet').textContent) && document.querySelector('#sheet').classList.contains('on'), null, 3000, `${p.id}: диалог обрыва`);
    for (const p of [A, B]) await p.page.click('#sheet .btn.primary');
    for (const p of [A, B]) await waitFor(p.page, () => App.screen === 'home' && /Подключить/.test(document.querySelector('#linkTitle').textContent), null, 3000, `${p.id}: главная, не подключён`);
  });
  await test('Повторное подключение после обрыва и новая партия', async () => {
    await connectViaUI(A, B);
    await startFromUI(B, A, 'Крестики-нолики');
    const act = await activePhone(A, B);
    await act.page.locator('#gBody .cell').nth(4).click();
    await settle(A, B, FP.ttt);
  });
  await test('Ход вне очереди игнорируется и не уходит сопернику', async () => {
    const act = await activePhone(A, B), idle = act === A ? B : A;
    const before = await ev(idle, FP.ttt);
    const free = before.split('').map((c, i) => c === '.' ? i : -1).filter(i => i >= 0);
    await idle.page.locator('#gBody .cell').nth(free[0]).click();
    await sleep(LAT_MAX + 200);
    check(before === await ev(idle, FP.ttt) && before === await ev(act, FP.ttt), 'чужой ход прошёл');
  });

  /* ---------- итог ---------- */
  const errs = [...A.errors.map(e => 'A: ' + e), ...B.errors.map(e => 'B: ' + e)];
  await test('Нет ошибок JavaScript на обоих телефонах', async () => { check(!errs.length, errs.join('\n')); });
  await browser.close(); srv.close();
  const failed = results.filter(r => !r.ok);
  console.log(`\nИтого: ${results.length - failed.length} из ${results.length} пройдено · передано ${radio.stats.lines} сообщений (${(radio.stats.bytes / 1024).toFixed(1)} КБ) · seed=${seed}`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error('Сбой теста:', current, e); process.exit(1); });
