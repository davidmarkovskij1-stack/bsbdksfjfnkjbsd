/* =========================================================
   game1.js — «Дуэт + Голосование» (режим «один экран»)
   Все участники играют на одном устройстве, передавая его друг другу.
   Никакой сети: работает в любом браузере, в любой сети и офлайн.
   Фазы: setup → handoff → drawing → (повтор для каждого) → gallery → voting → results
   ========================================================= */
(function () {
  'use strict';
  const { $, $$, toast, safe, debounce, throttle } = App;

  /* ---------- Данные ---------- */
  const THEMES = [
    'Снеговик на отдыхе', 'Подарок мечты', 'Олень-супергерой', 'Ёлка будущего',
    'Дед Мороз в метро', 'Новогодний монстр', 'Пряничный город', 'Кот и гирлянда',
    'Зимний космонавт', 'Рождество на Марсе'
  ];
  const COLORS = ['#1a1a1a', '#c9302c', '#d4af37', '#2e8b57', '#2f8cff', '#b026ff', '#ff8a2f', '#ff9ec7', '#8b5a2b', '#ffffff'];
  const DRAW_SECONDS = 60;     // время на одну половину
  const STORE_KEY = 'advent_game1_local';

  /* ---------- Состояние ---------- */
  const S = {
    phase: 'setup',
    players: [],        // [{ id, name }]
    theme: '',
    pairs: [],          // [{ top, bottom, topImg, bottomImg }]
    queue: [],          // очередь рисования: [{ pair, half, player }]
    qIndex: 0,
    votes: {},          // { voterId: pairIndex }
    voterIndex: 0,
    galleryIndex: 0
  };

  /* ---------- Сохранение (переживает обновление страницы) ---------- */
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (_) { /* картинки могут не поместиться — не критично */ }
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const d = JSON.parse(raw);
      // Рисование и передача не восстанавливаем «на середине» — возвращаем к безопасному шагу
      Object.assign(S, d);
      if (S.phase === 'drawing') S.phase = 'handoff';
    } catch (_) { /* повреждённые данные — начинаем заново */ }
  }

  /* ---------- Переключение фаз ---------- */
  function showPhase(name) {
    S.phase = name;
    $$('[data-phase]').forEach((el) => {
      const on = el.dataset.phase === name;
      if (on && el.hidden) { el.hidden = false; el.classList.remove('appear'); void el.offsetWidth; el.classList.add('appear'); }
      else if (!on) el.hidden = true;
    });
    const labels = { setup: 'Участники', handoff: 'Передача', drawing: 'Рисуем', gallery: 'Галерея', voting: 'Голосуем', results: 'Итоги' };
    $('#stepChip').textContent = labels[name] || 'Игра 1';
    window.scrollTo({ top: 0, behavior: 'smooth' });
    save();
  }

  /* ---------- 1. Участники ---------- */
  const renderedChips = new Map();
  function renderPlayers() {
    const ul = $('#playerList');
    const ids = S.players.map((p) => p.id);
    S.players.forEach((p) => {
      if (renderedChips.has(p.id)) return;
      const li = document.createElement('li');
      li.className = 'player-chip';
      li.append(App.makeAvatar(p.name));
      const sp = document.createElement('span'); sp.textContent = p.name; li.append(sp);
      const x = document.createElement('button');
      x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Убрать ' + p.name);
      x.style.cssText = 'margin-left:6px;opacity:.6;transition:all .3s var(--ease)';
      x.addEventListener('mouseenter', () => { x.style.opacity = 1; });
      x.addEventListener('mouseleave', () => { x.style.opacity = .6; });
      x.addEventListener('click', () => { S.players = S.players.filter((q) => q.id !== p.id); renderPlayers(); save(); });
      li.append(x);
      ul.append(li); renderedChips.set(p.id, li);
    });
    renderedChips.forEach((li, id) => { if (!ids.includes(id)) { li.remove(); renderedChips.delete(id); } });
    $('#playerCount').textContent = S.players.length;
    $('#startBtn').disabled = S.players.length < 4;
  }

  const addPlayer = safe(function (e) {
    e.preventDefault();
    const input = $('#nameInput');
    const name = input.value.trim().slice(0, 18);
    if (!name) { toast('Введите имя', 'error'); return; }
    if (S.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) { toast('Такое имя уже есть', 'error'); return; }
    if (S.players.length >= 12) { toast('Максимум 12 участников', 'error'); return; }
    S.players.push({ id: App.uid(), name });
    input.value = ''; input.focus();
    renderPlayers(); save();
  }, 'Добавление');

  /* ---------- Пары и очередь ---------- */
  function buildGame() {
    const ids = S.players.map((p) => p.id).sort(() => Math.random() - 0.5);
    S.pairs = [];
    S.queue = [];
    for (let i = 0; i < ids.length; i += 2) {
      // При нечётном числе последний участник рисует вместе с первым
      const a = ids[i], b = ids[i + 1] || ids[0];
      S.pairs.push({ top: a, bottom: b, topImg: '', bottomImg: '' });
    }
    S.pairs.forEach((p, idx) => {
      S.queue.push({ pair: idx, half: 'top', player: p.top });
      S.queue.push({ pair: idx, half: 'bottom', player: p.bottom });
    });
    // Перемешиваем очередь, чтобы партнёры не рисовали подряд
    S.queue.sort(() => Math.random() - 0.5);
    S.qIndex = 0;
    S.votes = {};
    S.voterIndex = 0;
    S.galleryIndex = 0;
    S.theme = THEMES[Math.floor(Math.random() * THEMES.length)];
  }
  const nameOf = (id) => (S.players.find((p) => p.id === id) || { name: '?' }).name;
  const pairLabel = (p) => nameOf(p.top) + ' + ' + nameOf(p.bottom);

  /* ---------- 2. Передача устройства ---------- */
  function showHandoff() {
    const turn = S.queue[S.qIndex];
    if (!turn) { startGallery(); return; }
    const name = nameOf(turn.player);
    $('#handoffName').textContent = name;
    const av = $('#handoffAvatar'); av.replaceChildren(App.makeAvatar(name, true));
    $('#handoffInfo').textContent = 'Тема: «' + S.theme + '». Рисуешь ' + (turn.half === 'top' ? 'ВЕРХНЮЮ' : 'НИЖНЮЮ') + ' половину. (' + (S.qIndex + 1) + ' из ' + S.queue.length + ')';
    showPhase('handoff');
  }

  /* ---------- 3. Рисование ---------- */
  let canvas, ctx, drawing = false, color = COLORS[0], size = 8, erasing = false;
  let lastX = 0, lastY = 0, queue = [], rafScheduled = false;
  let timerRaf = 0, deadline = 0, cssSize = 320;

  function prepareCanvas() {
    canvas = $('#drawCanvas');
    const wrap = $('#canvasWrap');
    const dpr = window.devicePixelRatio || 1; // Retina
    cssSize = Math.max(200, wrap.clientWidth || 320);
    canvas.width = Math.round(cssSize * dpr);
    canvas.height = Math.round(cssSize * dpr);
    ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#fffdf6';
    ctx.fillRect(0, 0, cssSize, cssSize);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  }

  function updateGuide() {
    const turn = S.queue[S.qIndex];
    const wrap = $('#canvasWrap');
    $$('.half-guide', wrap).forEach((e) => e.remove());
    const g = document.createElement('div'); g.className = 'half-guide'; g.style.top = '50%'; wrap.append(g);
    const label = $('#guideLabel');
    label.style.left = '10px';
    label.style.top = turn.half === 'top' ? '10px' : 'calc(50% + 10px)';
    label.textContent = turn.half === 'top' ? 'Рисуй здесь: верх' : 'Рисуй здесь: низ';
    $('#halfLabel').textContent = nameOf(turn.player) + ' · ' + (turn.half === 'top' ? 'верхняя половина' : 'нижняя половина');
  }

  function point(e) {
    const r = canvas.getBoundingClientRect();
    return { x: (e.clientX - r.left) * cssSize / r.width, y: (e.clientY - r.top) * cssSize / r.height };
  }

  function segment(x0, y0, x1, y1, pressure) {
    const turn = S.queue[S.qIndex];
    ctx.save();
    // Клиппинг: рисовать можно только в своей половине
    ctx.beginPath();
    ctx.rect(0, turn.half === 'top' ? 0 : cssSize / 2, cssSize, cssSize / 2);
    ctx.clip();
    ctx.strokeStyle = erasing ? '#fffdf6' : color;
    // Чувствительность к нажатию (стилус)
    ctx.lineWidth = size * (pressure > 0 && pressure !== 0.5 ? 0.4 + pressure * 1.2 : 1);
    ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    ctx.restore();
  }

  function scheduleDraw() {
    if (rafScheduled) return;
    rafScheduled = true;
    requestAnimationFrame(() => {
      rafScheduled = false;
      const q = queue; queue = [];
      q.forEach((pt) => { segment(lastX, lastY, pt.x, pt.y, pt.p); lastX = pt.x; lastY = pt.y; });
    });
  }

  function bindCanvas() {
    canvas = $('#drawCanvas');
    canvas.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      canvas.setPointerCapture && canvas.setPointerCapture(e.pointerId);
      drawing = true;
      const p = point(e); lastX = p.x; lastY = p.y;
      segment(p.x, p.y, p.x + 0.01, p.y + 0.01, e.pressure);
    });
    canvas.addEventListener('pointermove', (e) => {
      if (!drawing) return;
      e.preventDefault();
      const evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [e];
      (evs.length ? evs : [e]).forEach((ev) => queue.push({ ...point(ev), p: ev.pressure }));
      scheduleDraw();
    });
    const up = () => { drawing = false; };
    ['pointerup', 'pointercancel', 'pointerleave'].forEach((n) => canvas.addEventListener(n, up));
  }

  function buildPalette() {
    const pal = $('#palette');
    COLORS.forEach((c, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'swatch' + (i === 0 ? ' active' : '');
      b.style.setProperty('--c', c);
      b.setAttribute('role', 'radio'); b.setAttribute('aria-label', 'Цвет ' + (i + 1));
      b.addEventListener('click', () => {
        color = c; erasing = false;
        $$('.swatch', pal).forEach((s) => s.classList.toggle('active', s === b));
        $('#eraserBtn').style.borderColor = '';
        App.vibrate(10);
      });
      pal.append(b);
    });
    $('#brushSize').addEventListener('input', (e) => { size = Number(e.target.value); });
    $('#eraserBtn').addEventListener('click', () => { erasing = !erasing; $('#eraserBtn').style.borderColor = erasing ? 'var(--accent)' : ''; });
    $('#clearBtn').addEventListener('click', () => { ctx.fillStyle = '#fffdf6'; ctx.fillRect(0, 0, cssSize, cssSize); });
  }

  /** Сохраняет ТОЛЬКО свою половину (JPEG уменьшает размер) */
  function exportHalf(half) {
    const out = document.createElement('canvas');
    out.width = 480; out.height = 240;
    const o = out.getContext('2d');
    const sy = half === 'top' ? 0 : canvas.height / 2;
    o.drawImage(canvas, 0, sy, canvas.width, canvas.height / 2, 0, 0, out.width, out.height);
    return out.toDataURL('image/jpeg', 0.75);
  }

  /** Таймер на requestAnimationFrame */
  function startTimer() {
    cancelAnimationFrame(timerRaf);
    deadline = Date.now() + DRAW_SECONDS * 1000;
    const ring = $('#timer .ring');
    const C = 2 * Math.PI * 52;
    let lastSec = -1;
    const tick = () => {
      const left = Math.max(0, (deadline - Date.now()) / 1000);
      const sec = Math.ceil(left);
      if (sec !== lastSec) {
        lastSec = sec;
        $('#timeText').textContent = Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
        $('#timer').classList.toggle('urgent', sec <= 10);
      }
      ring.style.strokeDashoffset = String(C * (1 - left / DRAW_SECONDS));
      if (left <= 0) { finishTurn(true); return; }
      timerRaf = requestAnimationFrame(tick);
    };
    timerRaf = requestAnimationFrame(tick);
  }

  function beginDrawing() {
    showPhase('drawing');
    $('#themeText').textContent = S.theme;
    // Холст создаём после показа секции, чтобы размер был известен
    requestAnimationFrame(() => { prepareCanvas(); updateGuide(); startTimer(); });
  }

  const finishTurn = safe(function (auto) {
    cancelAnimationFrame(timerRaf);
    const turn = S.queue[S.qIndex];
    if (!turn || S.phase !== 'drawing') return;
    const data = exportHalf(turn.half);
    S.pairs[turn.pair][turn.half === 'top' ? 'topImg' : 'bottomImg'] = data;
    S.qIndex++;
    if (auto) toast('Время вышло — рисунок сохранён');
    App.vibrate([20, 40, 20]);
    showHandoff();
  }, 'Сохранение рисунка');

  /* ---------- 4. Галерея ---------- */
  function mergedEl(pair) {
    const wrap = document.createElement('div'); wrap.className = 'merged';
    const top = new Image(); top.className = 'top'; top.alt = 'Верх'; top.src = pair.topImg;
    const bot = new Image(); bot.className = 'bottom'; bot.alt = 'Низ'; bot.src = pair.bottomImg;
    wrap.append(top, bot);
    return wrap;
  }

  function startGallery() {
    $('#galleryTheme').textContent = 'Тема: ' + S.theme;
    const car = $('#carousel'), dots = $('#dots');
    car.replaceChildren(); dots.replaceChildren();
    S.pairs.forEach((p) => {
      const slide = document.createElement('div'); slide.className = 'slide';
      slide.append(mergedEl(p));
      const cap = document.createElement('div'); cap.className = 'slide-caption'; cap.textContent = pairLabel(p);
      slide.append(cap); car.append(slide);
      const d = document.createElement('span'); d.className = 'dot'; dots.append(d);
    });
    S.galleryIndex = 0;
    showPhase('gallery');
    setTimeout(updateCarousel, 60);
  }
  function updateCarousel() {
    $$('.slide', $('#carousel')).forEach((s, i) => { s.classList.toggle('active', i === S.galleryIndex); s.classList.toggle('prev', i < S.galleryIndex); });
    $$('.dot', $('#dots')).forEach((d, i) => d.classList.toggle('active', i === S.galleryIndex));
  }
  function moveGallery(dir) {
    const n = S.pairs.length; if (!n) return;
    S.galleryIndex = (S.galleryIndex + dir + n) % n;
    updateCarousel();
  }

  /* ---------- 5. Голосование по очереди ---------- */
  function startVoting() {
    S.voterIndex = 0; S.votes = {};
    buildVoteGrid();
    showPhase('voting');
    showVoter();
  }
  function buildVoteGrid() {
    const grid = $('#voteGrid');
    grid.replaceChildren();
    S.pairs.forEach((p, idx) => {
      const card = document.createElement('button');
      card.type = 'button'; card.className = 'vote-card'; card.dataset.i = idx;
      const th = document.createElement('div'); th.className = 'thumb';
      const t = new Image(); t.className = 'top'; t.src = p.topImg;
      const b = new Image(); b.className = 'bottom'; b.src = p.bottomImg;
      th.append(t, b);
      const nm = document.createElement('div'); nm.textContent = pairLabel(p); nm.style.fontWeight = '600';
      card.append(th, nm);
      card.addEventListener('click', () => castVote(idx));
      grid.append(card);
    });
  }
  function showVoter() {
    const voter = S.players[S.voterIndex];
    if (!voter) { finishVoting(); return; }
    // Если у игрока нет ни одной чужой пары — пропускаем его, чтобы игра не зависла
    const hasChoice = S.pairs.some((p) => p.top !== voter.id && p.bottom !== voter.id);
    if (!hasChoice) { S.voterIndex++; showVoter(); return; }
    $('#voterName').textContent = voter.name + ', твой голос';
    $('#voterHint').textContent = 'Голосует ' + (S.voterIndex + 1) + ' из ' + S.players.length + '. За свою пару голосовать нельзя.';
    // Блокируем собственные пары через classList (без перерисовки)
    $$('.vote-card').forEach((c) => {
      const p = S.pairs[Number(c.dataset.i)];
      c.classList.remove('selected');
      c.classList.toggle('disabled', p.top === voter.id || p.bottom === voter.id);
    });
    save();
  }
  let voting = false;
  const castVote = safe(function (idx) {
    if (voting) return;
    const voter = S.players[S.voterIndex];
    const p = S.pairs[idx];
    if (p.top === voter.id || p.bottom === voter.id) { toast('Нельзя голосовать за свою пару 😉', 'error'); return; }
    voting = true;
    S.votes[voter.id] = idx;
    $$('.vote-card').forEach((c) => c.classList.toggle('selected', Number(c.dataset.i) === idx));
    App.vibrate(25);
    // Короткая пауза, чтобы был виден выбор, затем передаём устройство следующему
    setTimeout(() => { voting = false; S.voterIndex++; showVoter(); }, 700);
  }, 'Голосование');

  /* ---------- 6. Результаты ---------- */
  function tally() {
    const t = S.pairs.map(() => 0);
    Object.values(S.votes).forEach((i) => { if (t[i] !== undefined) t[i]++; });
    return t;
  }
  function finishVoting() {
    const t = tally();
    const max = Math.max(...t);
    const winners = t.map((v, i) => (v === max ? i : -1)).filter((i) => i >= 0);
    const w = winners[Math.floor(Math.random() * winners.length)];
    showPhase('results');
    $('#winnerName').textContent = '🏆 ' + pairLabel(S.pairs[w]) + (max === 0 ? ' (голосов нет — выбрано случайно)' : (winners.length > 1 ? ' (ничья — решил жребий)' : ''));
    const box = $('#winnerImg');
    box.replaceChildren(...mergedEl(S.pairs[w]).children);
    box.classList.add('slide', 'active'); box.style.position = 'relative';
    // Живой график: строки создаются один раз, меняется только ширина
    const bars = $('#finalBars'); bars.replaceChildren();
    S.pairs.forEach((p, i) => {
      const row = document.createElement('div'); row.className = 'bar-row' + (t[i] === max && max > 0 ? ' winner' : '');
      row.innerHTML = '<span></span><div class="bar-track"><div class="bar-fill"></div></div><span class="bar-val mono"></span>';
      row.children[0].textContent = pairLabel(p);
      row.children[2].textContent = t[i];
      bars.append(row);
      requestAnimationFrame(() => requestAnimationFrame(() => { row.querySelector('.bar-fill').style.width = (max ? t[i] / max * 100 : 0) + '%'; }));
    });
    App.confetti(150);
  }

  const resetGame = () => {
    localStorage.removeItem(STORE_KEY);
    location.reload();
  };

  /* ---------- Параллакс темы ---------- */
  function initParallax() {
    $$('.theme-banner').forEach((b) => {
      b.addEventListener('pointermove', throttle((e) => {
        const r = b.getBoundingClientRect();
        const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        b.style.setProperty('--px', (x * 22).toFixed(1) + 'px');
        b.style.setProperty('--py', (y * 14).toFixed(1) + 'px');
        b.style.setProperty('--ry', (x * 8).toFixed(1) + 'deg');
        b.style.setProperty('--rx', (-y * 8).toFixed(1) + 'deg');
      }, 16));
      b.addEventListener('pointerleave', () => ['--px', '--py', '--rx', '--ry'].forEach((k) => b.style.setProperty(k, '0')));
    });
  }

  /* ---------- Старт ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    App.startSnow(32);
    initParallax();
    buildPalette();
    bindCanvas();
    load();

    $('#addForm').addEventListener('submit', addPlayer);
    $('#startBtn').addEventListener('click', debounce(() => { buildGame(); showHandoff(); }, 300));
    $('#handoffBtn').addEventListener('click', beginDrawing);
    $('#submitBtn').addEventListener('click', debounce(() => finishTurn(false), 300));
    $('#prevBtn').addEventListener('click', () => moveGallery(-1));
    $('#nextBtn').addEventListener('click', () => moveGallery(1));
    $('#toVoteBtn').addEventListener('click', startVoting);
    $('#resetBtn').addEventListener('click', resetGame);
    let sx = 0; const car = $('#carousel');
    car.addEventListener('pointerdown', (e) => { sx = e.clientX; });
    car.addEventListener('pointerup', (e) => { const dx = e.clientX - sx; if (Math.abs(dx) > 50) moveGallery(dx < 0 ? 1 : -1); });
    document.addEventListener('keydown', (e) => { if (S.phase !== 'gallery') return; if (e.key === 'ArrowRight') moveGallery(1); if (e.key === 'ArrowLeft') moveGallery(-1); });

    renderPlayers();
    // Восстановление после обновления страницы
    if (S.phase === 'handoff') showHandoff();
    else if (S.phase === 'gallery') startGallery();
    else if (S.phase === 'voting') { buildVoteGrid(); showPhase('voting'); showVoter(); }
    else if (S.phase === 'results') finishVoting();
    else showPhase('setup');
  });
})();
