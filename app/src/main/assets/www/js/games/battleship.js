(function () {
  const N = 10, FLEET = [4, 3, 3, 2, 2, 2, 1, 1, 1, 1];
  const COLS = 'АБВГДЕЖЗИК'.split('');
  const around = i => {
    const r = Math.floor(i / N), c = i % N, out = [];
    for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
      const rr = r + dr, cc = c + dc;
      if ((dr || dc) && rr >= 0 && rr < N && cc >= 0 && cc < N) out.push(rr * N + cc);
    }
    return out;
  };

  function randomFleet() {
    for (let attempt = 0; attempt < 200; attempt++) {
      const grid = new Array(N * N).fill(-1), ships = [];
      let ok = true;
      for (const len of FLEET) {
        let placed = false;
        for (let t = 0; t < 300 && !placed; t++) {
          const horiz = Math.random() < .5;
          const r = Math.floor(Math.random() * (horiz ? N : N - len + 1));
          const c = Math.floor(Math.random() * (horiz ? N - len + 1 : N));
          const cells = [];
          for (let k = 0; k < len; k++) cells.push(horiz ? r * N + c + k : (r + k) * N + c);
          if (cells.every(i => grid[i] === -1 && around(i).every(j => grid[j] === -1 || cells.includes(j)))) {
            cells.forEach(i => grid[i] = ships.length);
            ships.push({ cells, hits: new Set() });
            placed = true;
          }
        }
        if (!placed) { ok = false; break; }
      }
      if (ok) return { grid, ships };
    }
  }

  Games.register({
    id: 'sea',
    title: 'Морской бой',
    desc: 'Каждый прячет свой флот. Найдите корабли соперника первым',
    modes: ['bt'],
    art: `<svg viewBox="0 0 130 90"><g fill="none" stroke-width="2.5" class="sm">
      <rect x="10" y="6" width="110" height="78" rx="3"/><path d="M32 6v78M54 6v78M76 6v78M98 6v78M10 32h110M10 58h110"/></g>
      <rect class="f0" x="35" y="37" width="60" height="16" rx="8"/>
      <path class="s1" d="M80 12l14 14M94 12L80 26" stroke-width="4"/><circle class="fm" cx="109" cy="19" r="3"/><circle class="fm" cx="21" cy="71" r="3"/></svg>`,
    rules: '<p>Флот: один 4-палубный, два 3-палубных, три 2-палубных и четыре 1-палубных корабля. Корабли не касаются друг друга даже углами.</p><p>Нажимайте «Перемешать», пока расстановка не понравится, затем «Готов».</p><p>Стреляйте по клеткам поля соперника. <b>Попали — стреляете ещё раз.</b> Побеждает тот, кто первым потопит все корабли.</p>',
    start(ctx) {
      let fleet = randomFleet();
      let phase = 'place', readyMe = false, readyPeer = false, turn = ctx.first, over = false;
      const shotsOnMe = new Map(); // i → 'miss' | 'hit' | 'sunk'
      const enemy = new Map();     // i → 'miss' | 'hit' | 'sunk'
      let enemySunk = 0, mySunk = 0, lastEnemy = -1, lastMine = -1, busy = false;
      const root = ctx.root;
      const me = ctx.me;

      function grid(kind) {
        const small = kind === 'mini';
        const el = h('div', { class: 'board sea' + (small ? ' small' : '') + (kind === 'target' ? ' target' : '') });
        if (!small) { el.append(h('div', { class: 'lbl' })); COLS.forEach(c => el.append(h('div', { class: 'lbl', text: c }))); }
        for (let r = 0; r < N; r++) {
          if (!small) el.append(h('div', { class: 'lbl', text: r + 1 }));
          for (let c = 0; c < N; c++) {
            const i = r * N + c;
            let cls = 'cell';
            if (kind === 'target') {
              const s = enemy.get(i); if (s) cls += ' ' + s; if (i === lastEnemy) cls += ' last';
              el.append(h('button', { class: cls, onclick: () => shoot(i) }));
            } else {
              if (fleet.grid[i] >= 0) cls += ' ship';
              const s = shotsOnMe.get(i); if (s) cls += ' ' + s; if (i === lastMine) cls += ' last';
              el.append(h('div', { class: cls }));
            }
          }
        }
        return el;
      }

      function render() {
        root.innerHTML = '';
        ctx.turn(phase === 'play' && !over ? turn : null);
        if (phase === 'place') {
          ctx.status(readyMe ? 'Ждём, пока ' + ctx.who(1 - me) + ' расставит флот…' : 'Расставьте свой флот');
          root.append(grid('own'));
          if (!readyMe) root.append(h('div', { class: 'row', style: { width: '100%', maxWidth: '520px' } },
            h('button', { class: 'btn', text: '🎲 Перемешать', onclick: () => { fleet = randomFleet(); ctx.sfx('flip'); render(); } }),
            h('button', { class: 'btn primary', text: 'Готов', onclick: ready })));
          else root.append(h('div', { class: 'waiting', style: { padding: '8px' } }, h('span', { class: 'spinner' })));
          if (readyPeer && !readyMe) root.append(h('p', { class: 'muted center', style: { margin: 0 }, text: 'Соперник уже готов!' }));
          return;
        }
        if (!over) ctx.status(turn === me ? '<span class="c' + me + '">Ваш выстрел</span>' : 'Стреляет ' + ctx.who(turn) + '…');
        root.append(h('div', { class: 'sub-title', text: 'Поле соперника' }), grid('target'));
        root.append(h('div', { class: 'fleet-left', html: `Потоплено: <b>${enemySunk}</b> из 10 · Ваших потеряно: <b>${mySunk}</b>` }));
        root.append(h('div', { class: 'sub-title', text: 'Ваш флот' }), grid('mini'));
      }

      function ready() {
        readyMe = true; ctx.sfx('good');
        ctx.send({ a: 'ready' });
        check();
      }
      function check() {
        if (readyMe && readyPeer) { phase = 'play'; ctx.sfx('connect'); }
        render();
      }

      function shoot(i) {
        if (phase !== 'play' || over || turn !== me || busy || enemy.has(i)) return;
        busy = true;
        ctx.send({ a: 'shot', i });
        ctx.sfx('tap');
      }

      function onShot(i) {
        // соперник стреляет по мне
        let r = 'miss', cells = null;
        const si = fleet.grid[i];
        if (si >= 0) {
          const ship = fleet.ships[si];
          ship.hits.add(i);
          r = ship.hits.size === ship.cells.length ? 'sunk' : 'hit';
          if (r === 'sunk') { cells = ship.cells; mySunk++; cells.forEach(j => shotsOnMe.set(j, 'sunk')); cells.forEach(j => around(j).forEach(k => { if (!shotsOnMe.has(k)) shotsOnMe.set(k, 'miss'); })); }
          else shotsOnMe.set(i, 'hit');
          ctx.sfx('bad'); ctx.vib(r === 'sunk' ? 250 : 120);
        } else { shotsOnMe.set(i, 'miss'); ctx.sfx('peer'); }
        lastMine = i;
        const lost = mySunk === FLEET.length;
        ctx.send({ a: 'res', i, r, cells, lost });
        if (r === 'miss') turn = me;
        if (lost) { over = true; render(); ctx.finish(1 - me, 'Весь ваш флот потоплен'); return; }
        render();
        if (turn === me) ctx.vib(25);
      }

      function onResult(m) {
        busy = false;
        lastEnemy = m.i;
        if (m.r === 'miss') { enemy.set(m.i, 'miss'); turn = 1 - me; ctx.sfx('flip'); }
        else if (m.r === 'hit') { enemy.set(m.i, 'hit'); ctx.sfx('good'); ctx.vib(40); }
        else {
          enemySunk++;
          m.cells.forEach(j => enemy.set(j, 'sunk'));
          m.cells.forEach(j => around(j).forEach(k => { if (!enemy.has(k)) enemy.set(k, 'miss'); }));
          ctx.sfx('win'); ctx.vib(90); ctx.toast('Корабль потоплен!');
        }
        if (m.lost) { over = true; render(); ctx.finish(me, 'Все корабли соперника потоплены'); return; }
        render();
      }

      ctx.onMessage = m => {
        if (m.a === 'ready') { readyPeer = true; ctx.sfx('peer'); check(); }
        else if (m.a === 'shot') onShot(m.i);
        else if (m.a === 'res') onResult(m);
      };
      render();
    }
  });
})();
