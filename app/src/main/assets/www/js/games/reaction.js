Games.register({
  id: 'reaction',
  title: 'Дуэль реакции',
  desc: 'Кто быстрее нажмёт, когда экран станет зелёным',
  badge: 'новое',
  modes: ['local'],
  noPlayers: true,
  resultDelay: 400,
  art: `<svg viewBox="0 0 120 90"><rect class="f0" x="10" y="6" width="100" height="36" rx="8"/><rect class="f1" x="10" y="48" width="100" height="36" rx="8"/>
    <path d="M64 12l-12 16h9l-4 12 13-18h-9z" fill="#fff"/><path d="M64 54l-12 16h9l-4 12 13-18h-9z" fill="#fff" opacity=".85"/></svg>`,
  rules: '<p>Положите телефон между собой. Каждый держит палец над своей половиной.</p><p>Когда экран станет <b>зелёным</b> — жмите! Кто первым — получает очко. Нажали раньше времени — очко сопернику.</p><p>Играем до <b>5 очков</b>.</p>',
  start(ctx) {
    const TARGET = 5;
    const score = [0, 0];
    let state = 'idle', timer = null, goAt = 0, readyP = [false, false];
    const top = h('div', { class: 'react-half top p1' }), bot = h('div', { class: 'react-half p0' });
    const sc = h('b', {});
    const overlay = h('div', { class: 'react' }, top,
      h('div', { class: 'react-mid' }, h('button', { class: 'icon-btn back', onclick: () => App.back() }), sc, h('button', { class: 'icon-btn', text: '?', onclick: () => App.showRules() })),
      bot);
    document.body.append(overlay);
    const halves = [bot, top];
    halves.forEach((hv, p) => hv.addEventListener('pointerdown', e => { e.preventDefault(); press(p); }));
    const setText = (p, big, small) => { halves[p].innerHTML = esc(big) + (small ? '<small>' + esc(small) + '</small>' : ''); };
    const upd = () => { sc.innerHTML = `<span class="c0">${score[0]}</span> : <span class="c1">${score[1]}</span>`; };
    function ready() {
      state = 'ready'; overlay.classList.remove('go');
      readyP = [false, false];
      [0, 1].forEach(p => setText(p, 'Нажмите, когда готовы', ctx.names[p]));
    }
    function arm() {
      state = 'wait';
      [0, 1].forEach(p => setText(p, 'Ждите…', 'не нажимайте раньше'));
      timer = setTimeout(() => {
        state = 'go'; goAt = performance.now(); overlay.classList.add('go');
        [0, 1].forEach(p => setText(p, 'ЖМИ!')); ctx.vib(30); ctx.sfx('tap');
      }, 1500 + Math.random() * 3500);
    }
    function press(p) {
      if (state === 'ready') {
        if (readyP[p]) return;
        readyP[p] = true; setText(p, 'Готов ✓', 'ждём соперника'); ctx.sfx('tap');
        if (readyP[0] && readyP[1]) arm();
      } else if (state === 'wait') {
        clearTimeout(timer);
        score[1 - p]++; ctx.sfx('bad'); ctx.vib(200);
        setText(p, 'Рано!', 'очко сопернику'); setText(1 - p, '+1', 'соперник поторопился');
        next();
      } else if (state === 'go') {
        const ms = Math.round(performance.now() - goAt);
        score[p]++; ctx.sfx('good'); ctx.vib(60);
        overlay.classList.remove('go');
        halves[p].classList.add('flash'); setTimeout(() => halves[p].classList.remove('flash'), 180);
        setText(p, '+1 · ' + ms + ' мс', 'быстрее!'); setText(1 - p, 'Мимо', 'соперник был быстрее');
        next();
      }
    }
    function next() {
      state = 'pause'; upd();
      if (score[0] >= TARGET || score[1] >= TARGET) {
        const w = score[0] > score[1] ? 0 : 1;
        setTimeout(() => { if (!ctx.alive()) return; overlay.style.display = 'none'; ctx.finish(w, `Счёт: <b class="c0">${score[0]}</b> : <b class="c1">${score[1]}</b>`); }, 1300);
        return;
      }
      setTimeout(() => { if (ctx.alive()) ready(); }, 1500);
    }
    upd(); ready();
    return { destroy() { clearTimeout(timer); overlay.parentNode && overlay.parentNode.removeChild(overlay); } };
  }
});
