'use strict';
(() => {
  // ================= Constants =================
  const APP_VERSION = 16; // keep in sync with VERSION in sw.js
  const STORE_KEY = 'bstat.v1';
  const MAX_PLAYERS = 15;
  const MAX_SCOUT = 20; // players in one scouting game
  const UNDO_LIMIT = 200;

  // Order here = row order in the live grid.
  const STATS = [
    { key: 'pts',  label: 'Points',       short: 'PTS',  kind: 'shot', setting: 'Points' },
    { key: 'miss', label: 'Missed',       short: 'MISS', kind: 'miss' },
    { key: 'oreb', label: 'Off Reb',      short: 'OREB', setting: 'Offensive Rebounds' },
    { key: 'dreb', label: 'Def Reb',      short: 'DREB', setting: 'Defensive Rebounds' },
    { key: 'ast',  label: 'Assists',      short: 'AST' },
    { key: 'stl',  label: 'Steals',       short: 'STL' },
    { key: 'blk',  label: 'Blocks',       short: 'BLK' },
    { key: 'to',   label: 'Turnovers',    short: 'TO' },
    { key: 'pf',   label: 'Fouls',        short: 'PF' },
  ];
  const STAT = Object.fromEntries(STATS.map(s => [s.key, s]));
  const TOGGLEABLE = ['pts', 'oreb', 'dreb', 'ast', 'stl', 'blk', 'to', 'pf'];

  const defaults = () => ({
    version: 2,
    settings: {
      teamName: 'My Team',
      stats: { pts: true, oreb: true, dreb: true, ast: true, stl: true, blk: true, to: false, pf: false },
      trackMisses: false,         // our games: Missed row (FT, 2PT, 3PT)
      trackMissesScouting: true,  // scouting games: same, on by default
      trackOpponent: false,
      chartShots: false,        // our games: tap a half court to record where 2s and 3s were taken
      chartShotsScouting: true, // scouting games: same, on by default (that's what film study is for)
      periodType: 'quarters',
      theme: 'auto',
      accent: '',     // team color (hex); '' = default orange
      logo: '',       // data URL
      logoColor: '',  // main color found in the logo
      iconStyle: 'ball', // app icon: 'ball' (team color) or 'logo'
    },
    roster: [],
    games: [],
  });

  // ================= Icons (stroke icons, 24px grid) =================
  const ICONS = {
    back: '<path d="m15 18-6-6 6-6"/>',
    undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>',
    table: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 9h18M3 15h18M9 3v18"/>',
    gear: '<path d="M20 7h-9M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    minus: '<path d="M5 12h14"/>',
    share: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7"/><path d="m16 6-4-4-4 4"/><path d="M12 2v13"/>',
    download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>',
    upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/>',
    printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8" rx="1"/>',
    file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
    trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
    x: '<path d="M18 6 6 18M6 6l12 12"/>',
    move: '<path d="m8 8-4 4 4 4"/><path d="m16 8 4 4-4 4"/><path d="M4 12h16"/>',
    grip: '<circle cx="9" cy="6" r="1.2"/><circle cx="15" cy="6" r="1.2"/><circle cx="9" cy="12" r="1.2"/><circle cx="15" cy="12" r="1.2"/><circle cx="9" cy="18" r="1.2"/><circle cx="15" cy="18" r="1.2"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    sort: '<path d="M11 5h10M11 12h7M11 19h4"/><path d="m3 16 3 3 3-3M6 5v14"/>',
    chart: '<path d="M3 3v18h18"/><path d="M8 16v-5M13 16V7M18 16v-8"/>',
    image: '<rect x="3" y="3" width="18" height="18" rx="3"/><circle cx="9" cy="9" r="2"/><path d="m21 15-5-5L5 21"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    unlock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 7.75-1.4"/>',
    target: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.2"/>',
  };
  const ic = name => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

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
  const numTag = n => (n === '' || n == null ? '<small>–</small>' : `<small>#</small>${esc(n)}`);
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
    d.games.forEach(g => {
      g.events ||= []; g.undo ||= []; g.players ||= [];
      // v2: games are 'ours' (default) or 'scouting'; events may carry x/y, players may carry a note.
      g.gameType = g.gameType === 'scouting' ? 'scouting' : 'ours';
    });
    d.version = 2;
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
  const isScouting = g => g?.gameType === 'scouting';
  // Whose stats the game tracks: my team, or the team being scouted.
  const teamLabel = g => (isScouting(g) ? g.opponent || 'Scouted team' : db.settings.teamName);
  const oppLabel = g => (isScouting(g) ? 'Opponent' : g.opponent || 'Opponent');
  const gameTitleText = g => (isScouting(g) ? 'Scouting: ' + (g.opponent || 'Opponent') : 'vs ' + (g.opponent || 'Opponent'));
  const gameTitle = g => (isScouting(g) ? `<span class="scout-tag">Scouting:</span> ${esc(g.opponent || 'Opponent')}` : `vs ${esc(g.opponent || 'Opponent')}`);
  // Game keeps a snapshot of each player; live roster data wins when it still exists.
  // Scouting games have their own players and never touch the roster.
  function gamePlayers(g) {
    if (isScouting(g)) return g.players;
    return g.players.map(sp => {
      const r = db.roster.find(x => x.id === sp.id);
      if (r) { sp.name = r.name; sp.number = r.number; }
      return sp;
    });
  }
  const visiblePlayers = g => gamePlayers(g).filter(p => !p.hidden);
  const hasNum = p => p.number !== '' && p.number != null;
  // A scouting player may be just a number ("#22"); otherwise fall back to "Player".
  const playerTag = p => (hasNum(p) ? '#' + p.number + ' ' : '') + (p.name || (hasNum(p) ? '' : 'Player'));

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
    const shot = v => (v === 1 ? 'FT' : v + 'PT');
    let what;
    if (e.s === 'pts') what = shot(e.v);
    else if (e.s === 'miss') what = 'Missed ' + shot(e.v);
    else what = STAT[e.s].label;
    return `${who} · ${what}`;
  }

  function pushUndo(g, entry) {
    g.undo.push(entry);
    if (g.undo.length > UNDO_LIMIT) g.undo.splice(0, g.undo.length - UNDO_LIMIT);
  }
  function addEvent(g, p, s, v, extra) {
    const e = { id: uid(), p, s, v, q: g.period, t: Date.now(), ...extra };
    g.events.push(e);
    pushUndo(g, { type: 'add', id: e.id });
    save();
    return e;
  }
  function removeLast(g, p, s, q = 0) {
    for (let i = g.events.length - 1; i >= 0; i--) {
      const e = g.events[i];
      if (e.p === p && e.s === s && (!q || e.q === q)) {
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

  // ================= Court (high school half court, measured in feet) =================
  // Shot spots are stored normalized on the event: x = 0 (left sideline) → 1 (right sideline)
  // across 50 ft, y = 0 (baseline) → 1 (half-court line) over 42 ft. The basket is at x 0.5, y 0.125.
  const COURT = {
    W: 50, L: 42,        // half court: 50 ft wide, 42 ft from baseline to half-court line
    rimX: 25, rimY: 5.25, // rim center: backboard 4 ft from baseline + 15 in
    three: 19.75,        // 3-point line 19 ft 9 in from the rim center (straight down to the baseline at the corners)
    laneL: 19, laneR: 31, // lane 12 ft wide
    ftY: 19,             // free-throw line 15 ft from the backboard
    cornerY: 10,         // a 3 taken within 10 ft of the baseline counts as a corner 3
  };
  const COURT_INFO = { units: 'normalized', widthFt: COURT.W, lengthFt: COURT.L, basket: { x: 0.5, y: COURT.rimY / COURT.L }, origin: 'x 0 = left sideline, y 0 = baseline under the basket, y 1 = half-court line' };
  const toFt = e => [e.x * COURT.W, e.y * COURT.L];
  const isLocated = e => e.x != null && e.y != null && (e.s === 'pts' || e.s === 'miss') && e.v > 1;
  // Feet past the 3-point line (negative = inside the arc).
  function pastArc(fx, fy) {
    const dx = fx - COURT.rimX, dy = fy - COURT.rimY;
    return (dy <= 0 ? Math.abs(dx) : Math.hypot(dx, dy)) - COURT.three;
  }
  const ZONES = [['paint', 'At rim / paint'], ['mid', 'Midrange'], ['c3', 'Corner 3'], ['w3', 'Wing / top 3']];
  // The shot's value decides 2 vs 3; the spot decides which kind of 2 or 3.
  function zoneOf(e) {
    const [fx, fy] = toFt(e);
    if (e.v === 3) return fy < COURT.cornerY ? 'c3' : 'w3';
    return fx >= COURT.laneL && fx <= COURT.laneR && fy <= COURT.ftY ? 'paint' : 'mid';
  }
  const zoneName = k => (ZONES.find(z => z[0] === k) || [, ''])[1];
  const r2 = n => Math.round(n * 100) / 100;
  function shotDot(e) {
    const [fx, fy] = toFt(e);
    return e.s === 'pts'
      ? `<circle class="dot made" cx="${r2(fx)}" cy="${r2(fy)}" r=".85"/>`
      : `<circle class="dot miss" cx="${r2(fx)}" cy="${r2(fy)}" r=".7"/>`;
  }
  // Area inside the 3-point line, and everything behind it (court minus that area).
  const ARC_INSIDE = 'M5.25 0V5.25A19.75 19.75 0 0 0 44.75 5.25V0Z';
  const ARC_OUTSIDE = 'M0 0H50V42H0Z' + ARC_INSIDE;
  function courtSVG(inner = '', attrs = '', under = '') {
    return `<svg class="court" viewBox="-0.6 -0.6 51.2 43.2" preserveAspectRatio="xMidYMid meet" ${attrs}>
      <rect class="c-floor" x="0" y="0" width="50" height="42"/>
      <rect class="c-paint" x="19" y="0" width="12" height="19"/>
      ${under}
      <g class="c-lines">
        <rect x="0" y="0" width="50" height="42"/>
        <rect x="19" y="0" width="12" height="19"/>
        <path d="M19 19A6 6 0 0 0 31 19"/>
        <path class="c-dash" d="M19 19A6 6 0 0 1 31 19"/>
        <path d="M5.25 0V5.25A19.75 19.75 0 0 0 44.75 5.25V0"/>
        <path d="M19 42A6 6 0 0 1 31 42"/>
        <path d="M19 7h-.7M31 7h.7M19 11h-.7M31 11h.7M19 14h-.7M31 14h.7"/>
        <path class="c-board" d="M22 4H28"/>
        <circle cx="25" cy="5.25" r=".75"/>
      </g>
      ${inner}
    </svg>`;
  }

  // ================= UI infrastructure =================
  const app = $('#app');
  const modal = $('#modal');
  const toastEl = $('#toast');
  let view = 'games';
  let gameId = null;
  let boxFilter = 0;
  let boxTab = 'box';    // box score screen: 'box' or 'chart'
  let chartPlayer = '';  // shot chart: '' = all players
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
  const wantAwake = () => view === 'game' && !(gameId && getGame(gameId)?.final);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && wantAwake()) keepAwake(true);
  });
  window.addEventListener('pageshow', () => { if (wantAwake()) keepAwake(true); });
  // Some browsers only grant the lock right after a tap, and iOS can drop it silently: re-ask on taps.
  document.addEventListener('pointerdown', () => { if (!wakeLock && wantAwake()) keepAwake(true); }, { passive: true });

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
      if (gameId !== id) { boxFilter = 0; boxTab = 'box'; chartPlayer = ''; }
      gameId = id;
      view === 'game' ? renderGame(g) : renderBox(g);
    } else if (view === 'settings') renderSettings();
    else if (view === 'season') renderSeason();
    else { view = 'games'; renderGames(); }
    if (view !== 'game') arranging = false;
    keepAwake(wantAwake());
  }
  window.addEventListener('hashchange', route);

  // ================= Games list =================
  function renderGames() {
    const games = [...db.games].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.created - a.created);
    const noRoster = db.roster.length === 0;
    app.innerHTML = `
      <header class="bar">
        <div class="bar-title brand">${logoImg('lg')}<span>${esc(db.settings.teamName)}</span></div>
        <div class="bar-actions">
          ${db.games.length ? `<button class="btn" data-act="go" data-to="#/season" aria-label="Season stats">${ic('chart')}<span>Season</span></button>` : ''}
          <button class="btn" data-act="go" data-to="#/settings" aria-label="Team and settings">${ic('gear')}<span>Team &amp; Settings</span></button>
          <button class="btn primary" data-act="new-game" ${noRoster ? 'disabled' : ''}>${ic('plus')}<span>New Game</span></button>
        </div>
      </header>
      <main class="page"><div class="page-inner">
        ${noRoster ? `<div class="empty"><span class="big">Welcome to Bench Book</span>Start by adding your players.
            <div class="row-btns">
              <button class="btn primary" data-act="go" data-to="#/settings">Set Up Roster</button>
              <button class="btn" data-act="roster-import">${ic('upload')}<span>Import Roster</span></button>
            </div></div>` : ''}
        ${games.length ? `<ul class="game-list">${games.map(gameRow).join('')}</ul>`
          : noRoster ? '' : `<div class="empty"><span class="big">No games yet</span>Tap <b>New Game</b> to start tracking.</div>`}
      </div></main>`;
  }
  function topScorer(g) {
    const t = tally(g);
    const ps = gamePlayers(g).map(p => ({ p, pts: t[p.id]?.pts || 0 })).filter(x => x.pts > 0);
    if (!ps.length) return '';
    const best = Math.max(...ps.map(x => x.pts));
    const leaders = ps.filter(x => x.pts === best);
    const names = leaders.length > 2 ? `${leaders.length} players` : leaders.map(x => esc(x.p.name || playerTag(x.p))).join(' & ');
    return `<div class="gc-top"><span class="gc-top-lbl">Top scorer</span> ${names} · <b>${best}</b></div>`;
  }
  function gameRow(g) {
    const s = scores(g);
    const score = s.hasOpp
      ? `<span>${s.team}–${s.opp}</span><span class="badge ${resultOf(s)}">${resultOf(s)}</span>`
      : `<span>${s.team}</span><span class="lbl">pts</span>`;
    return `<li class="game-card">
      <button class="game-open" data-act="go" data-to="#/game/${g.id}">
        <div class="gc-opp">${gameTitle(g)}</div>
        <div class="gc-date">${esc(fmtDate(g.date))}${g.final ? ' · <span class="gc-final">Final</span>' : ''}</div>
        ${topScorer(g)}
        <div class="gc-score">${score}</div>
      </button>
      <button class="icon-btn" data-act="go" data-to="#/box/${g.id}" aria-label="Box score" title="Box score">${ic('table')}</button>
      <button class="icon-btn plain danger" data-act="delete-game" data-id="${g.id}" aria-label="Delete game" title="Delete game">${ic('trash')}</button>
    </li>`;
  }

  function newGameModal() {
    const players = [...db.roster];
    openModal(`
      <form id="new-game-form">
        <div class="modal-body" style="padding:0">
          <h2>New Game</h2>
          <span class="seg gtype">
            <label><input type="radio" name="gtype" value="ours" checked>Our game</label>
            <label><input type="radio" name="gtype" value="scouting">Scouting</label>
          </span>
          <label class="field">Date <input type="date" name="date" value="${today()}" required></label>
          <label class="field"><span id="ng-opp-lbl">Opponent</span> <input type="text" name="opponent" placeholder="e.g. Eagles" autocomplete="off"></label>
          <div class="field" id="ng-ours">Who's playing?
            <ul class="check-list">
              ${players.map(p => `<li><label>
                <input type="checkbox" name="p" value="${p.id}" ${p.active !== false ? 'checked' : ''}>
                <span class="cl-num">${numTag(p.number)}</span><span>${esc(p.name || 'Player')}</span>
              </label></li>`).join('')}
            </ul>
          </div>
          <label class="field" id="ng-scout" hidden>Their players · one per line, number first (name optional)
            <textarea class="ta" name="scoutPlayers" rows="5" placeholder="22 Swander&#10;3&#10;10 Miller" autocapitalize="words" autocomplete="off"></textarea>
            <span class="hint" style="margin:0;font-weight:400">Scouting players stay in this game only and are never added to your roster or season stats.</span>
          </label>
          <div class="modal-actions">
            <button type="button" class="btn" data-act="close-modal">Cancel</button>
            <button type="submit" class="btn primary">Start Game</button>
          </div>
        </div>
      </form>`);
  }
  function createGame(form) {
    const fd = new FormData(form);
    const scouting = fd.get('gtype') === 'scouting';
    const playing = new Set(fd.getAll('p'));
    let players;
    if (scouting) {
      players = parseScoutText(fd.get('scoutPlayers')).slice(0, MAX_SCOUT)
        .map(p => ({ id: uid(), name: p.name, number: p.number, hidden: false }));
      if (!players.length) { alert('Add at least one player, such as “22 Swander” or just “22”.'); return; }
    } else {
      players = db.roster.map(r => ({ id: r.id, name: r.name, number: r.number, hidden: !playing.has(r.id) }));
    }
    const g = {
      id: uid(), created: Date.now(),
      gameType: scouting ? 'scouting' : 'ours',
      date: fd.get('date') || today(),
      opponent: String(fd.get('opponent') || '').trim(),
      periodType: db.settings.periodType,
      period: 1, numPeriods: db.settings.periodType === 'halves' ? 2 : 4,
      players,
      events: [], undo: [],
    };
    db.games.push(g);
    save();
    location.hash = '#/game/' + g.id;
  }

  // ================= Live game =================
  // Missed shots and shot charting each have one setting for our games and one for scouting games.
  const missesOn = g => (isScouting(g) ? db.settings.trackMissesScouting : db.settings.trackMisses);
  function statRows(g) {
    const s = db.settings;
    return STATS.filter(d => (d.key === 'miss' ? missesOn(g) : s.stats[d.key]));
  }
  function renderGame(g) {
    const players = visiblePlayers(g);
    const rows = statRows(g);
    const prevScroll = $('#gridwrap') ? [$('#gridwrap').scrollLeft, $('#gridwrap').scrollTop] : null;
    app.innerHTML = `
      <header class="bar game-bar">
        <div class="gb-left">
          <button class="icon-btn plain" data-act="go" data-to="#/" aria-label="All games">${ic('back')}</button>
          <div class="matchup">
            <div class="mu-opp">${gameTitle(g)}</div>
            <div class="mu-date">${esc(fmtDate(g.date, { month: 'short', day: 'numeric', year: 'numeric' }))}</div>
          </div>
        </div>
        ${g.final ? `
        <div class="gb-score" id="scorebox"></div>
        <div class="final-pill">${ic('lock')}<span>Final</span></div>
        <div class="gb-actions">
          <button class="btn keep-label" data-act="reopen" aria-label="Reopen game to edit stats">${ic('unlock')}<span>Reopen</span></button>
          <button class="btn primary" data-act="go" data-to="#/box/${g.id}">${ic('table')}<span>Box Score</span></button>
        </div>` : arranging ? `
        <div class="arrange-hint">Drag a player's name left or right to move them.</div>
        <div class="gb-actions">
          <button class="btn primary" data-act="arrange">${ic('check')}<span>Done</span></button>
        </div>` : `
        <div class="gb-score" id="scorebox"></div>
        <div class="gb-periods seg-ctl" id="periods"></div>
        <div class="gb-actions">
          <button class="btn" data-act="undo" id="undo-btn" aria-label="Undo">${ic('undo')}<span>Undo</span></button>
          <button class="btn" data-act="players" aria-label="Players">${ic('users')}<span>Players</span></button>
          <button class="btn" data-act="arrange" aria-label="Arrange players" title="Arrange players">${ic('move')}<span>Arrange</span></button>
          <button class="btn primary" data-act="go" data-to="#/box/${g.id}">${ic('table')}<span>Box Score</span></button>
        </div>`}
      </header>
      <div class="gridwrap" id="gridwrap">
        ${!players.length
          ? `<div class="page"><div class="empty"><span class="big">No players showing</span>Tap <b>Players</b> to choose who's playing.</div></div>`
          : !rows.length
            ? `<div class="page"><div class="empty"><span class="big">All stats are hidden</span>Turn some on in <b>Team &amp; Settings</b>.</div></div>`
            : gridHTML(players, rows)}
      </div>`;
    if (prevScroll) { $('#gridwrap').scrollLeft = prevScroll[0]; $('#gridwrap').scrollTop = prevScroll[1]; }
    updateGame(g);
  }
  function gridHTML(players, rows) {
    const cols = `var(--lw) repeat(${players.length}, minmax(var(--cw), 1fr))`;
    const trs = ['var(--hh)', ...rows.map(s => (s.kind ? 'minmax(var(--rh-pts), 1.7fr)' : 'minmax(var(--rh), 1fr)'))].join(' ');
    let h = `<div class="grid${arranging ? ' arranging' : ''}${current()?.final ? ' locked' : ''}" style="grid-template-columns:${cols};grid-template-rows:${trs}">`;
    h += `<div class="corner"><button id="corner" data-act="grid-scope" aria-label="Switch between whole game and this quarter"></button></div>`;
    players.forEach(p => {
      // Tap a player's name for their note (not while arranging, where it's a drag handle).
      h += `<div class="ph${p.note ? ' has-note' : ''}" data-pid="${p.id}"${arranging ? '' : ` data-act="player-sheet" role="button" aria-label="Note for ${esc(playerTag(p))}"`}><span class="ph-grip">${ic('grip')}</span><span class="ph-num">${numTag(p.number)}</span><span class="ph-name">${esc(p.name || (hasNum(p) ? '' : 'Player'))}</span></div>`;
    });
    for (const s of rows) {
      h += `<div class="rl"><span class="rl-long">${s.label}</span><span class="rl-short">${s.short}</span></div>`;
      players.forEach(p => { h += cellHTML(p, s); });
    }
    return h + '</div>';
  }
  function cellHTML(p, s) {
    const k = `${p.id}:${s.key}`;
    if (s.kind) {
      const miss = s.kind === 'miss';
      const lbl = v => (v === 1 ? 'FT' : v + 'PT');
      const aria = v => `${miss ? 'Missed' : 'Made'} ${v === 1 ? 'free throw' : v + '-pointer'}`;
      return `<div class="cell shot${miss ? ' miss' : ''}" data-pid="${p.id}" data-stat="${s.key}">
        <div class="shot-left"><span class="val" data-k="${k}"></span><button class="minus" data-act="minus" aria-label="Remove last">${ic('minus')}</button></div>
        <div class="shot-btns">${[1, 2, 3].map(v => `<button class="plus" data-act="add" data-v="${v}" aria-label="${aria(v)}">${lbl(v)}</button>`).join('')}</div>
      </div>`;
    }
    return `<div class="cell count" data-pid="${p.id}" data-stat="${s.key}">
      <button class="minus" data-act="minus" aria-label="Remove one">${ic('minus')}</button>
      <span class="val" data-k="${k}"></span>
      <button class="plus" data-act="add" data-v="1" aria-label="Add one">${ic('plus')}</button>
    </div>`;
  }
  function updateGame(g) {
    const scopeQ = gridScope === 'q' && !g.final;
    const t = scopeQ ? tally(g, g.period) : tally(g);
    for (const el of $$('.val[data-k]')) {
      const [pid, stat] = el.dataset.k.split(':');
      const v = valueFor(t[pid], stat);
      const prev = el.dataset.v;
      if (prev !== String(v)) {
        el.dataset.v = v;
        el.textContent = v === 0 ? '·' : v; // zeros show as a quiet dot so real stats stand out
        el.classList.toggle('zero', v === 0);
        if (prev !== undefined && v > Number(prev)) { el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop'); }
      }
      const cell = el.closest('.cell');
      cell.querySelector('.minus').disabled = v === 0;
      if (stat === 'pf') { cell.classList.toggle('pf-warn', v === 4); cell.classList.toggle('pf-out', v >= 5); }
    }
    const corner = $('#corner');
    if (corner) {
      corner.textContent = scopeQ ? periodLabel(g, g.period) : 'Game';
      corner.classList.toggle('on', scopeQ);
      corner.closest('.grid').classList.toggle('scope-q', scopeQ);
    }
    if (arranging) return;
    const s = scores(g);
    $('#scorebox').innerHTML = `
      <div class="sb">
        ${isScouting(g) ? '' : logoImg('sm')}<div class="sc team"><span class="sc-name">${esc(teamLabel(g))}</span><span class="sc-val">${s.team}</span></div>
        ${db.settings.trackOpponent ? `<span class="sb-dash"></span>
        <div class="sc opp"><span class="sc-name">${esc(isScouting(g) ? 'Opp' : g.opponent || 'Opp')}</span><span class="sc-val">${s.opp}</span></div>` : ''}
      </div>
      ${db.settings.trackOpponent && !g.final ? `<div class="opp-btns" aria-label="Opponent score">
          <button data-act="opp-minus" ${s.opp ? '' : 'disabled'} aria-label="Remove last opponent basket">${ic('minus')}</button>
          <button data-act="opp-add" data-v="1" aria-label="Opponent free throw">FT</button><button data-act="opp-add" data-v="2" aria-label="Opponent 2-pointer">2PT</button><button data-act="opp-add" data-v="3" aria-label="Opponent 3-pointer">3PT</button>
        </div>` : ''}`;
    if (g.final) return;
    let ph = '';
    for (let n = 1; n <= g.numPeriods; n++) {
      ph += `<button class="chip${n === g.period ? ' on' : ''}" data-act="period" data-n="${n}">${periodLabel(g, n)}</button>`;
    }
    const lastIsEmptyOT = g.numPeriods > regPeriods(g) && !g.events.some(e => e.q === g.numPeriods);
    if (lastIsEmptyOT) ph += `<button class="chip x" data-act="remove-ot" aria-label="Remove last overtime">${ic('x')}</button>`;
    if (g.period === g.numPeriods) ph += `<button class="chip add" data-act="add-ot">+ OT</button>`;
    const pe = $('#periods');
    pe.innerHTML = ph;
    // On narrow screens the quarter buttons scroll: keep the current one (and "+ OT" after it) in view.
    if (pe.scrollWidth > pe.clientWidth) {
      const target = g.period === g.numPeriods ? pe.lastElementChild : pe.querySelector('.chip.on');
      const right = target.offsetLeft + target.offsetWidth - pe.offsetLeft;
      if (right > pe.clientWidth + pe.scrollLeft) pe.scrollLeft = right - pe.clientWidth + 2;
    }
    $('#undo-btn').disabled = !g.undo.length && !g.events.length;
  }

  // ----- Arrange mode: drag player columns to reorder -----
  let arranging = false;
  let gridScope = 'game'; // 'game' = whole-game totals in the grid, 'q' = current quarter only
  // Generic pointer-driven drag-to-reorder. `groups[i]` = elements that move together as slot i.
  function dragSort(e, groups, from, axis, scroller, onDrop) {
    const H = axis === 'x';
    const client = ev => (H ? ev.clientX : ev.clientY);
    const scroll = () => (H ? scroller.scrollLeft : scroller.scrollTop);
    const sRect = scroller.getBoundingClientRect();
    const s0 = scroll();
    const rects = groups.map(g => g[0].getBoundingClientRect());
    const centers = rects.map(r => (H ? r.left + r.width / 2 : r.top + r.height / 2) + s0);
    const step = groups.length > 1 ? Math.abs(centers[1] - centers[0]) : 0;
    const start = client(e) + s0;
    let last = client(e), to = from, raf = 0;
    const set = (i, px, anim) => groups[i].forEach(el => {
      el.style.transition = anim ? 'transform .22s cubic-bezier(.2,.8,.2,1)' : 'none';
      el.style.transform = px ? `translate${H ? 'X' : 'Y'}(${px}px)` : '';
    });
    groups[from].forEach(el => el.classList.add('dragging'));
    document.body.classList.add('is-dragging');
    function update() {
      const d = last + scroll() - start;
      set(from, d, false);
      const c = centers[from] + d;
      let t = from, best = Infinity;
      centers.forEach((cc, i) => { const dd = Math.abs(cc - c); if (dd < best) { best = dd; t = i; } });
      if (t !== to) {
        to = t;
        groups.forEach((_, i) => {
          if (i === from) return;
          let sh = 0;
          if (from < to && i > from && i <= to) sh = -step;
          if (from > to && i >= to && i < from) sh = step;
          set(i, sh, true);
        });
      }
    }
    function tick() {
      const lo = H ? sRect.left : sRect.top, hi = H ? sRect.right : sRect.bottom;
      const v = last < lo + 56 ? -12 : last > hi - 56 ? 12 : 0;
      if (v) { if (H) scroller.scrollLeft += v; else scroller.scrollTop += v; update(); }
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    const move = ev => { if (ev.pointerId !== e.pointerId) return; ev.preventDefault(); last = client(ev); update(); };
    const end = ev => {
      if (ev.pointerId !== e.pointerId) return;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      document.body.classList.remove('is-dragging');
      groups.flat().forEach(el => { el.style.transform = ''; el.style.transition = ''; el.classList.remove('dragging'); });
      onDrop(from, ev.type === 'pointerup' ? to : from);
    };
    window.addEventListener('pointermove', move, { passive: false });
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }
  const moveItem = (arr, from, to) => { const a = [...arr]; const [m] = a.splice(from, 1); a.splice(to, 0, m); return a; };
  // Keep the roster in the same relative order as a game's players (so new games use it too).
  function syncRosterOrder(ids) {
    const inList = new Set(ids);
    const byId = Object.fromEntries(db.roster.map(r => [r.id, r]));
    const queue = ids.filter(id => byId[id]);
    db.roster = db.roster.map(r => (inList.has(r.id) ? byId[queue.shift()] : r));
  }
  function startColumnDrag(e, ph) {
    const g = current();
    const heads = $$('.grid .ph[data-pid]');
    const ids = heads.map(h => h.dataset.pid);
    const groups = ids.map(id => $$(`.grid [data-pid="${id}"]`));
    dragSort(e, groups, ids.indexOf(ph.dataset.pid), 'x', $('#gridwrap'), (from, to) => {
      if (from === to) return;
      const newVisible = moveItem(ids, from, to);
      const vis = new Set(newVisible);
      const queue = [...newVisible];
      const byId = Object.fromEntries(g.players.map(p => [p.id, p]));
      g.players = g.players.map(p => (vis.has(p.id) ? byId[queue.shift()] : p));
      syncRosterOrder(g.players.map(p => p.id));
      save();
      renderGame(g);
    });
  }
  function startRosterDrag(e, row) {
    const rows = $$('.roster-row');
    const groups = rows.map(r => [r]);
    dragSort(e, groups, rows.indexOf(row), 'y', $('.page'), (from, to) => {
      if (from === to) return;
      db.roster = moveItem(db.roster, from, to);
      save();
      const top = $('.page').scrollTop;
      renderSettings();
      $('.page').scrollTop = top;
    });
  }
  document.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    if (view === 'game' && arranging) {
      const ph = e.target.closest('.grid .ph[data-pid]');
      if (ph) { e.preventDefault(); startColumnDrag(e, ph); }
    } else if (view === 'settings') {
      const handle = e.target.closest('.drag-handle');
      if (handle) { e.preventDefault(); startRosterDrag(e, handle.closest('.roster-row')); }
    }
  });
  function flash(cell) {
    if (!cell) return;
    cell.classList.remove('flash');
    void cell.offsetWidth;
    cell.classList.add('flash');
  }

  function playersModal(g) {
    const scouting = isScouting(g);
    const inGame = new Map(gamePlayers(g).map(p => [p.id, p]));
    const t = tally(g);
    const list = scouting ? g.players : [
      ...db.roster.map(r => inGame.get(r.id) || { id: r.id, name: r.name, number: r.number, hidden: true, notInGame: true }),
      ...[...inGame.values()].filter(p => !db.roster.some(r => r.id === p.id)),
    ];
    openModal(`
      <h2>Players This Game</h2>
      <p class="hint" style="margin:0">Uncheck players who aren't playing. Their stats are kept if they have any.
        Tap a player's name in the grid to add a note${scouting ? ' or fix their number' : ''}.</p>
      <ul class="check-list">
        ${list.map(p => {
          const r = t[p.id];
          const has = r && Object.values(r).some(v => v > 0);
          return `<li><label>
            <input type="checkbox" data-change="toggle-player" value="${p.id}" ${p.hidden ? '' : 'checked'}>
            <span class="cl-num">${numTag(p.number)}</span><span>${esc(p.name || 'Player')}</span>
            ${has ? `<span class="cl-extra">${r.pts} pts</span>` : ''}
          </label></li>`;
        }).join('')}
      </ul>
      ${scouting ? `<label class="field">Add players · one per line
        <textarea class="ta" id="scout-add" rows="2" placeholder="24 Jones" autocapitalize="words" autocomplete="off"></textarea></label>` : ''}
      <div class="modal-actions">
        ${scouting ? `<button class="btn" data-act="scout-add" ${g.players.length >= MAX_SCOUT ? 'disabled' : ''}>${ic('plus')}<span>Add Players</span></button>`
          : `<button class="btn" data-act="go" data-to="#/settings">Edit Roster</button>`}
        <button class="btn primary" data-act="close-modal">Done</button>
      </div>`);
  }
  function addScoutPlayers(g) {
    const list = parseScoutText($('#scout-add')?.value);
    if (!list.length) { $('#scout-add')?.focus(); return; }
    const room = MAX_SCOUT - g.players.length;
    for (const p of list.slice(0, room)) g.players.push({ id: uid(), name: p.name, number: p.number, hidden: false });
    save();
    renderGame(g);
    playersModal(g);
    toast(list.length > room ? `Added ${room} — a scouting game holds ${MAX_SCOUT} players` : `Added ${list.length} player${list.length === 1 ? '' : 's'}`);
  }

  // ----- Player note (both game types); scouting games can also fix number/name here -----
  function playerSheet(g, pid) {
    const p = g.players.find(x => x.id === pid);
    if (!p) return;
    const scouting = isScouting(g);
    openModal(`
      <h2>${numTag(p.number)} ${esc(p.name || 'Player')}</h2>
      ${scouting ? `<div class="ps-id">
        <label class="field">Number <input type="text" id="ps-num" value="${esc(p.number)}" inputmode="numeric" maxlength="3" autocomplete="off"></label>
        <label class="field" style="flex:1">Name <input type="text" id="ps-name" value="${esc(p.name)}" placeholder="Optional" autocapitalize="words" autocomplete="off"></label>
      </div>` : ''}
      <label class="field">Note <input type="text" id="ps-note" value="${esc(p.note || '')}" maxlength="120" placeholder="e.g. lefty, always drives right" autocomplete="off"></label>
      <div class="modal-actions">
        <button class="btn" data-act="close-modal">Cancel</button>
        <button class="btn primary" data-act="player-save" data-pid="${p.id}">Save</button>
      </div>`);
    const note = $('#ps-note');
    note.focus();
    note.setSelectionRange(note.value.length, note.value.length);
  }
  function savePlayerSheet(g, pid) {
    const p = g.players.find(x => x.id === pid);
    if (!p) return;
    const note = $('#ps-note').value.trim();
    if (note) p.note = note; else delete p.note;
    if (isScouting(g)) {
      p.number = $('#ps-num').value.trim();
      p.name = $('#ps-name').value.trim();
    }
    save();
    closeModal();
    renderGame(g);
  }

  // ----- Shot location sheet -----
  // Opens after a 2PT/3PT (made or missed) tap when "Chart shot locations" is on.
  // One tap on the court saves the shot with its spot; Skip saves it without one.
  let pendingShot = null;
  function courtSheet(g, pid, stat, v) {
    pendingShot = { gid: g.id, pid, stat, v, spot: null };
    modal.classList.add('court');
    openModal(`
      <div class="cs">
        <div class="cs-head">
          <div class="cs-title" id="cs-title"></div>
          <span class="seg cs-val" aria-label="Shot value">
            <label><input type="radio" name="cs-v" value="2" ${v === 2 ? 'checked' : ''}>2PT</label>
            <label><input type="radio" name="cs-v" value="3" ${v === 3 ? 'checked' : ''}>3PT</label>
          </span>
          <button class="icon-btn plain" data-act="close-modal" aria-label="Cancel — don't save this shot">${ic('x')}</button>
        </div>
        <div class="cs-court" id="cs-court">${courtSVG('<g id="cs-mark"></g>', 'data-act="cs-tap" aria-label="Tap where the shot was taken"', '<path id="cs-shade" class="c-shade" fill-rule="evenodd"/>')}</div>
        <div class="cs-foot" id="cs-foot"></div>
      </div>`);
    updateCourtSheet();
  }
  function updateCourtSheet() {
    const ps = pendingShot; if (!ps) return;
    const g = getGame(ps.gid);
    const p = g.players.find(x => x.id === ps.pid) || {};
    $('#cs-title').innerHTML = `<b>${esc(playerTag(p))}</b><span>${ps.stat === 'miss' ? 'Missed' : 'Made'} ${ps.v}PT · tap where it was taken</span>`;
    // Grey out the side of the arc that doesn't match: behind it for a 2, inside it for a 3.
    $('#cs-shade').setAttribute('d', ps.v === 3 ? ARC_INSIDE : ARC_OUTSIDE);
    $('#cs-mark').innerHTML = ps.spot ? shotDot({ s: ps.stat, x: ps.spot.x, y: ps.spot.y }).replace('class="dot', 'class="dot pending') : '';
    const wrongSide = ps.spot ? spotDisagrees(ps.spot, ps.v) : 0;
    $('#cs-foot').innerHTML = wrongSide
      ? `<div class="cs-warn">${wrongSide === 3 ? 'That spot is behind the arc.' : 'That spot is inside the arc.'}</div>
         <div class="cs-btns">
           <button class="btn" data-act="cs-save" data-v="${ps.v}">Keep ${ps.v}PT</button>
           <button class="btn primary" data-act="cs-save" data-v="${wrongSide}">Save as ${wrongSide}PT</button>
         </div>`
      : ps.spot // value switched after tapping a spot: confirm instead of saving behind their back
        ? `<div class="cs-btns"><button class="btn" data-act="cs-skip">Skip spot</button><button class="btn primary" data-act="cs-save" data-v="${ps.v}">Save ${ps.v}PT</button></div>`
        : `<div class="cs-btns"><button class="btn" data-act="cs-skip">Skip — save without a spot</button></div>`;
  }
  // 3 = a "2PT" spot that's clearly behind the arc, 2 = a "3PT" spot clearly inside it, 0 = fine.
  // Half a foot of slack so taps on the line don't nag.
  function spotDisagrees(spot, v) {
    const d = pastArc(spot.x * COURT.W, spot.y * COURT.L);
    if (v === 2 && d > 0.5) return 3;
    if (v === 3 && d < -0.5) return 2;
    return 0;
  }
  function courtTap(svg, ev) {
    const ps = pendingShot; if (!ps) return;
    const pt = svg.createSVGPoint();
    pt.x = ev.clientX; pt.y = ev.clientY;
    const ft = pt.matrixTransform(svg.getScreenCTM().inverse());
    if (ft.x < -0.6 || ft.x > COURT.W + 0.6 || ft.y < -0.6 || ft.y > COURT.L + 0.6) return;
    const clamp = n => Math.max(0, Math.min(1, n));
    ps.spot = { x: Math.round(clamp(ft.x / COURT.W) * 1000) / 1000, y: Math.round(clamp(ft.y / COURT.L) * 1000) / 1000 };
    if (spotDisagrees(ps.spot, ps.v)) updateCourtSheet(); // warn, don't block
    else saveShot(ps.v);
  }
  function saveShot(v, withSpot = true) {
    const ps = pendingShot; if (!ps) return;
    pendingShot = null;
    closeModal();
    const g = getGame(ps.gid);
    if (!g) return;
    commitAdd(g, ps.pid, ps.stat, v, withSpot && ps.spot ? { x: ps.spot.x, y: ps.spot.y } : undefined);
  }
  function commitAdd(g, pid, stat, v, extra) {
    const e = addEvent(g, pid, stat, v, extra);
    if (view === 'game') { updateGame(g); flash($(`.cell[data-pid="${pid}"][data-stat="${stat}"]`)); }
    toast(describe(g, e), true);
  }

  // ================= Box score =================
  function boxColumns(g) {
    const s = db.settings;
    const all = tally(g);
    const any = k => Object.entries(all).some(([p, r]) => p !== 'opp' && r[k] > 0);
    const show = k => s.stats[k] || any(k);
    const misses = missesOn(g) || g.events.some(e => e.s === 'miss');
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
    const team = teamLabel(g);
    const filterLabel = boxFilter ? periodLabel(g, boxFilter) : 'Full Game';
    const hasChart = g.events.some(isLocated);
    if (!hasChart) boxTab = 'box';
    app.innerHTML = `
      <header class="bar">
        <button class="icon-btn plain" data-act="go" data-to="#/game/${g.id}" aria-label="Back to game">${ic('back')}</button>
        <div class="bar-title sm">Box Score</div>
        <div class="bar-actions box-actions">
          <button class="btn" data-act="share-box" aria-label="Share box score" title="Share as a picture or text">${ic('share')}<span>Share</span></button>
          <button class="btn" data-act="export-csv" aria-label="Download CSV" title="Download CSV">${ic('download')}<span>CSV</span></button>
          <button class="btn" data-act="print" aria-label="Print or save PDF" title="Print or save PDF">${ic('printer')}<span>Print</span></button>
          <button class="btn" data-act="export-game" aria-label="Send game file" title="Send game file to another device">${ic('file')}<span>Game File</span></button>
        </div>
      </header>
      <main class="page"><div class="page-inner" style="max-width:1100px">
        <div class="box-head hero">
          <div class="brand">
            ${isScouting(g) ? '' : logoImg('xl')}
            <div>
              <div class="box-title">${isScouting(g) ? gameTitle(g) : `${esc(team)} vs ${esc(g.opponent || 'Opponent')}`}</div>
              <div class="box-sub">${esc(fmtDate(g.date))}</div>
            </div>
          </div>
          <div class="box-end">
          <button class="btn${g.final ? '' : ' primary'}" data-act="${g.final ? 'reopen' : 'mark-final'}">${ic(g.final ? 'unlock' : 'lock')}<span>${g.final ? 'Reopen Game' : 'Mark Final'}</span></button>
          <div class="final">${s.hasOpp
            ? `<span>${s.team}</span><span class="dash">–</span><span>${s.opp}</span><span class="badge ${resultOf(s)}">${resultOf(s)}</span>`
            : `<span>${s.team}</span><span class="lbl">pts</span>`}</div>
          </div>
        </div>

        <div class="table-wrap"><table class="box">
          <thead><tr><th class="name">Team</th>${ps.map(p => `<th>${p.label}</th>`).join('')}<th>Total</th></tr></thead>
          <tbody>
            <tr><td class="name">${esc(team)}</td>${ps.map(p => `<td>${p.team}</td>`).join('')}<td class="pts">${s.team}</td></tr>
            ${s.hasOpp ? `<tr><td class="name">${esc(oppLabel(g))}</td>${ps.map(p => `<td>${p.opp}</td>`).join('')}<td><b>${s.opp}</b></td></tr>` : ''}
          </tbody>
        </table></div>

        ${hasChart ? `<div class="seg-ctl box-tabs">
          <button class="chip${boxTab === 'box' ? ' on' : ''}" data-act="box-tab" data-t="box">${ic('table')}<span>Box Score</span></button>
          <button class="chip${boxTab === 'chart' ? ' on' : ''}" data-act="box-tab" data-t="chart">${ic('target')}<span>Shot Chart</span></button>
        </div>` : ''}

        ${boxTab === 'chart' ? shotChartHTML(g) : `<div class="filter-chips seg-ctl">
          <button class="chip${boxFilter === 0 ? ' on' : ''}" data-act="box-filter" data-n="0">Full Game</button>
          ${ps.map((p, i) => `<button class="chip${boxFilter === i + 1 ? ' on' : ''}" data-act="box-filter" data-n="${i + 1}">${p.label}</button>`).join('')}
        </div>

        <div class="table-wrap"><table class="box">
          <thead><tr><th></th><th class="name">Player · ${esc(filterLabel)}</th>${cols.map(c => `<th${c.title ? ` title="${c.title}"` : ''}>${c.h}</th>`).join('')}</tr></thead>
          <tbody>
            ${players.map(p => `<tr><td class="jn">${esc(p.number)}</td><td class="name">${esc(p.name || (isScouting(g) ? '#' + p.number : 'Player'))}${p.note ? `<small class="pnote">${esc(p.note)}</small>` : ''}</td>
              ${cols.map(c => { const v = c.f(p.r); const z = v === 0 || v === '–' || v === '0-0'; return `<td class="${c.cls && !z ? c.cls : ''}${z ? ' z' : ''}">${z ? '·' : v}</td>`; }).join('')}</tr>`).join('')}
            <tr class="total"><td></td><td class="name">Team</td>${cols.map(c => `<td>${c.f(total)}</td>`).join('')}</tr>
          </tbody>
        </table></div>`}
      </div></main>`;
  }

  // ----- Shot chart (box score tab) -----
  function chartShots(g) {
    return g.events.filter(e => isLocated(e) && e.p !== 'opp' && (!boxFilter || e.q === boxFilter) && (!chartPlayer || e.p === chartPlayer));
  }
  function zoneRows(shots) {
    const rows = ZONES.map(([k, label]) => ({ k, label, m: 0, a: 0 }));
    for (const e of shots) {
      const r = rows.find(x => x.k === zoneOf(e));
      r.a++; if (e.s === 'pts') r.m++;
    }
    return rows;
  }
  function shotChartHTML(g) {
    const ps = periodScores(g);
    const shooters = gamePlayers(g).filter(p => g.events.some(e => e.p === p.id && isLocated(e)));
    if (chartPlayer && !shooters.some(p => p.id === chartPlayer)) chartPlayer = '';
    const shots = chartShots(g);
    const rows = zoneRows(shots);
    const made = shots.filter(e => e.s === 'pts').length;
    const threes = shots.filter(e => e.v === 3), made3 = threes.filter(e => e.s === 'pts').length;
    // Shots logged without a spot (Skip, or before charting was on) for the same filters.
    const unplaced = g.events.filter(e => (e.s === 'pts' || e.s === 'miss') && e.v > 1 && e.p !== 'opp' && !isLocated(e)
      && (!boxFilter || e.q === boxFilter) && (!chartPlayer || e.p === chartPlayer)).length;
    const who = chartPlayer ? playerTag(shooters.find(p => p.id === chartPlayer)) : 'All players';
    return `
      <div class="filter-chips seg-ctl">
        <button class="chip${boxFilter === 0 ? ' on' : ''}" data-act="box-filter" data-n="0">Full Game</button>
        ${ps.map((p, i) => `<button class="chip${boxFilter === i + 1 ? ' on' : ''}" data-act="box-filter" data-n="${i + 1}">${p.label}</button>`).join('')}
      </div>
      <div class="filter-chips seg-ctl">
        <button class="chip${!chartPlayer ? ' on' : ''}" data-act="chart-player" data-pid="">All</button>
        ${shooters.map(p => `<button class="chip${chartPlayer === p.id ? ' on' : ''}" data-act="chart-player" data-pid="${p.id}">${p.number !== '' && p.number != null ? '#' + esc(p.number) : esc(p.name || 'Player')}${p.number !== '' && p.number != null && p.name ? ' ' + esc(p.name.split(' ').slice(-1)[0]) : ''}</button>`).join('')}
      </div>
      <div class="chart-card">
        <div class="chart-head">
          <div><b>${esc(who)}</b> · ${esc(boxFilter ? periodLabel(g, boxFilter) : 'Full Game')}</div>
          <div class="chart-sum">FG ${made}-${shots.length} <span>${pct(made, shots.length)}</span> · 3PT ${made3}-${threes.length} <span>${pct(made3, threes.length)}</span></div>
        </div>
        <div class="chart-court">${courtSVG(shots.map(shotDot).join(''), 'role="img" aria-label="Shot chart"')}</div>
        <div class="chart-legend"><span><i class="lg made"></i>Made</span><span><i class="lg miss"></i>Missed</span>
          ${unplaced ? `<span class="muted">${unplaced} shot${unplaced === 1 ? '' : 's'} without a spot not shown</span>` : ''}</div>
      </div>
      <div class="table-wrap"><table class="box">
        <thead><tr><th class="name">Zone</th><th>FGM-FGA</th><th>FG%</th></tr></thead>
        <tbody>
          ${rows.map(r => `<tr><td class="name">${r.label}</td><td class="${r.a ? '' : 'z'}">${r.a ? `${r.m}-${r.a}` : '·'}</td><td class="${r.a ? '' : 'z'}">${pct(r.m, r.a)}</td></tr>`).join('')}
          <tr class="total"><td class="name">Total</td><td>${made}-${shots.length}</td><td>${pct(made, shots.length)}</td></tr>
        </tbody>
      </table></div>`;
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
    const team = teamLabel(g);
    const opp = oppLabel(g);
    const { players, total, cols } = boxData(g, 0);
    const lines = [];
    if (isScouting(g)) lines.push(`SCOUTING: ${team}` + (s.hasOpp ? ` ${s.team}, ${opp} ${s.opp}` : `: ${s.team} PTS`));
    else lines.push(s.hasOpp ? `${team} ${s.team}, ${opp} ${s.opp} (${resultOf(s)})` : `${team} vs ${opp}: ${s.team} PTS`);
    lines.push(fmtDate(g.date));
    lines.push(periodScores(g).map(p => `${p.label}: ${p.team}${s.hasOpp ? '-' + p.opp : ''}`).join(' · '));
    lines.push('');
    for (const p of players) lines.push(`${playerTag(p)}: ${statLine(p.r, cols)}${p.note ? ` (${p.note})` : ''}`);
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
    const notes = players.some(p => p.note);
    const out = [];
    out.push(row([isScouting(g) ? 'Scouting: ' + teamLabel(g) : db.settings.teamName + ' vs ' + (g.opponent || 'Opponent'), g.date]));
    out.push('');
    out.push(row(['#', 'Player', ...cols.map(c => c.h), ...(notes ? ['Note'] : [])]));
    for (const p of players) out.push(row([p.number, p.name, ...cols.map(c => c.f(p.r)), ...(notes ? [p.note || ''] : [])]));
    out.push(row(['', 'Team', ...cols.map(c => c.f(total))]));
    out.push('');
    const ps = periodScores(g);
    out.push(row(['', 'Scoring', ...ps.map(p => p.label), 'Total']));
    out.push(row(['', teamLabel(g), ...ps.map(p => p.team), s.team]));
    if (s.hasOpp) out.push(row(['', oppLabel(g), ...ps.map(p => p.opp), s.opp]));
    // Second section: one row per charted shot. x/y are 0–1 (x across the court, y from the baseline; basket at 0.5, 0.125).
    const shots = g.events.filter(e => isLocated(e) && e.p !== 'opp');
    if (shots.length) {
      const byId = Object.fromEntries(gamePlayers(g).map(p => [p.id, p]));
      out.push('', row(['SHOTS']));
      out.push(row(['#', 'Player', 'Quarter', 'Value', 'Result', 'x', 'y', 'Zone']));
      for (const e of shots) {
        const p = byId[e.p] || {};
        out.push(row([p.number, p.name, periodLabel(g, e.q), e.v, e.s === 'pts' ? 'made' : 'missed', e.x, e.y, zoneName(zoneOf(e))]));
      }
    }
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
  // ----- Box score as a picture (for group texts) -----
  async function boxImage(g) {
    const S = 2; // draw at 2x so it stays crisp on phones
    const W = 1080;
    const FONT = '-apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, "Segoe UI", Roboto, sans-serif';
    const s = scores(g);
    const team = teamLabel(g) || 'Team';
    const opp = oppLabel(g);
    const { players, total, cols } = boxData(g, 0);
    const ps = periodScores(g);
    const base = db.settings.accent || DEFAULT_ACCENT;
    const accent = rgbToHex(readableOn(base, '#ffffff', -1));
    const band = rgbToHex(readableOn(base, '#ffffff', -1));
    const onBand = contrast(hexToRgb(band), [255, 255, 255]) >= contrast(hexToRgb(band), [20, 20, 22]) ? '#ffffff' : '#141416';
    let logo = null;
    if (db.settings.logo && !isScouting(g)) {
      logo = new Image(); logo.src = db.settings.logo;
      try { await logo.decode(); } catch { logo = null; }
    }

    const PAD = 48, HEAD = 230, ROW = 58, QH = 140;
    const H = HEAD + 36 + QH + 36 + ROW * (players.length + 2) + 90;
    const c = document.createElement('canvas');
    c.width = W * S; c.height = H * S;
    const x = c.getContext('2d');
    x.scale(S, S);
    const font = (w, size) => { x.font = `${w} ${size}px ${FONT}`; };
    const text = (t, tx, ty, align = 'left', color = '#141416') => { x.fillStyle = color; x.textAlign = align; x.fillText(String(t), tx, ty); };
    const fit = (t, max) => { t = String(t); while (t.length > 1 && x.measureText(t).width > max) t = t.slice(0, -2) + '…'; return t; };
    const rr = (rx, ry, rw, rh, r) => { x.beginPath(); x.roundRect ? x.roundRect(rx, ry, rw, rh, r) : x.rect(rx, ry, rw, rh); };

    // background + header band
    x.fillStyle = '#f2f2f7'; x.fillRect(0, 0, W, H);
    x.fillStyle = band; x.fillRect(0, 0, W, HEAD);
    x.textBaseline = 'alphabetic';
    let tx = PAD;
    if (logo) {
      const L = 120, r = Math.min(L / logo.naturalWidth, L / logo.naturalHeight);
      const lw = logo.naturalWidth * r, lh = logo.naturalHeight * r;
      x.fillStyle = '#ffffff'; rr(PAD - 8, (HEAD - L) / 2 - 8, L + 16, L + 16, 28); x.fill();
      x.drawImage(logo, PAD + (L - lw) / 2, (HEAD - lh) / 2, lw, lh);
      tx = PAD + L + 36;
    }
    const scoreW = 330;
    font(800, 44); text(fit(team, W - tx - scoreW - PAD), tx, 98, 'left', onBand);
    font(600, 30); x.globalAlpha = .85; text(fit(isScouting(g) ? 'Scouting report' : 'vs ' + opp, W - tx - scoreW - PAD), tx, 142, 'left', onBand);
    font(500, 24); text(fmtDate(g.date), tx, 182, 'left', onBand); x.globalAlpha = 1;
    font(800, 78);
    const scoreText = s.hasOpp ? `${s.team}–${s.opp}` : `${s.team}`;
    text(scoreText, W - PAD, 128, 'right', onBand);
    font(700, 24); x.globalAlpha = .85;
    text(s.hasOpp ? ({ W: 'WIN', L: 'LOSS', T: 'TIE' })[resultOf(s)] + (g.final ? ' · FINAL' : '') : 'POINTS' + (g.final ? ' · FINAL' : ''), W - PAD, 170, 'right', onBand);
    x.globalAlpha = 1;

    // scoring by period
    let y = HEAD + 36;
    x.fillStyle = '#ffffff'; rr(PAD - 16, y, W - 2 * PAD + 32, QH, 22); x.fill();
    const qCols = ps.length + 1, qx0 = PAD + 260, qw = (W - PAD - qx0) / qCols;
    font(700, 20);
    ps.forEach((p, i) => text(p.label, qx0 + qw * i + qw / 2, y + 36, 'center', '#86868b'));
    text('T', qx0 + qw * ps.length + qw / 2, y + 36, 'center', '#86868b');
    const qRow = (label, vals, tot, ry) => {
      font(600, 24); text(fit(label, 240), PAD, ry);
      font(600, 26); vals.forEach((v, i) => text(v, qx0 + qw * i + qw / 2, ry, 'center', '#3a3a3c'));
      font(800, 26); text(tot, qx0 + qw * ps.length + qw / 2, ry, 'center', accent);
    };
    if (s.hasOpp) { qRow(team, ps.map(p => p.team), s.team, y + 80); qRow(opp, ps.map(p => p.opp), s.opp, y + 120); }
    else qRow(team, ps.map(p => p.team), s.team, y + 92);

    // player table
    y += QH + 36;
    const tableH = ROW * (players.length + 2);
    x.fillStyle = '#ffffff'; rr(PAD - 16, y, W - 2 * PAD + 32, tableH, 22); x.fill();
    const numW = 64, nameW = 250, cx0 = PAD + numW + nameW, cw = (W - PAD - cx0) / Math.max(cols.length, 1);
    const cellFont = cols.length > 10 ? 21 : 25;
    font(700, 19);
    text('#', PAD, y + 38, 'left', '#86868b'); text('PLAYER', PAD + numW, y + 38, 'left', '#86868b');
    cols.forEach((col, i) => text(col.h, cx0 + cw * i + cw / 2, y + 38, 'center', col.cls ? accent : '#86868b'));
    players.forEach((p, i) => {
      const ry = y + ROW * (i + 1);
      x.fillStyle = '#e5e5ea'; x.fillRect(PAD, ry, W - 2 * PAD, 1);
      font(500, 23); text(p.number ?? '', PAD, ry + 38, 'left', '#86868b');
      font(600, 25); text(fit(p.name || 'Player', nameW - 16), PAD + numW, ry + 38);
      cols.forEach((col, j) => {
        const v = col.f(p.r); const z = v === 0 || v === '–' || v === '0-0';
        font(col.cls && !z ? 800 : 500, cellFont);
        text(v, cx0 + cw * j + cw / 2, ry + 38, 'center', z ? '#c7c7cc' : col.cls ? accent : '#141416');
      });
    });
    const ty = y + ROW * (players.length + 1);
    x.fillStyle = '#d1d1d6'; x.fillRect(PAD, ty, W - 2 * PAD, 2);
    font(800, 25); text('Team', PAD + numW, ty + 38);
    cols.forEach((col, j) => { font(800, cellFont); text(col.f(total), cx0 + cw * j + cw / 2, ty + 38, 'center'); });

    font(600, 20); text('Bench Book', W / 2, H - 36, 'center', '#aeaeb2');
    return new Promise(res => c.toBlob(res, 'image/png'));
  }
  // Built when the Share menu opens, so tapping "Picture" can share right away
  // (iOS only opens the share sheet straight after a tap).
  let pendingImage = null;
  async function shareBoxImage(g) {
    const blob = await (pendingImage || boxImage(g));
    pendingImage = null;
    if (!blob) { toast("Couldn't create the picture"); return; }
    shareFile(gameFileName(g, 'png'), 'image/png', blob);
  }
  function shareBoxModal() {
    pendingImage = boxImage(current()).catch(() => null);
    openModal(`
      <h2 class="modal-title">Share Box Score</h2>
      <div class="share-choices">
        <button class="share-choice" data-act="share-image">${ic('image')}<span><b>Picture</b><small>A box score image for texts and group chats</small></span></button>
        <button class="share-choice" data-act="share-text">${ic('file')}<span><b>Text</b><small>Plain stat lines you can paste anywhere</small></span></button>
      </div>
      <div class="modal-actions"><button class="btn" data-act="close-modal">Cancel</button></div>`);
  }
  const gameFileName = (g, ext) => `${g.date || 'game'}-${slug(g.opponent)}.${ext}`;
  function exportGame(g) {
    // version 2: adds gameType, shot spots (events[].x/y, see `court`) and player notes (players[].note).
    const players = gamePlayers(g);
    const gameType = isScouting(g) ? 'scouting' : 'ours';
    const payload = {
      type: 'bstat-game', version: 2, gameType, exported: new Date().toISOString(), team: db.settings.teamName,
      ...(gameType === 'scouting' ? { scoutedTeam: g.opponent || '' } : {}),
      court: COURT_INFO,
      game: { ...g, gameType, players },
    };
    shareFile(gameFileName(g, 'json'), 'application/json', JSON.stringify(payload, null, 1));
  }
  function exportBackup() {
    const payload = { type: 'bstat-backup', version: 1, exported: new Date().toISOString(), data: db };
    shareFile(`bench-book-backup-${today()}.json`, 'application/json', JSON.stringify(payload));
  }
  async function importFile(file) {
    let data;
    try { data = JSON.parse(await file.text()); } catch { alert("That file couldn't be read. Choose a Bench Book .json file."); return; }
    if (data && data.type === 'bstat-game' && data.game && Array.isArray(data.game.events)) {
      // Version 1 files have no gameType: they're always our own games.
      if (!data.game.gameType && data.gameType) data.game.gameType = data.gameType;
      const g = migrate({ games: [data.game] }).games[0];
      const existing = getGame(g.id);
      if (existing && !confirm(`This game (${gameTitleText(g)}, ${fmtDate(g.date)}) is already here. Replace it with the imported copy?`)) return;
      // Scouting players belong to the other team: never match them to, or add them to, the roster.
      if (!isScouting(g)) {
        mapGameToRoster(g);
        // Bring in any players we don't have yet so names stay editable here.
        for (const p of g.players) {
          if (!db.roster.some(r => r.id === p.id) && db.roster.length < MAX_PLAYERS && !p.hidden) {
            const same = db.roster.find(r => r.name === p.name && String(r.number) === String(p.number));
            if (!same) db.roster.push({ id: p.id, name: p.name, number: p.number, active: true });
          }
        }
      }
      db.games = db.games.filter(x => x.id !== g.id);
      db.games.push(g);
      save();
      toast('Game imported');
      location.hash = '#/box/' + g.id;
      route();
    } else if (data && data.type === 'bstat-roster' && Array.isArray(data.players)) {
      rosterImportModal(rosterFileToText(data), brandFrom(data));
    } else if (data && data.type === 'bstat-backup' && data.data) {
      const n = (data.data.games || []).length;
      if (!confirm(`Replace ALL data on this device with this backup (${n} game${n === 1 ? '' : 's'})? This can't be undone.`)) return;
      db = migrate(data.data);
      save();
      applyTheme();
      applyTeamColors();
      toast('Backup restored');
      location.hash = '#/';
      route();
    } else {
      alert("That isn't a Bench Book game or backup file.");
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
  // Scouting entry: same as the roster format, but a line that's only a number is a jersey number.
  const parseScoutText = text => String(text || '').split(/\r?\n/).flatMap(line => {
    const m = line.trim().match(/^#?\s*(\d{1,3})$/);
    return m ? [{ number: m[1], name: '' }] : parseRosterText(line);
  });
  const rosterFileToText = data => (data.players || []).map(p => `${p.number ?? ''} ${p.name ?? ''}`.trim()).join('\n');
  // Team name / color / logo carried in a roster or backup file.
  function brandFrom(data) {
    const src = data.type === 'bstat-backup' ? data.data?.settings || {} : data;
    const b = { teamName: src.teamName || data.team || '', accent: src.accent || '', logo: src.logo || '', logoColor: src.logoColor || '' };
    const s = db.settings;
    const differs = (b.teamName && b.teamName !== s.teamName) || (b.accent && b.accent !== s.accent) || (b.logo && b.logo !== s.logo);
    return differs ? b : null;
  }
  let pendingBrand = null;
  function rosterImportModal(prefill = '', brand = null) {
    const hasRoster = db.roster.length > 0;
    pendingBrand = brand;
    const what = brand ? [brand.teamName && `team name “${esc(brand.teamName)}”`, brand.accent && 'team color', brand.logo && 'logo'].filter(Boolean) : [];
    openModal(`
      <h2>Import Roster</h2>
      <p class="hint" style="margin:0">Paste one player per line with number and name, such as <b>23 Jordan</b> or <b>23, Jordan Smith</b>.
        You can also load a roster file, CSV or text file.</p>
      <textarea id="roster-text" rows="8" placeholder="3 Jordan&#10;5 Ava&#10;10 Marcus" autocapitalize="words" autocomplete="off">${esc(prefill)}</textarea>
      <div id="roster-preview" class="hint" style="margin:0"></div>
      ${what.length ? `<label class="toggle" style="padding:0;border:0"><span>Also use this file's ${what.join(', ').replace(/, ([^,]*)$/, ' and $1')}</span>
        <input type="checkbox" id="roster-team" ${db.settings.teamName === 'My Team' ? 'checked' : ''}></label>` : ''}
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
    let lines = text, brand = null;
    if (data && typeof data === 'object') {
      const players = data.type === 'bstat-roster' ? data.players
        : data.type === 'bstat-backup' ? data.data?.roster
        : data.type === 'bstat-game' ? data.game?.players : null;
      if (!Array.isArray(players)) { alert("That file doesn't contain a roster."); return; }
      if (data.type === 'bstat-game' && (data.gameType === 'scouting' || data.game?.gameType === 'scouting')) {
        alert("That's a scouting game file. Its players are another team's, so they can't be used as your roster."); return;
      }
      lines = rosterFileToText({ players });
      brand = brandFrom(data);
    }
    rosterImportModal(lines, brand);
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
    const useBrand = $('#roster-team');
    if (useBrand && useBrand.checked && pendingBrand) {
      for (const k of ['teamName', 'accent', 'logo', 'logoColor']) if (pendingBrand[k]) db.settings[k] = pendingBrand[k];
      applyTeamColors();
    }
    save();
    closeModal();
    route();
    toast(`Roster imported: ${next.length} player${next.length === 1 ? '' : 's'}` + (skipped ? ` (${skipped} didn't fit)` : ''));
  }
  function exportRoster() {
    const payload = {
      type: 'bstat-roster', version: 1, exported: new Date().toISOString(), teamName: db.settings.teamName,
      accent: db.settings.accent || '', logo: db.settings.logo || '', logoColor: db.settings.logoColor || '',
      players: db.roster.map(r => ({ number: r.number, name: r.name, active: r.active !== false })),
    };
    shareFile(`${slug(db.settings.teamName)}-roster.json`, 'application/json', JSON.stringify(payload, null, 1));
  }

  // ================= Season stats =================
  const normName = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
  // Games made on another device use that device's player ids; match them to this roster by name + number.
  function rosterMatch(p) {
    const byId = db.roster.find(r => r.id === p.id);
    if (byId) return byId;
    const both = db.roster.find(r => normName(r.name) === normName(p.name) && String(r.number) === String(p.number));
    if (both) return both;
    const byName = db.roster.filter(r => normName(r.name) === normName(p.name) && normName(p.name));
    return byName.length === 1 ? byName[0] : null;
  }
  function mapGameToRoster(g) {
    const idMap = {};
    for (const p of g.players) {
      const m = rosterMatch(p);
      if (m && m.id !== p.id && !g.players.some(q => q.id === m.id)) idMap[p.id] = m.id;
    }
    if (!Object.keys(idMap).length) return;
    g.players.forEach(p => { if (idMap[p.id]) p.id = idMap[p.id]; });
    g.events.forEach(e => { if (idMap[e.p]) e.p = idMap[e.p]; });
    g.undo.forEach(u => { if (u.ev && idMap[u.ev.p]) u.ev.p = idMap[u.ev.p]; });
  }
  function seasonOf(iso) {
    const [y, m] = String(iso || '').split('-').map(Number);
    if (!y) return 'Undated';
    const start = m >= 8 ? y : y - 1; // seasons run Aug → Jul
    return `${start}–${String(start + 1).slice(2)}`;
  }
  let seasonFilter = 'all', seasonMode = 'avg', seasonSort = { key: 'pts', dir: -1 };
  // Season stats are my team only: scouting games never count.
  const ownGames = () => db.games.filter(g => !isScouting(g));
  const seasonList = () => [...new Set(ownGames().map(g => seasonOf(g.date)))].sort().reverse();
  function seasonGames(includeExcluded = false) {
    if (seasonFilter !== 'all' && !seasonList().includes(seasonFilter)) seasonFilter = 'all';
    return ownGames()
      .filter(g => (includeExcluded || !g.excludeFromSeason) && (seasonFilter === 'all' || seasonOf(g.date) === seasonFilter))
      .sort((a, b) => (a.date || '').localeCompare(b.date || '') || a.created - b.created);
  }
  function seasonData() {
    const games = seasonGames();
    const players = new Map();
    const team = blank();
    let oppPts = 0, oppGames = 0, w = 0, l = 0, t = 0, teamPts = 0;
    for (const g of games) {
      const tal = tally(g);
      for (const p of gamePlayers(g)) {
        const r = tal[p.id];
        const hasStats = r && Object.values(r).some(v => v > 0);
        if (p.hidden && !hasStats) continue;
        const m = rosterMatch(p);
        const key = m ? m.id : `x:${normName(p.name)}#${p.number}`;
        let e = players.get(key);
        if (!e) { e = { key, name: m ? m.name : p.name, number: m ? m.number : p.number, gp: 0, r: blank(), log: [] }; players.set(key, e); }
        e.gp++;
        const rr = r || blank();
        for (const k in e.r) { e.r[k] += rr[k]; team[k] += rr[k]; }
        e.log.push({ g, r: rr });
      }
      const sc = scores(g);
      teamPts += sc.team;
      if (g.events.some(e => e.p === 'opp')) {
        oppGames++; oppPts += sc.opp;
        if (sc.team > sc.opp) w++; else if (sc.team < sc.opp) l++; else t++;
      }
    }
    return { games, players: [...players.values()], team, teamPts, oppPts, oppGames, w, l, t };
  }
  function seasonColumns(games) {
    const s = db.settings;
    const any = k => games.some(g => g.events.some(e => e.p !== 'opp' && e.s === k));
    const show = k => s.stats[k] || any(k);
    const misses = s.trackMisses || games.some(g => g.events.some(e => e.s === 'miss'));
    const fgm = r => r.m2 + r.m3, fga = r => r.m2 + r.m3 + r.x2 + r.x3;
    const cols = [];
    const num = (h, f, extra = {}) => cols.push({ h, f, ...extra });
    const pc = (h, m, a) => cols.push({ h, pct: true, m, a });
    if (show('pts') || misses) num('PTS', r => r.pts, { cls: 'pts', key: 'pts' });
    if (misses) {
      num('FGM', fgm); num('FGA', fga); pc('FG%', fgm, fga);
      num('3PM', r => r.m3); num('3PA', r => r.m3 + r.x3); pc('3P%', r => r.m3, r => r.m3 + r.x3);
      num('FTM', r => r.m1); num('FTA', r => r.m1 + r.x1); pc('FT%', r => r.m1, r => r.m1 + r.x1);
    } else if (show('pts')) {
      num('FGM', fgm); num('3PM', r => r.m3); num('FTM', r => r.m1);
    }
    if (show('oreb')) num('OREB', r => r.oreb);
    if (show('dreb')) num('DREB', r => r.dreb);
    if (show('oreb') || show('dreb')) num('REB', r => r.oreb + r.dreb);
    for (const k of ['ast', 'stl', 'blk', 'to', 'pf']) if (show(k)) num(STAT[k].short, r => r[k]);
    cols.forEach(c => { c.key ||= c.h; });
    return cols;
  }
  // Raw sortable value and display text for a column, in the current mode.
  function colValue(c, r, gp) {
    if (c.pct) { const a = c.a(r); return a ? c.m(r) / a : -1; }
    const v = c.f(r);
    return seasonMode === 'avg' ? (gp ? v / gp : 0) : v;
  }
  function colText(c, r, gp) {
    if (c.pct) return pct(c.m(r), c.a(r));
    const v = colValue(c, r, gp);
    return seasonMode === 'avg' ? v.toFixed(1) : String(v);
  }
  const isZeroText = t => t === '0' || t === '0.0' || t === '–';
  function sortedPlayers(d, cols) {
    const list = [...d.players];
    const { key, dir } = seasonSort;
    const c = cols.find(x => x.key === key);
    const val = e => key === 'name' ? normName(e.name) : key === 'num' ? (parseInt(e.number, 10) || 999) : key === 'gp' ? e.gp : c ? colValue(c, e.r, e.gp) : 0;
    return list.sort((a, b) => { const x = val(a), y = val(b); return (x < y ? -1 : x > y ? 1 : 0) * dir || numSort(a, b); });
  }

  function renderSeason() {
    const d = seasonData();
    const all = seasonGames(true);
    const seasons = seasonList();
    const cols = seasonColumns(d.games);
    const gp = d.games.length;
    const team = db.settings.teamName;
    const head = (label, key, cls = '') => {
      const on = seasonSort.key === key;
      return `<th class="${cls}"><button class="th-sort${on ? ' on' : ''}" data-act="season-sort" data-k="${key}">${label}${on ? (seasonSort.dir < 0 ? ' ↓' : ' ↑') : ''}</button></th>`;
    };
    const record = d.oppGames ? `${d.w}–${d.l}${d.t ? '–' + d.t : ''}` : '—';
    const avg = (n, g) => (g ? (n / g).toFixed(1) : '—');
    app.innerHTML = `
      <header class="bar">
        <button class="icon-btn plain" data-act="go" data-to="#/" aria-label="All games">${ic('back')}</button>
        <div class="bar-title sm">Season Stats</div>
        <div class="bar-actions box-actions">
          <button class="btn" data-act="season-csv" aria-label="Download CSV" title="Download CSV" ${gp ? '' : 'disabled'}>${ic('download')}<span>CSV</span></button>
          <button class="btn" data-act="print" aria-label="Print or save PDF" title="Print or save PDF" ${gp ? '' : 'disabled'}>${ic('printer')}<span>Print</span></button>
        </div>
      </header>
      <main class="page"><div class="page-inner" style="max-width:1100px">
        <div class="box-head hero">
          <div class="brand">
            ${logoImg('xl')}
            <div>
              <div class="box-title">${esc(team)}</div>
              <div class="box-sub">${seasonFilter === 'all' ? 'All games' : esc(seasonFilter) + ' season'} · ${gp} game${gp === 1 ? '' : 's'}</div>
            </div>
          </div>
        </div>

        <div class="tiles">
          <div class="tile"><span class="tile-val">${gp}</span><span class="tile-lbl">Games</span></div>
          <div class="tile"><span class="tile-val">${record}</span><span class="tile-lbl">Record</span></div>
          <div class="tile"><span class="tile-val accent">${avg(d.teamPts, gp)}</span><span class="tile-lbl">Points / game</span></div>
          <div class="tile"><span class="tile-val">${avg(d.oppPts, d.oppGames)}</span><span class="tile-lbl">Opp points / game</span></div>
        </div>

        <div class="season-controls">
          ${seasons.length > 1 ? `<div class="seg-ctl">
            <button class="chip${seasonFilter === 'all' ? ' on' : ''}" data-act="season-filter" data-s="all">All</button>
            ${seasons.map(x => `<button class="chip${seasonFilter === x ? ' on' : ''}" data-act="season-filter" data-s="${esc(x)}">${esc(x)}</button>`).join('')}
          </div>` : ''}
          <div class="seg-ctl">
            <button class="chip${seasonMode === 'avg' ? ' on' : ''}" data-act="season-mode" data-m="avg">Per Game</button>
            <button class="chip${seasonMode === 'tot' ? ' on' : ''}" data-act="season-mode" data-m="tot">Totals</button>
          </div>
          <button class="btn small" data-act="season-games">${ic('table')}<span>Games: ${gp} of ${all.length}</span></button>
        </div>

        ${!gp ? `<div class="empty"><span class="big">No games selected</span>Tap <b>Games</b> to choose which games count.</div>` : `
        <div class="table-wrap"><table class="box season">
          <thead><tr>${head('#', 'num')}${head('Player', 'name', 'name')}${head('GP', 'gp')}${cols.map(c => head(c.h, c.key)).join('')}</tr></thead>
          <tbody>
            ${sortedPlayers(d, cols).map(e => `<tr>
              <td class="jn">${esc(e.number)}</td>
              <td class="name"><button class="player-link" data-act="season-player" data-key="${esc(e.key)}">${esc(e.name || 'Player')}</button></td>
              <td>${e.gp}</td>
              ${cols.map(c => { const t = colText(c, e.r, e.gp); return `<td class="${c.cls && !isZeroText(t) ? c.cls : ''}${isZeroText(t) ? ' z' : ''}">${isZeroText(t) ? '·' : t}</td>`; }).join('')}
            </tr>`).join('')}
            <tr class="total"><td></td><td class="name">Team</td><td>${gp}</td>${cols.map(c => `<td>${colText(c, d.team, gp)}</td>`).join('')}</tr>
          </tbody>
        </table></div>
        <p class="hint" style="margin:0">${seasonMode === 'avg' ? 'Per-game averages use the games each player played (GP).' : 'Season totals.'} Tap a column to sort, or a player for their game log.
          Games from other devices are matched to your roster by name and number.</p>`}
      </div></main>`;
  }

  function seasonGamesModal() {
    const all = seasonGames(true).slice().reverse();
    openModal(`
      <h2>Games in Season Stats</h2>
      <p class="hint" style="margin:0">Uncheck games to leave out, such as scrimmages.${seasonFilter !== 'all' ? ` Showing the ${esc(seasonFilter)} season.` : ''}</p>
      <ul class="check-list">
        ${all.map(g => { const sc = scores(g); return `<li><label>
          <input type="checkbox" data-change="season-game" value="${g.id}" ${g.excludeFromSeason ? '' : 'checked'}>
          <span>vs ${esc(g.opponent || 'Opponent')}</span>
          <span class="cl-extra">${esc(fmtDate(g.date, { month: 'short', day: 'numeric' }))} · ${sc.team}${g.events.some(e => e.p === 'opp') ? '–' + sc.opp : ' pts'}</span>
        </label></li>`; }).join('')}
      </ul>
      <div class="modal-actions"><button class="btn primary" data-act="close-modal">Done</button></div>`);
  }

  function playerLogModal(key) {
    const d = seasonData();
    const e = d.players.find(x => x.key === key);
    if (!e) return;
    const cols = seasonColumns(d.games).filter(c => !c.pct);
    const keepMode = seasonMode; seasonMode = 'tot';
    const rows = e.log.map(({ g, r }) => `<tr><td class="name">${esc(fmtDate(g.date, { month: 'short', day: 'numeric' }))}</td><td class="name" style="position:static">vs ${esc(g.opponent || 'Opponent')}</td>
      ${cols.map(c => { const t = colText(c, r, 1); return `<td class="${c.cls && !isZeroText(t) ? c.cls : ''}${isZeroText(t) ? ' z' : ''}">${isZeroText(t) ? '·' : t}</td>`; }).join('')}</tr>`).join('');
    seasonMode = 'avg';
    const avgRow = `<tr class="total"><td class="name">Average</td><td></td>${cols.map(c => `<td>${colText(c, e.r, e.gp)}</td>`).join('')}</tr>`;
    seasonMode = keepMode;
    modal.classList.add('wide');
    openModal(`
      <h2>${numTag(e.number)} ${esc(e.name)} <span class="hint" style="font-size:15px">· ${e.gp} game${e.gp === 1 ? '' : 's'}</span></h2>
      <div class="table-wrap"><table class="box">
        <thead><tr><th class="name">Date</th><th class="name">Opponent</th>${cols.map(c => `<th>${c.h}</th>`).join('')}</tr></thead>
        <tbody>${rows}${avgRow}</tbody>
      </table></div>
      <div class="modal-actions"><button class="btn primary" data-act="close-modal">Done</button></div>`);
  }
  // 'close' fires asynchronously: if another sheet opened in the meantime, leave it alone.
  modal.addEventListener('close', () => { if (modal.open) return; modal.classList.remove('wide', 'court'); pendingShot = null; });

  function seasonCSV() {
    const d = seasonData();
    const cols = seasonColumns(d.games);
    const q = v => { const str = String(v ?? ''); return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str; };
    const row = a => a.map(q).join(',');
    const keepMode = seasonMode;
    const out = [row([`${db.settings.teamName} season stats`, seasonFilter === 'all' ? 'All games' : seasonFilter, `${d.games.length} games`])];
    if (d.oppGames) out.push(row(['Record', `${d.w}-${d.l}${d.t ? '-' + d.t : ''}`]));
    for (const mode of ['avg', 'tot']) {
      seasonMode = mode;
      out.push('', row([mode === 'avg' ? 'PER GAME' : 'TOTALS']));
      out.push(row(['#', 'Player', 'GP', ...cols.map(c => c.h)]));
      for (const e of sortedPlayers(d, cols)) out.push(row([e.number, e.name, e.gp, ...cols.map(c => colText(c, e.r, e.gp))]));
      out.push(row(['', 'Team', d.games.length, ...cols.map(c => colText(c, d.team, d.games.length))]));
    }
    seasonMode = keepMode;
    out.push('', row(['GAMES']), row(['Date', 'Opponent', 'Team', 'Opponent score']));
    for (const g of d.games) { const sc = scores(g); out.push(row([g.date, g.opponent, sc.team, g.events.some(e => e.p === 'opp') ? sc.opp : ''])); }
    return out.join('\r\n');
  }

  // ================= Settings =================
  function renderSettings() {
    const s = db.settings;
    const full = db.roster.length >= MAX_PLAYERS;
    app.innerHTML = `
      <header class="bar">
        <div class="bar-title sm">Team &amp; Settings
          <span id="saved-ind" class="saved-ind">Saves automatically</span></div>
        <button class="btn primary" data-act="settings-done">Done</button>
      </header>
      <main class="page"><div class="page-inner">
        <section class="card team-card">
          <div class="team-id">
            <div class="logo-slot">${s.logo ? `<img src="${s.logo}" alt="Team logo">` : `<span>${esc((s.teamName || 'T').trim().charAt(0).toUpperCase())}</span>`}</div>
            <label class="field" style="flex:1">Team name <input type="text" data-setting="teamName" value="${esc(s.teamName)}" autocomplete="off"></label>
          </div>
          <div class="row-btns" style="margin-top:12px">
            <button class="btn" data-act="logo-upload">${ic('upload')}<span>${s.logo ? 'Change Logo' : 'Upload Logo'}</span></button>
            ${s.logo ? `<button class="btn danger" data-act="logo-remove">${ic('trash')}<span>Remove Logo</span></button>` : ''}
          </div>
          <div class="field" style="margin-top:18px">Team color
            <div class="swatches">
              ${swatchList().map((c, i, all) => `<button class="swatch${sameColor(c.hex, s.accent || DEFAULT_ACCENT) && all.findIndex(x => sameColor(x.hex, s.accent || DEFAULT_ACCENT)) === i ? ' on' : ''}" data-act="set-accent" data-hex="${c.hex}" style="--sw:${c.hex}" title="${esc(c.name)}" aria-label="${esc(c.name)}">${c.logo ? '<small>Logo</small>' : ''}</button>`).join('')}
              <label class="swatch custom${s.accent && !swatchList().some(c => sameColor(c.hex, s.accent)) ? ' on' : ''}" title="Custom color" style="--sw:${s.accent || DEFAULT_ACCENT}">
                <input type="color" data-change="custom-accent" value="${s.accent || DEFAULT_ACCENT}" aria-label="Custom color"></label>
            </div>
            <span class="hint" style="margin:0;font-weight:400">Used for the score, buttons and highlights. Adjusted automatically so it stays readable in light and dark mode.</span>
          </div>
          <div class="field" style="margin-top:18px">App icon
            <div class="icon-row">
              <img id="icon-preview" class="icon-preview" src="${lastIcon}" alt="App icon preview">
              ${s.logo ? `<span class="seg">
                <label><input type="radio" name="iconStyle" data-setting="iconStyle" value="ball" ${s.iconStyle !== 'logo' ? 'checked' : ''}>Basketball</label>
                <label><input type="radio" name="iconStyle" data-setting="iconStyle" value="logo" ${s.iconStyle === 'logo' ? 'checked' : ''}>Logo</label>
              </span>` : `<span class="hint" style="margin:0;font-weight:400">Upload a logo to use it as the icon instead.</span>`}
            </div>
            <span class="hint" style="margin:0;font-weight:400">Updates the browser tab icon right away. iPhone and iPad set the Home Screen icon when the app is added. See <button class="link" data-act="icon-help" style="font-size:14px;padding:0">how to update it</button>.</span>
          </div>
        </section>

        <section class="card">
          <h2>Roster <span class="count">${db.roster.length} of ${MAX_PLAYERS}</span></h2>
          <p class="hint">Drag ${ic('grip').replace('class="ic"', 'class="ic" style="display:inline;width:14px;height:14px;vertical-align:-2px"')} to set the order players appear in games. Inactive players start unchecked when you create a new game.</p>
          <ul class="roster">
            ${db.roster.map(p => `<li class="roster-row" data-id="${p.id}">
              <span class="drag-handle" aria-label="Drag to reorder" title="Drag to reorder">${ic('grip')}</span>
              <input type="text" class="r-num" data-field="number" value="${esc(p.number)}" placeholder="#" inputmode="numeric" maxlength="3" aria-label="Number">
              <input type="text" class="r-name" data-field="name" value="${esc(p.name)}" placeholder="Player name" autocomplete="off" aria-label="Name">
              <label class="r-active"><span>Active</span><input type="checkbox" data-field="active" ${p.active !== false ? 'checked' : ''} aria-label="Active"></label>
              <button class="icon-btn plain danger" data-act="del-player" aria-label="Remove player">${ic('x')}</button>
            </li>`).join('')}
          </ul>
          <div class="row-btns">
            <button class="btn primary" data-act="add-player" ${full ? 'disabled' : ''}>${ic('plus')}<span>Add Player</span></button>
            ${db.roster.length > 1 ? `<button class="btn" data-act="sort-roster">${ic('sort')}<span>Sort by Number</span></button>` : ''}
            <button class="btn" data-act="roster-import">${ic('upload')}<span>Import</span></button>
            ${db.roster.length ? `<button class="btn" data-act="roster-export">${ic('share')}<span>Export</span></button>` : ''}
          </div>
        </section>

        <section class="card">
          <h2>Stats to Track</h2>
          <p class="hint">Hidden stats are removed from the game screen. Stats already recorded still show in the box score.</p>
          <div class="toggle-list">
            ${TOGGLEABLE.map(k => `<label class="toggle"><span>${STAT[k].setting || STAT[k].label}</span>
              <input type="checkbox" data-setting="stats.${k}" ${s.stats[k] ? 'checked' : ''}></label>`).join('')}
          </div>
        </section>

        <section class="card">
          <h2>Game Options</h2>
          <div class="toggle-list">
            <label class="toggle"><span>Track missed shots — our games<small>Adds a Missed row (FT, 2PT, 3PT) for shooting percentages.</small></span>
              <input type="checkbox" data-setting="trackMisses" ${s.trackMisses ? 'checked' : ''}></label>
            <label class="toggle"><span>Track missed shots — scouting games<small>Same Missed row in scouting games.</small></span>
              <input type="checkbox" data-setting="trackMissesScouting" ${s.trackMissesScouting ? 'checked' : ''}></label>
            <label class="toggle"><span>Track opponent score<small>Adds a small opponent score with FT / 2PT / 3PT buttons.</small></span>
              <input type="checkbox" data-setting="trackOpponent" ${s.trackOpponent ? 'checked' : ''}></label>
            <label class="toggle"><span>Chart shot locations — our games<small>After a 2PT or 3PT tap (made or missed), tap the court where the shot came from. Free throws aren't charted.</small></span>
              <input type="checkbox" data-setting="chartShots" ${s.chartShots ? 'checked' : ''}></label>
            <label class="toggle"><span>Chart shot locations — scouting games<small>Same court tap when watching an opponent's film.</small></span>
              <input type="checkbox" data-setting="chartShotsScouting" ${s.chartShotsScouting ? 'checked' : ''}></label>
            <div class="toggle"><span>Game format<small>Applies to new games.</small></span>
              <span class="seg">
                <label><input type="radio" name="pt" data-setting="periodType" value="quarters" ${s.periodType !== 'halves' ? 'checked' : ''}>Quarters</label>
                <label><input type="radio" name="pt" data-setting="periodType" value="halves" ${s.periodType === 'halves' ? 'checked' : ''}>Halves</label>
              </span></div>
            <div class="toggle"><span>Appearance<small>Auto follows your device's light/dark setting.</small></span>
              <span class="seg">
                ${['auto', 'light', 'dark'].map(t => `<label><input type="radio" name="theme" data-setting="theme" value="${t}" ${(s.theme || 'auto') === t ? 'checked' : ''}>${t[0].toUpperCase() + t.slice(1)}</label>`).join('')}
              </span></div>
          </div>
        </section>

        <section class="card">
          <h2>Backup &amp; Transfer</h2>
          <p class="hint">Data is saved on this device only. To move games to another iPad or iPhone, send a backup (or a single game from its box score) and import it there.</p>
          <div class="row-btns">
            <button class="btn" data-act="export-backup">${ic('share')}<span>Export Backup</span></button>
            <button class="btn" data-act="import">${ic('upload')}<span>Import Game or Backup</span></button>
            <button class="btn danger" data-act="erase-all">${ic('trash')}<span>Erase All Data</span></button>
          </div>
        </section>

        <div class="settings-done">
          <p class="hint" style="margin:0">Changes save automatically as you type.</p>
          <button class="btn primary block" data-act="settings-done">${doneLabel()}</button>
          <div class="version-row">Version ${APP_VERSION} · <button class="link" data-act="check-updates">Check for Updates</button></div>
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
  function lockedMsg(g) {
    if (!g?.final) return false;
    toast('This game is final. Tap Reopen to change stats.');
    return true;
  }
  const actions = {
    go: el => { location.hash = el.dataset.to; },
    'settings-done': () => { location.hash = returnTo; },
    'close-modal': () => closeModal(),
    'new-game': () => newGameModal(),
    'delete-game': el => {
      const g = getGame(el.dataset.id);
      if (!g) return;
      if (!confirm(`Delete the game ${gameTitleText(g)} on ${fmtDate(g.date)}? This can't be undone.`)) return;
      db.games = db.games.filter(x => x.id !== g.id);
      save();
      renderGames();
    },

    // live game
    add: el => {
      const g = current(); if (lockedMsg(g)) return; const cell = el.closest('.cell');
      const { pid, stat } = cell.dataset, v = Number(el.dataset.v);
      // Field goals (not free throws) go through the court sheet when charting is on.
      const charting = isScouting(g) ? db.settings.chartShotsScouting : db.settings.chartShots;
      if (charting && (stat === 'pts' || stat === 'miss') && v > 1) { courtSheet(g, pid, stat, v); return; }
      commitAdd(g, pid, stat, v);
    },
    'cs-tap': (el, e) => courtTap(el, e),
    'cs-save': el => saveShot(Number(el.dataset.v)),
    'cs-skip': () => saveShot(pendingShot?.v, false),
    'player-sheet': el => playerSheet(current(), el.dataset.pid),
    'player-save': el => savePlayerSheet(current(), el.dataset.pid),
    'scout-add': () => addScoutPlayers(current()),
    minus: el => {
      const g = current(); if (lockedMsg(g)) return; const cell = el.closest('.cell');
      const e = removeLast(g, cell.dataset.pid, cell.dataset.stat, gridScope === 'q' ? g.period : 0);
      if (!e) return;
      updateGame(g); flash(cell); toast('Removed ' + describe(g, e), true);
    },
    'opp-add': el => {
      const g = current(); if (lockedMsg(g)) return;
      const e = addEvent(g, 'opp', 'pts', Number(el.dataset.v));
      updateGame(g); toast(describe(g, e), true);
    },
    'opp-minus': () => {
      const g = current(); if (lockedMsg(g)) return;
      const e = removeLast(g, 'opp', 'pts');
      if (e) { updateGame(g); toast('Removed ' + describe(g, e), true); }
    },
    undo: () => {
      const g = current(); if (!g || lockedMsg(g)) return;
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
    'grid-scope': () => {
      const g = current(); if (!g || g.final) return;
      gridScope = gridScope === 'q' ? 'game' : 'q';
      updateGame(g);
      toast(gridScope === 'q' ? `Showing ${periodLabel(g, g.period)} stats only` : 'Showing whole-game totals');
    },
    'mark-final': () => {
      const g = current(); g.final = true; arranging = false; save(); route();
      toast('Game marked final — stats are locked');
    },
    reopen: () => {
      const g = current(); g.final = false; save(); route();
      toast('Game reopened for editing');
    },
    arrange: () => {
      arranging = !arranging;
      renderGame(current());
      if (arranging) toast("Drag a player's name to move them");
    },

    // box score
    'box-filter': el => { boxFilter = Number(el.dataset.n); keepScroll(() => renderBox(current())); },
    'box-tab': el => { boxTab = el.dataset.t; keepScroll(() => renderBox(current())); },
    'chart-player': el => { chartPlayer = el.dataset.pid; keepScroll(() => renderBox(current())); },
    'season-filter': el => { seasonFilter = el.dataset.s; keepScroll(renderSeason); },
    'season-mode': el => { seasonMode = el.dataset.m; keepScroll(renderSeason); },
    'season-sort': el => {
      const k = el.dataset.k;
      seasonSort = seasonSort.key === k ? { key: k, dir: -seasonSort.dir } : { key: k, dir: k === 'name' || k === 'num' ? 1 : -1 };
      keepScroll(renderSeason);
    },
    'season-games': () => seasonGamesModal(),
    'season-player': el => playerLogModal(el.dataset.key),
    'season-csv': () => shareFile(`${slug(db.settings.teamName)}-season-${slug(seasonFilter === 'all' ? 'all-games' : seasonFilter)}.csv`, 'text/csv', seasonCSV()),
    'share-text': () => { closeModal(); shareText(boxText(current())); },
    'share-image': () => { closeModal(); shareBoxImage(current()); },
    'share-box': () => shareBoxModal(),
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
    'apply-update': () => location.reload(),
    'check-updates': () => checkForUpdates(),
    'set-accent': el => { db.settings.accent = sameColor(el.dataset.hex, DEFAULT_ACCENT) ? '' : el.dataset.hex; save(); applyTeamColors(); keepScroll(renderSettings); },
    'logo-upload': () => { const inp = $('#logo-input'); inp.value = ''; inp.click(); },
    'logo-remove': () => { db.settings.logo = ''; db.settings.logoColor = ''; save(); updateIcons(); keepScroll(renderSettings); },
    'icon-help': () => openModal(`
      <h2>Update the Home Screen icon</h2>
      <p class="hint" style="margin:0">iPhone and iPad save the icon when the app is added and don't let it change afterward. To get the new icon:</p>
      <ol class="steps">
        <li><b>Export Backup</b> (bottom of this page) and save the file to Files. <b>Removing the app erases its data</b>, so don't skip this.</li>
        <li>Press and hold the app on your Home Screen → <b>Delete Bookmark</b> / <b>Remove</b>.</li>
        <li>Open the link in Safari → Share → <b>Add to Home Screen</b>. The new icon is used.</li>
        <li>Open the app → Team &amp; Settings → <b>Import Game or Backup</b> → choose your backup file.</li>
      </ol>
      <div class="modal-actions"><button class="btn primary" data-act="close-modal">Got it</button></div>`),
    'roster-export': () => exportRoster(),
    'roster-file': () => { const inp = $('#roster-input'); inp.value = ''; inp.click(); },
    'roster-apply': () => applyRosterImport(),
    import: () => { const inp = $('#import-input'); inp.value = ''; inp.click(); },
    'erase-all': () => {
      if (!confirm('Erase ALL games, roster and settings on this device? Export a backup first if you want to keep anything.')) return;
      if (!confirm('Are you sure? This cannot be undone.')) return;
      db = defaults(); save(); applyTheme(); applyTeamColors(); location.hash = '#/'; route();
    },
  };

  document.addEventListener('click', e => {
    if (e.target.closest('.grid.locked .cell')) { lockedMsg(current()); return; }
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
    if (el.dataset.change === 'custom-accent') { applyTeamColors(el.value); el.closest('.swatch').style.setProperty('--sw', el.value); return; }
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
      if (el.dataset.setting === 'theme') applyTheme();
      if (el.dataset.setting === 'iconStyle') updateIcons();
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
    if (el.dataset.change === 'season-game') {
      const g = getGame(el.value);
      if (g) { g.excludeFromSeason = !el.checked; save(); keepScroll(renderSeason); }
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
    if (el.id === 'logo-input' && el.files && el.files[0]) loadLogo(el.files[0]);
    if (el.dataset.change === 'custom-accent') { db.settings.accent = el.value; save(); applyTeamColors(); keepScroll(renderSettings); }
    if (el.name === 'rmode') updateRosterPreview();
    if (el.name === 'gtype') {
      const scouting = el.value === 'scouting';
      $('#ng-ours').hidden = scouting;
      $('#ng-scout').hidden = !scouting;
      $('#ng-opp-lbl').textContent = scouting ? 'Team you’re scouting' : 'Opponent';
      $('#new-game-form input[name="opponent"]').placeholder = scouting ? 'e.g. Benzie Central' : 'e.g. Eagles';
      if (scouting) $('#ng-scout textarea').focus();
    }
    if (el.name === 'cs-v' && pendingShot) { pendingShot.v = Number(el.value); updateCourtSheet(); }
  });
  // Enter in the player note saves it.
  document.addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.closest?.('#ps-note, #ps-num, #ps-name')) {
      e.preventDefault();
      const btn = $('[data-act="player-save"]');
      if (btn) actions['player-save'](btn);
    }
  });

  // Keyboard: Cmd/Ctrl+Z undoes during a game (handy with a keyboard case).
  document.addEventListener('keydown', e => {
    if (view === 'game' && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z' && !modal.open) {
      e.preventDefault(); actions.undo();
    }
  });

  // ================= Team colors & logo =================
  const DEFAULT_ACCENT = '#f26a1b';
  const PRESETS = [
    ['Orange', '#f26a1b'], ['Maroon', '#7a1f2e'], ['Crimson', '#a6192e'], ['Red', '#d21f2b'],
    ['Navy', '#1b2a52'], ['Royal Blue', '#1d4fd8'], ['Sky Blue', '#4b9cd3'], ['Teal', '#0e8a8c'],
    ['Kelly Green', '#1f8a3b'], ['Forest Green', '#1d4a2b'], ['Purple', '#5b2a86'], ['Gold', '#f1b40f'],
    ['Black', '#1f1f22'],
  ];
  function swatchList() {
    const list = PRESETS.map(([name, hex]) => ({ name, hex }));
    if (db.settings.logoColor) list.unshift({ name: 'From logo', hex: db.settings.logoColor, logo: true });
    return list;
  }
  const hexToRgb = h => { h = String(h || '').replace('#', ''); if (h.length === 3) h = [...h].map(c => c + c).join(''); const n = parseInt(h, 16) || 0; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const rgbToHex = rgb => '#' + rgb.map(v => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('');
  const sameColor = (a, b) => String(a || '').toLowerCase() === String(b || '').toLowerCase();
  function rgbToHsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min, s = l > .5 ? d / (2 - max - min) : d / (max + min);
    const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h / 6, s, l];
  }
  function hslToRgb([h, s, l]) {
    if (!s) return [l * 255, l * 255, l * 255];
    const q = l < .5 ? l * (1 + s) : l + s - l * s, p = 2 * l - q;
    const f = t => { t = (t + 1) % 1; return t < 1 / 6 ? p + (q - p) * 6 * t : t < .5 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p; };
    return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
  }
  const lum = rgb => { const f = c => { c /= 255; return c <= .03928 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4; }; return .2126 * f(rgb[0]) + .7152 * f(rgb[1]) + .0722 * f(rgb[2]); };
  const contrast = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
  // Nudge lightness until the color reads clearly (3:1) against the given background.
  function readableOn(hex, bg, dir) {
    let [h, s, l] = rgbToHsl(hexToRgb(hex));
    const bgRgb = hexToRgb(bg);
    for (let i = 0; i < 30 && contrast(hslToRgb([h, s, l]), bgRgb) < 3.2; i++) l = Math.max(0, Math.min(1, l + dir * .03));
    return hslToRgb([h, s, l]);
  }
  function accentVars(hex, dark) {
    const rgb = readableOn(hex, dark ? '#17191d' : '#f2f2f7', dark ? 1 : -1);
    const on = contrast(rgb, [255, 255, 255]) >= contrast(rgb, [20, 20, 22]) ? '#ffffff' : '#141416';
    const [r, g, b] = rgb.map(Math.round);
    return `--accent:${rgbToHex(rgb)};--accent-soft:rgba(${r},${g},${b},${dark ? .18 : .12});--on-accent:${on};`;
  }
  function applyTeamColors(previewHex) {
    const hex = previewHex || db.settings.accent || DEFAULT_ACCENT;
    let el = document.getElementById('team-colors');
    if (!el) { el = document.createElement('style'); el.id = 'team-colors'; document.head.appendChild(el); }
    const light = accentVars(hex, false), dark = accentVars(hex, true);
    // Raw team color for the big colored header cards, with readable text on top.
    const trgb = hexToRgb(hex);
    const onTeam = contrast(trgb, [255, 255, 255]) >= contrast(trgb, [20, 20, 22]) ? '#ffffff' : '#141416';
    const toastAccent = rgbToHex(readableOn(hex, '#2c2e34', 1));
    el.textContent = `:root{${light}--team:${hex};--on-team:${onTeam};}:root[data-theme="dark"]{${dark}}` +
      `@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){${dark}}}#toast button{color:${toastAccent}}`;
    updateIcons(hex);
  }

  // ----- App icon: basketball in the team color, or the team logo -----
  let iconToken = 0, lastIcon = '';
  function setLink(rel, href, type) {
    let link = document.querySelector(`link[rel="${rel}"]`);
    if (!link) { link = document.createElement('link'); link.rel = rel; document.head.appendChild(link); }
    link.href = href;
    if (type) link.type = type; else link.removeAttribute('type');
  }
  async function updateIcons(colorHex) {
    const token = ++iconToken;
    const s = db.settings;
    const color = colorHex || s.accent || DEFAULT_ACCENT;
    let logo = null;
    if (s.iconStyle === 'logo' && s.logo) {
      logo = new Image(); logo.src = s.logo;
      try { await logo.decode(); } catch { logo = null; }
    }
    if (token !== iconToken) return; // a newer update started
    const rgb = hexToRgb(color);
    const lines = contrast(rgb, [255, 255, 255]) >= contrast(rgb, [20, 20, 22]) ? '#ffffff' : '#141416';
    const make = size => {
      const c = document.createElement('canvas'); c.width = c.height = size;
      const x = c.getContext('2d');
      if (logo) {
        x.fillStyle = '#ffffff'; x.fillRect(0, 0, size, size);
        const pad = size * .12, box = size - pad * 2;
        const r = Math.min(box / logo.naturalWidth, box / logo.naturalHeight);
        const w = logo.naturalWidth * r, h = logo.naturalHeight * r;
        x.drawImage(logo, (size - w) / 2, (size - h) / 2, w, h);
      } else {
        x.fillStyle = color; x.fillRect(0, 0, size, size);
        x.scale(size / 512, size / 512);
        x.strokeStyle = lines; x.lineWidth = 22; x.lineCap = 'round';
        x.beginPath(); x.arc(256, 256, 168, 0, Math.PI * 2); x.stroke();
        x.stroke(new Path2D('M256 88v336M88 256h336'));
        x.stroke(new Path2D('M137 137c40 40 62 76 62 119s-22 79-62 119M375 137c-40 40-62 76-62 119s22 79 62 119'));
      }
      return c.toDataURL('image/png');
    };
    setLink('icon', make(64), 'image/png');
    lastIcon = make(180);
    setLink('apple-touch-icon', lastIcon);
    const prev = $('#icon-preview');
    if (prev) prev.src = lastIcon;
    updateSplash(color, token);
  }

  // ----- iPhone/iPad launch screen: team color + logo instead of a blank white flash -----
  // iOS reads this when "Add to Home Screen" is tapped, so it only matters in Safari (not once installed).
  async function updateSplash(color, token) {
    const iosSafari = 'standalone' in navigator && !navigator.standalone;
    if (!iosSafari) return;
    const s = db.settings;
    let logo = null;
    if (s.logo) {
      logo = new Image(); logo.src = s.logo;
      try { await logo.decode(); } catch { logo = null; }
    }
    if (token !== iconToken) return;
    const rgb = hexToRgb(color);
    const ink = contrast(rgb, [255, 255, 255]) >= contrast(rgb, [20, 20, 22]) ? '#ffffff' : '#141416';
    const dpr = window.devicePixelRatio || 1;
    const sw = Math.round(screen.width * dpr), sh = Math.round(screen.height * dpr);
    const make = (W, H) => {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const x = c.getContext('2d');
      x.fillStyle = color; x.fillRect(0, 0, W, H);
      const glow = x.createLinearGradient(0, 0, W, H);
      glow.addColorStop(0, 'rgba(255,255,255,.14)'); glow.addColorStop(.6, 'rgba(255,255,255,0)');
      x.fillStyle = glow; x.fillRect(0, 0, W, H);
      const u = Math.min(W, H);
      const box = u * .3, cx = W / 2, cy = H / 2 - u * .06;
      if (logo) {
        const r = box * .2;
        x.fillStyle = '#ffffff'; x.beginPath();
        x.roundRect ? x.roundRect(cx - box / 2, cy - box / 2, box, box, r) : x.rect(cx - box / 2, cy - box / 2, box, box);
        x.fill();
        const inner = box * .8, k = Math.min(inner / logo.naturalWidth, inner / logo.naturalHeight);
        const w = logo.naturalWidth * k, h = logo.naturalHeight * k;
        x.drawImage(logo, cx - w / 2, cy - h / 2, w, h);
      } else {
        x.save(); x.translate(cx - box / 2, cy - box / 2); x.scale(box / 512, box / 512);
        x.strokeStyle = ink; x.lineWidth = 20; x.lineCap = 'round';
        x.beginPath(); x.arc(256, 256, 200, 0, Math.PI * 2); x.stroke();
        x.stroke(new Path2D('M256 56v400M56 256h400'));
        x.stroke(new Path2D('M115 115c48 48 74 91 74 141s-26 93-74 141M397 115c-48 48-74 91-74 141s26 93 74 141'));
        x.restore();
      }
      x.fillStyle = ink; x.textAlign = 'center'; x.textBaseline = 'alphabetic';
      x.font = `700 ${Math.round(u * .065)}px -apple-system, system-ui, sans-serif`;
      x.fillText(s.teamName || 'Bench Book', cx, cy + box / 2 + u * .13, W * .86);
      x.globalAlpha = .6;
      x.font = `600 ${Math.round(u * .035)}px -apple-system, system-ui, sans-serif`;
      x.fillText('Bench Book', cx, H - u * .09);
      return c.toDataURL('image/png');
    };
    // Spread the work out so it never stalls the UI.
    await new Promise(r => setTimeout(r, 300));
    if (token !== iconToken) return;
    for (const [orient, W, H] of [['portrait', Math.min(sw, sh), Math.max(sw, sh)], ['landscape', Math.max(sw, sh), Math.min(sw, sh)]]) {
      let link = document.querySelector(`link[rel="apple-touch-startup-image"][data-o="${orient}"]`);
      if (!link) { link = document.createElement('link'); link.rel = 'apple-touch-startup-image'; link.dataset.o = orient; link.media = `(orientation: ${orient})`; document.head.appendChild(link); }
      link.href = make(W, H);
      await new Promise(r => setTimeout(r, 50));
      if (token !== iconToken) return;
    }
  }
  const logoImg = size => (db.settings.logo ? `<img class="team-logo ${size}" src="${db.settings.logo}" alt="">` : '');
  function keepScroll(fn) { const pg = $('.page'); const top = pg ? pg.scrollTop : 0; fn(); const pg2 = $('.page'); if (pg2) pg2.scrollTop = top; }

  // Find the logo's main color: most common saturated, mid-lightness pixel bucket.
  function dominantColor(canvas) {
    const c = document.createElement('canvas'); c.width = c.height = 48;
    const ctx = c.getContext('2d'); ctx.drawImage(canvas, 0, 0, 48, 48);
    const px = ctx.getImageData(0, 0, 48, 48).data;
    const buckets = new Map();
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 160) continue;
      const rgb = [px[i], px[i + 1], px[i + 2]];
      const [, sat, l] = rgbToHsl(rgb);
      if (sat < .25 || l < .08 || l > .92) continue;
      const key = rgb.map(v => v >> 4).join(',');
      const b = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 };
      b.n++; b.r += rgb[0]; b.g += rgb[1]; b.b += rgb[2];
      buckets.set(key, b);
    }
    let best = null;
    for (const b of buckets.values()) if (!best || b.n > best.n) best = b;
    return best && best.n > 20 ? rgbToHex([best.r / best.n, best.g / best.n, best.b / best.n]) : '';
  }
  async function loadLogo(file) {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const w = img.naturalWidth || 256, h = img.naturalHeight || 256;
      const scale = Math.min(1, 320 / Math.max(w, h));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * scale)); c.height = Math.max(1, Math.round(h * scale));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      let data = c.toDataURL('image/webp', .9);
      if (!data.startsWith('data:image/webp')) data = c.toDataURL('image/png');
      const found = dominantColor(c);
      const hadCustomColor = !!db.settings.accent;
      db.settings.logo = data;
      db.settings.logoColor = found;
      if (found && !hadCustomColor) db.settings.accent = found;
      save();
      applyTeamColors();
      keepScroll(renderSettings);
      toast(found && !hadCustomColor ? 'Logo added — team color matched to it' : 'Logo added');
    } catch {
      alert("That image couldn't be opened. Try a PNG or JPG.");
    } finally { URL.revokeObjectURL(url); }
  }

  function applyTheme() {
    const t = db.settings.theme || 'auto';
    const root = document.documentElement;
    if (t === 'auto') delete root.dataset.theme; else root.dataset.theme = t;
    const dark = t === 'dark' || (t === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.content = dark ? '#0c0d10' : '#f2f2f7';
  }
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

  // ================= App updates =================
  // The offline cache serves the saved copy instantly; a new version installs in the
  // background and we offer a one-tap reload. Home Screen apps usually resume instead of
  // relaunching, so also check whenever the app comes back to the foreground.
  let swReg = null;
  const isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) && !/[?&]sw=1/.test(location.search); // ?sw=1 tests offline mode locally
  function showUpdateBar() {
    const bar = $('#update-bar');
    if (bar) bar.hidden = false;
  }
  if ('serviceWorker' in navigator && !isLocal) {
    let hadController = !!navigator.serviceWorker.controller;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController) showUpdateBar();
      hadController = true;
    });
    navigator.serviceWorker.register('sw.js').then(reg => {
      swReg = reg;
      reg.update().catch(() => {});
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    }).catch(() => {});
  }
  // Manual check: confirm the site is reachable, drop the saved app files (never your data), reload fresh.
  async function checkForUpdates() {
    if (!navigator.onLine) { toast('Connect to the internet to check for updates'); return; }
    toast('Checking for updates…');
    try {
      const res = await fetch('sw.js', { cache: 'no-store' });
      if (!res.ok) throw new Error();
      const latest = Number(((await res.text()).match(/const VERSION = (\d+)/) || [])[1]);
      if (latest && latest === APP_VERSION) { toast(`You're on the latest version (${APP_VERSION})`); return; }
    } catch { toast("Can't reach the site right now — try again later"); return; }
    if (swReg) await swReg.update().catch(() => {});
    if ('caches' in window) for (const k of await caches.keys()) await caches.delete(k);
    location.reload();
  }

  applyTheme();
  applyTeamColors();
  route();
})();
