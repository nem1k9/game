(function () {
  const ITEMS = [{ v: 'r', e: '✊', n: 'Камень' }, { v: 's', e: '✌️', n: 'Ножницы' }, { v: 'p', e: '✋', n: 'Бумага' }];
  const beats = { r: 's', s: 'p', p: 'r' };
  const emo = v => ITEMS.find(x => x.v === v).e;
  Games.register({
    id: 'rps',
    title: 'Камень, ножницы, бумага',
    desc: 'Тайный выбор одновременно. До трёх побед',
    badge: 'новое',
    modes: ['local', 'bt'],
    art: `<svg viewBox="0 0 120 90"><text x="10" y="58" font-size="34">✊</text><text x="44" y="58" font-size="34">✌️</text><text x="80" y="58" font-size="34">✋</text></svg>`,
    rules: '<p>Оба игрока тайно выбирают <b>камень, ножницы или бумагу</b>. Камень тупит ножницы, ножницы режут бумагу, бумага накрывает камень.</p><p>Побеждает тот, кто первым выиграет <b>3 раунда</b>.</p>',
    start(ctx) {
      const TARGET = 3;
      const wins = [0, 0];
      let picks = [null, null], round = 1, over = false, revealing = false;
      let localTurn = ctx.first;
      const root = ctx.root;
      const hand0 = h('div', { class: 'rps-hand p0', text: '❔' }), hand1 = h('div', { class: 'rps-hand p1', text: '❔' });
      const roundEl = h('div', { class: 'muted center' });
      const picksEl = h('div', { class: 'rps-picks' });
      ITEMS.forEach(it => picksEl.append(h('button', { class: 'rps-pick', 'data-v': it.v, onclick: () => pick(it.v) }, it.e, h('small', { text: it.n }))));
      root.append(roundEl, h('div', { class: 'rps-stage' }, hand0, h('span', { class: 'rps-vs', text: 'VS' }), hand1), picksEl);

      const chooser = () => ctx.local ? localTurn : ctx.me;
      function render() {
        roundEl.innerHTML = `Раунд ${round} · до ${TARGET} побед · <b class="c0">${wins[0]}</b> : <b class="c1">${wins[1]}</b>`;
        const c = chooser();
        const canPick = !over && !revealing && picks[c] == null;
        $$('.rps-pick', picksEl).forEach(b => { b.disabled = !canPick; b.classList.toggle('chosen', !ctx.local && picks[ctx.me] === b.dataset.v); });
        picksEl.style.opacity = canPick ? 1 : .5;
        if (!revealing) {
          [hand0, hand1].forEach((el, p) => {
            el.classList.remove('win');
            if (ctx.local) el.textContent = picks[p] ? '✔️' : '❔';
            else el.textContent = p === ctx.me && picks[p] ? emo(picks[p]) : (picks[p] ? '✔️' : '❔');
          });
        }
        if (over) return;
        ctx.turn(revealing ? null : (ctx.local ? localTurn : (picks[ctx.me] == null ? ctx.me : 1 - ctx.me)));
        if (revealing) return;
        if (ctx.local) ctx.status(ctx.who(localTurn) + ', выбирайте тайно');
        else ctx.status(picks[ctx.me] == null ? '<span class="c' + ctx.me + '">Ваш выбор</span>' : 'Ждём ' + ctx.who(1 - ctx.me) + '…');
      }
      function pick(v) {
        const c = chooser();
        if (over || revealing || picks[c] != null) return;
        picks[c] = v; ctx.sfx('tap'); ctx.vib(15);
        ctx.send({ a: 'pick', v, r: round });
        if (ctx.local && picks[1 - c] == null) {
          localTurn = 1 - c; render();
          ctx.cover('Передайте телефон: ' + esc(ctx.names[localTurn]), 'Ваш соперник уже выбрал.', 'Выбрать').then(render);
          return;
        }
        check();
      }
      function check() {
        render();
        if (picks[0] == null || picks[1] == null) return;
        revealing = true;
        ctx.turn(null);
        ctx.status('Раз, два, три…');
        hand0.textContent = '✊'; hand1.textContent = '✊';
        hand0.classList.add('shake'); hand1.classList.add('shake');
        setTimeout(() => {
          if (!ctx.alive()) return;
          hand0.classList.remove('shake'); hand1.classList.remove('shake');
          hand0.textContent = emo(picks[0]); hand1.textContent = emo(picks[1]);
          let w = null;
          if (picks[0] !== picks[1]) w = beats[picks[0]] === picks[1] ? 0 : 1;
          if (w != null) { wins[w]++; (w ? hand1 : hand0).classList.add('win'); ctx.sfx(!ctx.local && w !== ctx.me ? 'bad' : 'good'); ctx.vib(40); }
          else ctx.sfx('flip');
          ctx.status(w == null ? 'Ничья в раунде' : (!ctx.local && w === ctx.me ? '<span class="c' + w + '">Вы выигрываете раунд</span>' : ctx.who(w) + ' выигрывает раунд'));
          roundEl.innerHTML = `Раунд ${round} · <b class="c0">${wins[0]}</b> : <b class="c1">${wins[1]}</b>`;
          if (wins[0] >= TARGET || wins[1] >= TARGET) { over = true; ctx.finish(wins[0] > wins[1] ? 0 : 1, `Раунды: <b class="c0">${wins[0]}</b> : <b class="c1">${wins[1]}</b>`); return; }
          setTimeout(() => {
            if (!ctx.alive()) return;
            revealing = false; picks = [null, null]; round++;
            localTurn = 1 - localTurn;
            render();
            if (ctx.local) ctx.cover('Раунд ' + round + ': ' + esc(ctx.names[localTurn]), 'Второй игрок, не подглядывайте!', 'Выбрать').then(render);
          }, 1700);
        }, 1050);
      }
      ctx.onMessage = m => {
        if (m.a === 'pick' && m.r === round) { picks[1 - ctx.me] = m.v; ctx.sfx('peer'); check(); }
      };
      render();
      if (ctx.local) ctx.cover('Первым выбирает ' + esc(ctx.names[localTurn]), 'Второй игрок, отвернитесь!', 'Выбрать').then(render);
    }
  });
})();
