Games.register({
  id: 'checkers',
  title: 'Шашки',
  desc: 'Русские шашки: бить обязательно, дамка ходит далеко',
  badge: 'новое',
  modes: ['local', 'bt'],
  art: `<svg viewBox="0 0 120 90"><g class="fm" opacity=".35"><rect x="20" y="5" width="20" height="20"/><rect x="60" y="5" width="20" height="20"/><rect x="40" y="25" width="20" height="20"/><rect x="80" y="25" width="20" height="20"/><rect x="20" y="45" width="20" height="20"/><rect x="60" y="45" width="20" height="20"/><rect x="40" y="65" width="20" height="20"/><rect x="80" y="65" width="20" height="20"/></g>
    <circle class="f1" cx="50" cy="35" r="8"/><circle class="f1" cx="90" cy="35" r="8"/><circle class="f0" cx="30" cy="55" r="8"/><circle class="f0" cx="70" cy="55" r="8"/><circle class="f0" cx="50" cy="75" r="8"/>
    <path class="s0" d="M30 55 Q40 30 58 22" fill="none" stroke-width="3" stroke-dasharray="4 5"/></svg>`,
  rules: '<p>Шашки ходят вперёд по диагонали на одну клетку, а <b>бьют и вперёд, и назад</b>. Бить <b>обязательно</b>; если после взятия можно бить дальше — нужно продолжать.</p><p>Дошедшая до последнего ряда шашка становится <b>дамкой ♛</b> и ходит по диагонали на любое расстояние.</p><p>Побеждает тот, кто съест все шашки соперника или лишит его ходов.</p>',
  start(ctx) {
    const N = 8;
    const b = new Array(64).fill(null);
    for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if ((r + c) % 2 === 1) {
      if (r < 3) b[r * N + c] = { p: 1, k: false };
      if (r > 4) b[r * N + c] = { p: 0, k: false };
    }
    let turn = ctx.first, over = false, chain = null, sel = -1, lastMv = [];
    const flip = ctx.mode === 'bt' && ctx.me === 1;
    const DIAG = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
    const rc = i => [Math.floor(i / N), i % N];
    const inb = (r, c) => r >= 0 && r < N && c >= 0 && c < N;
    const promoRow = p => p === 0 ? 0 : 7;

    function capSteps(from, piece, captured) {
      const [r, c] = rc(from), out = [];
      for (const [dr, dc] of DIAG) {
        if (!piece.k) {
          const mr = r + dr, mc = c + dc, lr = r + 2 * dr, lc = c + 2 * dc;
          if (!inb(lr, lc)) continue;
          const m = b[mr * N + mc];
          if (m && m.p !== piece.p && !captured.has(mr * N + mc) && !b[lr * N + lc]) out.push({ from, to: lr * N + lc, cap: mr * N + mc });
        } else {
          let rr = r + dr, cc = c + dc;
          while (inb(rr, cc) && !b[rr * N + cc]) { rr += dr; cc += dc; }
          if (!inb(rr, cc)) continue;
          const m = b[rr * N + cc];
          if (m.p === piece.p || captured.has(rr * N + cc)) continue;
          const cap = rr * N + cc;
          const lands = [];
          rr += dr; cc += dc;
          while (inb(rr, cc) && !b[rr * N + cc]) { lands.push(rr * N + cc); rr += dr; cc += dc; }
          // если с какой-то клетки можно бить дальше — разрешены только такие
          const cont = lands.filter(t => canContinue(from, t, piece, captured, cap));
          (cont.length ? cont : lands).forEach(t => out.push({ from, to: t, cap }));
        }
      }
      return out;
    }
    function canContinue(from, to, piece, captured, cap) {
      const saved = b[from]; b[from] = null; b[to] = piece;
      const cs = new Set(captured); cs.add(cap);
      const res = capSteps(to, piece, cs).length > 0;
      b[to] = null; b[from] = saved;
      return res;
    }
    function simpleSteps(from, piece) {
      const [r, c] = rc(from), out = [];
      for (const [dr, dc] of DIAG) {
        if (!piece.k) {
          if (dr !== (piece.p === 0 ? -1 : 1)) continue;
          if (inb(r + dr, c + dc) && !b[(r + dr) * N + c + dc]) out.push({ from, to: (r + dr) * N + c + dc });
        } else {
          let rr = r + dr, cc = c + dc;
          while (inb(rr, cc) && !b[rr * N + cc]) { out.push({ from, to: rr * N + cc }); rr += dr; cc += dc; }
        }
      }
      return out;
    }
    function legal(p) {
      if (chain) return capSteps(chain.pos, b[chain.pos], chain.captured);
      let caps = [];
      b.forEach((x, i) => { if (x && x.p === p) caps = caps.concat(capSteps(i, x, new Set())); });
      if (caps.length) return caps;
      let s = [];
      b.forEach((x, i) => { if (x && x.p === p) s = s.concat(simpleSteps(i, x)); });
      return s;
    }

    const board = h('div', { class: 'board checkers' });
    const cells = [];
    for (let d = 0; d < 64; d++) {
      const a = flip ? 63 - d : d;
      const [r, c] = rc(a);
      const el = h('button', { class: 'cell ' + ((r + c) % 2 ? 'dark' : 'light'), onclick: () => tap(a) });
      cells[a] = el; board.append(el);
    }
    const info = h('div', { class: 'muted center', style: { fontSize: '14px' } });
    ctx.root.append(board, info);

    function render() {
      const steps = !over && ctx.mine(turn) ? legal(turn) : [];
      const movable = new Set(steps.map(s => s.from));
      const anyCap = steps.length && steps[0].cap != null;
      const targets = new Set(steps.filter(s => s.from === sel).map(s => s.to));
      b.forEach((x, i) => {
        const el = cells[i];
        el.classList.toggle('sel', i === sel);
        el.classList.toggle('can', targets.has(i));
        el.classList.toggle('must', !!anyCap && movable.has(i) && sel !== i);
        el.classList.toggle('lastmv', lastMv.includes(i) && i !== sel);
        el.innerHTML = x ? `<span class="disc d${x.p}${x.k ? ' king' : ''}${chain && chain.captured.has(i) ? ' ghost' : ''}"></span>` : '';
      });
      const n0 = b.filter(x => x && x.p === 0).length, n1 = b.filter(x => x && x.p === 1).length;
      info.innerHTML = `<span class="c0">●</span> ${n0} &nbsp;—&nbsp; <span class="c1">●</span> ${n1}` + (anyCap && ctx.mine(turn) ? ' · <b style="color:var(--warn)">бить обязательно</b>' : '');
      ctx.turn(over ? null : turn);
      if (!over) ctx.status(chain ? ctx.turnText(turn, 'Бьёт дальше') : ctx.turnText(turn));
    }

    function step(from, to, fromPeer) {
      const s = legal(turn).find(x => x.from === from && x.to === to);
      if (!s || over) return false;
      const piece = b[from];
      b[from] = null; b[to] = piece;
      if (!lastMv.length || !chain) lastMv = [from];
      lastMv.push(to);
      if (!piece.k && rc(to)[0] === promoRow(piece.p)) { piece.k = true; ctx.sfx('good'); }
      if (s.cap != null) {
        const captured = chain ? chain.captured : new Set();
        captured.add(s.cap);
        ctx.sfx('bad'); ctx.vib(40);
        chain = { pos: to, captured };
        if (capSteps(to, piece, captured).length) { sel = ctx.mine(turn) ? to : -1; render(); return true; }
        captured.forEach(i => b[i] = null);
      } else ctx.sfx(fromPeer ? 'peer' : 'place');
      chain = null; sel = -1;
      turn = 1 - turn;
      if (!legal(turn).length) { over = true; render(); ctx.finish(1 - turn, 'У соперника не осталось ходов'); return true; }
      render();
      if (ctx.mine(turn) && !ctx.local) ctx.vib(20);
      return true;
    }

    function tap(i) {
      if (over || !ctx.mine(turn)) return;
      const steps = legal(turn);
      if (sel >= 0 && steps.some(s => s.from === sel && s.to === i)) {
        const from = sel;
        ctx.send({ f: from, t: i });
        step(from, i);
        return;
      }
      if (chain) return; // в серии взятий ходит только одна шашка
      if (steps.some(s => s.from === i)) { sel = i; ctx.sfx('tap'); render(); }
      else if (b[i] && b[i].p === turn) { ctx.toast(steps.length && steps[0].cap != null ? 'Нужно бить!' : 'Этой шашкой ходить нельзя'); ctx.vib(30); }
    }

    ctx.onMessage = m => step(m.f, m.t, true);
    render();
  }
});
