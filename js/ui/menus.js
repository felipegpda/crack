// Menú principal, creación de jugador, resumen de temporada y retiro.
import { esc, money, seasonLabel, ICONS, crest, ovrChip } from './common.js';
import { POSITIONS, POS_KEYS } from '../core/attributes.js';
import { DIFFICULTY } from '../core/development.js';
import { ORIGINS, nationName } from '../core/player.js';
import { NATIONS } from '../data/names.js';
import { COUNTRIES } from '../data/leagues.js';
import { slotInfo, getHall, cloudStatus } from '../save.js';
import { totals } from '../core/awards.js';

export function titleScreen() {
  const slots = [1, 2, 3].map((s) => slotInfo(s));
  return `<div class="hero">
    <div class="ball">${ICONS.ball}</div>
    ${window.__installReady ? '<button class="btn primary" data-act="install">📲 Instalar Crack como app</button>' : ''}
    <div class="logo">CRACK</div>
    <div class="tagline">Tu carrera, de la cantera a la leyenda.<br><span class="tiny">Sin anuncios. Sin esperas. Sin pagos.</span></div>
    <div class="card">
      <h3>Partidas</h3>
      ${slots
        .map((s, i) =>
          s
            ? `<div class="row" style="padding:8px 0;border-bottom:1px solid rgba(38,58,90,.5)"><div class="grow"><b>${esc(s.name)}</b><div class="small muted">${s.retired ? 'Retirado' : `${s.age} años · ${esc(s.club)} · ${seasonLabel(s.year)}`}</div></div><button class="btn sm primary" data-act="load" data-arg="${i + 1}">Jugar</button><button class="btn sm danger" data-act="delslot" data-arg="${i + 1}">✕</button></div>`
            : `<div class="row" style="padding:8px 0;border-bottom:1px solid rgba(38,58,90,.5)"><div class="grow muted">Ranura ${i + 1} vacía</div><button class="btn sm" data-act="newgame" data-arg="${i + 1}">Nueva carrera</button></div>`
        )
        .join('')}
    </div>
    <div class="small muted center">${{ cloud: '☁️ Tus partidas se guardan en tu cuenta de Claude.', syncing: '☁️ Sincronizando partidas…', error: 'No se pudo sincronizar con la nube; las partidas quedan en este dispositivo.', full: 'El espacio en la nube está lleno; las partidas quedan en este dispositivo.' }[cloudStatus()] || 'Las partidas se guardan en este dispositivo.'}</div>
    <div class="btn-row">
      <button class="btn" data-act="hall">🏛️ Salón de la fama</button>
      <button class="btn" data-act="editor">✏️ Clubes</button>
      <label class="btn" style="margin:0">📂 Importar<input type="file" accept=".json,application/json" data-act="import" hidden></label>
    </div>
  </div>`;
}

export function hallScreen() {
  const h = getHall();
  return `<div class="page">
    <div class="row between"><h2>🏛️ Salón de la fama</h2><button class="btn sm" data-act="title">Volver</button></div>
    ${h.length ? h.map((x, i) => `<div class="card"><div class="row"><div class="ovr" style="font-size:1.6rem;min-width:44px">${i + 1}</div><div class="grow"><b>${esc(x.name)}</b><div class="small muted">${esc(x.tier)} · ${x.score} pts de legado</div><div class="small muted">${x.apps} partidos · ${x.goals} goles · ${x.titles} títulos${x.ballon ? ` · ${x.ballon} Ballon d'Or` : ''}</div><div class="tiny muted">${esc(x.clubs)}</div></div></div></div>`).join('') : '<div class="card small muted">Todavía no hay carreras terminadas. Cuando te retires, tu carrera quedará aquí.</div>'}
  </div>`;
}

export function newGameScreen(form) {
  const f = form;
  const nations = NATIONS.slice().sort((a, b) => a.name.localeCompare(b.name, 'es'));
  const countries = Object.entries(COUNTRIES);
  return `<div class="page">
    <div class="row between"><h2>${f.heir ? 'El legado continúa' : 'Nueva carrera'}</h2><button class="btn sm" data-act="title">Volver</button></div>
    ${f.heir ? `<div class="card small">Juegas con el hijo de <b>${esc(f.heir.name)}</b>. Hereda parte del talento y un apellido conocido.</div>` : ''}
    <div class="card col">
      <div class="row"><label class="field grow"><span>Nombre</span><input type="text" data-field="first" value="${esc(f.first)}" maxlength="20"></label><label class="field grow"><span>Apellido</span><input type="text" data-field="last" value="${esc(f.last)}" maxlength="22" ${f.heir ? 'readonly' : ''}></label></div>
      <label class="field"><span>Apodo (opcional)</span><input type="text" data-field="nick" value="${esc(f.nick)}" maxlength="18" placeholder="Así te llamarán en los relatos"></label>
      <label class="field"><span>Nacionalidad</span><select data-field="nation">${nations.map((n) => `<option value="${n.code}" ${n.code === f.nation ? 'selected' : ''}>${esc(n.name)}</option>`).join('')}</select></label>
      <div class="row">
        <label class="field grow"><span>Posición</span><select data-field="pos">${POS_KEYS.map((k) => `<option value="${k}" ${k === f.pos ? 'selected' : ''}>${POSITIONS[k].n}</option>`).join('')}</select></label>
        <label class="field" style="width:120px"><span>Pie hábil</span><select data-field="foot">${['Derecho', 'Izquierdo', 'Ambos'].map((x) => `<option ${x === f.foot ? 'selected' : ''}>${x}</option>`).join('')}</select></label>
      </div>
      <label class="field"><span>Altura: <b data-out="height">${f.height} cm</b></span><input type="range" min="165" max="198" value="${f.height}" data-field="height"></label>
    </div>
    <div class="section-title">Origen</div>
    ${Object.entries(ORIGINS)
      .map(([k, o]) => `<div class="card flat" data-act="origin" data-arg="${k}" style="cursor:pointer;${f.origin === k ? 'border-color:var(--accent);background:rgba(51,209,122,.08)' : ''}"><b>${o.n}</b><div class="small muted">${o.d}</div></div>`)
      .join('')}
    <div class="card col">
      <label class="field"><span>País donde empiezas</span><select data-field="country">${countries.map(([k, c]) => `<option value="${k}" ${k === f.country ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
      <label class="field"><span>Dificultad</span><select data-field="difficulty">${Object.entries(DIFFICULTY).map(([k, d]) => `<option value="${k}" ${k === f.difficulty ? 'selected' : ''}>${d.n}</option>`).join('')}</select></label>
      <div class="tiny muted">Promesa: más desarrollo y menos lesiones. Leyenda: todo cuesta más.</div>
    </div>
    <button class="btn primary big" data-act="start">Comenzar carrera</button>
    <div class="gap"></div>
  </div>`;
}

export function seasonEndSheet(G, se) {
  const p = G.player;
  const pos = se.position;
  const aw = se.awards;
  const hist = G.history.filter((h) => h.year === se.year);
  const t = hist.reduce((a, h) => ({ apps: a.apps + h.apps, goals: a.goals + h.goals, assists: a.assists + h.assists }), { apps: 0, goals: 0, assists: 0 });
  const rating = hist.length ? hist[hist.length - 1].rating : null;
  const titles = G.trophies.filter((x) => x.year === se.year);
  const tour = se.tournament;
  return `<div class="overlay"><div class="sheet">
    <div class="center"><div class="tiny muted">FIN DE TEMPORADA</div><h2 style="font-size:1.5rem">${seasonLabel(se.year)}</h2></div>
    <div class="gap"></div>
    <div class="kpis"><div class="kpi"><div class="v">${t.apps}</div><div class="l">Partidos</div></div><div class="kpi"><div class="v">${t.goals}</div><div class="l">Goles</div></div><div class="kpi"><div class="v">${t.assists}</div><div class="l">Asist.</div></div><div class="kpi"><div class="v">${rating ?? '–'}</div><div class="l">Nota</div></div></div>
    ${pos ? `<div class="card flat" style="margin-top:10px"><div class="small">Tu club terminó <b>${pos.pos}° de ${pos.of}</b> en ${esc(G.leagues[pos.league].name)}.${se.promoted ? ' <span class="good">¡Ascenso!</span>' : ''}${se.relegated ? ' <span class="bad">Descenso.</span>' : ''}</div></div>` : ''}
    ${titles.length ? `<div class="card flat" style="margin-top:10px"><h3>🏆 Títulos</h3>${titles.map((x) => `<div class="small">${esc(x.name)}</div>`).join('')}</div>` : ''}
    <div class="card flat" style="margin-top:10px"><h3>🎖️ Premios</h3>
      ${aw.list.length ? aw.list.map((a) => `<div class="small"><b>${esc(a.name)}</b></div>`).join('') : '<div class="small muted">Sin premios individuales esta vez.</div>'}
      ${aw.nominated ? `<div class="small" style="margin-top:6px">Ballon d'Or: quedaste en el puesto <b>${aw.nominated}</b>.</div>` : ''}
      ${aw.others.ballon ? `<div class="tiny muted" style="margin-top:6px">Ballon d'Or: ${esc(aw.others.ballon)}</div>` : ''}
    </div>
    ${tour ? `<div class="card flat" style="margin-top:10px"><h3>🌎 ${esc(tour.name)}</h3><div class="small">${tour.called ? `Fuiste convocado. ${esc(nationName(p.nation))}: <b>${esc(tour.myStage)}</b>.` : tour.inTournament ? `No fuiste convocado. ${esc(nationName(p.nation))}: ${esc(tour.myStage)}.` : `${esc(nationName(p.nation))} no participó.`}</div>${tour.log.map((g) => `<div class="tiny muted">${esc(g.stage)}: vs ${esc(nationName(g.opp))} ${g.my}-${g.their}${g.pens ? ' (pen.)' : ''} · nota ${g.rating}${g.goals ? ` · ${g.goals}G` : ''}</div>`).join('')}<div class="small" style="margin-top:6px">Campeón: <b>${esc(nationName(tour.champion))}</b></div></div>` : ''}
    <div class="small muted center" style="margin-top:10px">Ahora tienes ${p.age} años.${p.contract ? '' : ' Eres agente libre.'}</div>
    <button class="btn primary big" data-act="closeseason" style="margin-top:12px">Comenzar ${seasonLabel(G.year)}</button>
  </div></div>`;
}

export function retiredScreen(G) {
  const p = G.player;
  const L = G.legacy;
  const t = G.history.reduce((a, h) => ({ apps: a.apps + h.apps, goals: a.goals + h.goals, assists: a.assists + h.assists }), { apps: 0, goals: 0, assists: 0 });
  const clubs = [...new Set(G.history.map((h) => h.clubName))];
  const ballon = G.awards.filter((a) => a.key === 'ballon').length;
  return `<div class="page">
    <div class="center" style="margin-top:20px"><div class="tiny muted">FIN DE LA CARRERA</div><h2 style="font-size:1.6rem">${esc(p.first)} ${esc(p.last)}</h2><div class="small muted">${esc(L.reason || '')}</div></div>
    <div class="card center"><div class="ovr" style="font-size:3rem">${L.score}</div><div class="small muted">puntos de legado</div><div style="font-weight:800;font-size:1.2rem;margin-top:6px" class="gold">${esc(L.tier)}</div></div>
    <div class="kpis"><div class="kpi"><div class="v">${t.apps}</div><div class="l">Partidos</div></div><div class="kpi"><div class="v">${t.goals}</div><div class="l">Goles</div></div><div class="kpi"><div class="v">${G.trophies.length}</div><div class="l">Títulos</div></div><div class="kpi"><div class="v">${p.caps}</div><div class="l">Selección</div></div></div>
    <div class="card"><h3>Clubes</h3><div class="small">${clubs.map(esc).join(' → ')}</div></div>
    ${G.trophies.length ? `<div class="card"><h3>Palmarés</h3>${G.trophies.map((x) => `<div class="small">🏆 ${esc(x.name)} · ${seasonLabel(x.year)}</div>`).join('')}</div>` : ''}
    ${G.awards.length ? `<div class="card"><h3>Premios</h3>${G.awards.map((x) => `<div class="small">🎖️ ${esc(x.name)} · ${seasonLabel(x.year)}</div>`).join('')}</div>` : ''}
    ${ballon ? `<div class="card center gold"><b>${ballon} Ballon d'Or</b></div>` : ''}
    <button class="btn primary big" data-act="heir">👶 Jugar con tu hijo</button>
    <button class="btn big" data-act="title">Volver al menú</button>
  </div>`;
}

export function hallEntry(G) {
  const p = G.player;
  const t = G.history.reduce((a, h) => ({ apps: a.apps + h.apps, goals: a.goals + h.goals }), { apps: 0, goals: 0 });
  return {
    id: `${G.seed}-${p.first}-${p.last}`,
    name: `${p.first} ${p.last}`,
    score: G.legacy.score,
    tier: G.legacy.tier,
    apps: t.apps,
    goals: t.goals,
    titles: G.trophies.length,
    ballon: G.awards.filter((a) => a.key === 'ballon').length,
    clubs: [...new Set(G.history.map((h) => h.clubName))].join(' → '),
    year: G.year,
  };
}

export { totals };
