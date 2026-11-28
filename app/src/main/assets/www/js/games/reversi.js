Games.register({
  id: 'reversi',
  title: 'Реверси',
  desc: 'Зажмите фишки соперника с двух сторон и переверните',
  modes: ['local', 'bt'],
  art: `<svg viewBox="0 0 120 90"><circle class="ft" cx="30" cy="24" r="15"/><circle cx="66" cy="24" r="14" fill="none" class="st" stroke-width="3.5"/>
    <circle cx="30" cy="64" r="14" fill="none" class="st" stroke-width="3.5"/><circle class="ft" cx="66" cy="64" r="15"/><circle class="ft" cx="102" cy="64" r="15"/>
    <path class="s0" d="M88 22q12-12 22 2" fill="none" stroke-width="4"/><path class="s0" d="M104 14l7 10-11 2" fill="none" stroke-width="4"/></svg>`,
  rules: '<p>Ставьте фишку так, чтобы между ней и другой вашей фишкой оказался <b>ряд фишек соперника</b> — по прямой или диагонали. Все они перевернутся в ваш цвет.</p><p>Если ходов нет — ход переходит сопернику. Когда никто не может ходить, побеждает тот, у кого больше фишек.</p>',
  start(ctx) {
    const N = 8, b = new Array(64).fill(-1);
    b[27] = 1; b[28] = 0; b[35] = 0; b[36] = 1;
    let turn = ctx.first, over = false;
    const DIRS = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
    const board = h('div', { class: 'board reversi' });
    const cells = b.map((_, i) => { const c = h('button', { class: 'cell', onclick: () => tap(i) }); board.append(c); return c; });
    const count = h('div', { class: 'muted center' });
    ctx.root.append(board, count);

    function flips(i, p) {
      if (b[i] !== -1) return [];
      const r = Math.floor(i / N), c = i % N, out = [];
      for (const [dr, dc] of DIRS) {
        const line = [];
        let rr = r + dr, cc = c + dc;
        while (rr >= 0 && rr < N && cc >= 0 && cc < N && b[rr * N + cc] === 1 - p) { line.push(rr * N + cc); rr += dr; cc += dc; }
        if (line.length && rr >= 0 && rr < N && cc >= 0 && cc < N && b[rr * N + cc] === p) out.push(...line);
      }
      return out;
    }
    const moves = p => b.map((_, i) => i).filter(i => flips(i, p).length);

    function render(placed, flipped = []) {
      const legal = !over && ctx.mine(turn) ? new Set(moves(turn)) : new Set();
      b.forEach((v, i) => {
        const c = cells[i];
        if (v === -1) { c.innerHTML = legal.has(i) ? '<span class="hint-dot"></span>' : ''; return; }
        let d = c.firstChild;
        if (!d || !d.classList.contains('disc')) { c.innerHTML = ''; d = h('span', { class: 'disc' }); c.append(d); }
        d.className = 'disc d' + v + (i === placed ? ' pop' : flipped.includes(i) ? ' flip' : '');
      });
      const n0 = b.filter(v => v === 0).length, n1 = b.filter(v => v === 1).length;
      count.innerHTML = `<span class="c0">●</span> ${n0} &nbsp;—&nbsp; <span class="c1">●</span> ${n1}`;
      ctx.turn(over ? null : turn);
      if (!over) ctx.status(ctx.turnText(turn));
      return [n0, n1];
    }

    function apply(i, fromPeer) {
      if (over) return;
      const f = flips(i, turn);
      if (!f.length) return;
      b[i] = turn; f.forEach(j => b[j] = turn);
      ctx.sfx(fromPeer ? 'peer' : 'place'); ctx.vib(15);
      setTimeout(() => ctx.sfx('flip'), 120);
      let next = 1 - turn;
      if (!moves(next).length) {
        if (moves(turn).length) { next = turn; ctx.toast(ctx.names[1 - turn] + ': нет ходов, пропуск'); }
        else over = true;
      }
      turn = next;
      const [n0, n1] = render(i, f);
      if (over) ctx.finish(n0 === n1 ? null : (n0 > n1 ? 0 : 1), `Фишки: <b class="c0">${n0}</b> : <b class="c1">${n1}</b>`);
    }
    function tap(i) {
      if (over || !ctx.mine(turn) || !flips(i, turn).length) return;
      ctx.send({ i });
      apply(i);
    }
    ctx.onMessage = m => apply(m.i, true);
    render();
  }
});
