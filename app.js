'use strict';
(() => {
  // ================= Constants =================
  const STORE_KEY = 'bstat.v1';
  const MAX_PLAYERS = 15;
  const UNDO_LIMIT = 200;

  // Order here = row order in the live grid.
  const STATS = [
    { key: 'pts',  label: 'Points',       short: 'PTS',  kind: 'shot' },
    { key: 'miss', label: 'Missed Shots', short: 'MISS', kind: 'miss' },
    { key: 'oreb', label: 'Off Rebounds', short: 'OREB' },
    { key: 'dreb', label: 'Def Rebounds', short: 'DREB' },
    { key: 'ast',  label: 'Assists',      short: 'AST' },
    { key: 'stl',  label: 'Steals',       short: 'STL' },
    { key: 'blk',  label: 'Blocks',       short: 'BLK' },
    { key: 'to',   label: 'Turnovers',    short: 'TO' },
    { key: 'pf',   label: 'Fouls',        short: 'PF' },
  ];
  const STAT = Object.fromEntries(STATS.map(s => [s.key, s]));
  const TOGGLEABLE = ['pts', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'to', 'pf'];

  const defaults = () => ({
    version: 1,
    settings: {
      teamName: 'My Team',
      stats: { pts: true, oreb: true, dreb: true, ast: true, stl: true, blk: true, to: false, pf: false },
      trackMisses: false,
      trackOpponent: false,
      periodType: 'quarters',
    },
    roster: [],
    games: [],
  });

  // ================= Helpers =================
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const fmtDate = (iso, opts = { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' }) => {
    if (!iso) return '';
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(undefined, opts);
  };
  const slug = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'game';
  const pct = (m, a) => (a ? Math.round((100 * m) / a) + '%' : '–');
  const numSort = (a, b) => {
    const na = parseInt(a.number, 10), nb = parseInt(b.number, 10);
    if (isNaN(na) && isNaN(nb)) return String(a.name).localeCompare(b.name);
    if (isNaN(na)) return 1;
    if (isNaN(nb)) return -1;
    return na - nb || String(a.number).length - String(b.number).length;
  };

  // ================= Storage =================
  function migrate(d) {
    const def = defaults();
    d = d && typeof d === 'object' ? d : def;
    d.settings = { ...def.settings, ...(d.settings || {}) };
    d.settings.stats = { ...def.settings.stats, ...(d.settings.stats || {}) };
    d.roster = Array.isArray(d.roster) ? d.roster : [];
    d.games = Array.isArray(d.games) ? d.games : [];
    d.games.forEach(g => { g.events ||= []; g.undo ||= []; g.players ||= []; });
    d.version = 1;
    return d;
  }
  function load() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      return raw ? migrate(JSON.parse(raw)) : defaults();
    } catch { return defaults(); }
  }
  function save() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(db)); if (view === 'settings') flashSaved(); }
    catch { toast('Could not save — storage is full or blocked'); }
  }
  let db = load();
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});

  // ================= Game model =================
  const getGame = id => db.games.find(g => g.id === id);
  const regPeriods = g => (g.periodType === 'halves' ? 2 : 4);
  function periodLabel(g, n) {
    const reg = regPeriods(g);
    if (n <= reg) return (g.periodType === 'halves' ? 'H' : 'Q') + n;
    const ot = n - reg;
    return ot === 1 ? 'OT' : 'OT' + ot;
  }
  // Game keeps a snapshot of each player; live roster data wins when it still exists.
  function gamePlayers(g) {
    return g.players.map(sp => {
      const r = db.roster.find(x => x.id === sp.id);
      if (r) { sp.name = r.name; sp.number = r.number; }
      return sp;
    });
  }
  const visiblePlayers = g => gamePlayers(g).filter(p => !p.hidden);
  const playerTag = p => (p.number !== '' && p.number != null ? '#' + p.number + ' ' : '') + (p.name || 'Player');

  const blank = () => ({ pts: 0, m1: 0, m2: 0, m3: 0, x1: 0, x2: 0, x3: 0, oreb: 0, dreb: 0, ast: 0, stl: 0, blk: 0, to: 0, pf: 0 });
  function tally(g, period) {
    const t = {};
    for (const e of g.events) {
      if (period && e.q !== period) continue;
      const r = t[e.p] || (t[e.p] = blank());
      if (e.s === 'pts') { r.pts += e.v; r['m' + e.v]++; }
      else if (e.s === 'miss') r['x' + e.v]++;
      else if (e.s in r) r[e.s]++;
    }
    return t;
  }
  const valueFor = (r, stat) => (!r ? 0 : stat === 'miss' ? r.x1 + r.x2 + r.x3 : r[stat]);
  function scores(g, period) {
    let team = 0, opp = 0;
    for (const e of g.events) {
      if (e.s !== 'pts' || (period && e.q !== period)) continue;
      if (e.p === 'opp') opp += e.v; else team += e.v;
    }
    return { team, opp, hasOpp: db.settings.trackOpponent || g.events.some(e => e.p === 'opp') };
  }
  function resultOf(s) { return s.team > s.opp ? 'W' : s.team < s.opp ? 'L' : 'T'; }

  function describe(g, e) {
    const who = e.p === 'opp' ? 'Opponent' : playerTag(g.players.find(p => p.id === e.p) || {});
    let what;
    if (e.s === 'pts') what = `+${e.v} pt${e.v > 1 ? 's' : ''}`;
    else if (e.s === 'miss') what = `missed ${e.v === 1 ? 'FT' : e.v === 3 ? '3' : '2'}`;
    else what = STAT[e.s].short;
    return `${what} · ${who}`;
  }

  function pushUndo(g, entry) {
    g.undo.push(entry);
    if (g.undo.length > UNDO_LIMIT) g.undo.splice(0, g.undo.length - UNDO_LIMIT);
  }
  function addEvent(g, p, s, v) {
    const e = { id: uid(), p, s, v, q: g.period, t: Date.now() };
    g.events.push(e);
    pushUndo(g, { type: 'add', id: e.id });
    save();
    return e;
  }
  function removeLast(g, p, s) {
    for (let i = g.events.length - 1; i >= 0; i--) {
      const e = g.events[i];
      if (e.p === p && e.s === s) {
        g.events.splice(i, 1);
        pushUndo(g, { type: 'remove', ev: e, index: i });
        save();
        return e;
      }
    }
    return null;
  }
  function undo(g) {
    let entry = g.undo.pop();
    // Fallback (e.g. old data without history): remove the most recent event.
    if (!entry && g.events.length) entry = { type: 'add', id: g.events[g.events.length - 1].id };
    if (!entry) return null;
    if (entry.type === 'add') {
      const i = g.events.findIndex(e => e.id === entry.id);
      if (i < 0) return undo(g);
      const [e] = g.events.splice(i, 1);
      save();
      return { text: 'Undid ' + describe(g, e), e };
    }
    g.events.splice(Math.min(entry.index, g.events.length), 0, entry.ev);
    save();
    return { text: 'Restored ' + describe(g, entry.ev), e: entry.ev };
  }

  // ================= UI infrastructure =================
  const app = $('#app');
  const modal = $('#modal');
  const toastEl = $('#toast');
  let view = 'games';
  let gameId = null;
  let boxFilter = 0;
  let toastTimer = null;

  function toast(text, undoable = false) {
    toastEl.innerHTML = `<span>${esc(text)}</span>${undoable ? '<button data-act="undo">Undo</button>' : ''}`;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), undoable ? 3000 : 2200);
  }
  function openModal(html) {
    modal.innerHTML = `<div class="modal-body">${html}</div>`;
    if (!modal.open) modal.showModal();
  }
  function closeModal() { if (modal.open) modal.close(); }
  modal.addEventListener('click', e => { if (e.target === modal) closeModal(); });

  // Keep the screen on while tracking a game.
  let wakeLock = null;
  async function keepAwake(on) {
    try {
      if (on && 'wakeLock' in navigator && !wakeLock) {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => { wakeLock = null; });
      } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
    } catch { /* not supported / not allowed */ }
  }
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && view === 'game') keepAwake(true);
  });

  // ================= Router =================
  let lastHash = '#/';
  function route() {
    closeModal();
    const [v, id] = (location.hash || '#/').replace(/^#\/?/, '').split('/');
    if (v === 'settings' && view !== 'settings') returnTo = lastHash;
    lastHash = v === 'settings' ? lastHash : location.hash || '#/';
    view = v || 'games';
    if (view === 'game' || view === 'box') {
      const g = getGame(id);
      if (!g) { location.hash = '#/'; return; }
      if (gameId !== id) boxFilter = 0;
      gameId = id;
      view === 'game' ? renderGame(g) : renderBox(g);
    } else if (view === 'settings') renderSettings();
    else { view = 'games'; renderGames(); }
    keepAwake(view === 'game');
  }
  window.addEventListener('hashchange', route);

  // ================= Games list =================
  function renderGames() {
    const games = [...db.games].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created);
    const noRoster = db.roster.length === 0;
    app.innerHTML = `
      <header class="bar">
        <div class="bar-title">${esc(db.settings.teamName)}</div>
        <div class="bar-actions">
          <button class="btn" data-act="go" data-to="#/settings">Team &amp; Settings</button>
          <button class="btn primary" data-act="new-game" ${noRoster ? 'disabled' : ''}>+ New Game</button>
        </div>
      </header>
      <main class="page"><div class="page-inner">
        ${noRoster ? `<div class="empty"><b>Welcome!</b><br>Start by adding your players.<br>
            <span class="row-btns" style="justify-content:center">
              <button class="btn primary" data-act="go" data-to="#/settings">Set Up Roster</button>
              <button class="btn" data-act="roster-import">Import Roster</button>
            </span></div>` : ''}
        ${games.length ? `<ul class="game-list">${games.map(gameRow).join('')}</ul>`
          : noRoster ? '' : `<div class="empty">No games yet. Tap <b>+ New Game</b> to start tracking.</div>`}
      </div></main>`;
  }
  function gameRow(g) {
    const s = scores(g);
    const score = s.hasOpp
      ? `${s.team}–${s.opp}<small class="res-${resultOf(s)}">${resultOf(s)}</small>`
      : `${s.team}<small>PTS</small>`;
    return `<li class="game-card">
      <button class="game-open" data-act="go" data-to="#/game/${g.id}">
        <div class="gc-opp">vs ${esc(g.opponent || 'Opponent')}</div>
        <div class="gc-date">${esc(fmtDate(g.date))}</div>
        <div class="gc-score">${score}</div>
      </button>
      <button class="btn small" data-act="go" data-to="#/box/${g.id}">Box Score</button>
      <button class="btn small danger" data-act="delete-game" data-id="${g.id}" aria-label="Delete game">Delete</button>
    </li>`;
  }

  function newGameModal() {
    const players = [...db.roster];
    openModal(`
      <form id="new-game-form">
        <div class="modal-body" style="padding:0">
          <h2>New Game</h2>
          <label class="field">Date <input type="date" name="date" value="${today()}" required></label>
          <label class="field">Opponent <input type="text" name="opponent" placeholder="e.g. Eagles" autocomplete="off"></label>
          <div class="field">Who's playing?
            <ul class="check-list">
              ${players.map(p => `<li><label>
                <input type="checkbox" name="p" value="${p.id}" ${p.active !== false ? 'checked' : ''}>
                <span class="cl-num">${esc(p.number)}</span><span>${esc(p.name || 'Player')}</span>
              </label></li>`).join('')}
            </ul>
          </div>
          <div class="modal-actions">
            <button type="button" class="btn" data-act="close-modal">Cancel</button>
            <button type="submit" class="btn primary">Start Game</button>
          </div>
        </div>
      </form>`);
  }
  function createGame(form) {
    const fd = new FormData(form);
    const playing = new Set(fd.getAll('p'));
    const g = {
      id: uid(), created: Date.now(),
      date: fd.get('date') || today(),
      opponent: String(fd.get('opponent') || '').trim(),
      periodType: db.settings.periodType,
      period: 1, numPeriods: db.settings.periodType === 'halves' ? 2 : 4,
      players: db.roster.map(r => ({ id: r.id, name: r.name, number: r.number, hidden: !playing.has(r.id) })),
      events: [], undo: [],
    };
    db.games.push(g);
    save();
    location.hash = '#/game/' + g.id;
  }

  // ================= Live game =================
  function statRows() {
    const s = db.settings;
    return STATS.filter(d => (d.key === 'miss' ? s.trackMisses : s.stats[d.key]));
  }
  function renderGame(g) {
    const players = visiblePlayers(g);
    const rows = statRows();
    const prevScroll = $('#gridwrap') ? [$('#gridwrap').scrollLeft, $('#gridwrap').scrollTop] : null;
    app.innerHTML = `
      <header class="bar game-bar">
        <div class="gb-left">
          <button class="btn ghost" data-act="go" data-to="#/">‹ Games</button>
          <div class="matchup">
            <div class="mu-opp">vs ${esc(g.opponent || 'Opponent')}</div>
            <div class="mu-date">${esc(fmtDate(g.date, { month: 'short', day: 'numeric', year: 'numeric' }))}</div>
          </div>
        </div>
        <div class="gb-score" id="scorebox"></div>
        <div class="gb-periods" id="periods"></div>
        <div class="gb-actions">
          <button class="btn" data-act="undo" id="undo-btn">↶ Undo</button>
          <button class="btn" data-act="players">Players</button>
          <button class="btn primary" data-act="go" data-to="#/box/${g.id}">Box Score</button>
        </div>
      </header>
      <div class="gridwrap" id="gridwrap">
        ${!players.length
          ? `<div class="page"><div class="empty">No players showing. Tap <b>Players</b> to choose who's playing.</div></div>`
          : !rows.length
            ? `<div class="page"><div class="empty">All stats are hidden. Turn some on in <b>Team &amp; Settings</b>.</div></div>`
            : gridHTML(players, rows)}
      </div>`;
    if (prevScroll) { $('#gridwrap').scrollLeft = prevScroll[0]; $('#gridwrap').scrollTop = prevScroll[1]; }
    updateGame(g);
  }
  function gridHTML(players, rows) {
    const cols = `var(--lw) repeat(${players.length}, minmax(var(--cw), 1fr))`;
    const trs = ['var(--hh)', ...rows.map(s => (s.kind ? 'minmax(var(--rh-pts), 1.7fr)' : 'minmax(var(--rh), 1fr)'))].join(' ');
    let h = `<div class="grid" style="grid-template-columns:${cols};grid-template-rows:${trs}">`;
    h += `<div class="corner" id="corner"></div>`;
    players.forEach((p, i) => {
      h += `<div class="ph${i % 2 ? ' alt' : ''}"><span class="ph-num">${esc(p.number === '' ? '–' : p.number)}</span><span class="ph-name">${esc(p.name || 'Player')}</span></div>`;
    });
    for (const s of rows) {
      h += `<div class="rl"><span class="rl-long">${s.label}</span><span class="rl-short">${s.short}</span></div>`;
      players.forEach((p, i) => { h += cellHTML(p, s, i % 2 ? ' alt' : ''); });
    }
    return h + '</div>';
  }
  function cellHTML(p, s, alt) {
    const k = `${p.id}:${s.key}`;
    if (s.kind) {
      const miss = s.kind === 'miss';
      const lbl = v => (miss ? '✗' + (v === 1 ? 'FT' : v) : '+' + v);
      return `<div class="cell shot${miss ? ' miss' : ''}${alt}" data-pid="${p.id}" data-stat="${s.key}">
        <div class="shot-left"><span class="val" data-k="${k}">0</span><button class="minus" data-act="minus" aria-label="Remove last">−</button></div>
        <div class="shot-btns">${[1, 2, 3].map(v => `<button class="plus" data-act="add" data-v="${v}">${lbl(v)}</button>`).join('')}</div>
      </div>`;
    }
    return `<div class="cell count${alt}" data-pid="${p.id}" data-stat="${s.key}">
      <button class="minus" data-act="minus" aria-label="Remove one">−</button>
      <span class="val" data-k="${k}">0</span>
      <button class="plus" data-act="add" data-v="1" aria-label="Add one">+</button>
    </div>`;
  }
  function updateGame(g) {
    const t = tally(g);
    for (const el of $$('.val[data-k]')) {
      const [pid, stat] = el.dataset.k.split(':');
      const v = valueFor(t[pid], stat);
      el.textContent = v;
      const cell = el.closest('.cell');
      cell.querySelector('.minus').disabled = v === 0;
      if (stat === 'pf') { cell.classList.toggle('pf-warn', v === 4); cell.classList.toggle('pf-out', v >= 5); }
    }
    const s = scores(g);
    $('#scorebox').innerHTML = `
      <div class="sc team"><span class="sc-name">${esc(db.settings.teamName)}</span><span class="sc-val">${s.team}</span></div>
      ${db.settings.trackOpponent ? `<div class="sc opp"><span class="sc-name">${esc(g.opponent || 'Opp')}</span><span class="sc-val">${s.opp}</span>
        <div class="opp-btns">
          <button class="m" data-act="opp-minus" ${s.opp ? '' : 'disabled'} aria-label="Remove last opponent basket">−</button>
          <button data-act="opp-add" data-v="1">+1</button><button data-act="opp-add" data-v="2">+2</button><button data-act="opp-add" data-v="3">+3</button>
        </div></div>` : ''}`;
    let ph = '';
    for (let n = 1; n <= g.numPeriods; n++) {
      ph += `<button class="chip${n === g.period ? ' on' : ''}" data-act="period" data-n="${n}">${periodLabel(g, n)}</button>`;
    }
    const lastIsEmptyOT = g.numPeriods > regPeriods(g) && !g.events.some(e => e.q === g.numPeriods);
    if (lastIsEmptyOT) ph += `<button class="chip x" data-act="remove-ot" aria-label="Remove last overtime">✕</button>`;
    if (g.period === g.numPeriods) ph += `<button class="chip add" data-act="add-ot">+OT</button>`;
    $('#periods').innerHTML = ph;
    const corner = $('#corner');
    if (corner) corner.textContent = periodLabel(g, g.period);
    $('#undo-btn').disabled = !g.undo.length && !g.events.length;
  }
  function flash(cell) {
    if (!cell) return;
    cell.classList.remove('flash');
    void cell.offsetWidth;
    cell.classList.add('flash');
  }

  function playersModal(g) {
    const inGame = new Map(gamePlayers(g).map(p => [p.id, p]));
    const t = tally(g);
    const list = [
      ...db.roster.map(r => inGame.get(r.id) || { id: r.id, name: r.name, number: r.number, hidden: true, notInGame: true }),
      ...[...inGame.values()].filter(p => !db.roster.some(r => r.id === p.id)),
    ];
    openModal(`
      <h2>Players This Game</h2>
      <p class="hint" style="margin:0">Uncheck players who aren't playing. Their stats are kept if they have any.</p>
      <ul class="check-list">
        ${list.map(p => {
          const r = t[p.id];
          const has = r && Object.values(r).some(v => v > 0);
          return `<li><label>
            <input type="checkbox" data-change="toggle-player" value="${p.id}" ${p.hidden ? '' : 'checked'}>
            <span class="cl-num">${esc(p.number)}</span><span>${esc(p.name || 'Player')}</span>
            ${has ? `<span class="cl-extra">${r.pts} pts</span>` : ''}
          </label></li>`;
        }).join('')}
      </ul>
      <div class="modal-actions">
        <button class="btn" data-act="go" data-to="#/settings">Edit Roster</button>
        <button class="btn primary" data-act="close-modal">Done</button>
      </div>`);
  }

  // ================= Box score =================
  function boxColumns(g) {
    const s = db.settings;
    const all = tally(g);
    const any = k => Object.entries(all).some(([p, r]) => p !== 'opp' && r[k] > 0);
    const show = k => s.stats[k] || any(k);
    const misses = s.trackMisses || g.events.some(e => e.s === 'miss');
    const fgm = r => r.m2 + r.m3, fga = r => r.m2 + r.m3 + r.x2 + r.x3;
    const cols = [];
    if (show('pts') || misses) cols.push({ h: 'PTS', f: r => r.pts, cls: 'pts' });
    if (misses) {
      cols.push({ h: 'FG', f: r => `${fgm(r)}-${fga(r)}` });
      cols.push({ h: 'FG%', f: r => pct(fgm(r), fga(r)) });
      cols.push({ h: '3P', f: r => `${r.m3}-${r.m3 + r.x3}` });
      cols.push({ h: 'FT', f: r => `${r.m1}-${r.m1 + r.x1}` });
      cols.push({ h: 'FT%', f: r => pct(r.m1, r.m1 + r.x1) });
    } else if (show('pts')) {
      cols.push({ h: 'FGM', f: fgm, title: 'Field goals made (2s + 3s)' });
      cols.push({ h: '3PM', f: r => r.m3 });
      cols.push({ h: 'FTM', f: r => r.m1 });
    }
    if (show('oreb')) cols.push({ h: 'OREB', f: r => r.oreb });
    if (show('dreb')) cols.push({ h: 'DREB', f: r => r.dreb });
    if (show('oreb') || show('dreb')) cols.push({ h: 'REB', f: r => r.oreb + r.dreb });
    for (const k of ['ast', 'stl', 'blk', 'to', 'pf']) if (show(k)) cols.push({ h: STAT[k].short, f: r => r[k] });
    return cols;
  }
  function boxData(g, period) {
    const t = tally(g, period);
    const full = tally(g);
    const players = gamePlayers(g)
      .filter(p => !p.hidden || full[p.id])
      .map(p => ({ ...p, r: t[p.id] || blank() }));
    const total = blank();
    for (const p of players) for (const k in total) total[k] += p.r[k];
    return { players, total, cols: boxColumns(g) };
  }
  function periodScores(g) {
    const rows = [];
    for (let n = 1; n <= g.numPeriods; n++) rows.push({ label: periodLabel(g, n), ...scores(g, n) });
    return rows;
  }

  function renderBox(g) {
    const s = scores(g);
    const ps = periodScores(g);
    const { players, total, cols } = boxData(g, boxFilter);
    const team = db.settings.teamName;
    const filterLabel = boxFilter ? periodLabel(g, boxFilter) : 'Full Game';
    app.innerHTML = `
      <header class="bar">
        <button class="btn ghost" data-act="go" data-to="#/game/${g.id}">‹ Back to Game</button>
        <div class="bar-title" style="font-size:17px">Box Score</div>
        <div class="bar-actions box-actions">
          <button class="btn" data-act="share-text">Share Text</button>
          <button class="btn" data-act="export-csv">CSV</button>
          <button class="btn" data-act="print">Print / PDF</button>
          <button class="btn" data-act="export-game">Send Game File</button>
        </div>
      </header>
      <main class="page"><div class="page-inner" style="max-width:1100px">
        <div class="box-head">
          <div>
            <div class="box-title">${esc(team)} vs ${esc(g.opponent || 'Opponent')}</div>
            <div class="box-sub">${esc(fmtDate(g.date))}</div>
          </div>
          <div class="final">${s.hasOpp ? `${s.team} – ${s.opp} <span class="res-${resultOf(s)}">${resultOf(s)}</span>` : `${s.team} PTS`}</div>
        </div>

        <div class="table-wrap"><table class="box">
          <thead><tr><th class="name">Team</th>${ps.map(p => `<th>${p.label}</th>`).join('')}<th>Total</th></tr></thead>
          <tbody>
            <tr><td class="name"><b>${esc(team)}</b></td>${ps.map(p => `<td>${p.team}</td>`).join('')}<td class="pts">${s.team}</td></tr>
            ${s.hasOpp ? `<tr><td class="name"><b>${esc(g.opponent || 'Opponent')}</b></td>${ps.map(p => `<td>${p.opp}</td>`).join('')}<td><b>${s.opp}</b></td></tr>` : ''}
          </tbody>
        </table></div>

        <div class="filter-chips">
          <button class="chip${boxFilter === 0 ? ' on' : ''}" data-act="box-filter" data-n="0">Full Game</button>
          ${ps.map((p, i) => `<button class="chip${boxFilter === i + 1 ? ' on' : ''}" data-act="box-filter" data-n="${i + 1}">${p.label}</button>`).join('')}
        </div>

        <div class="table-wrap"><table class="box">
          <thead><tr><th>#</th><th class="name">Player · ${esc(filterLabel)}</th>${cols.map(c => `<th${c.title ? ` title="${c.title}"` : ''}>${c.h}</th>`).join('')}</tr></thead>
          <tbody>
            ${players.map(p => `<tr><td class="num">${esc(p.number)}</td><td class="name">${esc(p.name || 'Player')}</td>
              ${cols.map(c => `<td${c.cls ? ` class="${c.cls}"` : ''}>${c.f(p.r)}</td>`).join('')}</tr>`).join('')}
            <tr class="total"><td></td><td class="name">Team</td>${cols.map(c => `<td>${c.f(total)}</td>`).join('')}</tr>
          </tbody>
        </table></div>
      </div></main>`;
  }

  // ----- Exports -----
  function statLine(r, cols) {
    const parts = [];
    for (const c of cols) {
      const v = c.f(r);
      if (v === 0 || v === '–' || v === '0-0') continue;
      parts.push(`${v} ${c.h}`);
    }
    return parts.length ? parts.join(', ') : '—';
  }
  function boxText(g) {
    const s = scores(g);
    const team = db.settings.teamName;
    const opp = g.opponent || 'Opponent';
    const { players, total, cols } = boxData(g, 0);
    const lines = [];
    lines.push(s.hasOpp ? `${team} ${s.team}, ${opp} ${s.opp} (${resultOf(s)})` : `${team} vs ${opp}: ${s.team} PTS`);
    lines.push(fmtDate(g.date));
    lines.push(periodScores(g).map(p => `${p.label}: ${p.team}${s.hasOpp ? '-' + p.opp : ''}`).join(' · '));
    lines.push('');
    for (const p of players) lines.push(`${playerTag(p)}: ${statLine(p.r, cols)}`);
    lines.push('');
    lines.push(`Team: ${statLine(total, cols)}`);
    return lines.join('\n');
  }
  function boxCSV(g) {
    const q = v => {
      const str = String(v ?? '');
      return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
    };
    const row = a => a.map(q).join(',');
    const s = scores(g);
    const { players, total, cols } = boxData(g, 0);
    const out = [];
    out.push(row([db.settings.teamName + ' vs ' + (g.opponent || 'Opponent'), g.date]));
    out.push('');
    out.push(row(['#', 'Player', ...cols.map(c => c.h)]));
    for (const p of players) out.push(row([p.number, p.name, ...cols.map(c => c.f(p.r))]));
    out.push(row(['', 'Team', ...cols.map(c => c.f(total))]));
    out.push('');
    const ps = periodScores(g);
    out.push(row(['', 'Scoring', ...ps.map(p => p.label), 'Total']));
    out.push(row(['', db.settings.teamName, ...ps.map(p => p.team), s.team]));
    if (s.hasOpp) out.push(row(['', g.opponent || 'Opponent', ...ps.map(p => p.opp), s.opp]));
    // Excel formula-injection guard is unnecessary: values are numbers or user's own names.
    return out.join('\r\n');
  }
  async function shareFile(filename, mime, content) {
    const file = new File([content], filename, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: filename }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Saved ' + filename);
  }
  async function shareText(text) {
    if (navigator.share) {
      try { await navigator.share({ text }); return; }
      catch (e) { if (e && e.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(text); toast('Box score copied to clipboard'); }
    catch { toast('Sharing not available on this device'); }
  }
  const gameFileName = (g, ext) => `${g.date || 'game'}-${slug(g.opponent)}.${ext}`;
  function exportGame(g) {
    const players = gamePlayers(g);
    const payload = { type: 'bstat-game', version: 1, exported: new Date().toISOString(), team: db.settings.teamName, game: { ...g, players } };
    shareFile(gameFileName(g, 'json'), 'application/json', JSON.stringify(payload, null, 1));
  }
  function exportBackup() {
    const payload = { type: 'bstat-backup', version: 1, exported: new Date().toISOString(), data: db };
    shareFile(`stat-tracker-backup-${today()}.json`, 'application/json', JSON.stringify(payload));
  }
  async function importFile(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch { alert("That file couldn't be read. Choose a Stat Tracker .json file."); return; }
    if (data && data.type === 'bstat-game' && data.game && Array.isArray(data.game.events)) {
      const g = migrate({ games: [data.game] }).games[0];
      const existing = getGame(g.id);
      if (existing && !confirm(`This game (vs ${g.opponent || 'Opponent'}, ${fmtDate(g.date)}) is already here. Replace it with the imported copy?`)) return;
      // Bring in any players we don't have yet so names stay editable here.
      for (const p of g.players) {
        if (!db.roster.some(r => r.id === p.id) && db.roster.length < MAX_PLAYERS && !p.hidden) {
          const same = db.roster.find(r => r.name === p.name && String(r.number) === String(p.number));
          if (!same) db.roster.push({ id: p.id, name: p.name, number: p.number, active: true });
        }
      }
      db.games = db.games.filter(x => x.id !== g.id);
      db.games.push(g);
      save();
      toast('Game imported');
      location.hash = '#/box/' + g.id;
      route();
    } else if (data && data.type === 'bstat-roster' && Array.isArray(data.players)) {
      rosterImportModal(rosterFileToText(data), data.teamName);
    } else if (data && data.type === 'bstat-backup' && data.data) {
      const n = (data.data.games || []).length;
      if (!confirm(`Replace ALL data on this device with this backup (${n} game${n === 1 ? '' : 's'})? This can't be undone.`)) return;
      db = migrate(data.data);
      save();
      toast('Backup restored');
      location.hash = '#/';
      route();
    } else {
      alert("That isn't a Stat Tracker game or backup file.");
    }
  }

  // ================= Roster import / export =================
  // Accepts one player per line: "23 Jordan", "#23 Jordan Smith", "23, Jordan", "Jordan, 23", "Jordan 23" or just "Jordan".
  function parseRosterText(text) {
    const out = [];
    for (let line of String(text || '').split(/\r?\n/)) {
      line = line.replace(/"/g, '').replace(/\s+/g, ' ').trim();
      if (!line || /^(#|no\.?|num(ber)?|jersey)?\s*[,;\t ]\s*(name|player)/i.test(line) || /^(name|player)s?\s*[,;\t ]\s*(#|no\.?|num(ber)?|jersey)$/i.test(line)) continue;
      let m, number = '', name = line;
      if ((m = line.match(/^#?\s*(\d{1,3})\s*[,;:.\-–\t ]\s*(.+)$/))) { number = m[1]; name = m[2]; }
      else if ((m = line.match(/^(.+?)\s*[,;\t ]\s*#?(\d{1,3})$/))) { name = m[1]; number = m[2]; }
      name = name.replace(/\s*[,;\t]\s*/g, ' ').trim();
      if (name || number) out.push({ name, number });
    }
    return out;
  }
  const rosterFileToText = data => (data.players || []).map(p => `${p.number ?? ''} ${p.name ?? ''}`.trim()).join('\n');
  function rosterImportModal(prefill = '', fileTeamName = '') {
    const hasRoster = db.roster.length > 0;
    openModal(`
      <h2>Import Roster</h2>
      <p class="hint" style="margin:0">Paste one player per line with number and name, such as <b>23 Jordan</b> or <b>23, Jordan Smith</b>.
        You can also load a roster file, CSV or text file.</p>
      <textarea id="roster-text" rows="8" placeholder="3 Jordan&#10;5 Ava&#10;10 Marcus" autocapitalize="words" autocomplete="off">${esc(prefill)}</textarea>
      <div id="roster-preview" class="hint" style="margin:0"></div>
      ${fileTeamName ? `<label class="toggle" style="padding:0;border:0"><span>Use team name “${esc(fileTeamName)}”</span>
        <input type="checkbox" id="roster-team" value="${esc(fileTeamName)}" ${db.settings.teamName === 'My Team' ? 'checked' : ''}></label>` : ''}
      ${hasRoster ? `<span class="seg">
          <label><input type="radio" name="rmode" value="replace" checked>Replace roster</label>
          <label><input type="radio" name="rmode" value="add">Add to roster</label>
        </span>` : ''}
      <div class="modal-actions" style="justify-content:space-between">
        <button class="btn" data-act="roster-file">Choose File…</button>
        <span class="row-btns">
          <button class="btn" data-act="close-modal">Cancel</button>
          <button class="btn primary" data-act="roster-apply" id="roster-apply">Import</button>
        </span>
      </div>`);
    updateRosterPreview();
    if (!prefill) $('#roster-text').focus();
  }
  function updateRosterPreview() {
    const el = $('#roster-preview'); if (!el) return;
    const list = parseRosterText($('#roster-text').value);
    const add = $('input[name="rmode"]:checked')?.value === 'add';
    const room = MAX_PLAYERS - (add ? db.roster.length : 0);
    $('#roster-apply').disabled = !list.length;
    if (!list.length) { el.textContent = 'No players yet.'; return; }
    el.innerHTML = `<b>${list.length} player${list.length === 1 ? '' : 's'}:</b> ` +
      esc(list.slice(0, 15).map(p => (p.number ? '#' + p.number + ' ' : '') + (p.name || '?')).join(', ')) +
      (list.length > room ? `<br><span style="color:var(--danger)">Only ${Math.max(room, 0)} more will fit (roster max is ${MAX_PLAYERS}).</span>` : '');
  }
  async function loadRosterFile(file) {
    const text = await file.text();
    let data = null;
    try { data = JSON.parse(text); } catch { /* plain text / CSV */ }
    let lines = text, team = '';
    if (data && typeof data === 'object') {
      const players = data.type === 'bstat-roster' ? data.players
        : data.type === 'bstat-backup' ? data.data?.roster
        : data.type === 'bstat-game' ? data.game?.players : null;
      if (!Array.isArray(players)) { alert("That file doesn't contain a roster."); return; }
      lines = rosterFileToText({ players });
      team = data.teamName || data.data?.settings?.teamName || data.team || '';
    }
    rosterImportModal(lines, team && team !== db.settings.teamName ? team : '');
  }
  function applyRosterImport() {
    const list = parseRosterText($('#roster-text').value);
    if (!list.length) return;
    const add = $('input[name="rmode"]:checked')?.value === 'add';
    const norm = s => String(s || '').trim().toLowerCase();
    const old = db.roster;
    const next = add ? [...old] : [];
    let skipped = 0;
    for (const p of list) {
      if (add && next.some(r => norm(r.name) === norm(p.name) && String(r.number) === String(p.number))) continue;
      if (next.length >= MAX_PLAYERS) { skipped++; continue; }
      // Reuse an existing player's id when the name matches, so past games stay linked.
      const match = !add && old.find(r => norm(r.name) === norm(p.name) && !next.includes(r));
      next.push(match ? { ...match, number: p.number, name: p.name } : { id: uid(), name: p.name, number: p.number, active: true });
    }
    db.roster = next;
    const team = $('#roster-team');
    if (team && team.checked) db.settings.teamName = team.value;
    save();
    closeModal();
    route();
    toast(`Roster imported: ${next.length} player${next.length === 1 ? '' : 's'}` + (skipped ? ` (${skipped} didn't fit)` : ''));
  }
  function exportRoster() {
    const payload = {
      type: 'bstat-roster', version: 1, exported: new Date().toISOString(), teamName: db.settings.teamName,
      players: db.roster.map(r => ({ number: r.number, name: r.name, active: r.active !== false })),
    };
    shareFile(`${slug(db.settings.teamName)}-roster.json`, 'application/json', JSON.stringify(payload, null, 1));
  }

  // ================= Settings =================
  function renderSettings() {
    const s = db.settings;
    const full = db.roster.length >= MAX_PLAYERS;
    app.innerHTML = `
      <header class="bar">
        <div class="bar-title" style="font-size:17px">Team &amp; Settings
          <span id="saved-ind" class="saved-ind">Saves automatically</span></div>
        <button class="btn primary" data-act="settings-done">Done</button>
      </header>
      <main class="page"><div class="page-inner">
        <section class="card">
          <label class="field">Team name <input type="text" data-setting="teamName" value="${esc(s.teamName)}" autocomplete="off"></label>
        </section>

        <section class="card">
          <h2>Roster <span class="hint">(${db.roster.length}/${MAX_PLAYERS})</span></h2>
          <p class="hint">Inactive players start unchecked when you create a new game. You can show or hide anyone during a game with <b>Players</b>.</p>
          <ul class="roster">
            ${db.roster.map(p => `<li class="roster-row" data-id="${p.id}">
              <input type="text" class="r-num" data-field="number" value="${esc(p.number)}" placeholder="#" inputmode="numeric" maxlength="3" aria-label="Number">
              <input type="text" class="r-name" data-field="name" value="${esc(p.name)}" placeholder="Player name" autocomplete="off" aria-label="Name">
              <label class="r-active"><input type="checkbox" data-field="active" ${p.active !== false ? 'checked' : ''}> Active</label>
              <button class="icon-btn" data-act="del-player" aria-label="Remove player">✕</button>
            </li>`).join('')}
          </ul>
          <div class="row-btns">
            <button class="btn primary" data-act="add-player" ${full ? 'disabled' : ''}>+ Add Player</button>
            ${db.roster.length > 1 ? `<button class="btn" data-act="sort-roster">Sort by Number</button>` : ''}
            <button class="btn" data-act="roster-import">Import Roster</button>
            ${db.roster.length ? `<button class="btn" data-act="roster-export">Export Roster</button>` : ''}
          </div>
        </section>

        <section class="card">
          <h2>Stats to Track</h2>
          <p class="hint">Hidden stats are removed from the game screen. Stats already recorded still show in the box score.</p>
          <div class="toggle-list">
            ${TOGGLEABLE.map(k => `<label class="toggle"><span>${STAT[k].label}</span>
              <input type="checkbox" data-setting="stats.${k}" ${s.stats[k] ? 'checked' : ''}></label>`).join('')}
          </div>
        </section>

        <section class="card">
          <h2>Game Options</h2>
          <div class="toggle-list">
            <label class="toggle"><span>Track missed shots<small>Adds a Missed Shots row (FT, 2, 3) for shooting percentages.</small></span>
              <input type="checkbox" data-setting="trackMisses" ${s.trackMisses ? 'checked' : ''}></label>
            <label class="toggle"><span>Track opponent score<small>Adds a small opponent score with +1 / +2 / +3 buttons.</small></span>
              <input type="checkbox" data-setting="trackOpponent" ${s.trackOpponent ? 'checked' : ''}></label>
            <div class="toggle"><span>Game format<small>Applies to new games.</small></span>
              <span class="seg">
                <label><input type="radio" name="pt" data-setting="periodType" value="quarters" ${s.periodType !== 'halves' ? 'checked' : ''}>Quarters</label>
                <label><input type="radio" name="pt" data-setting="periodType" value="halves" ${s.periodType === 'halves' ? 'checked' : ''}>Halves</label>
              </span></div>
          </div>
        </section>

        <section class="card">
          <h2>Backup &amp; Transfer</h2>
          <p class="hint">Data is saved on this device only. To move games to another iPad or iPhone, send a backup (or a single game from its box score) and import it there.</p>
          <div class="row-btns">
            <button class="btn" data-act="export-backup">Export Backup</button>
            <button class="btn" data-act="import">Import Game or Backup</button>
            <button class="btn danger" data-act="erase-all">Erase All Data</button>
          </div>
        </section>

        <div class="settings-done">
          <p class="hint" style="margin:0">✓ Changes save automatically as you type.</p>
          <button class="btn primary block" data-act="settings-done">${doneLabel()}</button>
        </div>
      </div></main>`;
  }
  // Where "Done" on the settings page returns to.
  let returnTo = '#/';
  const doneLabel = () => (/^#\/game\//.test(returnTo) ? 'Done — Back to Game' : /^#\/box\//.test(returnTo) ? 'Done — Back to Box Score' : 'Done');
  let savedTimer = null;
  function flashSaved() {
    const el = $('#saved-ind');
    if (!el) return;
    el.textContent = '✓ Saved';
    el.classList.add('on');
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => { el.textContent = 'Saves automatically'; el.classList.remove('on'); }, 1500);
  }

  // ================= Event handling =================
  const current = () => (gameId ? getGame(gameId) : null);
  const actions = {
    go: el => { location.hash = el.dataset.to; },
    'settings-done': () => { location.hash = returnTo; },
    'close-modal': () => closeModal(),
    'new-game': () => newGameModal(),
    'delete-game': el => {
      const g = getGame(el.dataset.id);
      if (!g) return;
      if (!confirm(`Delete the game vs ${g.opponent || 'Opponent'} on ${fmtDate(g.date)}? This can't be undone.`)) return;
      db.games = db.games.filter(x => x.id !== g.id);
      save();
      renderGames();
    },

    // live game
    add: el => {
      const g = current(); const cell = el.closest('.cell');
      const e = addEvent(g, cell.dataset.pid, cell.dataset.stat, Number(el.dataset.v));
      updateGame(g); flash(cell); toast(describe(g, e), true);
    },
    minus: el => {
      const g = current(); const cell = el.closest('.cell');
      const e = removeLast(g, cell.dataset.pid, cell.dataset.stat);
      if (!e) return;
      updateGame(g); flash(cell); toast('Removed ' + describe(g, e), true);
    },
    'opp-add': el => {
      const g = current();
      const e = addEvent(g, 'opp', 'pts', Number(el.dataset.v));
      updateGame(g); toast(describe(g, e), true);
    },
    'opp-minus': () => {
      const g = current();
      const e = removeLast(g, 'opp', 'pts');
      if (e) { updateGame(g); toast('Removed ' + describe(g, e), true); }
    },
    undo: () => {
      const g = current(); if (!g) return;
      const res = undo(g);
      if (!res) { toast('Nothing to undo'); return; }
      if (view === 'game') {
        updateGame(g);
        flash($(`.cell[data-pid="${res.e.p}"][data-stat="${res.e.s}"]`));
      } else route();
      toast(res.text);
    },
    period: el => { const g = current(); g.period = Number(el.dataset.n); save(); updateGame(g); },
    'add-ot': () => {
      const g = current(); g.numPeriods += 1; g.period = g.numPeriods; save(); updateGame(g);
      toast(periodLabel(g, g.period) + ' started');
    },
    'remove-ot': () => {
      const g = current();
      if (g.numPeriods <= regPeriods(g) || g.events.some(e => e.q === g.numPeriods)) return;
      g.numPeriods -= 1; g.period = Math.min(g.period, g.numPeriods); save(); updateGame(g);
    },
    players: () => playersModal(current()),

    // box score
    'box-filter': el => { boxFilter = Number(el.dataset.n); renderBox(current()); },
    'share-text': () => shareText(boxText(current())),
    'export-csv': () => { const g = current(); shareFile(gameFileName(g, 'csv'), 'text/csv', boxCSV(g)); },
    print: () => window.print(),
    'export-game': () => exportGame(current()),

    // settings
    'add-player': () => {
      if (db.roster.length >= MAX_PLAYERS) return;
      db.roster.push({ id: uid(), name: '', number: '', active: true });
      save(); renderSettings();
      const rows = $$('.roster-row');
      rows[rows.length - 1].querySelector('.r-num').focus();
    },
    'del-player': el => {
      const id = el.closest('.roster-row').dataset.id;
      const p = db.roster.find(r => r.id === id);
      if (!confirm(`Remove ${playerTag(p).trim() || 'this player'} from the roster? Stats in past games are kept.`)) return;
      db.roster = db.roster.filter(r => r.id !== id);
      save(); renderSettings();
    },
    'sort-roster': () => { db.roster.sort(numSort); save(); renderSettings(); },
    'export-backup': () => exportBackup(),
    'roster-import': () => rosterImportModal(),
    'roster-export': () => exportRoster(),
    'roster-file': () => { const inp = $('#roster-input'); inp.value = ''; inp.click(); },
    'roster-apply': () => applyRosterImport(),
    import: () => { const inp = $('#import-input'); inp.value = ''; inp.click(); },
    'erase-all': () => {
      if (!confirm('Erase ALL games, roster and settings on this device? Export a backup first if you want to keep anything.')) return;
      if (!confirm('Are you sure? This cannot be undone.')) return;
      db = defaults(); save(); location.hash = '#/'; route();
    },
  };

  document.addEventListener('click', e => {
    const el = e.target.closest('[data-act]');
    if (!el || el.disabled) return;
    const fn = actions[el.dataset.act];
    if (fn) { e.preventDefault(); fn(el, e); }
  });

  document.addEventListener('submit', e => {
    if (e.target.id === 'new-game-form') { e.preventDefault(); createGame(e.target); }
  });

  function setSetting(path, value) {
    const parts = path.split('.');
    let o = db.settings;
    while (parts.length > 1) o = o[parts.shift()];
    o[parts[0]] = value;
    save();
  }

  document.addEventListener('input', e => {
    const el = e.target;
    if (el.id === 'roster-text') { updateRosterPreview(); return; }
    if (el.dataset.setting === 'teamName') { setSetting('teamName', el.value); return; }
    const row = el.closest('.roster-row');
    if (row && (el.dataset.field === 'name' || el.dataset.field === 'number')) {
      const p = db.roster.find(r => r.id === row.dataset.id);
      if (p) { p[el.dataset.field] = el.dataset.field === 'number' ? el.value.trim() : el.value; save(); }
    }
  });

  document.addEventListener('change', e => {
    const el = e.target;
    if (el.dataset.setting && el.dataset.setting !== 'teamName') {
      setSetting(el.dataset.setting, el.type === 'checkbox' ? el.checked : el.value);
      return;
    }
    if (el.dataset.setting === 'teamName') {
      if (!el.value.trim()) { el.value = 'My Team'; setSetting('teamName', 'My Team'); }
      return;
    }
    const row = el.closest('.roster-row');
    if (row && el.dataset.field === 'active') {
      const p = db.roster.find(r => r.id === row.dataset.id);
      if (p) { p.active = el.checked; save(); }
      return;
    }
    if (el.dataset.change === 'toggle-player') {
      const g = current();
      const r = db.roster.find(x => x.id === el.value);
      let p = g.players.find(x => x.id === el.value);
      if (!p && r) { p = { id: r.id, name: r.name, number: r.number, hidden: true }; g.players.push(p); }
      if (p) { p.hidden = !el.checked; save(); renderGame(g); }
      return;
    }
    if (el.id === 'import-input' && el.files && el.files[0]) importFile(el.files[0]);
    if (el.id === 'roster-input' && el.files && el.files[0]) loadRosterFile(el.files[0]);
    if (el.name === 'rmode') updateRosterPreview();
  });

  // Keyboard: Cmd/Ctrl+Z undoes during a game (handy with a keyboard case).
  document.addEventListener('keydown', e => {
    if (view === 'game' && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !modal.open) {
      e.preventDefault(); actions.undo();
    }
  });

  route();
})();
