Games.register({
  id: 'ttt',
  title: 'Крестики-нолики',
  desc: '3×3 или поле 10×10, четыре в ряд',
  wide: true,
  modes: ['local', 'bt'],
  options: [{ key: 'size', label: 'Поле', choices: [{ v: '3', l: '3×3' }, { v: '10', l: '10×10 · 4 в ряд' }] }],
  art: `<svg viewBox="0 0 120 90"><g class="sm" stroke-width="3" fill="none">
    <path d="M45 8v74M75 8v74M15 33h90M15 58h90"/></g>
    <g stroke-width="5" fill="none"><path class="s0" d="M22 13l12 12M34 13L22 25"/><circle class="s1" cx="90" cy="20" r="7"/>
    <circle class="s1" cx="60" cy="45" r="7"/><path class="s0" d="M22 63l12 12M34 63L22 75"/><path class="s0" d="M84 63l12 12M96 63L84 75"/></g></svg>`,
  rules: '<p>Игроки по очереди ставят <b>крестик</b> и <b>нолик</b>. На поле 3×3 побеждает тот, кто первым выстроит <b>три в ряд</b> по горизонтали, вертикали или диагонали.</p><p>На поле 10×10 нужно собрать <b>четыре в ряд</b>.</p>',
  start(ctx) {
    const N = +ctx.opts.size || 3, K = N === 3 ? 3 : 4;
    const b = new Array(N * N).fill(-1);
    let turn = ctx.first, over = false, last = -1, moves = 0;
    const mark = p => p === 0
      ? '<svg viewBox="0 0 100 100"><path class="mk0" d="M22 22L78 78M78 22L22 78"/></svg>'
      : '<svg viewBox="0 0 100 100"><circle class="mk1" cx="50" cy="50" r="30"/></svg>';
    // игрок 0 — крестики, игрок 1 — нолики
    const board = h('div', { class: 'board ttt' + (N > 3 ? ' big' : ''), style: { gridTemplateColumns: `repeat(${N}, 1fr)`, maxWidth: N > 3 ? '560px' : '400px' } });
    const cells = b.map((_, i) => {
      const c = h('button', { class: 'cell' + (i % N === N - 1 ? ' r-end' : '') + (i >= N * (N - 1) ? ' b-end' : ''), onclick: () => tap(i) });
      board.append(c); return c;
    });
    ctx.root.append(board);
    ctx.root.append(h('p', { class: 'muted center', style: { fontSize: '13px', margin: 0 }, html: `<span class="c0">✕</span> ${esc(ctx.names[0])} · <span class="c1">○</span> ${esc(ctx.names[1])}` }));

    function upd() {
      ctx.turn(over ? null : turn);
      if (!over) ctx.status(ctx.turnText(turn));
    }
    function lineFrom(i) {
      const r = Math.floor(i / N), c = i % N, p = b[i];
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const line = [i];
        for (const s of [1, -1]) {
          let rr = r + dr * s, cc = c + dc * s;
          while (rr >= 0 && rr < N && cc >= 0 && cc < N && b[rr * N + cc] === p) { line.push(rr * N + cc); rr += dr * s; cc += dc * s; }
        }
        if (line.length >= K) return line;
      }
      return null;
    }
    function apply(i, fromPeer) {
      if (over || b[i] !== -1) return;
      b[i] = turn; moves++;
      if (last >= 0) cells[last].classList.remove('last');
      last = i;
      cells[i].innerHTML = mark(turn);
      cells[i].classList.add('last');
      ctx.sfx(fromPeer ? 'peer' : 'place'); ctx.vib(15);
      const line = lineFrom(i);
      if (line) {
        over = true; line.forEach(j => cells[j].classList.add('win'));
        ctx.finish(turn);
      } else if (moves === N * N) {
        over = true; ctx.finish(null);
      } else turn = 1 - turn;
      upd();
    }
    function tap(i) {
      if (over || !ctx.mine(turn) || b[i] !== -1) return;
      ctx.send({ i });
      apply(i);
    }
    ctx.onMessage = m => apply(m.i, true);
    upd();
  }
});
