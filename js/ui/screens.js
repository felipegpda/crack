// Pantallas principales del juego.
import { esc, money, seasonLabel, ovrChip, ovrColor, ratingColor, crest, meter, ICONS, avatar, lineChart } from './common.js';
import { ATTRS, FAMILIES, POSITIONS, POS_KEYS } from '../core/attributes.js';
import { FOCUS, INTENSITY, DIFFICULTY } from '../core/development.js';
import { ACTIVITIES, PURCHASES, STAFF, totals, marketValue, playerOvr, playerName, ACHIEVEMENTS } from '../core/career.js';
import { potentialRange, nationName, NATION_BY_CODE, ROLES } from '../core/player.js';
import { sortTable, weekFixtures, WEEKS, inWindow, SUMMER_WINDOW, WINTER_WINDOW, INTL_WEEKS, COUNTRIES } from '../core/world.js';
import { callupThreshold } from '../core/awards.js';
import { legacyScore, legacyTier } from '../core/awards.js';

const POS_ORDER = Object.fromEntries(POS_KEYS.map((k, i) => [k, i]));

function myClub(G) {
  return G.player.contract ? G.clubs[G.player.contract.club] : null;
}

function weekLabel(G) {
  const w = G.week;
  let phase = 'Temporada';
  if (w <= 3) phase = 'Vacaciones · mercado';
  else if (w <= 7) phase = 'Pretemporada · mercado';
  else if (w >= WINTER_WINDOW[0] && w <= WINTER_WINDOW[1]) phase = 'Mercado de invierno';
  return `Temporada ${seasonLabel(G.year)} · Semana ${w + 1} · ${phase}`;
}

export function topbar(G) {
  const club = myClub(G);
  const unread = G.inbox.filter((m) => !m.read).length;
  return `<div class="topbar">
    ${crest(club)}
    <div class="grow">
      <div class="title ellipsis">${esc(club ? club.name : G.player.retired ? 'Retirado' : 'Sin club')}</div>
      <div class="sub ellipsis">${weekLabel(G)}</div>
    </div>
    <button class="iconbtn" data-act="inbox" aria-label="Mensajes">${ICONS.bell}${unread ? `<span class="badge-dot">${unread > 99 ? '99+' : unread}</span>` : ''}</button>
    <button class="iconbtn" data-act="settings" aria-label="Opciones">${ICONS.gear}</button>
  </div>`;
}

export function nav(view) {
  const items = [
    ['home', 'Inicio', ICONS.home],
    ['player', 'Jugador', ICONS.player],
    ['club', 'Club', ICONS.club],
    ['career', 'Carrera', ICONS.career],
    ['life', 'Vida', ICONS.life],
  ];
  return `<nav class="nav"><div class="inner">${items
    .map(([k, l, ic]) => `<button class="${view === k ? 'on' : ''}" data-act="nav" data-arg="${k}">${ic}<span>${l}</span></button>`)
    .join('')}</div></nav>`;
}

// ------------------------------------------------------------------ INICIO

function nextFixtures(G, max = 3) {
  const club = G.player.contract?.club;
  if (!club) return [];
  const out = [];
  for (let w = G.week; w < WEEKS && out.length < max; w++) {
    for (const fx of weekFixtures(G, w)) if (fx.home === club || fx.away === club) out.push({ ...fx, week: w });
  }
  return out.slice(0, max);
}

function statusCard(G) {
  const p = G.player;
  const st = p.status;
  const club = myClub(G);
  const ovr = playerOvr(p);
  const tags = [];
  if (st.injury) tags.push(`<span class="pill red">🩹 ${esc(st.injury.name)} · ${Math.ceil(st.injury.weeks)} sem</span>`);
  if (st.suspended) tags.push(`<span class="pill red">Suspendido ${st.suspended}</span>`);
  if (p.contract?.loanFrom) tags.push(`<span class="pill blue">Cedido por ${esc(G.clubs[p.contract.loanFrom].short)}</span>`);
  if (p.transferRequested) tags.push('<span class="pill">Pidió salir</span>');
  return `<div class="card">
    <div class="row">
      ${avatar(p, club, 62)}
      <div class="grow">
        <div style="font-weight:800;font-size:1.05rem" class="ellipsis">${esc(playerName(p))}</div>
        <div class="small muted">${POSITIONS[p.pos].n} · ${p.age} años · ${esc(nationName(p.nation))}</div>
        <div class="row wrap" style="gap:6px;margin-top:6px"><span class="pill ${p.squadRole === 'Estrella' ? 'gold' : p.squadRole === 'Importante' ? 'green' : ''}">${esc(p.squadRole || '—')}</span>${tags.join('')}</div>
      </div>
      <div class="center"><div class="ovr" style="background:none;color:${ovrColor(ovr)}">${ovr}</div><div class="tiny muted">MEDIA</div></div>
    </div>
    <div class="gap"></div>
    <div class="stat-grid">
      <div><div class="lbl">Condición <b>${Math.round(st.condition)}%</b></div>${meter(st.condition)}</div>
      <div><div class="lbl">Moral <b>${Math.round(st.morale)}</b></div>${meter(st.morale)}</div>
      <div><div class="lbl">Forma <b>${st.form.toFixed(1)}</b></div>${meter(st.form - 4, 5)}</div>
      <div><div class="lbl">Confianza del DT <b>${Math.round(st.trust)}</b></div>${meter(st.trust)}</div>
    </div>
  </div>`;
}

function pendingCards(G) {
  return G.pending
    .map(
      (e) => `<div class="card" style="border-color:#3a5f95">
      <h3>⚡ ${esc(e.title)}</h3>
      <div class="small" style="margin-bottom:10px">${esc(e.text)}</div>
      <div class="col" style="gap:8px">${e.options.map((o, i) => `<button class="btn" data-act="event" data-arg="${e.id}:${i}" style="justify-content:flex-start;text-align:left">${esc(o.label)}</button>`).join('')}</div>
    </div>`
    )
    .join('');
}

function nextMatchCard(G) {
  const p = G.player;
  const club = myClub(G);
  if (!club) {
    return `<div class="card"><h3>Sin club</h3><div class="small muted">Eres agente libre. Entrena por tu cuenta y revisa las ofertas en Carrera › Mercado.</div></div>`;
  }
  const fx = nextFixtures(G, 3);
  if (!fx.length) return `<div class="card"><h3>Sin partidos</h3><div class="small muted">No quedan partidos esta temporada. Avanza para cerrar la temporada.</div></div>`;
  const f = fx[0];
  const home = G.clubs[f.home];
  const away = G.clubs[f.away];
  const when = f.week === G.week ? 'Esta semana' : `En ${f.week - G.week} semana${f.week - G.week > 1 ? 's' : ''}`;
  const thisWeek = fx.filter((x) => x.week === G.week).length;
  const rest = fx
    .slice(1)
    .map((x) => {
      const opp = G.clubs[x.home === club.id ? x.away : x.home];
      return `<div class="row small" style="padding:4px 0"><span class="muted" style="width:62px">Sem ${x.week + 1}</span>${crest(opp, 'sm')}<span class="grow ellipsis">${x.home === club.id ? '' : '@ '}${esc(opp.name)}</span><span class="muted tiny">${esc(x.compName)}</span></div>`;
    })
    .join('');
  return `<div class="card">
    <div class="row between small muted" style="margin-bottom:8px"><span>${esc(f.compName)}${f.stage ? ' · ' + esc(f.stage) : ''}</span><span>${when}${thisWeek > 1 ? ` · ${thisWeek} partidos` : ''}</span></div>
    <div class="next-match">
      <div class="team">${crest(home, 'lg')}<span>${esc(home.name)}</span><span class="tiny muted">${ovrChip(Math.round(home.strength))}</span></div>
      <div class="vs">VS</div>
      <div class="team">${crest(away, 'lg')}<span>${esc(away.name)}</span><span class="tiny muted">${ovrChip(Math.round(away.strength))}</span></div>
    </div>
    ${rest ? `<div class="gap"></div><div class="tiny muted" style="margin-bottom:2px">PRÓXIMOS</div>${rest}` : ''}
  </div>`;
}

function planCard(G) {
  const p = G.player;
  const plan = p.plan;
  const focusKeys = p.pos === 'POR' ? ['por', 'fis', 'men', 'attrs'] : ['pos', 'tec', 'fis', 'men', 'attrs'];
  const focusLbl = { pos: 'Posición', tec: 'Técnico', fis: 'Físico', men: 'Mental', por: 'Portero', attrs: 'Elegir' };
  const attrsAvail = ATTRS.filter((a) => (p.pos === 'POR' ? true : a.f !== 'por'));
  const attrSel = (i) =>
    `<select data-act="planattr" data-arg="${i}">${attrsAvail.map((a) => `<option value="${a.k}" ${plan.attrs[i] === a.k ? 'selected' : ''}>${a.n}</option>`).join('')}</select>`;
  const acts = Object.entries(ACTIVITIES).filter(([k]) => k !== 'patrocinio' || p.sponsors.length);
  return `<div class="card">
    <h3><span class="h3icon">${ICONS.train}</span>Plan de la semana</h3>
    <div class="tiny muted" style="margin-bottom:5px">FOCO DEL ENTRENAMIENTO</div>
    <div class="seg">${focusKeys.map((k) => `<button class="${plan.focus === k ? 'on' : ''}" data-act="plan" data-arg="focus:${k}">${focusLbl[k]}</button>`).join('')}</div>
    ${plan.focus === 'attrs' ? `<div class="row" style="margin-top:8px">${attrSel(0)}${attrSel(1)}</div>` : ''}
    <div class="tiny muted" style="margin:10px 0 5px">INTENSIDAD</div>
    <div class="seg">${Object.entries(INTENSITY).map(([k, v]) => `<button class="${plan.intensity === k ? 'on' : ''}" data-act="plan" data-arg="intensity:${k}">${v.n}</button>`).join('')}</div>
    <div class="tiny muted" style="margin:10px 0 5px">ACTIVIDAD</div>
    <select data-act="activity">${acts.map(([k, v]) => `<option value="${k}" ${plan.activity === k ? 'selected' : ''}>${v.n} — ${v.d}</option>`).join('')}</select>
  </div>`;
}

function lastWeekCard(G) {
  const lw = G.lastWeek;
  if (!lw || (!lw.matches.length && !lw.intl)) return '';
  const rows = lw.matches
    .map((m) => {
      const r = m.result;
      const h = G.clubs[m.fx.home];
      const a = G.clubs[m.fx.away];
      const roleTxt = { start: 'Titular', sub: 'Entró', bench: 'Banca', out: 'No convocado', youth: 'Reservas', injured: 'Lesionado', suspended: 'Suspendido' }[m.sel.role];
      const rt = r?.rating ?? m.youth?.rating ?? null;
      return `<div class="row small" style="padding:5px 0">
        <span class="grow ellipsis">${esc(h.short)} <b>${r ? r.hg : '-'}-${r ? r.ag : '-'}</b> ${esc(a.short)}${r?.pens ? ' (pen.)' : ''} <span class="muted tiny">${esc(m.fx.compName)}</span></span>
        <span class="tiny muted">${roleTxt}${m.youth ? ` (${m.youth.goals}G)` : r && r.me.goals ? ` · ${r.me.goals}G` : ''}${r && r.me.assists ? ` ${r.me.assists}A` : ''}</span>
        <span class="ovr-chip" style="background:${ratingColor(rt)};color:#081320">${rt != null ? rt.toFixed(1) : '–'}</span>
      </div>`;
    })
    .join('');
  const intl = (lw.intl || [])
    .map((r) => `<div class="row small" style="padding:5px 0"><span class="grow">🌎 ${esc(nationName(G.player.nation))} ${r.gf}-${r.ga} ${esc(nationName(r.opp))}</span><span class="tiny muted">${r.goals ? r.goals + 'G' : ''}</span><span class="ovr-chip" style="background:${ratingColor(r.rating)};color:#081320">${r.rating.toFixed(1)}</span></div>`)
    .join('');
  return `<div class="card flat"><div class="tiny muted" style="margin-bottom:4px">SEMANA ANTERIOR</div>${rows}${intl}</div>`;
}

export function homeScreen(G) {
  const p = G.player;
  const offers = G.offers.filter((o) => o.status === 'open');
  const offerCard = offers.length
    ? `<div class="card offer" data-act="nav" data-arg="career:mercado" style="cursor:pointer"><div class="row"><span style="font-size:1.4rem">📨</span><div class="grow"><b>${offers.length} oferta${offers.length > 1 ? 's' : ''} pendiente${offers.length > 1 ? 's' : ''}</b><div class="small muted">${offers.map((o) => esc(G.clubs[o.club].name)).join(', ')}</div></div><span class="pill blue">Ver</span></div></div>`
    : '';
  const disabled = G.pending.length ? 'disabled' : '';
  return `<div class="page">
    ${pendingCards(G)}
    ${offerCard}
    ${statusCard(G)}
    ${nextMatchCard(G)}
    ${planCard(G)}
    <button class="btn primary big" data-act="playweek" ${disabled}>▶ Jugar semana</button>
    <div class="btn-row">
      <button class="btn sm" data-act="advance" data-arg="event" ${disabled}>Hasta evento</button>
      <button class="btn sm" data-act="advance" data-arg="month" ${disabled}>4 semanas</button>
      <button class="btn sm" data-act="advance" data-arg="season" ${disabled}>Fin de temporada</button>
    </div>
    ${G.pending.length ? '<div class="small muted center">Resuelve las decisiones pendientes para continuar.</div>' : ''}
    ${lastWeekCard(G)}
  </div>`;
}

// ------------------------------------------------------------------ JUGADOR

function level(v) {
  if (v >= 15) return 'Alto';
  if (v >= 8) return 'Medio';
  return 'Bajo';
}

export function playerScreen(G) {
  const p = G.player;
  const club = myClub(G);
  const ovr = playerOvr(p);
  const [lo, hi] = potentialRange(p, G.options.revealPotential);
  const ref = p.attrsPrevMonth || p.attrsMonthStart;
  const fams = p.pos === 'POR' ? ['por', 'fis', 'men', 'tec'] : ['tec', 'fis', 'men'];
  const famCards = fams
    .map((f) => {
      const list = ATTRS.filter((a) => a.f === f);
      return `<div class="card"><h3>${FAMILIES[f]}</h3>${list
        .map((a) => {
          const v = p.attrs[a.k];
          const d = v - (ref?.[a.k] ?? v);
          const arrow = d > 0.15 ? '<span class="arrow good">▲</span>' : d < -0.15 ? '<span class="arrow bad">▼</span>' : '<span class="arrow muted">·</span>';
          const vi = Math.floor(v);
          return `<div class="attr"><span>${a.n}</span><span class="v" style="color:${ovrColor(vi * 5)}">${vi}</span>${arrow}</div>`;
        })
        .join('')}</div>`;
    })
    .join('');
  const pts = p.ovrHistory.map((h) => ({ x: `${h.age}`, y: h.ovr }));
  pts.push({ x: `${p.age}*`, y: ovr });
  const known = G.history.length >= 1;
  const pers = [
    ['Profesionalismo', p.pers.pro],
    ['Ambición', p.pers.amb],
    ['Temperamento', p.pers.tem],
    ['Lealtad', p.pers.lea],
  ];
  const alt = p.pos2 ? ` · también ${POSITIONS[p.pos2].n}` : '';
  return `<div class="page">
    <div class="card">
      <div class="row">
        ${avatar(p, club, 84)}
        <div class="grow">
          <h2 class="ellipsis">${esc(p.first)} ${esc(p.last)}</h2>
          ${p.nick ? `<div class="small muted">"${esc(p.nick)}"</div>` : ''}
          <div class="small muted">${POSITIONS[p.pos].n}${alt}</div>
          <div class="small muted">${p.age} años · ${p.height} cm · Pie ${p.foot.toLowerCase()} · ${esc(nationName(p.nation))}</div>
        </div>
      </div>
      <div class="gap"></div>
      <div class="kpis">
        <div class="kpi"><div class="v" style="color:${ovrColor(ovr)}">${ovr}</div><div class="l">Media</div></div>
        <div class="kpi"><div class="v">${lo === hi ? lo : `${lo}-${hi}`}</div><div class="l">Potencial</div></div>
        <div class="kpi"><div class="v" style="font-size:0.95rem">${money(marketValue(p))}</div><div class="l">Valor</div></div>
        <div class="kpi"><div class="v">${Math.round(p.status.fame)}</div><div class="l">Fama</div></div>
      </div>
    </div>
    <div class="card"><h3>Evolución de la media</h3>${lineChart(pts)}</div>
    <div class="section-title">Atributos (▲▼ cambio del último mes)</div>
    ${famCards}
    <div class="card"><h3>Personalidad</h3>
      ${known ? pers.map(([n, v]) => `<div class="attr"><span>${n}</span><span class="v small">${level(v)}</span><span></span></div>`).join('') : '<div class="small muted">Tu personalidad se irá revelando después de tu primera temporada.</div>'}
    </div>
    <div class="card"><h3>Estado físico</h3>
      <div class="stat-grid">
        <div><div class="lbl">Condición <b>${Math.round(p.status.condition)}%</b></div>${meter(p.status.condition)}</div>
        <div><div class="lbl">Ritmo de partido <b>${Math.round(p.status.exposure * 100)}%</b></div>${meter(p.status.exposure * 100)}</div>
      </div>
      <div class="small muted" style="margin-top:8px">El ritmo de partido mide cuántos minutos vienes sumando. Sin minutos no alcanzas tu techo de desarrollo.</div>
      ${p.status.injury ? `<div class="pill red" style="margin-top:8px">🩹 ${esc(p.status.injury.name)} · ${Math.ceil(p.status.injury.weeks)} semanas</div>` : ''}
    </div>
  </div>`;
}

// ------------------------------------------------------------------ CLUB

export function clubScreen(G, ui) {
  const club = myClub(G);
  const tab = ui.clubTab || (club ? 'squad' : 'leagues');
  const tabs = [
    ['squad', 'Plantilla'],
    ['table', 'Tabla'],
    ['results', 'Resultados'],
    ['cups', 'Copas'],
    ['leagues', 'Otras ligas'],
  ].filter(([k]) => club || k === 'leagues');
  let body = '';
  if (tab === 'squad') body = squadView(G);
  if (tab === 'table') body = tableView(G, club.league, club.id);
  if (tab === 'results') body = resultsView(G);
  if (tab === 'cups') body = cupsView(G);
  if (tab === 'leagues') body = leaguesView(G, ui);
  return `<div class="page">
    ${club ? `<div class="card"><div class="row">${crest(club, 'lg')}<div class="grow"><h2>${esc(club.name)}</h2><div class="small muted">${esc(G.leagues[club.league].name)} · ${esc(COUNTRIES[club.country].name)}</div><div class="row small" style="margin-top:4px;gap:6px"><span class="pill">Nivel ${ovrChip(Math.round(club.strength))}</span><span class="pill">Reputación ${Math.round(club.rep)}</span></div></div></div></div>` : ''}
    <div class="tabs">${tabs.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="clubtab" data-arg="${k}">${l}</button>`).join('')}</div>
    ${body}
  </div>`;
}

function squadView(G) {
  const p = G.player;
  const ovr = playerOvr(p);
  const rows = G.squad
    .map((m) => ({ ...m }))
    .concat([{ me: true, name: playerName(p), pos: p.pos, ovr, age: p.age }])
    .sort((a, b) => POS_ORDER[a.pos] - POS_ORDER[b.pos] || b.ovr - a.ovr);
  return `<div class="card"><div class="small muted" style="margin-bottom:6px">Tus rivales por el puesto aparecen destacados.</div><div class="lineup">${rows
    .map(
      (m) => `<div class="mate ${m.me ? 'me' : m.pos === p.pos ? 'rival' : ''}">
      <span class="pos-tag pos-${m.pos}">${m.pos}</span>
      <span class="ellipsis">${esc(m.name)}${m.injured ? ' <span class="bad tiny">🩹</span>' : ''}</span>
      <span class="tiny muted">${m.age} a.</span>
      ${ovrChip(m.ovr)}
    </div>`
    )
    .join('')}</div></div>`;
}

export function tableView(G, leagueId, highlight) {
  const lg = G.leagues[leagueId];
  const rows = sortTable(G.season.tables[leagueId]);
  const n = rows.length;
  const cont = lg.cont ? lg.cont.top + lg.cont.second : 0;
  return `<div class="card"><h3>${esc(lg.name)}</h3><div class="scroll-x"><table class="table">
    <tr><th>#</th><th>Club</th><th class="n">PJ</th><th class="n">DG</th><th class="n">Pts</th></tr>
    ${rows
      .map((r, i) => {
        const c = G.clubs[r.id];
        let zone = '';
        if (lg.tier === 1 && i < cont) zone = 'zone-cont';
        if (lg.tier === 2 && i < (lg.promote || 0)) zone = 'zone-up';
        if (lg.relegate && i >= n - lg.relegate) zone = 'zone-down';
        return `<tr class="${r.id === highlight ? 'me' : ''} ${zone}"><td>${i + 1}</td><td><div class="row" style="gap:6px">${crest(c, 'sm')}<span class="ellipsis" style="max-width:170px">${esc(c.name)}</span></div></td><td class="n">${r.p}</td><td class="n">${r.gf - r.ga > 0 ? '+' : ''}${r.gf - r.ga}</td><td class="n"><b>${r.pts}</b></td></tr>`;
      })
      .join('')}
  </table></div>
  <div class="tiny muted" style="margin-top:6px">${lg.tier === 1 && cont ? '<span class="good">▌</span> Copas continentales ' : ''}${lg.tier === 2 && lg.promote ? '<span style="color:var(--accent2)">▌</span> Ascenso ' : ''}${lg.relegate ? '<span class="bad">▌</span> Descenso' : ''}</div></div>`;
}

function resultsView(G) {
  const club = G.player.contract?.club;
  const list = G.results.filter((r) => r.year === G.year).slice().reverse();
  if (!list.length) return '<div class="card small muted">Todavía no hay partidos esta temporada.</div>';
  return `<div class="card">${list
    .map((r) => {
      const h = G.clubs[r.home];
      const a = G.clubs[r.away];
      const mine = r.home === club || r.away === club;
      const won = r.winner ? r.winner === club : r.home === club ? r.hg > r.ag : r.ag > r.hg;
      const lost = r.winner ? r.winner !== club : r.home === club ? r.hg < r.ag : r.ag < r.hg;
      const tag = mine ? (won ? '<span class="pill green">V</span>' : lost ? '<span class="pill red">D</span>' : '<span class="pill">E</span>') : '';
      return `<div class="row small" style="padding:6px 0;border-bottom:1px solid rgba(38,58,90,.5)">
        ${tag}<span class="grow ellipsis">${esc(h.name)} <b>${r.hg}-${r.ag}</b> ${esc(a.name)}${r.pens ? ' (pen.)' : ''}<br><span class="tiny muted">${esc(r.comp)}${r.stage ? ' · ' + esc(r.stage) : ''} · Sem ${r.week + 1}</span></span>
        <span class="tiny muted">${r.goals ? r.goals + 'G ' : ''}${r.assists ? r.assists + 'A' : ''}</span>
        <span class="ovr-chip" style="background:${ratingColor(r.rating)};color:#081320">${r.rating != null ? r.rating.toFixed(1) : '–'}</span>
      </div>`;
    })
    .join('')}</div>`;
}

function cupsView(G) {
  const club = G.player.contract.club;
  const c = G.clubs[club];
  const S = G.season;
  const parts = [];
  const cup = S.cups[c.country];
  if (cup) {
    const alive = cup.winner ? cup.winner === club : cup.alive.includes(club);
    const games = cup.log.filter((x) => x.home === club || x.away === club);
    parts.push(`<div class="card"><h3>🏆 ${esc(cup.name)}</h3>
      <div class="small">${cup.winner ? `Campeón: <b>${esc(G.clubs[cup.winner].name)}</b>` : alive ? `<span class="good">Sigues en carrera</span> · quedan ${cup.alive.length} equipos` : '<span class="bad">Eliminado</span>'}</div>
      ${games.map((x) => `<div class="small" style="margin-top:4px">${esc(x.stage)}: ${esc(G.clubs[x.home].short)} ${x.hg}-${x.ag} ${esc(G.clubs[x.away].short)}${x.hg === x.ag ? ' (pen.)' : ''}</div>`).join('')}
    </div>`);
  }
  for (const comp of Object.values(S.cont)) {
    const gi = comp.groups.findIndex((g) => g.includes(club));
    if (gi < 0) continue;
    const t = sortTable(comp.groupTables[gi]);
    const koGames = comp.log.filter((x) => x.home === club || x.away === club);
    const alive = comp.winner ? comp.winner === club : comp.ko ? comp.ko.includes(club) : true;
    parts.push(`<div class="card"><h3>⭐ ${esc(comp.name)}</h3>
      <div class="small" style="margin-bottom:6px">${comp.winner ? `Campeón: <b>${esc(G.clubs[comp.winner].name)}</b>` : alive ? '<span class="good">En competencia</span>' : '<span class="bad">Eliminado</span>'}</div>
      <table class="table"><tr><th>Grupo ${String.fromCharCode(65 + gi)}</th><th class="n">PJ</th><th class="n">DG</th><th class="n">Pts</th></tr>
      ${t.map((r, i) => `<tr class="${r.id === club ? 'me' : ''} ${i < 2 ? 'zone-cont' : ''}"><td><div class="row" style="gap:6px">${crest(G.clubs[r.id], 'sm')}<span class="ellipsis" style="max-width:160px">${esc(G.clubs[r.id].name)}</span></div></td><td class="n">${r.p}</td><td class="n">${r.gf - r.ga}</td><td class="n"><b>${r.pts}</b></td></tr>`).join('')}</table>
      ${koGames.map((x) => `<div class="small" style="margin-top:4px">${esc(x.stage)}: ${esc(G.clubs[x.home].short)} ${x.hg}-${x.ag} ${esc(G.clubs[x.away].short)}${x.hg === x.ag ? ' (pen.)' : ''}</div>`).join('')}
    </div>`);
  }
  if (!parts.length) parts.push('<div class="card small muted">Tu club no juega copas este año.</div>');
  return parts.join('');
}

function leaguesView(G, ui) {
  const ids = Object.keys(G.leagues);
  const sel = ui.leagueSel || (G.player.contract ? G.clubs[G.player.contract.club].league : ids[0]);
  const conts = Object.values(G.season.cont).filter((c) => c.winner || c.ko);
  return `<div class="card"><select data-act="leaguesel">${ids.map((id) => `<option value="${id}" ${id === sel ? 'selected' : ''}>${esc(COUNTRIES[G.leagues[id].country].name)} — ${esc(G.leagues[id].name)}</option>`).join('')}</select></div>
    ${tableView(G, sel, G.player.contract?.club)}
    ${conts.map((c) => `<div class="card small"><b>${esc(c.name)}</b>: ${c.winner ? `campeón ${esc(G.clubs[c.winner].name)}` : `quedan ${c.ko.length} equipos`}</div>`).join('')}`;
}

// ------------------------------------------------------------------ CARRERA

export function careerScreen(G, ui) {
  const tab = ui.careerTab || 'summary';
  const tabs = [
    ['summary', 'Temporada'],
    ['mercado', 'Mercado'],
    ['history', 'Historial'],
    ['trophies', 'Palmarés'],
    ['national', 'Selección'],
    ['logros', 'Logros'],
  ];
  let body = '';
  if (tab === 'summary') body = seasonView(G);
  if (tab === 'mercado') body = marketView(G);
  if (tab === 'history') body = historyView(G);
  if (tab === 'trophies') body = trophiesView(G);
  if (tab === 'national') body = nationalView(G);
  if (tab === 'logros') body = achievementsView(G);
  return `<div class="page">
    <div class="tabs">${tabs.map(([k, l]) => `<button class="${tab === k ? 'on' : ''}" data-act="careertab" data-arg="${k}">${l}</button>`).join('')}</div>
    ${body}
  </div>`;
}

function statRow(name, s) {
  const avg = s.rn ? (s.rsum / s.rn).toFixed(2) : '–';
  return `<tr><td>${name}</td><td class="n">${s.apps}</td><td class="n">${s.goals}</td><td class="n">${s.assists}</td><td class="n">${avg}</td></tr>`;
}

function seasonView(G) {
  const p = G.player;
  const s = p.stats;
  const t = totals(s);
  const legacy = legacyScore(G);
  const actions = p.contract
    ? `<div class="card"><h3>Acciones</h3>
      <div class="col" style="gap:8px">
        <button class="btn" data-act="talk" data-arg="minutes">🗣️ Pedir más minutos al DT</button>
        <button class="btn" data-act="talk" data-arg="praise">🤝 Agradecer la confianza al DT</button>
        ${p.transferRequested ? '<div class="small muted">Ya pediste salir del club.</div>' : '<button class="btn" data-act="reqtransfer">📤 Pedir el traspaso</button>'}
        ${p.age <= 22 && !p.contract.loanFrom ? `<button class="btn" data-act="reqloan" ${p.loanRequested ? 'disabled' : ''}>🔁 Pedir salir a préstamo</button>` : ''}
        ${p.age >= 32 ? '<button class="btn danger" data-act="retire">Anunciar mi retiro</button>' : ''}
      </div>
      ${p.status.promiseBroken ? '<div class="small" style="margin-top:8px;color:var(--warn)">El club no está cumpliendo el rol que te prometió: puedes pedir salir sin que la afición se enoje.</div>' : ''}
    </div>`
    : p.age >= 32
      ? '<div class="card"><button class="btn danger big" data-act="retire">Anunciar mi retiro</button></div>'
      : '';
  return `<div class="card"><h3>Temporada ${seasonLabel(G.year)}</h3>
      <table class="table"><tr><th>Competición</th><th class="n">PJ</th><th class="n">G</th><th class="n">A</th><th class="n">Nota</th></tr>
      ${statRow('Liga', s.league)}${statRow('Copa', s.cup)}${statRow('Continental', s.cont)}${statRow('Selección', s.intl)}${s.youth.apps ? statRow('Reservas', s.youth) : ''}
      </table>
      <div class="kpis" style="margin-top:10px">
        <div class="kpi"><div class="v">${t.min}</div><div class="l">Minutos</div></div>
        <div class="kpi"><div class="v">${t.starts}</div><div class="l">Titular</div></div>
        <div class="kpi"><div class="v">${t.cs}</div><div class="l">Vallas inv.</div></div>
        <div class="kpi"><div class="v">${t.motm}</div><div class="l">Figura</div></div>
      </div>
    </div>
    ${actions}
    <div class="card"><h3>Legado</h3><div class="row"><div class="ovr" style="font-size:1.8rem">${legacy}</div><div class="grow small muted">Puntos de legado hasta ahora: <b>${legacyTier(legacy)}</b>. Suman títulos, premios, goles, partidos y tu mejor media.</div></div></div>`;
}

function offerCard(G, o) {
  const c = G.clubs[o.club];
  const lg = G.leagues[c.league];
  const kindLbl = { transfer: 'Fichaje', loan: 'Préstamo', renewal: 'Renovación', improve: 'Mejora de contrato' }[o.kind];
  return `<div class="card offer ${o.kind}">
    <div class="row">${crest(c, 'lg')}<div class="grow"><div class="tiny muted">${kindLbl.toUpperCase()}</div><h3 style="margin:0">${esc(c.name)}</h3><div class="small muted">${esc(lg.name)} · Nivel ${Math.round(c.strength)}</div></div></div>
    <div class="gap"></div>
    <table class="table">
      <tr><td>Rol prometido</td><td class="n"><b>${o.role}</b></td></tr>
      <tr><td>Sueldo anual</td><td class="n"><b>${money(o.wage)}</b></td></tr>
      <tr><td>Duración</td><td class="n">${o.years} temporada${o.years > 1 ? 's' : ''}</td></tr>
      ${o.fee ? `<tr><td>Traspaso</td><td class="n">${money(o.fee)}</td></tr>` : ''}
      ${o.clause ? `<tr><td>Cláusula de rescisión</td><td class="n">${money(o.clause)}</td></tr>` : ''}
    </table>
    <div class="gap"></div>
    <div class="btn-row"><button class="btn primary sm" data-act="offer" data-arg="accept:${o.id}">Aceptar</button><button class="btn sm danger" data-act="offer" data-arg="reject:${o.id}">Rechazar</button></div>
    ${o.negotiated ? '' : `<div class="btn-row" style="margin-top:8px"><button class="btn sm" data-act="offer" data-arg="wage:${o.id}">+ Sueldo</button><button class="btn sm" data-act="offer" data-arg="role:${o.id}">+ Rol</button><button class="btn sm" data-act="offer" data-arg="years:${o.id}">${o.years >= 4 ? '− Años' : '+ Años'}</button></div><div class="tiny muted" style="margin-top:6px">Solo puedes negociar una vez. Si pides demasiado, el club puede retirarse.</div>`}
  </div>`;
}

function marketView(G) {
  const p = G.player;
  const c = p.contract;
  const open = G.offers.filter((o) => o.status === 'open');
  const windowTxt = inWindow(G.week) ? '<span class="pill green">Mercado abierto</span>' : '<span class="pill">Mercado cerrado</span>';
  return `<div class="card"><h3>Contrato actual</h3>
      ${c ? `<table class="table">
        <tr><td>Club</td><td class="n"><b>${esc(G.clubs[c.club].name)}</b>${c.loanFrom ? ` (cedido por ${esc(G.clubs[c.loanFrom].name)})` : ''}</td></tr>
        <tr><td>Rol prometido / actual</td><td class="n">${c.role} / <b>${esc(p.squadRole)}</b></td></tr>
        <tr><td>Sueldo anual</td><td class="n">${money(c.wage)}</td></tr>
        <tr><td>Temporadas restantes</td><td class="n">${c.years}</td></tr>
        ${c.clause ? `<tr><td>Cláusula</td><td class="n">${money(c.clause)}</td></tr>` : ''}
        <tr><td>Valor de mercado</td><td class="n">${money(marketValue(p))}</td></tr>
      </table>` : '<div class="small muted">Sin club. Las ofertas llegan cualquier semana mientras seas agente libre.</div>'}
      <div class="row wrap" style="margin-top:8px;gap:6px">${windowTxt}<span class="pill">Representante: ${p.agent ? esc(p.agent.name) : 'ninguno'}</span></div>
      <div class="tiny muted" style="margin-top:6px">Ventanas: semanas ${SUMMER_WINDOW[0] + 1}-${SUMMER_WINDOW[1] + 1} y ${WINTER_WINDOW[0] + 1}-${WINTER_WINDOW[1] + 1}.</div>
    </div>
    ${open.length ? open.map((o) => offerCard(G, o)).join('') : '<div class="card small muted">No tienes ofertas abiertas. Juega bien, gana fama o pide el traspaso para atraer interés.</div>'}
    ${(G.transfers || []).length ? `<div class="card"><h3>Traspasos</h3>${G.transfers.map((t) => `<div class="small" style="padding:3px 0">${seasonLabel(t.year)}: ${esc(t.from)} → <b>${esc(t.to)}</b>${t.fee ? ` · ${money(t.fee)}` : ' · libre'}</div>`).join('')}</div>` : ''}`;
}

function historyView(G) {
  const h = G.history;
  if (!h.length) return '<div class="card small muted">Tu historial aparecerá al terminar tu primera temporada.</div>';
  const tot = h.reduce((a, x) => ({ apps: a.apps + x.apps, goals: a.goals + x.goals, assists: a.assists + x.assists }), { apps: 0, goals: 0, assists: 0 });
  return `<div class="card"><h3>Totales</h3><div class="kpis"><div class="kpi"><div class="v">${tot.apps}</div><div class="l">Partidos</div></div><div class="kpi"><div class="v">${tot.goals}</div><div class="l">Goles</div></div><div class="kpi"><div class="v">${tot.assists}</div><div class="l">Asist.</div></div><div class="kpi"><div class="v">${G.trophies.length}</div><div class="l">Títulos</div></div></div></div>
  <div class="card scroll-x"><table class="table"><tr><th>Temp.</th><th>Club</th><th class="n">PJ</th><th class="n">G</th><th class="n">A</th><th class="n">Nota</th><th class="n">Med</th></tr>
    ${h
      .slice()
      .reverse()
      .map((x) => `<tr><td>${seasonLabel(x.year)}</td><td><div class="row" style="gap:5px">${crest(G.clubs[x.club], 'sm')}<span class="ellipsis" style="max-width:110px">${esc(x.clubName)}${x.loan ? ' ⇄' : ''}</span></div></td><td class="n">${x.apps}${x.youthApps ? `<span class="tiny muted">+${x.youthApps}r</span>` : ''}</td><td class="n">${x.goals}</td><td class="n">${x.assists}</td><td class="n">${x.rating ?? '–'}</td><td class="n">${x.ovr}</td></tr>`)
      .join('')}
  </table><div class="tiny muted" style="margin-top:6px">⇄ préstamo · r = partidos en reservas</div></div>`;
}

function trophiesView(G) {
  const icon = { league: '🏆', cup: '🥇', cont: '⭐', wc: '🌍', natcont: '🏅' };
  const tro = G.trophies.length
    ? G.trophies.map((t) => `<div class="trophy"><span class="ic">${icon[t.type] || '🏆'}</span><div class="grow"><b>${esc(t.name)}</b><div class="small muted">${seasonLabel(t.year)}${t.clubName ? ' · ' + esc(t.clubName) : ''}</div></div></div>`).join('')
    : '<div class="small muted">Todavía sin títulos. ¡A por el primero!</div>';
  const aw = G.awards.length
    ? G.awards.map((a) => `<div class="trophy"><span class="ic">${a.key === 'ballon' ? '🟡' : '🎖️'}</span><div class="grow"><b>${esc(a.name)}</b><div class="small muted">${seasonLabel(a.year)}</div></div></div>`).join('')
    : '<div class="small muted">Sin premios individuales por ahora.</div>';
  return `<div class="card"><h3>Títulos (${G.trophies.length})</h3>${tro}</div><div class="card"><h3>Premios individuales (${G.awards.length})</h3>${aw}</div>`;
}

function nationalView(G) {
  const p = G.player;
  const nat = NATION_BY_CODE[p.nation];
  const thr = Math.round(callupThreshold(nat));
  const tours = G.tournaments
    .map((t) => `<div class="trophy"><span class="ic">${t.champion === p.nation ? '🏆' : '🌎'}</span><div class="grow"><b>${esc(t.name)}</b><div class="small muted">${t.called ? `Convocado · ${esc(t.myStage || '')}` : t.myStage ? `No convocado · ${esc(nationName(p.nation))}: ${esc(t.myStage)}` : `${esc(nationName(p.nation))} no participó`} · Campeón: ${esc(nationName(t.champion))}</div>
      ${t.called ? t.log.map((g) => `<div class="tiny muted">${esc(g.stage)}: vs ${esc(nationName(g.opp))} ${g.my}-${g.their}${g.pens ? ' (pen.)' : ''} · nota ${g.rating}${g.goals ? ` · ${g.goals}G` : ''}</div>`).join('') : ''}
    </div></div>`)
    .join('');
  return `<div class="card"><h3>🌎 ${esc(nat.name)}</h3>
    <div class="kpis"><div class="kpi"><div class="v">${p.caps}</div><div class="l">Partidos</div></div><div class="kpi"><div class="v">${p.intGoals}</div><div class="l">Goles</div></div><div class="kpi"><div class="v">${nat.strength}</div><div class="l">Nivel sel.</div></div><div class="kpi"><div class="v">~${thr}</div><div class="l">Media para ir</div></div></div>
    <div class="small muted" style="margin-top:8px">Fechas FIFA: semanas ${INTL_WEEKS.map((w) => w + 1).join(', ')}. La convocatoria depende de tu media, tu forma y tu fama. Mundial en 2030, 2034…; torneo continental en 2028, 2032…</div>
  </div>
  ${tours ? `<div class="card"><h3>Torneos</h3>${tours}</div>` : ''}`;
}

function achievementsView(G) {
  const got = G.achievements || {};
  const n = Object.keys(got).length;
  const list = ACHIEVEMENTS.slice().sort((a, b) => (got[b.id] ? 1 : 0) - (got[a.id] ? 1 : 0));
  return `<div class="card"><h3>🏅 Logros</h3><div class="small muted" style="margin-bottom:6px">${n} de ${ACHIEVEMENTS.length} desbloqueados. No dan ventajas: son metas para tu carrera.</div>${meter(n, ACHIEVEMENTS.length, 'var(--gold)')}</div>
  <div class="card">${list
    .map((a) => {
      const g = got[a.id];
      return `<div class="trophy" style="${g ? '' : 'opacity:.45'}"><span class="ic">${g ? '🏅' : '🔒'}</span><div class="grow"><b class="small">${esc(a.n)}</b><div class="tiny muted">${esc(a.d)}${g ? ` · ${seasonLabel(g.year)}` : ''}</div></div></div>`;
    })
    .join('')}</div>`;
}

// ------------------------------------------------------------------ VIDA

export function lifeScreen(G) {
  const p = G.player;
  const net = (p.lastIncome || 0) - (p.lastCost || 0);
  return `<div class="page">
    <div class="card"><h3>💰 Finanzas</h3>
      <div class="kpis" style="grid-template-columns:repeat(3,1fr)">
        <div class="kpi"><div class="v" style="font-size:1rem">${money(p.money)}</div><div class="l">Ahorros</div></div>
        <div class="kpi"><div class="v" style="font-size:1rem">${money(p.lastIncome || 0)}</div><div class="l">Ingreso/sem</div></div>
        <div class="kpi"><div class="v" style="font-size:1rem;color:${net >= 0 ? 'var(--accent)' : 'var(--bad)'}">${money(net)}</div><div class="l">Neto/sem</div></div>
      </div>
      <div class="tiny muted" style="margin-top:8px">Los gastos incluyen impuestos y costo de vida (25% de tus ingresos), tu equipo personal y la mantención de tus compras.</div>
    </div>
    <div class="card"><h3>🤝 Representante</h3>${p.agent ? `<div class="small"><b>${esc(p.agent.name)}</b> · nivel ${p.agent.level} · comisión ${Math.round(p.agent.fee * 100)}%</div>` : `<div class="small muted">${p.age < 18 ? 'Podrás tener representante a los 18 años.' : 'Sin representante. Llegarán propuestas cuando ganes fama.'}</div>`}</div>
    <div class="card"><h3>📣 Patrocinios</h3>
      ${p.sponsors.length ? p.sponsors.map((s) => `<div class="row small" style="padding:4px 0"><span class="grow"><b>${esc(s.brand)}</b></span><span>${money(s.amount)}/año</span></div>`).join('') + '<div class="tiny muted" style="margin-top:6px">Recuerda la actividad "Evento de patrocinador" al menos cada 6 semanas.</div>' : '<div class="small muted">Las marcas se interesan en ti a partir de cierta fama.</div>'}
    </div>
    <div class="card"><h3>🧑‍⚕️ Equipo personal</h3>
      ${Object.entries(STAFF)
        .map(([k, s]) => `<div class="row" style="padding:6px 0;border-bottom:1px solid rgba(38,58,90,.5)"><div class="grow"><b class="small">${s.n}</b><div class="tiny muted">${s.d} · ${money(s.cost)}/semana</div></div><button class="btn sm ${p.staff[k] ? 'danger' : ''}" data-act="staff" data-arg="${k}">${p.staff[k] ? 'Despedir' : 'Contratar'}</button></div>`)
        .join('')}
    </div>
    <div class="card"><h3>🏠 Compras</h3>
      ${PURCHASES.map((it) => {
        const owned = p.purchases.includes(it.id);
        return `<div class="row" style="padding:6px 0;border-bottom:1px solid rgba(38,58,90,.5)"><div class="grow"><b class="small">${it.n}</b><div class="tiny muted">${money(it.price)} · +${it.morale} moral${it.fame ? ` · +${it.fame} fama` : ''}</div></div>${owned ? `<button class="btn sm" data-act="sell" data-arg="${it.id}">Vender</button>` : `<button class="btn sm" data-act="buy" data-arg="${it.id}" ${p.money < it.price ? 'disabled' : ''}>Comprar</button>`}</div>`;
      }).join('')}
    </div>
  </div>`;
}

// ------------------------------------------------------------------ Mensajes y opciones

export function inboxSheet(G) {
  const icon = { good: '✅', bad: '⚠️', offer: '📨', trophy: '🏆', event: '⚡', info: 'ℹ️' };
  return `<div class="overlay" data-act="close"><div class="sheet" data-stop="1">
    <div class="row between" style="margin-bottom:8px"><h2>Mensajes</h2><button class="btn sm" data-act="close">Cerrar</button></div>
    ${G.inbox.length ? G.inbox.map((m) => `<div class="msg ${m.read ? '' : 'unread'}"><div class="ic">${icon[m.kind] || 'ℹ️'}</div><div><div class="t small">${esc(m.title)}</div><div class="small muted">${esc(m.body)}</div><div class="tiny muted">${seasonLabel(m.year)} · semana ${m.week + 1}</div></div></div>`).join('') : '<div class="muted small">Sin mensajes.</div>'}
  </div></div>`;
}

export function settingsSheet(G) {
  const o = G.options;
  const tog = (k, l, d) => `<div class="row" style="padding:8px 0;border-bottom:1px solid rgba(38,58,90,.5)"><div class="grow"><b class="small">${l}</b><div class="tiny muted">${d}</div></div><button class="btn sm ${o[k] ? 'primary' : ''}" data-act="opt" data-arg="${k}">${o[k] ? 'Sí' : 'No'}</button></div>`;
  return `<div class="overlay" data-act="close"><div class="sheet" data-stop="1">
    <div class="row between" style="margin-bottom:8px"><h2>Opciones</h2><button class="btn sm" data-act="close">Cerrar</button></div>
    ${tog('view2d', 'Vista 2D del partido', 'Muestra la cancha con los 22 jugadores mientras se juega el partido.')}
    ${tog('moments', 'Momentos clave interactivos', 'Si lo desactivas, el juego decide por ti en cada jugada.')}
    ${tog('injuries', 'Lesiones', 'Puedes desactivarlas si prefieres una carrera sin interrupciones.')}
    ${tog('revealPotential', 'Mostrar potencial exacto', 'Por defecto solo ves un rango estimado.')}
    <div class="small muted" style="margin:10px 0">Dificultad: <b>${DIFFICULTY[G.difficulty].n}</b> · Ranura ${G.slot}</div>
    <div class="col" style="gap:8px">
      <button class="btn" data-act="editor">✏️ Editar nombres de clubes y ligas</button>
      <button class="btn" data-act="export">⬇️ Exportar partida a un archivo</button>
      <button class="btn" data-act="savequit">💾 Guardar y volver al menú</button>
    </div>
  </div></div>`;
}

export { esc };
