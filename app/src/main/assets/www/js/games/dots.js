Games.register({
  id: 'dots',
  title: 'Точки и квадраты',
  desc: 'Соединяйте точки и замыкайте квадраты',
  badge: 'новое',
  modes: ['local', 'bt'],
  options: [{ key: 'n', label: 'Поле', choices: [{ v: '4', l: '4×4' }, { v: '5', l: '5×5' }, { v: '6', l: '6×6' }] }],
  art: `<svg viewBox="0 0 120 90"><rect class="f0" x="30" y="15" width="30" height="30" opacity=".22"/><rect class="f1" x="60" y="45" width="30" height="30" opacity=".22"/>
    <g stroke-width="4"><path class="s0" d="M30 15h30v30H30z" fill="none"/><path class="s1" d="M60 45h30v30H60z" fill="none"/><path class="sm" d="M30 45v30" opacity=".6"/></g>
    <g class="ft">${[15, 45, 75].map(y => [30, 60, 90].map(x => `<circle cx="${x}" cy="${y}" r="4.5"/>`).join('')).join('')}</g></svg>`,
  rules: '<p>По очереди проводите <b>одну линию</b> между соседними точками. Кто замкнул квадрат — забирает его и <b>ходит ещё раз</b>.</p><p>Когда все линии проведены, побеждает тот, у кого больше квадратов.</p>',
  start(ctx) {
    const n = +ctx.opts.n || 5;
    const H = Array.from({ length: n + 1 }, () => new Array(n).fill(-1));
    const V = Array.from({ length: n }, () => new Array(n + 1).fill(-1));
    const B = Array.from({ length: n }, () => new Array(n).fill(-1));
    const score = [0, 0];
    let turn = ctx.first, over = false, left = 2 * n * (n + 1), last = null;
    const wrap = h('div', { class: 'dots-wrap' });
    const g = h('div', { class: 'dots' });
    const tpl = [];
    for (let k = 0; k <= 2 * n; k++) tpl.push(k % 2 ? '1fr' : '14px');
    g.style.gridTemplateColumns = tpl.join(' '); g.style.gridTemplateRows = tpl.join(' ');
    const els = {};
    for (let R = 0; R <= 2 * n; R++) for (let Cc = 0; Cc <= 2 * n; Cc++) {
      let el;
      if (R % 2 === 0 && Cc % 2 === 0) el = h('span', { class: 'dot' });
      else if (R % 2 === 0) { const r = R / 2, c = (Cc - 1) / 2; el = h('button', { class: 'ln h', onclick: () => tap('h', r, c) }); els['h' + r + '_' + c] = el; }
      else if (Cc % 2 === 0) { const r = (R - 1) / 2, c = Cc / 2; el = h('button', { class: 'ln v', onclick: () => tap('v', r, c) }); els['v' + r + '_' + c] = el; }
      else { const r = (R - 1) / 2, c = (Cc - 1) / 2; el = h('div', { class: 'bx' }); els['b' + r + '_' + c] = el; }
      g.append(el);
    }
    wrap.append(g);
    const info = h('div', { class: 'muted center' });
    ctx.root.append(wrap, info);
    const full = (r, c) => H[r][c] >= 0 && H[r + 1][c] >= 0 && V[r][c] >= 0 && V[r][c + 1] >= 0;
    function upd() {
      info.innerHTML = `Квадраты: <b class="c0">${score[0]}</b> : <b class="c1">${score[1]}</b>`;
      ctx.turn(over ? null : turn);
      if (!over) ctx.status(ctx.turnText(turn));
    }
    function apply(k, r, c, fromPeer) {
      const A = k === 'h' ? H : V;
      if (over || !A[r] || A[r][c] !== -1) return;
      A[r][c] = turn; left--;
      if (last) last.classList.remove('last');
      last = els[k + r + '_' + c]; last.classList.add('o' + turn, 'last');
      const boxes = k === 'h' ? [[r - 1, c], [r, c]] : [[r, c - 1], [r, c]];
      let got = 0;
      boxes.forEach(([br, bc]) => {
        if (br >= 0 && br < n && bc >= 0 && bc < n && B[br][bc] < 0 && full(br, bc)) {
          B[br][bc] = turn; got++; score[turn]++;
          const e = els['b' + br + '_' + bc]; e.classList.add('o' + turn); e.textContent = ctx.names[turn][0];
        }
      });
      if (got) { ctx.sfx('good'); ctx.vib(30); } else { ctx.sfx(fromPeer ? 'peer' : 'place'); turn = 1 - turn; }
      if (!left) { over = true; ctx.finish(score[0] === score[1] ? null : (score[0] > score[1] ? 0 : 1), `Квадраты: <b class="c0">${score[0]}</b> : <b class="c1">${score[1]}</b>`); }
      upd();
    }
    function tap(k, r, c) {
      if (over || !ctx.mine(turn)) return;
      const A = k === 'h' ? H : V;
      if (A[r][c] !== -1) return;
      ctx.send({ k, r, c }); apply(k, r, c);
    }
    ctx.onMessage = m => apply(m.k, m.r, m.c, true);
    upd();
  }
});
