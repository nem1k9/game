Games.register({
  id: 'c4',
  title: '4 в ряд',
  desc: 'Бросайте фишки в колонки и соберите четыре подряд',
  badge: 'новое',
  modes: ['local', 'bt'],
  art: `<svg viewBox="0 0 120 90"><rect class="f0" x="14" y="10" width="92" height="74" rx="10" opacity=".9"/>
    <g fill="var(--surface-2)">${[0, 1, 2, 3].map(r => [0, 1, 2, 3, 4].map(c => `<circle cx="${27 + c * 16.5}" cy="${23 + r * 16.5}" r="6"/>`).join('')).join('')}</g>
    <circle class="f1" cx="43.5" cy="72.5" r="6"/><circle class="f1" cx="60" cy="56" r="6"/><circle class="f1" cx="76.5" cy="39.5" r="6"/><circle class="ft" cx="60" cy="72.5" r="6"/><circle class="ft" cx="76.5" cy="72.5" r="6"/><circle class="ft" cx="76.5" cy="56" r="6"/></svg>`,
  rules: '<p>Нажмите на колонку — фишка упадёт на самый низ. Побеждает тот, кто первым выстроит <b>четыре фишки подряд</b> по горизонтали, вертикали или диагонали.</p>',
  start(ctx) {
    const W = 7, H = 6, b = new Array(W * H).fill(-1);
    let turn = ctx.first, over = false, moves = 0;
    const board = h('div', { class: 'board c4' });
    const cells = b.map((_, i) => { const c = h('button', { class: 'cell', onclick: () => tap(i % W) }, h('span', { class: 'hole' })); board.append(c); return c; });
    ctx.root.append(board);
    const upd = () => { ctx.turn(over ? null : turn); if (!over) ctx.status(ctx.turnText(turn)); };
    function line(i) {
      const r = Math.floor(i / W), c = i % W, p = b[i];
      for (const [dr, dc] of [[0, 1], [1, 0], [1, 1], [1, -1]]) {
        const l = [i];
        for (const s of [1, -1]) { let rr = r + dr * s, cc = c + dc * s; while (rr >= 0 && rr < H && cc >= 0 && cc < W && b[rr * W + cc] === p) { l.push(rr * W + cc); rr += dr * s; cc += dc * s; } }
        if (l.length >= 4) return l;
      }
    }
    function apply(c, fromPeer) {
      if (over) return;
      let r = H - 1; while (r >= 0 && b[r * W + c] !== -1) r--;
      if (r < 0) return;
      const i = r * W + c;
      b[i] = turn; moves++;
      const d = h('span', { class: 'disc drop d' + turn, style: { '--fall': r + 1 } });
      cells[i].firstChild.append(d);
      ctx.sfx(fromPeer ? 'peer' : 'place'); setTimeout(() => ctx.vib(18), 300);
      const l = line(i);
      if (l) { over = true; l.forEach(j => cells[j].classList.add('win')); ctx.finish(turn); }
      else if (moves === W * H) { over = true; ctx.finish(null); }
      else turn = 1 - turn;
      upd();
    }
    function tap(c) {
      if (over || !ctx.mine(turn) || b[c] !== -1) return;
      ctx.send({ c }); apply(c);
    }
    ctx.onMessage = m => apply(m.c, true);
    upd();
  }
});
