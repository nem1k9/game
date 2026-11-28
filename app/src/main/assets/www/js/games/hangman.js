(function () {
  const WORDS = {
    'Животные': 'кенгуру крокодил жираф бегемот черепаха пингвин леопард муравей хомяк дельфин осьминог верблюд барсук ящерица страус колибри енот медведь бабочка кузнечик',
    'Еда': 'макароны пельмени шоколад бутерброд мороженое абрикос ватрушка картошка яичница баклажан клубника виноград пирожок окрошка сметана блинчик',
    'Дом': 'холодильник подоконник табуретка пылесос занавеска подушка будильник сковородка утюг чайник лампочка батарея одеяло',
    'Профессии': 'космонавт пожарный парикмахер садовник библиотекарь водолаз архитектор почтальон фотограф дирижёр',
    'Природа': 'водопад радуга вулкан снежинка ураган пустыня ручеёк облако подснежник одуванчик молния океан',
    'Транспорт': 'вертолёт велосипед трамвай электричка самокат субмарина дирижабль экскаватор',
    'Спорт': 'футбол баскетбол фигурист шахматы гимнастика марафон хоккей бадминтон'
  };
  const words = [];
  for (const cat in WORDS) WORDS[cat].split(' ').forEach(w => w && words.push({ w, cat }));
  const pool = words.filter(x => x.w.length >= 4);
  const ALPHA = 'АБВГДЕЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'.split('');
  const norm = s => s.toUpperCase().replace(/Ё/g, 'Е');
  const MAXERR = 7;

  Games.register({
    id: 'hangman',
    title: 'Виселица',
    desc: 'Один загадывает слово, другой угадывает по буквам',
    modes: ['local', 'bt'],
    art: `<svg viewBox="0 0 120 90"><g fill="none" stroke-width="3.5"><path class="sm" d="M14 84h34M24 84V8h34v10"/>
      <circle class="s1" cx="58" cy="26" r="8"/><path class="s1" d="M58 34v20M58 40l-9 8M58 40l9 8M58 54l-8 12M58 54l8 12"/>
      <path class="s0" d="M80 76h10M96 76h10" stroke-width="3"/></g><text x="81" y="70" class="f0" font-size="15">К</text><text x="97" y="70" class="f0" font-size="15">Т</text></svg>`,
    rules: '<p>Первый игрок <b>загадывает слово</b> (можно взять случайное). Второй угадывает его <b>по буквам</b>.</p><p>За каждую неверную букву дорисовывается часть человечка. Ошибок можно сделать не больше <b>семи</b>. Буквы Е и Ё считаются одной.</p><p>Каждую партию роли меняются.</p>',
    start(ctx) {
      const setter = ctx.first, guesser = 1 - ctx.first;
      let word = '', hint = '', tried = new Set(), errors = 0, over = false;
      const root = ctx.root;

      ctx.turn(setter);
      if (ctx.mine(setter)) showSetter(); else showWaiting();

      function showWaiting() {
        root.innerHTML = '';
        ctx.status(ctx.who(setter) + ' загадывает слово…');
        root.append(h('div', { class: 'waiting' }, h('span', { class: 'spinner' }), h('div', { text: 'Сейчас соперник придумает слово' })));
      }

      function showSetter() {
        root.innerHTML = '';
        ctx.status(ctx.local ? ctx.who(setter) + ', загадайте слово' : '<span class="c' + setter + '">Загадайте слово</span>');
        const inp = h('input', { class: 'field', type: ctx.local ? 'password' : 'text', placeholder: 'Слово', maxlength: 20, autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false' });
        const hi = h('input', { class: 'field sm', type: 'text', placeholder: 'Подсказка (необязательно)', maxlength: 40, autocomplete: 'off' });
        let rnd = null;
        const eye = h('button', { class: 'btn small', text: '👁 Показать', onclick: () => { inp.type = inp.type === 'password' ? 'text' : 'password'; } });
        root.append(
          ctx.local ? h('p', { class: 'muted center', style: { margin: 0 }, html: esc(ctx.names[guesser]) + ', не подглядывайте!' }) : null,
          inp, ctx.local ? eye : null, hi,
          h('div', { class: 'row', style: { width: '100%', maxWidth: '420px' } },
            h('button', { class: 'btn', text: '🎲 Случайное', onclick: () => { rnd = pool[Math.floor(Math.random() * pool.length)]; inp.value = rnd.w.toUpperCase(); hi.value = rnd.cat; ctx.sfx('tap'); } }),
            h('button', { class: 'btn primary', text: 'Загадать', onclick: submit }))
        );
        inp.addEventListener('keydown', e => { if (e.key === 'Enter') submit(); });
        function submit() {
          const w = norm(inp.value.trim());
          if (!/^[А-Я]{2,20}$/.test(w)) { ctx.toast('Нужно одно слово русскими буквами'); ctx.sfx('bad'); return; }
          inp.blur(); hi.blur();
          const m = { a: 'word', w, hint: hi.value.trim().slice(0, 40) };
          ctx.send(m);
          if (ctx.local) {
            root.innerHTML = '';
            ctx.cover('Передайте телефон: ' + esc(ctx.names[guesser]), 'Пора угадывать слово!', 'Угадывать').then(() => onWord(m));
          } else onWord(m);
        }
        setTimeout(() => inp.focus(), 300);
      }

      let artEl, wordEl, kbd, info;
      function onWord(m) {
        word = m.w; hint = m.hint;
        root.innerHTML = '';
        ctx.sfx('peer');
        artEl = h('div', { html: `<svg class="hang-art" viewBox="0 0 200 190">
          <path class="frame" d="M20 180h90M45 180V12h85v18"/><path class="frame" d="M45 50l30-38"/>
          <circle class="man" cx="130" cy="48" r="17"/><path class="man" d="M130 65v52"/><path class="man" d="M130 80l-24 20"/><path class="man" d="M130 80l24 20"/>
          <path class="man" d="M130 117l-20 34"/><path class="man" d="M130 117l20 34"/><path class="man" d="M122 45h.1M138 45h.1M123 56q7-5 14 0"/></svg>` });
        wordEl = h('div', { class: 'hang-word' });
        info = h('div', { class: 'hang-hint' });
        kbd = h('div', { class: 'kbd' });
        ALPHA.forEach(ch => kbd.append(h('button', { class: 'key', text: ch, 'data-ch': ch, onclick: () => tap(ch) })));
        root.append(artEl, wordEl, info, kbd);
        ctx.turn(guesser);
        render();
      }

      function render() {
        const reveal = over;
        wordEl.innerHTML = '';
        word.split('').forEach(ch => {
          const open = tried.has(ch);
          const showToSetter = !ctx.local && ctx.me === setter;
          wordEl.append(h('span', { class: open ? 'open' : (reveal ? 'miss' : ''), style: !open && !reveal && showToSetter ? { color: 'var(--muted)', opacity: .5 } : null, text: open || reveal || showToSetter ? ch : '' }));
        });
        $$('.man', artEl).forEach((el, i) => el.classList.toggle('on', i < errors));
        info.innerHTML = (hint ? 'Подсказка: <b>' + esc(hint) + '</b> · ' : '') + `Ошибок: <b>${errors}</b> из ${MAXERR}`;
        const canTap = !over && ctx.mine(guesser);
        $$('.key', kbd).forEach(k => {
          const ch = k.dataset.ch;
          k.classList.toggle('yes', tried.has(ch) && word.includes(ch));
          k.classList.toggle('no', tried.has(ch) && !word.includes(ch));
          k.disabled = !canTap || tried.has(ch);
        });
        if (!over) ctx.status(ctx.mode === 'bt' && ctx.me === setter ? ctx.who(guesser) + ' угадывает…' : (ctx.local ? ctx.who(guesser) + ', угадывайте' : '<span class="c' + guesser + '">Угадывайте слово</span>'));
      }

      function apply(ch, fromPeer) {
        if (over || tried.has(ch)) return;
        tried.add(ch);
        if (word.includes(ch)) { ctx.sfx('good'); ctx.vib(15); }
        else { errors++; ctx.sfx('bad'); ctx.vib(80); }
        const solved = word.split('').every(c => tried.has(c));
        if (solved || errors >= MAXERR) over = true;
        render();
        if (over) ctx.finish(solved ? guesser : setter, 'Слово: <b>' + esc(word) + '</b>');
      }
      function tap(ch) {
        if (over || !ctx.mine(guesser) || tried.has(ch)) return;
        ctx.send({ a: 'l', ch });
        apply(ch);
      }
      ctx.onMessage = m => {
        if (m.a === 'word') onWord(m);
        if (m.a === 'l') apply(m.ch, true);
      };
    }
  });
})();
