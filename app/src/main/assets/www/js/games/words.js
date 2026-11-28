(function () {
  const N = 15, C = 7, RACK = 7;
  // буква: [количество, очки]
  const LETTERS = {
    'А': [8, 1], 'Б': [2, 3], 'В': [4, 1], 'Г': [2, 3], 'Д': [4, 2], 'Е': [9, 1], 'Ж': [1, 5], 'З': [2, 5],
    'И': [6, 1], 'Й': [1, 4], 'К': [4, 2], 'Л': [4, 2], 'М': [4, 2], 'Н': [5, 1], 'О': [10, 1], 'П': [4, 2],
    'Р': [5, 2], 'С': [5, 2], 'Т': [5, 2], 'У': [3, 3], 'Ф': [1, 10], 'Х': [1, 5], 'Ц': [1, 5], 'Ч': [1, 5],
    'Ш': [1, 8], 'Щ': [1, 10], 'Ъ': [1, 10], 'Ы': [2, 4], 'Ь': [2, 3], 'Э': [1, 8], 'Ю': [1, 8], 'Я': [3, 3]
  };
  const val = l => LETTERS[l][1];

  // премиальные клетки: задаём одну восьмую часть и отражаем
  const PREM = new Array(N * N).fill('');
  const put = (t, list) => list.forEach(([r, c]) => {
    for (const [a, b] of [[r, c], [c, r]]) for (const rr of [a, N - 1 - a]) for (const cc of [b, N - 1 - b]) PREM[rr * N + cc] = t;
  });
  put('DL', [[0, 4], [2, 5], [3, 7], [6, 6]]);
  put('TL', [[1, 6], [5, 5]]);
  put('DW', [[1, 1], [2, 2], [3, 3], [4, 4], [7, 7]]);
  put('TW', [[0, 0], [0, 7]]);
  const LABEL = { TW: '3×С', DW: '2×С', TL: '3×Б', DL: '2×Б' };
  const CENTER = C * N + C;

  Games.register({
    id: 'words',
    title: 'Словодел',
    desc: 'Составляйте слова из фишек на поле 15×15',
    modes: ['local', 'bt'],
    art: `<svg viewBox="0 0 132 90"><g stroke-width="3.5" fill="none">
      <rect class="s0" x="6" y="26" width="26" height="28" rx="4"/><rect class="s0" x="37" y="26" width="26" height="28" rx="4"/>
      <rect class="s0" x="68" y="26" width="26" height="28" rx="4"/><rect class="s1" x="99" y="26" width="26" height="28" rx="4"/>
      <path class="s0" d="M8 70h116"/></g>
      <g font-size="16" text-anchor="middle"><text x="19" y="46" class="f0">С</text><text x="50" y="46" class="f0">Л</text><text x="81" y="46" class="f0">О</text><text x="112" y="46" class="f1">В</text></g></svg>`,
    rules: `<p>У каждого <b>7 фишек</b> с буквами. В свой ход выкладывайте слово в одну линию — по горизонтали или вертикали. Первое слово должно проходить через <b>★ центр</b>, остальные — примыкать к уже стоящим буквам.</p>
      <p>Нажмите фишку внизу, затем клетку на поле. Нажмите выложенную фишку, чтобы вернуть её.</p>
      <p>Цветные клетки: <b>2×Б / 3×Б</b> — удваивают/утраивают букву, <b>2×С / 3×С</b> — всё слово. За все 7 фишек за ход — <b>+15</b>.</p>
      <p>Словаря нет: <b>соперник подтверждает</b>, что слово настоящее. Если он нажмёт «Не слово», фишки вернутся, а ход перейдёт.</p>
      <p>«Обмен» — сменить все фишки (пропуск хода). Игра заканчивается, когда фишки в мешке кончились и кто-то выложил все свои, или после 4 пропусков подряд.</p>`,
    start(ctx) {
      const rng = ctx.rng;
      const bag = [];
      for (const l in LETTERS) for (let i = 0; i < LETTERS[l][0]; i++) bag.push(l);
      shuffle(bag, rng);
      const board = new Array(N * N).fill(null);
      const racks = [[], []];
      const scores = [0, 0];
      let turn = ctx.first, passes = 0, firstMove = true, over = false, moveNo = 1;
      let pending = new Map(); // клетка → индекс в стойке
      let selected = -1;
      let proposal = null; // {tiles, by}
      let recent = new Set();
      let lastLog = '';

      const draw = p => { while (racks[p].length < RACK && bag.length) racks[p].push(bag.pop()); };
      draw(0); draw(1);

      const viewer = () => ctx.local ? turn : ctx.me;
      const myTurn = () => !over && ctx.mine(turn) && !proposal;

      // ---------- DOM ----------
      const root = ctx.root;
      const info = h('div', { class: 'w-info' });
      const scroll = h('div', { class: 'wb-scroll' });
      const grid = h('div', { class: 'wb' });
      scroll.append(grid);
      const cells = [];
      for (let i = 0; i < N * N; i++) {
        const c = h('button', { class: 'cell ' + PREM[i] + (i === CENTER ? ' star' : ''), onclick: () => tapCell(i) });
        if (PREM[i] && i !== CENTER) c.textContent = LABEL[PREM[i]];
        grid.append(c); cells.push(c);
      }
      const log = h('div', { class: 'w-log' });
      const rackEl = h('div', { class: 'rack' });
      const bReset = h('button', { class: 'btn', text: '↺ Сброс', onclick: () => { resetPending(); ctx.sfx('tap'); } });
      const bShuf = h('button', { class: 'btn', text: '⇄', onclick: shuffleRack });
      const bGo = h('button', { class: 'btn primary', text: '✓ Готово', onclick: submit });
      const bPass = h('button', { class: 'btn small', text: 'Пас', onclick: () => doSimple('pass') });
      const bExch = h('button', { class: 'btn small', text: 'Обмен фишек', onclick: () => doSimple('exch') });
      const bZoom = h('button', { class: 'btn small', text: '🔍 Крупнее', onclick: toggleZoom });
      root.append(info, scroll, log, rackEl,
        h('div', { class: 'w-actions' }, bReset, bShuf, bGo),
        h('div', { class: 'row', style: { width: '100%', maxWidth: '560px' } }, bPass, bExch, bZoom));

      function toggleZoom() {
        scroll.classList.toggle('zoom');
        bZoom.textContent = scroll.classList.contains('zoom') ? '🔍 Мельче' : '🔍 Крупнее';
        if (scroll.classList.contains('zoom')) scroll.scrollLeft = (640 - scroll.clientWidth) / 2;
      }

      function tileHTML(l, cls = '') { return `<span class="tile ${cls}">${l}<sub>${val(l)}</sub></span>`; }

      function render() {
        const v = viewer();
        // доска
        for (let i = 0; i < N * N; i++) {
          const c = cells[i];
          c.querySelector('.tile') && c.querySelector('.tile').remove();
          let l = null, cls = '';
          if (board[i]) { l = board[i]; cls = recent.has(i) ? 'recent' : ''; }
          else if (pending.has(i)) { l = racks[v][pending.get(i)]; cls = 'pend'; }
          else if (proposal) { const t = proposal.tiles.find(t => t[0] === i); if (t) { l = t[1]; cls = 'pend'; } }
          if (l) c.insertAdjacentHTML('beforeend', tileHTML(l, cls));
        }
        // стойка
        rackEl.innerHTML = '';
        const used = new Set(pending.values());
        for (let k = 0; k < RACK; k++) {
          const slot = h('div', { class: 'slot' });
          const l = racks[v][k];
          if (l && !used.has(k)) {
            const t = h('button', { class: 'tile' + (k === selected ? ' sel' : ''), html: `${l}<sub>${val(l)}</sub>`, onclick: () => tapRack(k) });
            slot.append(t);
          }
          rackEl.append(slot);
        }
        info.innerHTML = `<span>В мешке: <b>${bag.length}</b></span><span><span class="c0">${scores[0]}</span> : <span class="c1">${scores[1]}</span> очков</span><span>Ход ${moveNo}</span>`;
        log.innerHTML = lastLog;
        const can = myTurn();
        bGo.disabled = !can || !pending.size;
        bReset.disabled = !can || !pending.size;
        bPass.disabled = !can;
        bExch.disabled = !can || bag.length < RACK;
        // статус и счёт в шапке
        ctx.turn(over ? null : turn);
        if (over) return;
        if (proposal) {
          ctx.status(ctx.mine(proposal.by) && !ctx.local ? 'Ждём подтверждения…' : ctx.who(proposal.by) + ' предлагает слово');
        } else ctx.status(ctx.turnText(turn));
      }

      function tapRack(k) {
        if (over) return;
        selected = selected === k ? -1 : k;
        ctx.sfx('tap'); render();
      }
      function tapCell(i) {
        if (!myTurn() || board[i]) return;
        if (pending.has(i)) { pending.delete(i); ctx.sfx('tap'); render(); return; }
        if (selected < 0) {
          // авто: первая свободная фишка
          const used = new Set(pending.values());
          const k = racks[turn].findIndex((l, idx) => !used.has(idx));
          if (k < 0) return;
          selected = k;
        }
        pending.set(i, selected); selected = -1;
        ctx.sfx('place'); ctx.vib(10); render();
      }
      function resetPending() { pending.clear(); selected = -1; render(); }
      function shuffleRack() {
        const v = viewer();
        if (pending.size) resetPending();
        shuffle(racks[v], Math.random); selected = -1; ctx.sfx('flip'); render();
      }

      // ---------- проверка хода ----------
      function evaluate(tiles) {
        // tiles: [[i, l]]
        const tmp = board.slice();
        tiles.forEach(([i, l]) => tmp[i] = l);
        const isNew = new Set(tiles.map(t => t[0]));
        const rows = new Set(tiles.map(t => Math.floor(t[0] / N))), cols = new Set(tiles.map(t => t[0] % N));
        if (rows.size > 1 && cols.size > 1) return { err: 'Буквы должны стоять в одну линию' };
        const wordAt = (start, dr, dc) => {
          let r = Math.floor(start / N), c = start % N;
          while (r - dr >= 0 && c - dc >= 0 && r - dr < N && c - dc < N && tmp[(r - dr) * N + (c - dc)]) { r -= dr; c -= dc; }
          const idx = [];
          while (r < N && c < N && tmp[r * N + c]) { idx.push(r * N + c); r += dr; c += dc; }
          return idx;
        };
        let dir;
        if (tiles.length > 1) dir = rows.size === 1 ? [0, 1] : [1, 0];
        else {
          const i = tiles[0][0];
          dir = wordAt(i, 0, 1).length > 1 ? [0, 1] : [1, 0];
        }
        const main = wordAt(tiles[0][0], dir[0], dir[1]);
        if (!tiles.every(([i]) => main.includes(i))) return { err: 'Между буквами не должно быть пустых клеток' };
        const words = [];
        if (main.length > 1) words.push(main);
        tiles.forEach(([i]) => {
          const cross = wordAt(i, dir[1], dir[0]);
          if (cross.length > 1) words.push(cross);
        });
        if (!words.length) return { err: 'Слово должно быть хотя бы из двух букв' };
        if (firstMove) {
          if (!isNew.has(CENTER)) return { err: 'Первое слово должно проходить через ★ в центре' };
        } else {
          const touches = words.some(w => w.some(i => !isNew.has(i)));
          if (!touches) return { err: 'Слово должно примыкать к уже выложенным буквам' };
        }
        let total = 0;
        const res = words.map(w => {
          let s = 0, mul = 1;
          w.forEach(i => {
            let lv = val(tmp[i]);
            if (isNew.has(i)) {
              const p = PREM[i];
              if (p === 'DL') lv *= 2; if (p === 'TL') lv *= 3;
              if (p === 'DW') mul *= 2; if (p === 'TW') mul *= 3;
            }
            s += lv;
          });
          s *= mul; total += s;
          return { w: w.map(i => tmp[i]).join(''), s };
        });
        let bonus = tiles.length === RACK ? 15 : 0;
        total += bonus;
        return { words: res, total, bonus };
      }

      function submit() {
        if (!myTurn() || !pending.size) return;
        const tiles = [...pending.entries()].map(([i, k]) => [i, racks[turn][k]]);
        const ev = evaluate(tiles);
        if (ev.err) { ctx.toast(ev.err); ctx.sfx('bad'); ctx.vib(60); return; }
        proposal = { tiles, by: turn, ev };
        pending.clear(); selected = -1;
        ctx.send({ a: 'prop', tiles });
        ctx.sfx('place');
        render();
        if (ctx.local) askVerdict();
      }

      function describe(ev) {
        return ev.words.map(w => `<b>${w.w}</b> — ${w.s}`).join('<br>') + (ev.bonus ? `<br>Бонус за все фишки: +${ev.bonus}` : '') + `<br>Итого: <b>${ev.total}</b>`;
      }

      async function askVerdict() {
        const by = proposal.by, judge = 1 - by;
        const ok = await ctx.dialog(
          (ctx.local ? esc(ctx.names[judge]) + ', проверьте' : esc(ctx.names[by]) + ' составил(а)'),
          describe(proposal.ev) + '<br><br>Это настоящие слова?',
          [{ text: 'Не слово', cls: 'danger', value: 'no' }, { text: 'Принять', cls: 'good', value: 'yes' }]);
        if (!ctx.alive() || !proposal) return;
        const v = ok === 'yes';
        ctx.send({ a: 'ver', ok: v });
        verdict(v);
      }

      function verdict(ok) {
        const p = proposal; if (!p) return;
        proposal = null;
        recent = new Set();
        if (ok) {
          p.tiles.forEach(([i, l]) => {
            board[i] = l; recent.add(i);
            const k = racks[p.by].indexOf(l); if (k >= 0) racks[p.by].splice(k, 1);
          });
          scores[p.by] += p.ev.total;
          draw(p.by);
          firstMove = false; passes = 0;
          lastLog = `${esc(ctx.names[p.by])}: ${p.ev.words.map(w => w.w).join(', ')} +${p.ev.total}`;
          ctx.sfx('good'); ctx.vib(30);
          if (!bag.length && !racks[p.by].length) {
            const other = 1 - p.by;
            const rest = racks[other].reduce((s, l) => s + val(l), 0);
            scores[p.by] += rest; scores[other] -= rest;
            return end('Фишки закончились');
          }
        } else {
          lastLog = `${esc(ctx.names[p.by])}: слово не принято`;
          ctx.sfx('bad'); ctx.vib(80);
        }
        nextTurn();
      }

      function doSimple(a) {
        if (!myTurn()) return;
        if (a === 'exch' && bag.length < RACK) return;
        resetPending();
        ctx.send({ a });
        simple(a);
      }
      function simple(a) {
        const p = turn;
        if (a === 'exch') {
          const back = racks[p].slice().sort(); // сортируем — порядок одинаковый на обоих телефонах
          racks[p] = [];
          bag.push(...back);
          shuffle(bag, rng);
          draw(p);
          lastLog = esc(ctx.names[p]) + ' поменял(а) фишки';
        } else lastLog = esc(ctx.names[p]) + ' пропустил(а) ход';
        passes++;
        ctx.sfx('flip');
        if (passes >= 4) {
          for (const q of [0, 1]) scores[q] -= racks[q].reduce((s, l) => s + val(l), 0);
          return end('Четыре пропуска подряд');
        }
        nextTurn();
      }

      function nextTurn() {
        turn = 1 - turn; moveNo++;
        selected = -1; pending.clear();
        render();
        if (ctx.local && !over) ctx.cover('Ход: ' + esc(ctx.names[turn]), 'Передайте телефон — фишки соперника будут скрыты.', 'Показать мои фишки').then(render);
        else if (ctx.mine(turn)) ctx.vib(25);
      }

      function end(why) {
        over = true; render();
        const w = scores[0] === scores[1] ? null : (scores[0] > scores[1] ? 0 : 1);
        ctx.status(why);
        ctx.finish(w, `${why}<br>Очки: <b class="c0">${scores[0]}</b> : <b class="c1">${scores[1]}</b>`);
      }

      ctx.onMessage = m => {
        if (m.a === 'prop') {
          const ev = evaluate(m.tiles);
          if (ev.err) return; // не должно случаться
          proposal = { tiles: m.tiles, by: turn, ev };
          ctx.sfx('peer'); ctx.vib(40);
          render();
          askVerdict();
        } else if (m.a === 'ver') {
          verdict(m.ok);
        } else if (m.a === 'pass' || m.a === 'exch') {
          simple(m.a);
        }
      };

      render();
      if (ctx.local) ctx.cover('Первым ходит ' + esc(ctx.names[turn]), 'Фишки игроков видны только во время их хода.', 'Показать мои фишки').then(render);
      return { destroy() { } };
    }
  });
})();
