// Arranque y controlador de la interfaz.
import { newGame, restoreGame, snapshot, beginWeek, finishWeek, advance, resolveEvent, acceptOffer, rejectOffer, negotiateOffer, talkToCoach, requestTransfer, requestLoan, buy, sell, toggleStaff, retire, autoPlayMatch } from './core/career.js';
import { topbar, nav, homeScreen, playerScreen, clubScreen, careerScreen, lifeScreen, inboxSheet, settingsSheet } from './ui/screens.js';
import { titleScreen, hallScreen, newGameScreen, seasonEndSheet, retiredScreen, hallEntry } from './ui/menus.js';
import { playMatchView } from './ui/matchview.js';
import { toast } from './ui/common.js';
import { saveSlot, loadSlot, deleteSlot, addToHall, exportGame, importGame, initCloud, getOverrides, saveOverrides } from './save.js';
import { editorSheet, applyEdit } from './ui/editor.js';
import { randomName } from './core/player.js';
import { legacyScore } from './core/awards.js';

const app = document.getElementById('app');

// Confirmación dentro de la página (los diálogos del navegador no funcionan en todas partes).
function askConfirm(text, okLabel = 'Confirmar') {
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'overlay';
    el.innerHTML = `<div class="sheet"><div style="font-weight:700;margin-bottom:14px">${text.replace(/[<>&]/g, '')}</div><div class="btn-row"><button class="btn" data-k="0">Cancelar</button><button class="btn primary" data-k="1">${okLabel}</button></div></div>`;
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-k]');
      if (!b && e.target !== el) return;
      el.remove();
      resolve(b ? b.dataset.k === '1' : false);
    });
    document.body.appendChild(el);
  });
}
let G = null;
const ui = { screen: 'title', view: 'home', sheet: null, clubTab: null, careerTab: null, leagueSel: null, form: null, busy: false };

function lum(hex) {
  const h = (hex || '#000').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((x) => x + x).join('') : h, 16);
  return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
}

function setClubColors() {
  const c = G?.player?.contract ? G.clubs[G.player.contract.club] : null;
  let bg = c ? c.c1 : '#2a4a7a';
  // la barra lleva texto blanco: usa el color más oscuro del club
  if (c && lum(c.c1) > 0.55) bg = lum(c.c2) < lum(c.c1) ? c.c2 : '#2a3550';
  if (lum(bg) > 0.55) bg = '#2a3550';
  document.documentElement.style.setProperty('--club1', bg);
  document.documentElement.style.setProperty('--club2', c ? c.c2 : '#ffffff');
}

function save() {
  if (!G) return;
  snapshot(G);
  if (!saveSlot(G.slot, G)) toast('No se pudo guardar en este navegador.');
}

function render() {
  if (ui.screen === 'title') {
    app.innerHTML = titleScreen() + (ui.sheet === 'editor' ? editorSheet(null, ui, getOverrides()) : '');
    return;
  }
  if (ui.screen === 'hall') {
    app.innerHTML = hallScreen();
    return;
  }
  if (ui.screen === 'newgame') {
    app.innerHTML = newGameScreen(ui.form);
    return;
  }
  if (!G) return;
  if (G.player.retired) {
    if (!G.hallSaved) {
      addToHall(hallEntry(G));
      G.hallSaved = true;
      save();
    }
    setClubColors();
    app.innerHTML = retiredScreen(G);
    return;
  }
  setClubColors();
  let body = '';
  if (ui.view === 'home') body = homeScreen(G);
  if (ui.view === 'player') body = playerScreen(G);
  if (ui.view === 'club') body = clubScreen(G, ui);
  if (ui.view === 'career') body = careerScreen(G, ui);
  if (ui.view === 'life') body = lifeScreen(G);
  let sheet = '';
  if (G.seasonEnd) sheet = seasonEndSheet(G, G.seasonEnd);
  else if (ui.sheet === 'inbox') sheet = inboxSheet(G);
  else if (ui.sheet === 'settings') sheet = settingsSheet(G);
  else if (ui.sheet === 'editor') sheet = editorSheet(G, ui, getOverrides());
  const scrollY = window.scrollY;
  app.innerHTML = topbar(G) + body + nav(ui.view) + sheet;
  if (ui.keepScroll) window.scrollTo(0, scrollY);
  ui.keepScroll = false;
}

// ---------------------------------------------------------------- Partidos de la semana

function playWeek() {
  if (ui.busy || G.pending.length) return;
  ui.busy = true;
  G.stopReason = null;
  const cur = beginWeek(G);
  const toShow = cur.entries.filter((e) => e.m && (e.sel.role === 'start' || e.sel.role === 'sub'));
  let k = 0;
  const nextMatch = () => {
    if (k < toShow.length) {
      const e = toShow[k++];
      playMatchView(G, e, nextMatch);
      return;
    }
    for (const e of cur.entries) if (e.m && !e.m.done) autoPlayMatch(G, e.m);
    finishWeek(G);
    save();
    ui.busy = false;
    render();
    window.scrollTo(0, 0);
    weekToast();
  };
  nextMatch();
}

function weekToast() {
  const lw = G.lastWeek;
  if (G.newAchievements?.length) {
    toast(`🏅 Logro desbloqueado: ${G.newAchievements.join(', ')}`);
    G.newAchievements = [];
    return;
  }
  if (G.stopReason && G.stopReason !== 'Fin de temporada') toast(`⏸ ${G.stopReason}`);
  else if (lw && !lw.matches.length) toast('Semana de entrenamiento completada');
}

function doAdvance(mode) {
  if (ui.busy || G.pending.length) return;
  ui.busy = true;
  const res = advance(G, mode);
  save();
  ui.busy = false;
  render();
  window.scrollTo(0, 0);
  if (G.newAchievements?.length) {
    toast(`🏅 Logro desbloqueado: ${G.newAchievements.join(', ')}`);
    G.newAchievements = [];
  } else if (G.stopReason && G.stopReason !== 'Fin de temporada') toast(`⏸ ${G.stopReason}`);
  else toast(`Avanzaste ${res.length} semana${res.length === 1 ? '' : 's'}`);
}

// ---------------------------------------------------------------- Nueva partida

function defaultForm(slot, heir) {
  const nat = heir?.nation || 'CHI';
  const n = randomName(nat);
  return {
    slot,
    first: n.first,
    last: heir ? heir.last : n.last,
    nick: '',
    nation: nat,
    pos: heir?.pos || 'DC',
    foot: 'Derecho',
    height: 178,
    origin: heir ? 'aleatorio' : 'barrio',
    country: heir?.country || (['ENG', 'ESP', 'ITA', 'GER', 'FRA', 'POR', 'NED', 'BEL', 'ARG', 'BRA', 'CHI', 'MEX', 'KSA'].includes(nat) ? nat : 'CHI'),
    difficulty: 'profesional',
    heir: heir || null,
  };
}

function startGame() {
  const f = ui.form;
  if (!f.first.trim() || !f.last.trim()) return toast('Escribe nombre y apellido.');
  const opts = { ...f, first: f.first.trim(), last: f.last.trim(), nick: f.nick.trim(), height: Number(f.height), overrides: getOverrides() };
  if (f.heir) opts.paBonus = Math.min(8, Math.round(f.heir.score / 80));
  G = newGame(opts);
  G.slot = f.slot;
  if (f.heir) {
    G.player.status.fame = Math.min(30, Math.round(f.heir.score / 20));
    G.player.heirOf = f.heir.name;
  }
  ui.screen = 'game';
  ui.view = 'home';
  ui.sheet = null;
  save();
  render();
  window.scrollTo(0, 0);
}

function loadGame(slot) {
  const data = loadSlot(slot);
  if (!data) return toast('No hay partida en esa ranura.');
  G = data;
  G.slot = slot;
  restoreGame(G);
  ui.screen = 'game';
  ui.view = 'home';
  ui.sheet = null;
  render();
}

// ---------------------------------------------------------------- Acciones

const actions = {
  nav(arg) {
    const [v, tab] = arg.split(':');
    ui.view = v;
    if (v === 'career' && tab) ui.careerTab = tab;
    render();
    window.scrollTo(0, 0);
  },
  inbox() {
    ui.sheet = 'inbox';
    render();
    G.inbox.forEach((m) => (m.read = true));
  },
  settings() {
    ui.sheet = 'settings';
    render();
  },
  editor() {
    ui.sheet = 'editor';
    render();
  },
  close() {
    ui.sheet = null;
    ui.keepScroll = true;
    render();
  },
  plan(arg) {
    const [k, v] = arg.split(':');
    G.player.plan[k] = v;
    if (k === 'focus' && v === 'attrs' && G.player.plan.attrs.length < 2) G.player.plan.attrs = ['rem', 'vel'];
    ui.keepScroll = true;
    render();
  },
  playweek: playWeek,
  advance: doAdvance,
  event(arg) {
    const [id, idx] = arg.split(':').map(Number);
    const text = resolveEvent(G, id, idx);
    save();
    ui.keepScroll = true;
    render();
    if (text) toast(text);
  },
  offer(arg) {
    const [what, idS] = arg.split(':');
    const id = Number(idS);
    let text = '';
    if (what === 'accept') text = acceptOffer(G, id);
    else if (what === 'reject') {
      rejectOffer(G, id);
      text = 'Oferta rechazada.';
    } else text = negotiateOffer(G, id, what);
    save();
    ui.keepScroll = true;
    render();
    toast(text);
  },
  talk(arg) {
    toast(talkToCoach(G, arg));
    save();
    render();
  },
  async reqtransfer() {
    if (!(await askConfirm('¿Seguro que quieres pedir el traspaso? A la afición no le gustará.', 'Pedir traspaso'))) return;
    toast(requestTransfer(G));
    save();
    render();
  },
  reqloan() {
    toast(requestLoan(G));
    save();
    render();
  },
  async retire() {
    if (!(await askConfirm('¿Anunciar tu retiro? La carrera terminará.', 'Retirarme'))) return;
    retire(G, 'Decides colgar los botines.');
    save();
    render();
    window.scrollTo(0, 0);
  },
  staff(k) {
    toast(toggleStaff(G, k));
    save();
    ui.keepScroll = true;
    render();
  },
  buy(id) {
    toast(buy(G, id));
    save();
    ui.keepScroll = true;
    render();
  },
  sell(id) {
    toast(sell(G, id));
    save();
    ui.keepScroll = true;
    render();
  },
  clubtab(k) {
    ui.clubTab = k;
    render();
  },
  careertab(k) {
    ui.careerTab = k;
    render();
  },
  opt(k) {
    G.options[k] = !G.options[k];
    save();
    render();
  },
  async export() {
    snapshot(G);
    toast(await exportGame(G));
  },
  savequit() {
    save();
    G = null;
    ui.sheet = null;
    ui.screen = 'title';
    render();
  },
  closeseason() {
    G.seasonEnd = null;
    save();
    render();
    window.scrollTo(0, 0);
  },
  // menú
  title() {
    G = null;
    ui.screen = 'title';
    setClubColors();
    render();
    window.scrollTo(0, 0);
  },
  hall() {
    ui.screen = 'hall';
    render();
  },
  load(slot) {
    loadGame(Number(slot));
  },
  async delslot(slot) {
    if (!(await askConfirm(`¿Borrar la partida de la ranura ${slot}? No se puede deshacer.`, 'Borrar'))) return;
    deleteSlot(Number(slot));
    render();
  },
  newgame(slot) {
    ui.form = defaultForm(Number(slot));
    ui.screen = 'newgame';
    render();
    window.scrollTo(0, 0);
  },
  origin(k) {
    ui.form.origin = k;
    ui.keepScroll = true;
    const y = window.scrollY;
    render();
    window.scrollTo(0, y);
  },
  start: startGame,
  heir() {
    const p = G.player;
    const heir = { name: `${p.first} ${p.last}`, last: p.last, nation: p.nation, pos: p.pos, score: G.legacy?.score || legacyScore(G), country: G.history.length ? G.clubs[G.history[0].club].country : 'CHI' };
    const slot = G.slot;
    ui.form = defaultForm(slot, heir);
    G = null;
    ui.screen = 'newgame';
    render();
    window.scrollTo(0, 0);
  },
};

app.addEventListener('click', (e) => {
  const stop = e.target.closest('[data-stop]');
  const el = e.target.closest('[data-act]');
  if (!el) return;
  if (el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
  if (stop && el.dataset.act === 'close' && !el.classList.contains('btn')) return;
  const fn = actions[el.dataset.act];
  if (fn) {
    e.preventDefault();
    fn(el.dataset.arg);
  }
});

app.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.field && ui.form) {
    ui.form[el.dataset.field] = el.value;
    if (el.dataset.field === 'nation' && !ui.form.heir) {
      const n = randomName(el.value);
      ui.form.first = n.first;
      ui.form.last = n.last;
      const codes = ['ENG', 'ESP', 'ITA', 'GER', 'FRA', 'POR', 'NED', 'BEL', 'ARG', 'BRA', 'CHI', 'MEX', 'KSA'];
      if (codes.includes(el.value)) ui.form.country = el.value;
      const y = window.scrollY;
      render();
      window.scrollTo(0, y);
    }
    return;
  }
  if (el.dataset.act === 'activity') {
    G.player.plan.activity = el.value;
    save();
  }
  if (el.dataset.act === 'planattr') {
    G.player.plan.attrs[Number(el.dataset.arg)] = el.value;
    save();
  }
  if (el.dataset.edit) {
    saveOverrides(applyEdit(G, getOverrides(), el));
    if (G) save();
    const y = document.querySelector('.sheet')?.scrollTop || 0;
    render();
    const sh = document.querySelector('.sheet');
    if (sh) sh.scrollTop = y;
    return;
  }
  if (el.dataset.act === 'editleague') {
    ui.editLeague = el.value;
    render();
    return;
  }
  if (el.dataset.act === 'leaguesel') {
    ui.leagueSel = el.value;
    render();
  }
  if (el.dataset.act === 'import' && el.files?.[0]) {
    importGame(el.files[0])
      .then((data) => {
        const slot = [1, 2, 3].find((s) => !loadSlot(s)) || 3;
        data.slot = slot;
        saveSlot(slot, data);
        toast(`Partida importada en la ranura ${slot}.`);
        render();
      })
      .catch(() => toast('El archivo no es una partida válida.'));
  }
});

app.addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.field && ui.form) {
    ui.form[el.dataset.field] = el.value;
    if (el.dataset.field === 'height') {
      const out = app.querySelector('[data-out="height"]');
      if (out) out.textContent = `${el.value} cm`;
    }
  }
});

render();

// Sincroniza con la cuenta de Claude cuando el juego corre como página privada.
initCloud().then((changed) => {
  if (changed && (ui.screen === 'title' || ui.screen === 'hall')) render();
});

// Botón "Instalar app" (Android/Chrome ofrece instalar la página como aplicación).
let installPrompt = null;
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  installPrompt = e;
  window.__installReady = true;
  if (ui.screen === 'title') render();
});
actions.install = async () => {
  if (!installPrompt) return toast('Abre el menú ⋮ de Chrome y elige "Instalar app".');
  installPrompt.prompt();
  await installPrompt.userChoice.catch(() => null);
  installPrompt = null;
  window.__installReady = false;
  render();
};

if ('serviceWorker' in navigator && (location.protocol === 'https:' || /^(localhost|127\.0\.0\.1)$/.test(location.hostname))) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

// Para depuración desde la consola
window.__crack = { get G() { return G; } };
