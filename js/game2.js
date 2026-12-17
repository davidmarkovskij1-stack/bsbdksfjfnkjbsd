/* =========================================================
   game2.js — «Мемный аукцион» (режим «один экран»)
   Ведущий проводит торги, игроки ставят кнопками на общем экране.
   Никакой сети: работает в любом браузере, в любой сети и офлайн.
   Фазы: setup → auction → finished
   ========================================================= */
(function () {
  'use strict';
  const { $, $$, toast, safe, debounce } = App;

  const START_BALANCE = 1000;
  const START_BID = 10;       // стартовая цена лота
  const BLITZ_EVERY = 8;      // каждый 8-й лот — блиц
  const LOTS_PER_GAME = 24;
  const INCREMENTS = [10, 25, 50, 100];
  const STORE_KEY = 'advent_game2_local';
  const KNOCK_LABELS = ['', 'Стук 1', 'Стук 2', 'ПРОДАНО'];

  /* ---------- Полный массив лотов (36 шт.) ---------- */
  const LOTS = [
    { name: 'Носок Шрека', emoji: '🧦', type: 'cringe', desc: 'Пахнет болотом. Подлинность не проверена.', value: 120 },
    { name: 'Подписка на тишину', emoji: '🤫', type: 'norm', desc: '12 месяцев без чужих разговоров.', value: 150 },
    { name: 'Тапок бабушки', emoji: '👵', type: 'hype', desc: 'Летающий снаряд. Попадает всегда.', value: 220 },
    { name: 'Дискета WinXP', emoji: '💾', type: 'norm', desc: 'Хранит 1.44 МБ ностальгии.', value: 140 },
    { name: 'Кринж-комплимент', emoji: '🤖', type: 'cringe', desc: '«Ты красивый, как обновление без багов».', value: 90 },
    { name: 'Право на музыку', emoji: '🎵', type: 'hype', desc: 'Ты выбираешь плейлист на весь вечер.', value: 260 },
    { name: 'Невидимый друг', emoji: '👻', type: 'norm', desc: 'Всегда поддержит. Никогда не ответит.', value: 130 },
    { name: 'Пустой энергетик', emoji: '⚡', type: 'cringe', desc: 'Энергия внутри — только в воспоминаниях.', value: 70 },
    { name: 'Мем с котом', emoji: '😹', type: 'hype', desc: 'Тот самый, который все уже видели.', value: 200 },
    { name: 'Заряд 1%', emoji: '🪫', type: 'cringe', desc: 'Живёт на последнем дыхании.', value: 80 },
    { name: 'Wi-Fi соседа', emoji: '📶', type: 'hype', desc: 'Пароль: 12345678. Ну почти.', value: 240 },
    { name: 'Эхо из лифта', emoji: '🛗', type: 'norm', desc: 'Повторяет твои лучшие шутки.', value: 110 },
    { name: 'Сертификат на «потом»', emoji: '📜', type: 'cringe', desc: 'Действителен никогда.', value: 60 },
    { name: 'Золотая пельмень', emoji: '🥟', type: 'hype', desc: 'Единственный в своём роде.', value: 230 },
    { name: 'Плед-невидимка', emoji: '🛌', type: 'norm', desc: 'Греет только в мыслях.', value: 125 },
    { name: 'Скрин «Ты где?»', emoji: '📱', type: 'cringe', desc: 'Двенадцать пропущенных. Все от мамы.', value: 85 },
    { name: 'Мини-динозавр', emoji: '🦖', type: 'hype', desc: 'Карманный. Почти не кусается.', value: 210 },
    { name: 'Чат без уведомлений', emoji: '🔕', type: 'norm', desc: 'Покой за 5 минут.', value: 135 },
    { name: 'Мем-квота на шутку', emoji: '🎤', type: 'hype', desc: 'Одна шутка, которую все оценят.', value: 190 },
    { name: 'Липовый диплом', emoji: '🎓', type: 'cringe', desc: 'Магистр кринжа, МГУ (Мем-Государственный).', value: 75 },
    { name: 'Пиксельный меч', emoji: '🗡️', type: 'norm', desc: 'Урон: 8 бит.', value: 145 },
    { name: 'Печенька судьбы', emoji: '🥠', type: 'norm', desc: '«Сегодня ты что-то купишь».', value: 105 },
    { name: 'Игнор на 5 минут', emoji: '🙉', type: 'cringe', desc: 'Выдаёт право никого не слышать.', value: 65 },
    { name: 'Радужный единорог', emoji: '🦄', type: 'hype', desc: 'Любит радугу и громкую музыку.', value: 270 },
    { name: 'Голос из подвала', emoji: '🎙️', type: 'cringe', desc: 'Бубнит что-то про налоги.', value: 55 },
    { name: 'Костюм картошки', emoji: '🥔', type: 'norm', desc: 'Размер L. Комфортный.', value: 115 },
    { name: 'Тик-ток на 3 секунды', emoji: '⏱️', type: 'hype', desc: 'Вирусный. Но недолго.', value: 215 },
    { name: 'Мем про понедельник', emoji: '📅', type: 'cringe', desc: 'Каждый понедельник в 8:00. Навсегда.', value: 50 },
    { name: 'Пакет из пакета', emoji: '🛍️', type: 'norm', desc: 'Матрёшка из полиэтилена.', value: 100 },
    { name: 'Космический тапок', emoji: '🚀', type: 'hype', desc: 'Побывал на орбите. Возможно.', value: 250 },
    { name: 'Звук Windows 95', emoji: '🔊', type: 'norm', desc: 'Включает ностальгию на полную.', value: 120 },
    { name: 'Эмоциональный кактус', emoji: '🌵', type: 'cringe', desc: 'Колется, но душевно.', value: 70 },
    { name: 'Билет в никуда', emoji: '🎫', type: 'hype', desc: 'Место 13А. Вид — отличный.', value: 195 },
    { name: 'Пончик-призрак', emoji: '🍩', type: 'norm', desc: 'Сладкий. Но его нет.', value: 110 },
    { name: 'Грустный смайлик', emoji: '🥲', type: 'cringe', desc: 'Улыбается сквозь слёзы.', value: 60 },
    { name: 'Золотой мем', emoji: '🏅', type: 'hype', desc: 'Главный мем вечера. Бесценно.', value: 300 }
  ];
  const TITLES = ['Король кринжа 👑', 'Мем-магнат 💎', 'Коллекционер хайпа 🔥', 'Скупщик носков 🧦', 'Шопоголик 🛍️', 'Тихий инвестор 🕶️'];

  /* ---------- Состояние ---------- */
  const S = {
    phase: 'setup',
    players: [],      // [{ id, name, balance, score, items: [] }]
    order: [],        // индексы лотов в порядке показа
    lotIndex: 0,
    bid: 0,           // текущая ставка (0 — ставок нет)
    leader: null,     // id лидера
    knock: 0,         // 0..3
    blitz: null,      // null | 0.1 | 5
    sold: false       // защита от двойной продажи лота
  };

  function save() { try { localStorage.setItem(STORE_KEY, JSON.stringify(S)); } catch (_) { /* не критично */ } }
  function load() {
    try { const raw = localStorage.getItem(STORE_KEY); if (raw) Object.assign(S, JSON.parse(raw)); } catch (_) { /* начинаем заново */ }
  }

  const playerById = (id) => S.players.find((p) => p.id === id) || null;
  const currentLot = () => (S.order[S.lotIndex] !== undefined ? LOTS[S.order[S.lotIndex]] : null);
  const lotWorth = (lot) => Math.round(lot.value * (S.blitz || 1));

  function showPhase(name) {
    S.phase = name;
    $$('[data-phase]').forEach((el) => {
      const on = el.dataset.phase === name;
      if (on && el.hidden) { el.hidden = false; el.classList.remove('appear'); void el.offsetWidth; el.classList.add('appear'); }
      else if (!on) el.hidden = true;
    });
    const labels = { setup: 'Участники', auction: 'Торги', finished: 'Финал' };
    $('#stepChip').textContent = labels[name] || 'Игра 2';
    save();
  }

  function flash(red) {
    const f = $('#flash');
    f.classList.toggle('red', !!red);
    f.classList.remove('go'); void f.offsetWidth; f.classList.add('go');
  }

  /* ---------- 1. Участники ---------- */
  const chips = new Map();
  function renderSetup() {
    const ul = $('#playerList');
    const ids = S.players.map((p) => p.id);
    S.players.forEach((p) => {
      if (chips.has(p.id)) return;
      const li = document.createElement('li'); li.className = 'player-chip';
      li.append(App.makeAvatar(p.name));
      const sp = document.createElement('span'); sp.textContent = p.name; li.append(sp);
      const x = document.createElement('button');
      x.type = 'button'; x.textContent = '✕'; x.setAttribute('aria-label', 'Убрать ' + p.name);
      x.style.cssText = 'margin-left:6px;opacity:.6;transition:all .3s var(--ease)';
      x.addEventListener('click', () => { S.players = S.players.filter((q) => q.id !== p.id); renderSetup(); save(); });
      li.append(x); ul.append(li); chips.set(p.id, li);
    });
    chips.forEach((li, id) => { if (!ids.includes(id)) { li.remove(); chips.delete(id); } });
    $('#playerCount').textContent = S.players.length;
    $('#startBtn').disabled = S.players.length < 2;
  }

  const addPlayer = safe(function (e) {
    e.preventDefault();
    const input = $('#nameInput');
    const name = input.value.trim().slice(0, 18);
    if (!name) { toast('Введите имя', 'error'); return; }
    if (S.players.some((p) => p.name.toLowerCase() === name.toLowerCase())) { toast('Такое имя уже есть', 'error'); return; }
    if (S.players.length >= 12) { toast('Максимум 12 игроков', 'error'); return; }
    S.players.push({ id: App.uid(), name, balance: START_BALANCE, score: 0, items: [] });
    input.value = ''; input.focus();
    renderSetup(); save();
  }, 'Добавление');

  /* ---------- 2. Торги ---------- */
  function shuffledOrder() {
    const idx = LOTS.map((_, i) => i);
    for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
    return idx.slice(0, LOTS_PER_GAME);
  }

  function startAuction() {
    S.players.forEach((p) => { p.balance = START_BALANCE; p.score = 0; p.items = []; });
    S.order = shuffledOrder();
    S.lotIndex = 0;
    resetLotState(null);
    showPhase('auction');
    buildPlayersPanel();
    renderLot(true);
  }

  function resetLotState(blitz) {
    S.bid = 0; S.leader = null; S.knock = 0; S.blitz = blitz; S.sold = false;
  }

  /** Панель игроков создаётся один раз, дальше только обновляются значения */
  const panelRows = new Map();
  function buildPlayersPanel() {
    const box = $('#playersPanel');
    box.replaceChildren(); panelRows.clear();
    S.players.forEach((p) => {
      const row = document.createElement('div');
      row.className = 'board-row'; row.style.gridTemplateColumns = 'auto 1fr auto';
      row.style.animation = 'none';
      const info = document.createElement('div');
      const nm = document.createElement('b'); nm.textContent = p.name;
      const bal = document.createElement('div'); bal.className = 'muted mono'; bal.style.fontSize = '.85rem';
      const inv = document.createElement('div'); inv.className = 'inventory'; inv.style.marginTop = '2px';
      info.append(nm, bal, inv);
      const btns = document.createElement('div'); btns.className = 'bet-buttons'; btns.style.gridTemplateColumns = 'repeat(4, minmax(56px, 1fr))';
      INCREMENTS.forEach((inc) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'bet-btn'; b.style.minHeight = '48px'; b.style.fontSize = '1rem';
        b.textContent = '+' + inc; b.dataset.inc = inc;
        b.addEventListener('click', () => placeBet(p.id, inc));
        btns.append(b);
      });
      row.append(App.makeAvatar(p.name), info, btns);
      box.append(row);
      panelRows.set(p.id, { row, bal, inv, btns, shown: 0 });
    });
    updatePanel();
  }

  function updatePanel() {
    const lot = currentLot();
    const live = S.phase === 'auction' && S.knock < 3 && !S.sold && lot;
    S.players.forEach((p) => {
      const r = panelRows.get(p.id); if (!r) return;
      r.bal.textContent = p.balance + ' 🪙  ·  ★ ' + p.score;
      r.row.classList.toggle('winner', S.leader === p.id);
      // Инвентарь: добавляем только новые эмодзи
      while (r.inv.children.length < p.items.length) {
        const s = document.createElement('span'); s.textContent = p.items[r.inv.children.length]; s.style.fontSize = '1.2rem'; r.inv.append(s);
      }
      $$('.bet-btn', r.btns).forEach((b) => {
        const need = (S.bid > 0 ? S.bid : START_BID - 1) + Number(b.dataset.inc);
        b.disabled = !live || S.leader === p.id || need > p.balance;
      });
    });
    $('#betHint').textContent = !lot ? '' : (S.knock >= 3 ? 'Торги закрыты' : (S.leader ? 'Перебей ставку лидера!' : 'Кто первый?'));
  }

  let lastBid = 0;
  function renderBid() {
    const el = $('#betDisplay');
    el.textContent = S.bid > 0 ? S.bid : START_BID;
    if (S.bid > lastBid) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); flash(false); }
    lastBid = S.bid;
    const leader = playerById(S.leader);
    $('#leaderBox').hidden = !leader;
    $('#noLeader').hidden = !!leader;
    if (leader) { $('#leaderAvatar').replaceChildren(App.makeAvatar(leader.name)); $('#leaderName').textContent = leader.name; }
  }

  function renderKnock() {
    $$('#knockDots .knock-dot').forEach((d, i) => d.classList.toggle('on', i < S.knock));
    $('#knock1').disabled = S.knock >= 1 || S.sold;
    $('#knock2').disabled = S.knock !== 1 || S.sold;
    $('#knockSold').disabled = S.sold;
  }

  function renderLot(animate) {
    const lot = currentLot();
    if (!lot) return;
    document.body.classList.toggle('blitz', !!S.blitz);
    $('#lotNum').textContent = S.lotIndex + 1;
    $('#lotTotal').textContent = S.order.length;
    const t = $('#lotType'); t.textContent = lot.type; t.className = 'type-badge ' + lot.type;
    $('#lotEmoji').textContent = lot.emoji;
    const title = $('#lotTitle'); title.textContent = lot.name; title.dataset.text = lot.name;
    $('#lotDesc').textContent = lot.desc + '  ·  Ценность: ' + lotWorth(lot) + ' ★' + (S.blitz ? ' (блиц ×' + S.blitz + ')' : '');
    $('#blitzMult').textContent = S.blitz ? '×' + S.blitz : '';
    if (animate) {
      const card = $('#lotCard'); card.classList.remove('appear'); void card.offsetWidth; card.classList.add('appear');
      if (S.blitz) { flash(true); App.vibrate([60, 40, 60]); toast('⚡ БЛИЦ ×' + S.blitz + '! Ценность лота изменена', 'error', 3500); }
    }
    lastBid = 0;
    renderBid(); renderKnock(); updatePanel();
    save();
  }

  /* ---------- Ставка ---------- */
  const placeBet = safe(function (pid, inc) {
    const p = playerById(pid);
    if (!p || S.sold || S.knock >= 3) return;
    if (S.leader === pid) { toast('Ты уже лидируешь', 'error'); return; }
    const next = (S.bid > 0 ? S.bid : START_BID - 1) + inc;
    if (next > p.balance) { toast(p.name + ': не хватает монет', 'error'); return; }
    S.bid = next; S.leader = pid; S.knock = 0;   // новая ставка сбрасывает стуки
    App.vibrate(15);
    renderBid(); renderKnock(); updatePanel(); save();
  }, 'Ставка');

  /* ---------- Стуки ---------- */
  const knock = safe(function (n) {
    if (S.sold || S.knock >= n) return;
    S.knock = n;
    flash(n === 3);
    App.vibrate(n === 3 ? [100, 50, 100] : 40);
    toast(KNOCK_LABELS[n] + '!', n === 3 ? 'error' : 'info', 1300);
    renderKnock(); updatePanel();
    if (n === 3) sellLot(); else save();
  }, 'Стук');

  function sellLot() {
    if (S.sold) return;
    S.sold = true;                       // двойной вызов невозможен
    const lot = currentLot();
    const winner = playerById(S.leader);
    if (winner && lot) {
      winner.balance = Math.max(0, winner.balance - S.bid);
      winner.score += lotWorth(lot);
      winner.items.push(lot.emoji);
      toast('Продано: ' + lot.name + ' → ' + winner.name + ' за ' + S.bid, 'success', 2200);
      App.confetti(40);
    } else {
      toast('Лот не продан — ставок не было');
    }
    renderKnock(); updatePanel(); save();
    setTimeout(nextLot, 1600);           // пауза, чтобы зал увидел «ПРОДАНО»
  }

  function nextLot() {
    const soldIndex = S.lotIndex;
    if (S.phase !== 'auction') return;
    const next = soldIndex + 1;
    if (next >= S.order.length) { finish(); return; }
    S.lotIndex = next;
    // Блиц каждый N-й лот: множитель 0.1 или 5
    const blitz = (next + 1) % BLITZ_EVERY === 0 ? (Math.random() < 0.5 ? 0.1 : 5) : null;
    resetLotState(blitz);
    renderLot(true);
  }

  const skipLot = safe(function () { if (S.sold) return; S.sold = true; nextLot(); }, 'Пропуск');

  /* ---------- 3. Финал ---------- */
  function finish() {
    document.body.classList.remove('blitz');
    showPhase('finished');
    const list = S.players.slice().sort((a, b) => (b.score + b.balance / 10) - (a.score + a.balance / 10));
    const box = $('#leaderboard'); box.replaceChildren();
    list.forEach((p, i) => {
      const row = document.createElement('div'); row.className = 'board-row'; row.style.animationDelay = (i * 0.12) + 's';
      const rk = document.createElement('span'); rk.className = 'rank-badge r' + (i + 1); rk.textContent = i + 1;
      const info = document.createElement('div');
      const nm = document.createElement('b'); nm.textContent = p.name;
      const tt = document.createElement('div'); tt.className = 'board-title'; tt.textContent = TITLES[i % TITLES.length];
      const items = document.createElement('div'); items.className = 'inventory'; items.style.marginTop = '4px';
      p.items.forEach((e) => { const s = document.createElement('span'); s.textContent = e; s.style.fontSize = '1.1rem'; items.append(s); });
      info.append(nm, tt, items);
      const sc = document.createElement('b'); sc.className = 'mono'; sc.textContent = p.score + ' ★'; sc.style.color = 'var(--accent)';
      row.append(rk, App.makeAvatar(p.name), info, sc);
      box.append(row);
    });
    App.confetti(200);
  }

  function resetGame() { localStorage.removeItem(STORE_KEY); location.reload(); }

  /* ---------- Старт ---------- */
  document.addEventListener('DOMContentLoaded', () => {
    App.startSnow(22, '✦');
    load();
    $('#addForm').addEventListener('submit', addPlayer);
    $('#startBtn').addEventListener('click', debounce(startAuction, 300));
    $('#knock1').addEventListener('click', () => knock(1));
    $('#knock2').addEventListener('click', () => knock(2));
    $('#knockSold').addEventListener('click', () => knock(3));
    $('#skipLotBtn').addEventListener('click', skipLot);
    $('#resetBtn').addEventListener('click', resetGame);

    renderSetup();
    if (S.phase === 'auction' && currentLot()) {
      showPhase('auction'); buildPlayersPanel(); renderLot(false);
      if (S.sold) setTimeout(nextLot, 600);   // обновили страницу в момент продажи
    } else if (S.phase === 'finished') finish();
    else showPhase('setup');
  });
})();
