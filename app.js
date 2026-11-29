(function () {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const app = $('#app');
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // ---------- Хранилище (всё лежит в браузере на устройстве) ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* хранилище недоступно */ } }
  };
  let favs = store.get('akk_favs', []);          // id избранных песен
  let recent = store.get('akk_recent', []);      // недавно открытые
  let tr = store.get('akk_transpose', {});       // сдвиг тональности по каждой песне
  let settings = Object.assign({ font: 18, speed: 3 }, store.get('akk_settings', {}));
  let userSongs = store.get('akk_user_songs', []); // песни, добавленные пользователем

  const LEVELS = { easy: 'Лёгкая', medium: 'Средняя', hard: 'Сложная' };
  const allSongs = () => [...window.SONGS, ...userSongs.map(s => ({ ...s, own: true }))];
  const byId = id => allSongs().find(s => s.id === id);
  const isFav = id => favs.includes(id);

  function toggleFav(id) {
    favs = isFav(id) ? favs.filter(x => x !== id) : [id, ...favs];
    store.set('akk_favs', favs);
    return isFav(id);
  }

  function plural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
    return many;
  }
  const songsWord = n => `${n} ${plural(n, 'песня', 'песни', 'песен')}`;

  // ---------- Аккорды и транспонирование ----------
  const NOTES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const FLAT = { Db: 'C#', Eb: 'D#', Gb: 'F#', Ab: 'G#', Bb: 'A#', Cb: 'B', Fb: 'E', H: 'B' };

  function parseChord(c) {
    const m = String(c).trim().match(/^([A-H][#b]?)(.*)$/);
    if (!m) return null;
    let root = FLAT[m[1]] || m[1];
    let suffix = m[2], bass = null;
    const sl = suffix.indexOf('/');
    if (sl >= 0) { bass = suffix.slice(sl + 1); suffix = suffix.slice(0, sl); bass = FLAT[bass] || bass; }
    return { root, suffix, bass };
  }
  const shiftNote = (n, t) => { const i = NOTES.indexOf(n); return i < 0 ? n : NOTES[((i + t) % 12 + 12) % 12]; };
  function transpose(c, t) {
    if (!t) return c;
    const p = parseChord(c);
    if (!p) return c;
    return shiftNote(p.root, t) + p.suffix + (p.bass ? '/' + shiftNote(p.bass, t) : '');
  }
  function chordsOf(text, t) {
    const out = [];
    (text.match(/\[([^\]]+)\]/g) || []).forEach(x => {
      const c = transpose(x.slice(1, -1), t);
      if (!out.includes(c)) out.push(c);
    });
    return out;
  }

  // Аппликатуры: лад на каждой струне от 6-й (низкая E) до 1-й. -1 = не играть.
  const OPEN = {
    C: [-1, 3, 2, 0, 1, 0], C7: [-1, 3, 2, 3, 1, 0],
    D: [-1, -1, 0, 2, 3, 2], Dm: [-1, -1, 0, 2, 3, 1], D7: [-1, -1, 0, 2, 1, 2], Dm7: [-1, -1, 0, 2, 1, 1],
    E: [0, 2, 2, 1, 0, 0], Em: [0, 2, 2, 0, 0, 0], E7: [0, 2, 0, 1, 0, 0], Em7: [0, 2, 0, 0, 0, 0],
    F: [1, 3, 3, 2, 1, 1],
    G: [3, 2, 0, 0, 0, 3], G7: [3, 2, 0, 0, 0, 1],
    A: [-1, 0, 2, 2, 2, 0], Am: [-1, 0, 2, 2, 1, 0], A7: [-1, 0, 2, 0, 2, 0], Am7: [-1, 0, 2, 0, 1, 0],
    B7: [-1, 2, 1, 2, 0, 2], Bm: [-1, 2, 4, 4, 3, 2]
  };
  // Баррэ-формы от «ми» — для всего, чего нет в OPEN
  const E_SHAPES = { '': [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0] };

  function fingering(name) {
    const p = parseChord(name);
    if (!p) return null;
    if (OPEN[p.root + p.suffix]) return { frets: OPEN[p.root + p.suffix], exact: true };
    const s = p.suffix;
    let type, exact = true;
    if (s in E_SHAPES) type = s;
    else {
      exact = false;
      const minor = /^m(?!aj)/.test(s);
      const seven = s.includes('7') && !s.includes('maj');
      type = minor ? (seven ? 'm7' : 'm') : (seven ? '7' : '');
    }
    if (OPEN[p.root + type]) return { frets: OPEN[p.root + type], exact };
    let n = (NOTES.indexOf(p.root) - 4 + 12) % 12;
    if (n === 0) n = 12;
    return { frets: E_SHAPES[type].map(f => f + n), exact };
  }

  function chordSvg(name, mini) {
    const f = fingering(name);
    if (!f) return '<p class="empty">Схема не найдена</p>';
    const pressed = f.frets.filter(x => x > 0);
    const max = Math.max(0, ...pressed), min = pressed.length ? Math.min(...pressed) : 1;
    const start = max > 4 ? min : 1;
    const X = i => 22 + i * 18, Y0 = 34, FH = 24;
    let g = '';
    for (let i = 0; i < 6; i++) g += `<line x1="${X(i)}" y1="${Y0}" x2="${X(i)}" y2="${Y0 + FH * 5}" class="str"/>`;
    for (let j = 0; j <= 5; j++) g += `<line x1="${X(0)}" y1="${Y0 + j * FH}" x2="${X(5)}" y2="${Y0 + j * FH}" class="${j === 0 && start === 1 ? 'nut' : 'fret'}"/>`;
    if (start > 1) g += `<text x="${X(5) + 8}" y="${Y0 + FH * 0.65}" class="fr">${start}</text>`;
    f.frets.forEach((fr, i) => {
      if (fr === -1) g += `<text x="${X(i)}" y="${Y0 - 9}" class="mute">×</text>`;
      else if (fr === 0) g += `<circle cx="${X(i)}" cy="${Y0 - 13}" r="5" class="open"/>`;
      else g += `<circle cx="${X(i)}" cy="${Y0 + (fr - start + 0.5) * FH}" r="7.5" class="dot"/>`;
    });
    return `<svg viewBox="0 0 140 170" class="diagram${mini ? ' mini' : ''}" role="img" aria-label="Схема аккорда ${esc(name)}">${g}</svg>` +
      (f.exact || mini ? '' : '<p class="hint">Упрощённая схема</p>');
  }

  // ---------- Отрисовка текста с аккордами ----------
  function renderLine(line, t) {
    const sec = line.match(/^\s*\{(.+)\}\s*$/);
    if (sec) return `<div class="sec">${esc(sec[1])}</div>`;
    if (!line.trim()) return '<div class="gap"></div>';

    // строка только из аккордов (вступление, проигрыш) — в один ряд
    const rest = line.replace(/\[[^\]]+\]/g, '');
    if (rest !== line && /^[\s|xх×\d()\-–:]*$/i.test(rest)) {
      return '<div class="line chords-only">' + line.split(/(\[[^\]]+\])/).map(p => {
        const m = p.match(/^\[([^\]]+)\]$/);
        if (m) { const c = transpose(m[1], t); return `<span class="ch" data-ch="${esc(c)}">${esc(c)}</span>`; }
        return p.trim() ? `<span class="rep">${esc(p.trim())}</span>` : '';
      }).join('') + '</div>';
    }

    const chunks = [];
    const re = /\[([^\]]+)\]/g;
    let pos = 0, pending = null, m;
    while ((m = re.exec(line))) {
      chunks.push({ chord: pending, text: line.slice(pos, m.index) });
      pending = m[1];
      pos = re.lastIndex;
    }
    chunks.push({ chord: pending, text: line.slice(pos) });
    const parts = chunks.filter(c => c.chord || c.text);
    const hasChords = parts.some(c => c.chord);

    let html = '';
    parts.forEach(c => {
      const words = c.text ? c.text.split(/(?<=\s)/) : [''];
      words.forEach((w, i) => {
        const ch = i === 0 && c.chord ? transpose(c.chord, t) : '';
        html += '<span class="seg">' +
          (hasChords ? `<span class="ch"${ch ? ` data-ch="${esc(ch)}"` : ''}>${ch ? esc(ch) : '&nbsp;'}</span>` : '') +
          `<span class="ly">${w ? esc(w) : '&nbsp;'}</span></span>`;
      });
    });
    return `<div class="line">${html}</div>`;
  }
  const renderText = (text, t) => text.split('\n').map(l => renderLine(l, t)).join('');
  const plain = text => text.replace(/\[[^\]]*\]/g, '').replace(/\{[^}]*\}/g, '');
  const norm = s => s.toLowerCase().replace(/ё/g, 'е');

  // ---------- Общие куски интерфейса ----------
  const DOTS = { easy: 1, medium: 2, hard: 3 };
  const inlay = (level, withWord) => `<span class="inlay" title="Сложность: ${(LEVELS[level] || '').toLowerCase()}">${'<i></i>'.repeat(DOTS[level] || 1)}</span>` +
    (withWord ? `<span class="lvl-word">${LEVELS[level] || ''}</span>` : '');
  const ICON_SEARCH = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><line x1="15.5" y1="15.5" x2="21" y2="21"/></svg>';
  const MARK = '<svg class="mark" viewBox="80 90 352 360" aria-hidden="true"><g stroke="currentColor" stroke-linecap="round" fill="none"><line x1="136" y1="150" x2="136" y2="400" stroke-width="46"/><line x1="280" y1="150" x2="280" y2="400" stroke-width="46"/><line x1="136" y1="262" x2="226" y2="262" stroke-width="42"/><line x1="280" y1="262" x2="370" y2="262" stroke-width="42"/><line x1="112" y1="150" x2="400" y2="150" stroke-width="54"/></g></svg>';

  function list(songs) {
    if (!songs.length) return '<p class="empty">Пока пусто</p>';
    return '<ul class="list">' + songs.map(s => `
      <li>
        <a class="item" href="#/song/${encodeURIComponent(s.id)}">
          <div class="item-main">
            <div class="t">${esc(s.title)}</div>
            <div class="a">${esc(s.artist || '')}</div>
            <div class="mini">${chordsOf(s.text, tr[s.id] || 0).slice(0, 6).map(c => `<span>${esc(c)}</span>`).join('')}</div>
          </div>
          ${inlay(s.level)}
        </a>
        <button class="heart ${isFav(s.id) ? 'on' : ''}" data-fav="${esc(s.id)}" aria-label="В избранное">♥</button>
      </li>`).join('') + '</ul>';
  }

  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 1600);
  }

  function showChord(name) {
    $('#modalBox').innerHTML = `<div class="m-title">${esc(name)}</div>${chordSvg(name)}<button class="btn" data-close>Закрыть</button>`;
    $('#modal').hidden = false;
  }
  $('#modal').addEventListener('click', e => {
    if (e.target.id === 'modal' || e.target.closest('[data-close]')) $('#modal').hidden = true;
  });

  // ---------- Экраны ----------
  // ---------- Установка на телефон ----------
  let installPrompt = null;
  const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault(); installPrompt = e;
    if (route().name === 'home') viewHome();
  });
  window.addEventListener('appinstalled', () => { installPrompt = null; toast('FirstFret установлен'); });
  function installHtml() {
    if (isStandalone() || location.protocol === 'file:') return '';
    if (installPrompt) return `<button class="install" data-install>Установить FirstFret на телефон</button>`;
    if (isIOS) return `<div class="install hint-ios">Чтобы установить, нажми «Поделиться» внизу Safari и выбери «На экран „Домой“»</div>`;
    return '';
  }
  app.addEventListener('click', async e => {
    if (!e.target.closest('[data-install]') || !installPrompt) return;
    installPrompt.prompt();
    await installPrompt.userChoice.catch(() => {});
    installPrompt = null;
    viewHome();
  });

  function viewHome() {
    const songs = allSongs();
    const levelCols = ['easy', 'medium', 'hard'].map(id => window.COLLECTIONS.find(c => c.id === id)).filter(Boolean);
    const shelf = window.COLLECTIONS.filter(c => !levelCols.includes(c));
    if (userSongs.length) shelf.unshift({ id: 'mine', title: 'Мои песни', desc: 'То, что ты добавил сам', filter: s => s.own });
    const rec = recent.map(byId).filter(Boolean).slice(0, 4);
    app.innerHTML = `
      <header class="masthead">${MARK}<div><h1 class="wordmark">FirstFret</h1><p class="sub">Песенник для гитары</p></div></header>
      ${installHtml()}
      <a class="fake-search" href="#/search">${ICON_SEARCH}<span>Песня, исполнитель или строчка</span></a>
      <h2>Сложность</h2>
      <nav class="fretboard" aria-label="Песни по сложности">${levelCols.map(c => {
        const n = songs.filter(c.filter).length;
        return `<a class="fret-cell" href="#/c/${c.id}">${inlay(c.id)}<span class="fc-t">${esc(c.title)}</span><span class="fc-n">${songsWord(n)}</span></a>`;
      }).join('')}</nav>
      <h2>Подборки</h2>
      <ul class="shelf">${shelf.map(c => {
        const n = songs.filter(c.filter).length;
        return `<li><a href="#/c/${c.id}"><span class="sh-main"><span class="sh-t">${esc(c.title)}</span><span class="sh-d">${esc(c.desc)}</span></span><span class="sh-n">${n}</span></a></li>`;
      }).join('')}</ul>
      ${rec.length ? `<h2>Недавно открывал</h2>${list(rec)}` : ''}
      <h2>Все песни</h2>${list(songs)}
      <h2>Файл песен</h2>${fileBarHtml()}`;
  }

  function viewCollection(id) {
    const c = window.COLLECTIONS.find(x => x.id === id) ||
      (id === 'mine' ? { title: 'Мои песни', desc: 'То, что ты добавил сам', filter: s => s.own } : null);
    if (!c) { app.innerHTML = '<p class="empty">Подборка не найдена</p>'; return; }
    const songs = allSongs().filter(c.filter);
    app.innerHTML = `
      <div class="bar"><a class="back" href="#/" aria-label="Назад">‹</a><div class="grow"><h1 class="page-title">${esc(c.title)}</h1><p class="sub">${esc(c.desc)}. ${songsWord(songs.length)}</p></div>${DOTS[id] ? inlay(id) : ''}</div>
      ${list(songs)}`;
  }

  let q = '', qLevel = 'all';
  function viewSearch() {
    app.innerHTML = `
      <div class="head"><h1>Поиск</h1></div>
      <input id="q" class="search" type="search" placeholder="Название, исполнитель или строчка" value="${esc(q)}" autocomplete="off">
      <div class="chips" id="lv">${['all', 'easy', 'medium', 'hard'].map(l =>
        `<button class="chip ${qLevel === l ? 'on' : ''}" data-l="${l}">${l === 'all' ? 'Все' : LEVELS[l]}</button>`).join('')}</div>
      <div id="res"></div>`;
    const upd = () => {
      const t = norm(q.trim());
      const r = allSongs().filter(s => (qLevel === 'all' || s.level === qLevel) &&
        (!t || norm(`${s.title} ${s.artist} ${plain(s.text)}`).includes(t)));
      $('#res').innerHTML = r.length ? list(r) : '<p class="empty">Ничего не найдено</p>';
    };
    const input = $('#q');
    input.addEventListener('input', e => { q = e.target.value; upd(); });
    $('#lv').addEventListener('click', e => {
      const b = e.target.closest('[data-l]');
      if (!b) return;
      qLevel = b.dataset.l;
      $('#lv').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b));
      upd();
    });
    upd();
    input.focus();
  }

  function viewFavs() {
    const songs = favs.map(byId).filter(Boolean);
    app.innerHTML = `<div class="head"><h1>Избранное</h1><p class="sub">${songsWord(songs.length)}</p></div>` +
      (songs.length ? list(songs) : '<div class="empty big">Здесь пока пусто.<br>Нажми ♥ у любой песни — и она сохранится здесь.</div>');
  }

  // --- Песня ---
  let scrollRaf = null, acc = 0;
  function stopScroll() {
    if (scrollRaf) cancelAnimationFrame(scrollRaf);
    scrollRaf = null;
    const b = $('#scrollBtn');
    if (b) { b.textContent = '▶ Прокрутка'; b.classList.remove('on'); }
    const m = $('#miniScroll');
    if (m) { m.textContent = '▶'; m.classList.remove('on'); }
  }
  function startScroll() {
    stopScroll();
    let last = performance.now();
    const step = now => {
      const dt = now - last; last = now;
      acc += dt * settings.speed * 0.01;
      const px = Math.floor(acc);
      if (px) { window.scrollBy(0, px); acc -= px; }
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) { stopScroll(); return; }
      scrollRaf = requestAnimationFrame(step);
    };
    scrollRaf = requestAnimationFrame(step);
    const b = $('#scrollBtn');
    b.textContent = '⏸ Стоп'; b.classList.add('on');
    const m = $('#miniScroll');
    if (m) { m.textContent = '❚❚'; m.classList.add('on'); }
  }

  // --- Бой / перебор ---
  let strumChoice = store.get('akk_strum', {}); // выбранный бой по каждой песне
  if (!settings.bpm) settings.bpm = 80;
  const STRUMS = window.STRUMS || [];
  const strumOf = s => STRUMS.find(p => p.id === (strumChoice[s.id] || s.strum)) || STRUMS[0];

  function countLabels(p) {
    const beats = parseInt(p.sig, 10);
    if (p.unit === 4) return p.steps.map((_, i) => String(i % beats + 1));
    if (p.unit === 16) return p.steps.map((_, i) => i % 4 === 0 ? String((i / 4) % beats + 1) : i % 4 === 2 ? 'и' : '·');
    return p.steps.map((_, i) => i % 2 ? 'и' : String((i / 2) % beats + 1));
  }
  function stepCell(tok, label, i) {
    const accent = tok.endsWith('!');
    const t = tok.replace('!', '');
    let sym, cls;
    if (t === 'D') { sym = '↓'; cls = 'down'; }
    else if (t === 'U') { sym = '↑'; cls = 'up'; }
    else if (t === 'X') { sym = '✕'; cls = 'mute'; }
    else if (t === 'B') { sym = 'Б'; cls = 'pick bass'; }
    else if (/^\d$/.test(t)) { sym = t; cls = 'pick'; }
    else { sym = '·'; cls = 'rest'; }
    return `<div class="st ${cls}${accent ? ' acc' : ''}" data-i="${i}"><div class="sym">${sym}</div><div class="cnt">${label}</div></div>`;
  }
  function strumBox(p) {
    const labels = countLabels(p);
    const isPick = p.steps.some(x => /^[B\d]/.test(x));
    return `
      <div class="pattern${p.steps.length > 8 ? ' dense' : ''}" id="pattern">${p.steps.map((t, i) => stepCell(t, labels[i], i)).join('')}</div>
      <p class="hint">${esc(p.desc)} <span class="sig">${p.sig}</span></p>
      <p class="legend">${isPick ? '<span>Б: бас аккорда</span><span>1, 2, 3: номер струны, 1 самая тонкая</span>' : '<span>↓ вниз</span><span>↑ вверх</span><span><span class="x">✕</span> глушение</span><span>крупная стрелка: акцент</span>'}</p>`;
  }

  // Звук: синтез струн (алгоритм Карплуса — Стронга) — играет реальные ноты аккорда
  let strumTimer = null, actx = null, master = null, noiseBuf = null;
  let ringing = [];
  const OPEN_FREQ = [82.41, 110, 146.83, 196, 246.94, 329.63]; // E A D G B e
  const ksCache = {};

  function audio() {
    try {
      if (!actx) {
        actx = new (window.AudioContext || window.webkitAudioContext)();
        const lp = actx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 5200;
        const body = actx.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 220; body.gain.value = 4; body.Q.value = 1;
        const comp = actx.createDynamicsCompressor();
        master = actx.createGain(); master.gain.value = 0.9;
        master.connect(body); body.connect(lp); lp.connect(comp); comp.connect(actx.destination);
        noiseBuf = actx.createBuffer(1, actx.sampleRate * 0.2, actx.sampleRate);
        const d = noiseBuf.getChannelData(0);
        for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 4);
      }
      if (actx.state === 'suspended') actx.resume();
      return actx;
    } catch (e) { return null; }
  }

  function ksBuffer(ac, freq, dur, decay, bright) {
    const key = `${freq.toFixed(2)}|${dur}|${decay}|${bright}`;
    if (ksCache[key]) return ksCache[key];
    const sr = ac.sampleRate, len = Math.floor(sr * dur);
    const buf = ac.createBuffer(1, len, sr), d = buf.getChannelData(0);
    const N = Math.max(2, Math.round(sr / freq));
    let prev = 0;
    for (let i = 0; i < N && i < len; i++) { const r = Math.random() * 2 - 1; prev = prev * (1 - bright) + r * bright; d[i] = prev; }
    for (let i = N; i < len; i++) d[i] = decay * 0.5 * (d[i - N] + (i - N - 1 >= 0 ? d[i - N - 1] : 0));
    for (let i = 0; i < 40 && i < len; i++) d[i] *= i / 40; // без щелчка в начале
    return (ksCache[key] = buf);
  }

  function pluck(ac, string, fret, when, vol, opts = {}) {
    const freq = OPEN_FREQ[string] * Math.pow(2, fret / 12);
    const bass = string <= 2 && !opts.dur; // 6-я, 5-я, 4-я струны — мягкий глубокий бас
    const src = ac.createBufferSource();
    src.buffer = ksBuffer(ac, freq,
      opts.dur || (bass ? 2.8 : 2.2),
      opts.decay || (bass ? 0.9985 : 0.997),
      bass ? 0.18 : (opts.bright || 0.55)); // мягкое «касание» без звона
    const g = ac.createGain(); g.gain.value = bass ? vol * 1.35 : vol;
    let node = src;
    if (bass) {
      // срезаем дребезжащие верхние призвуки, оставляем низ
      const lp = ac.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.value = [520, 700, 950][string]; lp.Q.value = 0.4;
      const warm = ac.createBiquadFilter(); warm.type = 'lowshelf';
      warm.frequency.value = 160; warm.gain.value = 5;
      src.connect(lp); lp.connect(warm); node = warm;
    }
    const pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
    if (pan) { pan.pan.value = (string - 2.5) * 0.08; node.connect(g); g.connect(pan); pan.connect(master); }
    else { node.connect(g); g.connect(master); }
    src.start(when);
    const item = { g, string };
    ringing.push(item);
    src.onended = () => { ringing = ringing.filter(x => x !== item); };
  }

  // приглушить звучащие струны (как ладонь/следующий удар)
  function damp(ac, when, time, onlyString) {
    ringing.forEach(r => {
      if (onlyString !== undefined && r.string !== onlyString) return;
      const gp = r.g.gain;
      try {
        if (gp.cancelAndHoldAtTime) gp.cancelAndHoldAtTime(when); else gp.cancelScheduledValues(when);
        gp.setTargetAtTime(0, when, time / 3);
      } catch (e) { /* ignore */ }
    });
  }

  function scrape(ac, when, vol, freq, len) {
    const src = ac.createBufferSource(); src.buffer = noiseBuf;
    const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 0.8;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, when); g.gain.exponentialRampToValueAtTime(0.001, when + len);
    src.connect(f); f.connect(g); g.connect(master);
    src.start(when); src.stop(when + len + 0.02);
  }

  function playStep(tok, chord) {
    const ac = audio();
    if (!ac) return;
    const accent = tok.endsWith('!'), t = tok.replace('!', '');
    const now = ac.currentTime + 0.01;
    const fing = fingering(chord || 'Am') || fingering('Am');
    const frets = fing.frets;
    const strings = frets.map((f, i) => f >= 0 ? i : -1).filter(i => i >= 0);

    if (t === 'D') {
      damp(ac, now, 0.03);
      const gap = accent ? 0.009 : 0.013;
      strings.forEach((st, k) => pluck(ac, st, frets[st], now + k * gap, (accent ? 0.42 : 0.3) * (st < 2 ? 0.9 : 1), { bright: accent ? 0.7 : 0.55 }));
      scrape(ac, now, accent ? 0.12 : 0.07, 3000, 0.03);
    } else if (t === 'U') {
      damp(ac, now, 0.03);
      const top = strings.filter(st => st >= 2).reverse();
      top.forEach((st, k) => pluck(ac, st, frets[st], now + k * 0.01, accent ? 0.3 : 0.2, { bright: 0.75 }));
      scrape(ac, now, 0.06, 4500, 0.025);
    } else if (t === 'X') {
      damp(ac, now, 0.012);
      strings.forEach((st, k) => pluck(ac, st, frets[st], now + k * 0.004, 0.35, { dur: 0.09, decay: 0.8, bright: 0.9 }));
      scrape(ac, now, 0.45, 1800, 0.06);
      scrape(ac, now, 0.2, 5000, 0.02);
    } else if (t === 'B') {
      const st = strings[0];
      damp(ac, now, 0.05, st);
      pluck(ac, st, frets[st], now, 0.55, { bright: 0.45 });
    } else if (/^[1-6]$/.test(t)) {
      const st = 6 - Number(t);
      damp(ac, now, 0.05, st);
      if (frets[st] >= 0) pluck(ac, st, frets[st], now, 0.38, { bright: 0.6 });
    }
  }

  let strumSel = null; // null — аккорды по песне, иначе выбранный аккорд
  function stopStrum() {
    clearInterval(strumTimer); strumTimer = null;
    if (actx) damp(actx, actx.currentTime, 0.4);
    document.querySelectorAll('.st.now').forEach(x => x.classList.remove('now'));
    document.querySelectorAll('.sc-chip.playing, .cnt-item.playing').forEach(x => x.classList.remove('playing'));
    const b = $('#strumPlay');
    if (b) { b.textContent = '▶ Послушать'; b.classList.remove('on'); }
    const m = $('#miniStrum');
    if (m) m.classList.remove('on');
    const mb = $('#miniBar'); if (mb) mb.classList.remove('playing');
    const mc = $('#miniChord'); if (mc) mc.textContent = '';
    document.querySelectorAll('#miniPattern i.now').forEach(x => x.classList.remove('now'));
  }
  // Сколько раз играть бой на каждом аккорде (½ — полбоя)
  const COUNT_STEPS = [0.5, 1, 2, 3, 4, 6, 8];
  const fmtCount = n => n === 0.5 ? '½' : '×' + n;
  let countsStore = store.get('akk_counts', {});
  const countsOf = s => (s.own ? s.counts : countsStore[s.id]) || {};
  function setCounts(s, counts) {
    if (s.own) {
      userSongs = userSongs.map(x => x.id === s.id ? { ...x, counts } : x);
      persistUserSongs(s.id, false, true);
    } else { countsStore[s.id] = counts; store.set('akk_counts', countsStore); }
  }
  // последовательность для «по песне»: подряд идущие одинаковые аккорды склеиваются
  function strumSeq(s) {
    const counts = countsOf(s), t = tr[s.id] || 0, out = [];
    (s.text.match(/\[([^\]]+)\]/g) || []).forEach(x => {
      const raw = x.slice(1, -1);
      if (out.length && out[out.length - 1].raw === raw) return;
      out.push({ raw, chord: transpose(raw, t), n: counts[raw] || 1 });
    });
    return out;
  }

  function startStrum(p, seq) {
    stopStrum();
    const ms = 60000 / settings.bpm / ((p.unit || 8) / 4);
    const len = p.steps.length;
    let i = 0, idx = -1, left = 0, total = 0, chord = null;
    const tick = () => {
      const cells = document.querySelectorAll('#pattern .st');
      if (!cells.length) { stopStrum(); return; }
      if (left <= 0) {
        if (strumSel || !seq.length) { chord = strumSel || 'Am'; total = left = len; }
        else {
          idx = (idx + 1) % seq.length;
          chord = seq[idx].chord;
          total = left = Math.max(1, Math.round(seq[idx].n * len));
        }
        document.querySelectorAll('.sc-chip').forEach(x => x.classList.toggle('playing', x.dataset.sc === chord));
        document.querySelectorAll('.cnt-item').forEach(x => x.classList.toggle('playing', !strumSel && idx >= 0 && x.dataset.raw === seq[idx].raw));
      }
      const cc = $('#curChord');
      const reps = Math.ceil(total / len), cur = Math.floor((total - left) / len) + 1;
      const label = chord + (!strumSel && reps > 1 ? ` ${cur}/${reps}` : '');
      if (cc) cc.textContent = label;
      const mc = $('#miniChord'); if (mc) mc.textContent = label;
      cells.forEach(c => c.classList.remove('now'));
      cells[i].classList.add('now');
      const mini = document.querySelectorAll('#miniPattern i');
      mini.forEach(c => c.classList.remove('now'));
      if (mini[i]) mini[i].classList.add('now');
      playStep(p.steps[i], chord);
      i = (i + 1) % len;
      left--;
    };
    tick();
    strumTimer = setInterval(tick, ms);
    const b = $('#strumPlay');
    b.textContent = '⏸ Стоп'; b.classList.add('on');
    const m = $('#miniStrum');
    if (m) m.classList.add('on');
    const mb = $('#miniBar'); if (mb) mb.classList.add('playing');
  }

  // маленькая схема боя для закреплённой панели
  function miniPatternHtml(p) {
    return p.steps.map(tok => {
      const t = tok.replace('!', '');
      const sym = t === 'D' ? '↓' : t === 'U' ? '↑' : t === 'X' ? '✕' : t === 'B' ? 'Б' : /^\d$/.test(t) ? t : '·';
      return `<i class="${tok.endsWith('!') ? 'acc' : ''}">${sym}</i>`;
    }).join('');
  }

  function cntRowHtml(s) {
    const counts = countsOf(s), raws = [];
    (s.text.match(/\[([^\]]+)\]/g) || []).forEach(x => { const r = x.slice(1, -1); if (!raws.includes(r)) raws.push(r); });
    if (!raws.length) return '';
    const t = tr[s.id] || 0;
    const item = (raw, label, n) => `<div class="cnt-item" data-raw="${esc(raw)}"><span class="nm">${esc(label)}</span>
      <button data-cnt="${esc(raw)}" data-d="-1">−</button><b>${fmtCount(n)}</b><button data-cnt="${esc(raw)}" data-d="1">+</button></div>`;
    return `<span class="cnt-title">Сколько раз бой на аккорде:</span>
      <div class="cnt-list">${raws.map(r => item(r, transpose(r, t), counts[r] || 1)).join('')}
      <div class="cnt-item all"><span class="nm">Все</span><button data-cnt="*" data-d="-1">−</button><button data-cnt="*" data-d="1">+</button></div></div>`;
  }

  function viewSong(id) {
    const s = byId(id);
    if (!s) { app.innerHTML = '<p class="empty">Песня не найдена</p>'; return; }
    stopStrum();
    if (viewSong.last !== id) { strumSel = null; viewSong.last = id; }
    recent = [id, ...recent.filter(x => x !== id)].slice(0, 10);
    store.set('akk_recent', recent);
    const t = tr[id] || 0;

    app.innerHTML = `
      <div class="bar song-bar">
        <a class="back" href="#/" data-back aria-label="Назад">‹</a>
        <div class="grow"><h1 class="song-title">${esc(s.title)}</h1>
          <p class="meta">${s.artist ? `<span>${esc(s.artist)}</span>` : ''}<span class="meta-lvl">${inlay(s.level, true)}</span>${s.key ? `<span>Тональность <b>${esc(transpose(s.key, t))}</b></span>` : ''}</p></div>
        <button class="heart big ${isFav(id) ? 'on' : ''}" data-fav="${esc(id)}" aria-label="В избранное">♥</button>
      </div>
      <div class="minibar" id="miniBar">
        <div class="mb-in">
          <div class="mb-top"><a class="mb-back" href="#/" data-back aria-label="Назад">‹</a><span class="mb-title">${esc(s.title)}</span><b class="mb-chord" id="miniChord"></b></div>
          <div class="mb-ctl">
            <div class="mb-g"><span>Тон</span><button data-act="tdown" aria-label="Тон ниже">−</button><b>${t > 0 ? '+' + t : t}</b><button data-act="tup" aria-label="Тон выше">+</button></div>
            <div class="mb-g"><button data-act="fdown" aria-label="Шрифт меньше">A−</button><button data-act="fup" aria-label="Шрифт больше">A+</button></div>
            <div class="mb-g"><button data-act="scroll" id="miniScroll" aria-label="Прокрутка">▶</button><button data-act="sdown" aria-label="Медленнее">−</button><b class="sv">${settings.speed}</b><button data-act="sup" aria-label="Быстрее">+</button></div>
            ${STRUMS.length ? `<button class="mb-strum" id="miniStrum" aria-label="Бой">♪</button>` : ''}
          </div>
          ${STRUMS.length ? `<div class="mb-pattern" id="miniPattern">${miniPatternHtml(strumOf(s))}</div>` : ''}
        </div>
      </div>
      <div class="chord-strip" aria-label="Аккорды песни">${chordsOf(s.text, t).map(c => `<button class="chordcard" data-ch="${esc(c)}"><span class="cc-n">${esc(c)}</span>${chordSvg(c, true)}</button>`).join('')}</div>
      <div class="tools" id="tools">
        <div class="tool"><span>Тон</span><button data-act="tdown">−</button><b>${t > 0 ? '+' + t : t}</b><button data-act="tup">+</button>${t ? '<button data-act="treset" title="Вернуть">↺</button>' : ''}</div>
        <div class="tool"><span>Шрифт</span><button data-act="fdown">A−</button><button data-act="fup">A+</button></div>
        <div class="tool"><button data-act="scroll" id="scrollBtn" class="wide">▶ Прокрутка</button><button data-act="sdown">−</button><b id="sv">${settings.speed}</b><button data-act="sup">+</button></div>
      </div>
      ${STRUMS.length ? `<details class="strum" id="strumDet"${settings.strumOpen ? ' open' : ''}>
        <summary>Бой и перебор<span class="sum-val" id="strumName">${esc(strumOf(s).name)}</span></summary>
        <div class="strum-head">
          <select id="strumSel">${STRUMS.map(p => `<option value="${p.id}" ${p.id === strumOf(s).id ? 'selected' : ''}>${esc(p.name)}${p.id === s.strum ? ' ★' : ''}</option>`).join('')}</select>
        </div>
        <div id="strumBox">${strumBox(strumOf(s))}</div>
        <div class="sc-row"><span>Аккорд:</span>
          <button class="chip sc-mode ${strumSel ? '' : 'on'}" data-sc="">По песне</button>
          ${chordsOf(s.text, t).map(c => `<button class="chip sc-chip ${strumSel === c ? 'on' : ''}" data-sc="${esc(c)}">${esc(c)}</button>`).join('')}
          <b class="cur" id="curChord"></b>
        </div>
        <div class="cnt-row" id="cntRow">${cntRowHtml(s)}</div>
        <div class="strum-ctl">
          <button class="btn" id="strumPlay">▶ Послушать</button>
          <div class="tool"><span>Темп</span><button data-bpm="-5">−</button><b id="bpm">${settings.bpm}</b><button data-bpm="5">+</button></div>
        </div>
      </details>` : ''}
      ${s.note ? `<p class="note">${esc(s.note)}</p>` : ''}
      <div class="lyrics" id="lyr" style="font-size:${settings.font}px">${renderText(s.text, t)}</div>
      ${s.own ? `<div class="own"><a class="btn" href="#/edit/${encodeURIComponent(id)}">Редактировать</a><button class="btn danger" data-act="del">Удалить</button></div>` : ''}`;

    const det = $('#strumDet');
    if (det) det.addEventListener('toggle', () => { settings.strumOpen = det.open; store.set('akk_settings', settings); });
    const sel = $('#strumSel');
    if (sel) {
      sel.addEventListener('change', () => {
        strumChoice[id] = sel.value; store.set('akk_strum', strumChoice);
        const wasPlaying = !!strumTimer;
        stopStrum();
        $('#strumBox').innerHTML = strumBox(strumOf(s));
        $('#strumName').textContent = strumOf(s).name;
        $('#miniPattern').innerHTML = miniPatternHtml(strumOf(s));
        if (wasPlaying) startStrum(strumOf(s), seq());
      });
      const cur = () => byId(id) || s;
      const seq = () => strumSeq(cur());
      $('#cntRow').addEventListener('click', e => {
        const b = e.target.closest('[data-cnt]');
        if (!b) return;
        e.stopPropagation();
        const song = cur(), counts = { ...countsOf(song) }, d = Number(b.dataset.d);
        const bump = n => COUNT_STEPS[Math.min(COUNT_STEPS.length - 1, Math.max(0, COUNT_STEPS.indexOf(n) + d))];
        if (b.dataset.cnt === '*') {
          const raws = [...new Set((song.text.match(/\[([^\]]+)\]/g) || []).map(x => x.slice(1, -1)))];
          raws.forEach(r => { counts[r] = bump(counts[r] || 1); });
        } else counts[b.dataset.cnt] = bump(counts[b.dataset.cnt] || 1);
        Object.keys(counts).forEach(k => { if (counts[k] === 1) delete counts[k]; });
        setCounts(song, counts);
        $('#cntRow').innerHTML = cntRowHtml(byId(id) || song);
        if (strumTimer) startStrum(strumOf(s), seq());
      });
      $('#strumPlay').addEventListener('click', () => strumTimer ? stopStrum() : startStrum(strumOf(s), seq()));
      $('#miniStrum').addEventListener('click', () => strumTimer ? stopStrum() : startStrum(strumOf(s), seq()));
      app.querySelectorAll('.sc-row [data-sc]').forEach(b => b.addEventListener('click', e => {
        e.stopPropagation();
        strumSel = b.dataset.sc || null;
        app.querySelectorAll('.sc-row [data-sc]').forEach(x => x.classList.toggle('on', x === b));
        if (!strumTimer) { playStep('D!', strumSel || (seq()[0] || {}).chord); }
      }));
      app.querySelectorAll('[data-bpm]').forEach(b => b.addEventListener('click', () => {
        settings.bpm = Math.min(200, Math.max(40, settings.bpm + Number(b.dataset.bpm)));
        store.set('akk_settings', settings);
        $('#bpm').textContent = settings.bpm;
        if (strumTimer) startStrum(strumOf(s), seq());
      }));
    }

    app.querySelectorAll('[data-back]').forEach(el => el.addEventListener('click', e => {
      if (history.length > 1) { e.preventDefault(); history.back(); }
    }));

    // закреплённая панель: появляется, когда основная панель уехала за верх экрана
    if (viewSong.obs) viewSong.obs.disconnect();
    const bar = $('#miniBar');
    viewSong.obs = new IntersectionObserver(([en]) => {
      bar.classList.toggle('show', !en.isIntersecting && en.boundingClientRect.top < 0);
    });
    viewSong.obs.observe($('#tools'));

    app.querySelectorAll('[data-act]').forEach(b => b.addEventListener('click', () => {
      const a = b.dataset.act;
      if (a === 'tup' || a === 'tdown' || a === 'treset') {
        let v = a === 'treset' ? 0 : t + (a === 'tup' ? 1 : -1);
        if (v > 11) v -= 12;
        if (v < -11) v += 12;
        tr[id] = v; store.set('akk_transpose', tr); strumSel = null;
        const wasScrolling = !!scrollRaf;
        const y = window.scrollY; viewSong(id); window.scrollTo(0, y);
        if (wasScrolling) startScroll();
      } else if (a === 'fup' || a === 'fdown') {
        settings.font = Math.min(34, Math.max(12, settings.font + (a === 'fup' ? 2 : -2)));
        store.set('akk_settings', settings);
        $('#lyr').style.fontSize = settings.font + 'px';
      } else if (a === 'scroll') {
        scrollRaf ? stopScroll() : startScroll();
      } else if (a === 'sup' || a === 'sdown') {
        settings.speed = Math.min(10, Math.max(1, settings.speed + (a === 'sup' ? 1 : -1)));
        store.set('akk_settings', settings);
        app.querySelectorAll('#sv, .sv').forEach(x => { x.textContent = settings.speed; });
      } else if (a === 'del') {
        if (!confirm('Удалить песню «' + s.title + '»?')) return;
        userSongs = userSongs.filter(x => x.id !== id);
        persistUserSongs(id, true);
        favs = favs.filter(x => x !== id); store.set('akk_favs', favs);
        location.hash = '#/';
      }
    }));
  }

  // --- Импорт из формата «аккорды над строчками» ---
  const CHORD_RE = /^[A-H][#b]?(?:m|min|maj|dim|aug|sus|add|M)?\d*(?:(?:sus|add|maj|dim|aug|b|#)\d+)*(?:\/[A-H][#b]?)?$/;
  const REPEAT_RE = /^[}\])|]*\(?[xх×]\d+\)?$|^[|}{()\-–]+$/i;
  const HEADER_RE = /^(?:вступ|купл|припев|пре-?припев|бридж|проигр|кода|конц|оконч|соло|переход|intro|verse|chorus|pre-?chorus|bridge|outro|solo|interlude)/i;
  const isChordTok = t => CHORD_RE.test(t);

  function chordTokens(line) {
    const toks = line.trim().split(/\s+/).filter(Boolean);
    if (!toks.length || !toks.some(isChordTok)) return null;
    return toks.every(t => isChordTok(t) || REPEAT_RE.test(t)) ? toks : null;
  }
  // «Припев:», «Куплет 1:», «Вступление: Em C G D»
  function parseHeader(line) {
    const t = line.trim();
    if (!HEADER_RE.test(t)) return null;
    const c = t.indexOf(':');
    if (c >= 0 && c <= 30) return { label: t.slice(0, c).trim(), rest: t.slice(c + 1) };
    if (t.length <= 25 && !/[,.!?]/.test(t)) return { label: t, rest: '' };
    return null;
  }

  function mergeChords(chLine, lyric) {
    const marks = [];
    let m;
    const re = /\S+/g;
    while ((m = re.exec(chLine))) if (isChordTok(m[0])) marks.push({ c: m[0], pos: m.index });
    // Если при копировании пробелы между аккордами схлопнулись — раскладываем аккорды по словам строки равномерно
    const collapsed = marks.length > 1 && !/\S\s{2,}\S/.test(chLine.trim());
    // аккорд, попавший на пробел, переносим к началу следующего слова
    if (!collapsed) marks.forEach(k => {
      while (k.pos < lyric.length && /\s/.test(lyric[k.pos])) k.pos++;
    });
    if (collapsed) {
      const starts = [];
      const wr = /\S+/g;
      while ((m = wr.exec(lyric))) starts.push(m.index);
      marks.forEach((k, i) => {
        const wi = Math.round(i * starts.length / marks.length);
        k.pos = wi < starts.length ? starts[wi] : lyric.length;
      });
    }
    let out = lyric;
    const maxPos = Math.max(0, ...marks.map(k => k.pos));
    if (maxPos > out.length) out = out.padEnd(maxPos, ' ');
    for (let i = marks.length - 1; i >= 0; i--) {
      const k = marks[i];
      out = out.slice(0, k.pos) + '[' + k.c + ']' + out.slice(k.pos);
    }
    return { text: out.replace(/\s+$/, ''), collapsed };
  }

  function importChordsOverLyrics(raw) {
    const lines = raw.replace(/\r/g, '').replace(/\t/g, '    ').split('\n');
    const out = [];
    let approx = 0;
    for (let i = 0; i < lines.length; i++) {
      let line = lines[i];
      const h = parseHeader(line);
      if (h) {
        out.push('', '{' + h.label + '}');
        line = h.rest;
        if (!line.trim()) continue;
      }
      const toks = chordTokens(line);
      if (!toks) {
        const prev = out[out.length - 1];
        if (!line.trim() && prev && /^\{.*\}$/.test(prev)) continue; // без пустой строки сразу после заголовка
        out.push(line.replace(/\s+$/, ''));
        continue;
      }
      const next = lines[i + 1];
      if (next !== undefined && next.trim() && !chordTokens(next) && !parseHeader(next) && !next.includes('[')) {
        const r = mergeChords(line, next);
        if (r.collapsed) approx++;
        out.push(r.text);
        i++;
      } else {
        // строка только из аккордов (вступление, проигрыш)
        out.push(toks.map(t => isChordTok(t) ? `[${t}]  ` : t.replace(/[{}]/g, '') + ' ').join('').trim());
      }
    }
    return { text: out.join('\n').replace(/\n{3,}/g, '\n\n').trim(), approx };
  }
  const looksLikeChordsOver = raw => !raw.includes('[') && raw.split('\n').some(l => chordTokens(l));

  // ---------- Файл песен (my-songs.txt) ----------
  // Свои песни пишутся в обычный текстовый файл: аккорды над строчками, как в песеннике.
  const LEVEL_WORD = { easy: 'лёгкая', medium: 'средняя', hard: 'сложная' };
  const songKey = x => norm(`${(x.title || '').trim()}|${(x.artist || '').trim()}`);
  const hashId = str => { let h = 5381; for (const c of str) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return 'u_' + h.toString(36); };

  // [Am]текст  →  две строки: аккорды над текстом
  function bracketToOver(text) {
    const out = [];
    const lines = text.split('\n');
    lines.forEach((line, idx) => {
      const sec = line.match(/^\s*\{(.+)\}\s*$/);
      if (sec) { out.push(sec[1].trim() + ':'); return; }
      if (!/\[[^\]]+\]/.test(line)) { out.push(line.replace(/\s+$/, '')); return; }
      let lyric = '', chordLine = '', pos = 0, m;
      const re = /\[([^\]]+)\]/g;
      while ((m = re.exec(line))) {
        lyric += line.slice(pos, m.index);
        const col = Math.max(lyric.length, chordLine.length ? chordLine.length + 2 : 0);
        chordLine = chordLine.padEnd(col, ' ') + m[1];
        pos = re.lastIndex;
      }
      lyric += line.slice(pos);
      if (!lyric.trim() || /^[\s|xх×\d()\-–:]*$/i.test(lyric)) {
        // строка только из аккордов (вступление/проигрыш)
        out.push(line.replace(/\[([^\]]+)\]/g, '$1').replace(/\s+$/, ''));
        const next = lines[idx + 1];
        if (next !== undefined && next.trim()) out.push('');
        return;
      }
      out.push(chordLine, lyric.replace(/\s+$/, ''));
    });
    return out.join('\n');
  }

  function serializeSongs(songs) {
    const strums = window.STRUMS || [];
    return '# Мои песни — файл приложения FirstFret.\n' +
      '# Каждая песня начинается со строки "=== Название". Аккорды пишутся над строчками.\n\n' +
      songs.map(x => [
        '=== ' + x.title,
        'Исполнитель: ' + (x.artist || ''),
        'Сложность: ' + (LEVEL_WORD[x.level] || LEVEL_WORD.easy),
        x.key ? 'Тональность: ' + x.key : null,
        x.strum ? 'Бой: ' + ((strums.find(p => p.id === x.strum) || {}).name || x.strum) : null,
        x.counts && Object.keys(x.counts).length ? 'Повторы боя: ' + Object.entries(x.counts).map(([c, n]) => c + (n === 0.5 ? '×½' : '×' + n)).join(', ') : null,
        '---',
        bracketToOver(x.text)
      ].filter(v => v !== null).join('\n')).join('\n\n\n') + '\n';
  }

  function parseSongsFile(raw) {
    const strums = window.STRUMS || [];
    const blocks = raw.replace(/\r/g, '').replace(/\t/g, '    ').split(/^===[ \t]*/m).slice(1);
    return blocks.map(b => {
      const lines = b.split('\n');
      const title = (lines.shift() || '').trim();
      const meta = { artist: '', level: 'easy', key: '', strum: '' };
      const setMeta = l => {
        const m = l.match(/^\s*(исполнитель|сложность|тональность|повторы боя|бой)\s*:\s*(.*)$/i);
        if (!m) return false;
        const k = m[1].toLowerCase(), v = m[2].trim();
        if (k === 'исполнитель') meta.artist = v;
        else if (k === 'сложность') { const w = norm(v); meta.level = w.startsWith('сл') ? 'hard' : w.startsWith('ср') ? 'medium' : 'easy'; }
        else if (k === 'тональность') meta.key = v;
        else if (k === 'повторы боя') {
          meta.counts = {};
          v.split(',').forEach(part => {
            const mm = part.trim().match(/^(\S+?)\s*[×x*=]\s*(½|[\d.,]+)$/);
            if (mm) { const n = mm[2] === '½' ? 0.5 : parseFloat(mm[2].replace(',', '.')); if (n > 0) meta.counts[mm[1]] = n; }
          });
        }
        else { const st = strums.find(p => norm(p.name) === norm(v) || p.id === v); meta.strum = st ? st.id : ''; }
        return true;
      };
      let body;
      const sep = lines.findIndex(l => l.trim() === '---');
      if (sep >= 0) { lines.slice(0, sep).forEach(setMeta); body = lines.slice(sep + 1); }
      else {
        // упрощённо: вторая строка — исполнитель, дальше текст
        let i = 0;
        while (i < lines.length && !lines[i].trim()) i++;
        while (i < lines.length && setMeta(lines[i])) i++;
        if (!meta.artist && i < lines.length && lines[i].trim() && !chordTokens(lines[i]) && !parseHeader(lines[i])) { meta.artist = lines[i].trim(); i++; }
        body = lines.slice(i);
      }
      const t = body.join('\n').trim();
      const text = /\[[^\]]+\]/.test(t) ? t : importChordsOverLyrics(t).text;
      const song = { title, ...meta, text, tags: [] };
      song.id = hashId(songKey(song));
      return song;
    }).filter(x => x.title && x.text.trim());
  }

  // --- доступ к файлу (Chrome / Edge) ---
  const fsaSupported = typeof window.showSaveFilePicker === 'function';
  let fileHandle = null;
  let fileState = fsaSupported ? 'none' : 'unsupported'; // none | need-permission | ok | unsupported
  let pendingAdd = store.get('akk_pending_add', []);   // изменения, сделанные пока файл не подключён
  let pendingDel = store.get('akk_pending_del', []);
  const idb = {
    open() {
      return new Promise((res, rej) => {
        const r = indexedDB.open('akkordnik', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('kv');
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
      });
    },
    async get(k) {
      try { const d = await this.open(); return await new Promise(res => { const q = d.transaction('kv').objectStore('kv').get(k); q.onsuccess = () => res(q.result); q.onerror = () => res(undefined); }); }
      catch (e) { return undefined; }
    },
    async set(k, v) {
      try { const d = await this.open(); await new Promise(res => { const t = d.transaction('kv', 'readwrite'); t.objectStore('kv').put(v, k); t.oncomplete = res; t.onerror = res; }); }
      catch (e) { /* ignore */ }
    }
  };

  function remapIds(mapping) {
    if (!Object.keys(mapping).length) return;
    const mp = x => mapping[x] || x;
    favs = [...new Set(favs.map(mp))]; store.set('akk_favs', favs);
    recent = [...new Set(recent.map(mp))]; store.set('akk_recent', recent);
    for (const [o, n] of Object.entries(mapping)) {
      if (o in tr) { tr[n] = tr[o]; delete tr[o]; }
      if (o in strumChoice) { strumChoice[n] = strumChoice[o]; delete strumChoice[o]; }
    }
    store.set('akk_transpose', tr); store.set('akk_strum', strumChoice);
  }

  // объединяем: песни из файла + то, что добавлено/изменено в браузере, пока файл был не подключён
  function mergeWithFile(fileSongs) {
    const linked = store.get('akk_file_linked', false);
    const mapping = {};
    userSongs.forEach(x => { const nid = hashId(songKey(x)); if (x.id !== nid) mapping[x.id] = nid; });
    const local = userSongs.map(x => ({ ...x, id: hashId(songKey(x)) }));
    const pAdd = new Set(pendingAdd.map(i => mapping[i] || i));
    const pDel = new Set(pendingDel.map(i => mapping[i] || i));
    const result = fileSongs.filter(x => !pDel.has(x.id));
    const ids = new Set(result.map(x => x.id));
    local.forEach(x => {
      const mustKeep = !linked || pAdd.has(x.id);
      if (!mustKeep) return;
      if (ids.has(x.id)) { if (pAdd.has(x.id)) result[result.findIndex(y => y.id === x.id)] = x; }
      else { result.push(x); ids.add(x.id); }
    });
    remapIds(mapping);
    userSongs = result;
    store.set('akk_user_songs', userSongs);
  }

  async function syncWithFile(h) {
    const text = await (await h.getFile()).text();
    mergeWithFile(text.trim() ? parseSongsFile(text) : []);
    await writeFile(h);
    store.set('akk_file_linked', true);
  }
  async function writeFile(h) {
    const w = await h.createWritable();
    await w.write(serializeSongs(userSongs));
    await w.close();
    pendingAdd = []; pendingDel = [];
    store.set('akk_pending_add', pendingAdd); store.set('akk_pending_del', pendingDel);
  }

  // вызывать после любого изменения своих песен
  function persistUserSongs(changedId, deleted, silent) {
    store.set('akk_user_songs', userSongs);
    if (fileState === 'ok' && fileHandle) {
      writeFile(fileHandle)
        .then(() => { if (!silent) toast('Сохранено в ' + fileHandle.name); })
        .catch(() => { fileState = 'need-permission'; refreshFileBar(); toast('Нет доступа к файлу. Подключи его заново'); });
    }
    if (fileState !== 'ok' && changedId) {
      if (deleted) { pendingDel.push(changedId); pendingAdd = pendingAdd.filter(x => x !== changedId); }
      else pendingAdd.push(changedId);
      store.set('akk_pending_add', pendingAdd); store.set('akk_pending_del', pendingDel);
      if (!silent) toast('Сохранено в браузере');
    }
  }

  async function connectFile(mode) {
    try {
      let h;
      if (mode === 'create') {
        h = await window.showSaveFilePicker({ suggestedName: 'my-songs.txt', types: [{ description: 'Текстовый файл', accept: { 'text/plain': ['.txt'] } }] });
      } else if (mode === 'open') {
        [h] = await window.showOpenFilePicker({ types: [{ description: 'Текстовый файл', accept: { 'text/plain': ['.txt'] } }] });
      } else h = fileHandle;
      if (!h) return;
      if ((await h.requestPermission({ mode: 'readwrite' })) !== 'granted') { toast('Доступ к файлу не дан'); return; }
      fileHandle = h;
      await idb.set('handle', h);
      await syncWithFile(h);
      fileState = 'ok';
      toast('Файл подключён: ' + h.name);
      render();
    } catch (e) {
      if (e && e.name === 'AbortError') return;
      toast('Не получилось подключить файл');
    }
  }

  async function initFile() {
    if (!fsaSupported) return;
    const h = await idb.get('handle');
    if (!h) return;
    fileHandle = h;
    try {
      if ((await h.queryPermission({ mode: 'readwrite' })) === 'granted') {
        await syncWithFile(h);
        fileState = 'ok';
        render();
        return;
      }
    } catch (e) { /* файл мог быть удалён или перемещён */ }
    fileState = 'need-permission';
    refreshFileBar();
  }

  function downloadTxt() {
    const blob = new Blob([serializeSongs(userSongs)], { type: 'text/plain;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'my-songs.txt';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function uploadTxt() {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = '.txt,text/plain';
    inp.onchange = async () => {
      const file = inp.files[0];
      if (!file) return;
      const songs = parseSongsFile(await file.text());
      if (!songs.length) { toast('В файле не нашлось песен (нужны строки "=== Название")'); return; }
      const ids = new Set(userSongs.map(x => x.id));
      songs.forEach(x => { if (ids.has(x.id)) userSongs = userSongs.map(y => y.id === x.id ? x : y); else userSongs.push(x); });
      songs.forEach(x => persistUserSongs(x.id));
      toast(`Загружено ${songsWord(songs.length)}`);
      render();
    };
    inp.click();
  }

  function fileBarHtml() {
    const name = fileHandle ? esc(fileHandle.name) : '';
    let main;
    if (fileState === 'ok') main = `<div>Песни сохраняются в файл <b>${name}</b></div>`;
    else if (fileState === 'need-permission') main = `<div>Файл <b>${name}</b> подключён. После перезапуска браузер просит разрешение ещё раз.</div>
      <button class="btn primary" data-file="reconnect">Разрешить доступ к файлу</button>`;
    else if (fileState === 'none') main = `<div>Сейчас твои песни хранятся только в браузере. Подключи текстовый файл, и каждая песня будет сразу записываться в него.</div>
      <div class="fb-btns"><button class="btn primary" data-file="create">Создать файл песен</button><button class="btn" data-file="open">Открыть существующий</button></div>`;
    else main = `<div>Этот браузер не умеет сам записывать в файлы (это умеют Chrome и Edge). Можно скачать файл вручную.</div>`;
    return `<div class="filebar" id="fileBar">${main}
      <div class="fb-links"><button class="link" data-file="download">Скачать .txt</button><button class="link" data-file="upload">Загрузить из .txt</button></div></div>`;
  }
  function refreshFileBar() { const el = $('#fileBar'); if (el) el.outerHTML = fileBarHtml(); }

  app.addEventListener('click', e => {
    const b = e.target.closest('[data-file]');
    if (!b) return;
    const a = b.dataset.file;
    if (a === 'create' || a === 'open' || a === 'reconnect') connectFile(a);
    else if (a === 'download') downloadTxt();
    else if (a === 'upload') uploadTxt();
  });

  // --- Добавление / редактирование своей песни ---
  function viewEdit(id) {
    const s = id ? userSongs.find(x => x.id === id) : null;
    if (id && !s) { app.innerHTML = '<p class="empty">Можно редактировать только свои песни</p>'; return; }
    const v = s || { title: '', artist: '', level: 'easy', key: '', text: '' };
    app.innerHTML = `
      <div class="head"><h1>${s ? 'Редактировать' : 'Добавить песню'}</h1></div>
      ${fileBarHtml()}
      <form class="form" id="f">
        <label>Название<input name="title" required value="${esc(v.title)}"></label>
        <label>Исполнитель<input name="artist" value="${esc(v.artist)}"></label>
        <div class="row">
          <label>Сложность<select name="level">${Object.entries(LEVELS).map(([k, n]) => `<option value="${k}" ${v.level === k ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
          <label>Тональность<input name="key" placeholder="Am" value="${esc(v.key)}"></label>
        </div>
        <label>Бой по умолчанию<select name="strum"><option value="">— не выбран —</option>${(window.STRUMS || []).map(p => `<option value="${p.id}" ${v.strum === p.id ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select></label>
        <label>Текст с аккордами
          <textarea name="text" rows="12" required placeholder="{Куплет 1}&#10;[Am]Первая строчка [Dm]песни&#10;[E]Вторая [Am]строчка">${esc(v.text)}</textarea></label>
        <p class="hint">Можно просто вставить песню с сайта, где аккорды стоят над строчками: она переведётся автоматически. Вручную аккорд пишется в квадратных скобках перед слогом: <code>[Am]слово</code>, заголовок блока в фигурных: <code>{Припев}</code>.</p>
        <button class="btn" type="button" id="conv">Расставить аккорды из формата «над строчками»</button>
        <button class="btn primary" type="submit">Сохранить</button>
      </form>
      <h2>Предпросмотр</h2>
      <div class="lyrics preview" id="pv"></div>`;
    const f = $('#f');
    const pv = () => { $('#pv').innerHTML = renderText(f.text.value || '', 0); };
    f.text.addEventListener('input', pv); pv();
    const convert = () => {
      if (!looksLikeChordsOver(f.text.value)) { toast('Аккорды над строчками не найдены'); return; }
      const r = importChordsOverLyrics(f.text.value);
      f.text.value = r.text; pv();
      toast(r.approx ? 'Готово. Проверь строки: позиции были примерные' : 'Аккорды расставлены');
    };
    $('#conv').addEventListener('click', convert);
    f.text.addEventListener('paste', () => setTimeout(() => { if (looksLikeChordsOver(f.text.value)) convert(); }, 0));
    f.addEventListener('submit', e => {
      e.preventDefault();
      const data = {
        id: '',
        title: f.title.value.trim(), artist: f.artist.value.trim(),
        level: f.level.value, key: f.key.value.trim(), strum: f.strum ? f.strum.value : '', text: f.text.value.replace(/\r/g, ''), tags: []
      };
      if (!data.title || !data.text.trim()) { toast('Нужны название и текст'); return; }
      data.id = hashId(songKey(data));
      if (s && s.counts) data.counts = s.counts;
      if (userSongs.some(x => x.id === data.id && (!s || x.id !== s.id))) { toast('Песня с таким названием и исполнителем уже есть'); return; }
      if (s && s.id !== data.id) {
        remapIds({ [s.id]: data.id });
        if (fileState !== 'ok') { pendingDel.push(s.id); store.set('akk_pending_del', pendingDel); }
      }
      userSongs = s ? userSongs.map(x => x.id === s.id ? data : x) : [...userSongs, data];
      persistUserSongs(data.id);
      location.hash = '#/song/' + encodeURIComponent(data.id);
    });
  }

  // ---------- Общие обработчики ----------
  app.addEventListener('click', e => {
    const f = e.target.closest('[data-fav]');
    if (f) {
      e.preventDefault();
      const on = toggleFav(f.dataset.fav);
      app.querySelectorAll(`[data-fav="${CSS.escape(f.dataset.fav)}"]`).forEach(x => x.classList.toggle('on', on));
      toast(on ? 'Добавлено в избранное' : 'Убрано из избранного');
      if (route().name === 'favs') viewFavs();
      return;
    }
    const ch = e.target.closest('[data-ch]');
    if (ch) showChord(ch.dataset.ch);
  });

  function route() {
    const [a, b] = location.hash.replace(/^#\/?/, '').split('/');
    const id = b ? decodeURIComponent(b) : '';
    if (a === 'song') return { name: 'song', id, tab: '' };
    if (a === 'c') return { name: 'col', id, tab: 'home' };
    if (a === 'search') return { name: 'search', tab: 'search' };
    if (a === 'favs') return { name: 'favs', tab: 'favs' };
    if (a === 'add') return { name: 'edit', tab: 'add' };
    if (a === 'edit') return { name: 'edit', id, tab: '' };
    return { name: 'home', tab: 'home' };
  }

  function render() {
    stopScroll();
    stopStrum();
    $('#modal').hidden = true;
    const r = route();
    document.querySelectorAll('.bottom a').forEach(a => a.classList.toggle('on', a.dataset.tab === r.tab));
    ({
      home: viewHome,
      col: () => viewCollection(r.id),
      search: viewSearch,
      favs: viewFavs,
      song: () => viewSong(r.id),
      edit: () => viewEdit(r.id)
    })[r.name]();
    window.scrollTo(0, 0);
  }

  window.addEventListener('hashchange', render);
  render();
  initFile();
})();
