// Núcleo de la carrera: nueva partida, semana a semana, fin de temporada y retiro.
import { seedRng, getRngState, setRngState, rand, rnd, rint, chance, pick, clamp, normal, weightedPick } from './rng.js';
import { createPlayer, playerOvr, generateSquad, refreshSquad, ROLES, setMateIdBase, NATION_BY_CODE } from './player.js';
import { POSITIONS } from './attributes.js';
import { developWeek, updateExposure, DIFFICULTY, INTENSITY } from './development.js';
import {
  initWorld, setupSeason, weekFixtures, recordResult, advanceCups, endOfSeasonWorld, quickResult, penaltyWinner,
  facilities, inWindow, WEEKS, INTL_WEEKS, SUMMER_WINDOW, WINTER_WINDOW, sortTable, clubLeague, leagueOfCountry,
} from './world.js';
import { selection, preparePlayerMatch, processBaseEvent, resolveMoment, autoChoice, finishPlayerMatch, emptyStats, bestXI, playerName } from './match.js';
import { generateOffers, makeContract, fairWage, roleAt, clubAgreesToSell, loanOffer, renewalOffer, marketValue, setOfferIdBase, negotiate, roundMoney } from './market.js';
import { maybeRandomEvent, msg, pushEvent, agentEvent, sponsorEvent, applyEffects, setEventIdBase, resolveEvent, fmtMoneyShort } from './events.js';
import { checkAchievements, ACHIEVEMENTS } from './achievements.js';
import { seasonAwards, nationCallup, intlMatch, friendlyOpponent, nationalTournament, legacyScore, legacyTier, totals } from './awards.js';

export const VERSION = 1;
export const START_YEAR = 2026;

export const ACTIVITIES = {
  descanso: { n: 'Descansar', d: '+condición física, +moral' },
  fisio: { n: 'Fisioterapia', d: '+condición, recuperas antes de lesiones' },
  video: { n: 'Estudiar video', d: 'Bono al desarrollo mental' },
  extra: { n: 'Entrenamiento extra', d: '+desarrollo, −condición, algo de riesgo' },
  familia: { n: 'Tiempo con la familia', d: '+moral' },
  patrocinio: { n: 'Evento de patrocinador', d: 'Cumple con tus marcas, +fama' },
  prensa: { n: 'Atender a la prensa', d: '+fama, a veces con polémica' },
};

export const PURCHASES = [
  { id: 'depto', n: 'Departamento propio', price: 120000, morale: 3, fame: 0 },
  { id: 'casa', n: 'Casa con jardín', price: 750000, morale: 6, fame: 1 },
  { id: 'mansion', n: 'Mansión', price: 6000000, morale: 9, fame: 5 },
  { id: 'auto', n: 'Auto deportivo', price: 180000, morale: 2, fame: 2 },
  { id: 'superauto', n: 'Superdeportivo', price: 1500000, morale: 3, fame: 5 },
  { id: 'yate', n: 'Yate', price: 9000000, morale: 4, fame: 7 },
  { id: 'fundacion', n: 'Fundación en tu barrio', price: 400000, morale: 4, fame: 4, fans: 6 },
];

export const STAFF = {
  fisio: { n: 'Fisioterapeuta personal', cost: 1500, d: 'Menos lesiones y declive físico más lento' },
  nutri: { n: 'Nutricionista', cost: 1200, d: 'Mejor recuperación y declive más lento' },
  pt: { n: 'Entrenador personal', cost: 2500, d: '+12% de desarrollo' },
};

const abs = (G) => G.year * WEEKS + G.week;

// ---------------------------------------------------------------- Nueva partida

export function newGame(opts) {
  const seed = opts.seed || Math.floor(Math.random() * 2 ** 31);
  seedRng(seed);
  const G = {
    version: VERSION,
    seed,
    rng: 0,
    difficulty: opts.difficulty || 'profesional',
    options: { moments: true, injuries: true, revealPotential: false, view2d: true },
    year: START_YEAR,
    week: 4,
    offers: [],
    inbox: [],
    pending: [],
    history: [],
    trophies: [],
    awards: [],
    tournaments: [],
    results: [],
    lastWeek: null,
    idBase: { mate: 1, offer: 1, ev: 1 },
  };
  initWorld(G, opts.overrides || {});
  const p = createPlayer(opts);
  G.player = p;
  p.stats = freshStats();
  // club inicial
  const clubs = Object.values(G.clubs).filter((c) => c.country === opts.country);
  let pool;
  const byRep = clubs.slice().sort((a, b) => b.rep - a.rep);
  if (opts.club) pool = clubs.filter((c) => c.id === opts.club);
  else if (opts.origin === 'academia') pool = byRep.slice(0, Math.max(3, Math.round(byRep.length * 0.15)));
  else if (opts.origin === 'barrio') pool = byRep.slice(Math.round(byRep.length * 0.55));
  else if (opts.origin === 'trabajador') pool = byRep.slice(Math.round(byRep.length * 0.25), Math.round(byRep.length * 0.7));
  else pool = byRep;
  const club = pick(pool);
  setupSeason(G);
  joinClub(G, club.id, makeContract(G, club.id, fairWage(G, playerOvr(p), club.id, 'Juvenil'), 3, 'Juvenil'), true);
  msg(G, '¡Bienvenido a tu carrera!', `Firmas tu primer contrato juvenil con ${club.name}. Tienes 16 años y todo por delante. Entrena, gánate un lugar y haz historia.`, 'good');
  msg(G, 'Cómo se juega', 'Cada semana eliges el foco y la intensidad del entrenamiento y una actividad. Luego juegas los partidos: en los momentos clave decides tú. Usa los botones de avance para ir más rápido.', 'info');
  saveIdBases(G);
  return G;
}

export function freshStats() {
  return { league: emptyStats(), cup: emptyStats(), cont: emptyStats(), youth: emptyStats(), intl: emptyStats() };
}

function joinClub(G, clubId, contract, first = false) {
  const p = G.player;
  const club = G.clubs[clubId];
  p.contract = contract;
  p.contract.ovrAtSign = playerOvr(p);
  G.squad = generateSquad(club.strength, club.country);
  p.squadRole = contract.role;
  p.status.fans = 50;
  p.status.trust = clamp(40 + (ROLES[contract.role] ? (4 - ROLES[contract.role].order) * 5 : 0), 30, 70);
  p.status.frustration = 0;
  p.status.promiseBroken = false;
  p.transferRequested = false;
  p.loanRequested = false;
  p.expect = { eligible: 0, inv: 0 };
  p.freeAgent = false;
  p.joinedAbs = G.year * WEEKS + G.week;
  if (!first) assignRole(G);
}

// Rol en la plantilla según la competencia en su posición.
function assignRole(G) {
  const p = G.player;
  const club = G.clubs[p.contract.club];
  const ovr = playerOvr(p);
  const mates = G.squad.filter((m) => m.pos === p.pos).map((m) => m.ovr);
  const better = mates.filter((o) => o > ovr).length;
  const slots = POSITIONS[p.pos].slots;
  let role;
  if (better < slots) role = ovr >= club.strength + 4 ? 'Estrella' : 'Importante';
  else if (better === slots) role = 'Rotación';
  else role = p.age <= 19 ? 'Juvenil' : 'Suplente';
  const prev = p.squadRole;
  p.squadRole = role;
  if (prev && prev !== role) {
    const up = ROLES[role].order < ROLES[prev].order;
    msg(G, up ? 'Subes en la jerarquía' : 'Pierdes protagonismo', `El cuerpo técnico ahora te considera: ${role}.`, up ? 'good' : 'bad');
  }
  // promesa rota: el rol prometido en el contrato era mejor por 2 o más niveles
  const promised = p.contract.role;
  if (ROLES[promised] && ROLES[role].order - ROLES[promised].order >= 2 && G.week > 10) p.status.promiseBroken = true;
}

function saveIdBases(G) {
  // los contadores viven en módulos; guardamos máximos conocidos para restaurar
  G.idBase.mate = Math.max(G.idBase.mate, ...G.squad.map((m) => m.id + 1));
  G.idBase.offer = Math.max(G.idBase.offer, ...G.offers.map((o) => o.id + 1), 1);
  G.idBase.ev = Math.max(G.idBase.ev, ...G.pending.map((e) => e.id + 1), ...G.inbox.map((e) => e.id + 1), 1);
}

export function restoreGame(G) {
  for (const c of Object.values(G.clubs)) c.orig = c.orig || c.name;
  G.flags = G.flags || {};
  G.achievements = G.achievements || {};
  if (G.options.view2d === undefined) G.options.view2d = true;
  setRngState(G.rng || G.seed);
  setMateIdBase(G.idBase.mate);
  setOfferIdBase(G.idBase.offer);
  setEventIdBase(G.idBase.ev);
}

export function snapshot(G) {
  G.rng = getRngState();
  saveIdBases(G);
  return G;
}

// ---------------------------------------------------------------- Semana

/** Prepara la semana: devuelve los partidos del club del jugador. */
export function beginWeek(G) {
  const fixtures = weekFixtures(G, G.week);
  const clubId = G.player.contract?.club;
  const mine = [];
  const others = [];
  for (const fx of fixtures) {
    if (clubId && (fx.home === clubId || fx.away === clubId)) mine.push(fx);
    else others.push(fx);
  }
  const entries = mine.map((fx) => {
    const sel = selection(G, fx);
    const e = { fx, sel };
    if (sel.role === 'start' || sel.role === 'sub' || sel.role === 'bench' || sel.role === 'out' || sel.role === 'youth' || sel.role === 'injured' || sel.role === 'suspended') {
      e.m = preparePlayerMatch(G, fx, sel);
    }
    return e;
  });
  G.current = { entries, others, idx: 0 };
  return G.current;
}

/** Juega automáticamente un partido preparado (sin interacción). */
export function autoPlayMatch(G, m) {
  for (const ev of m.events) {
    if (ev.done) continue;
    if (ev.type === 'moment') resolveMoment(G, m, ev, autoChoice(ev.moment));
    else processBaseEvent(G, m, ev);
    ev.done = true;
  }
  m.done = true;
  return m;
}

function compStatsKey(fx) {
  return fx.comp === 'league' ? 'league' : fx.comp === 'cup' ? 'cup' : 'cont';
}

function applyPlayerMatch(G, e) {
  const p = G.player;
  const st = p.status;
  const diff = DIFFICULTY[G.difficulty];
  const m = e.m;
  if (!m.done) autoPlayMatch(G, m);
  const r = finishPlayerMatch(G, m);
  e.result = r;
  recordResult(G, e.fx, r.hg, r.ag, r.winner);
  const key = compStatsKey(e.fx);
  const S = p.stats[key];
  const plays = e.sel.role === 'start' || e.sel.role === 'sub';
  const available = !['injured', 'suspended'].includes(e.sel.role);
  if (available) {
    p.expect.eligible++;
    if (e.sel.role === 'start') p.expect.inv += 1;
    else if (e.sel.role === 'sub') p.expect.inv += 0.4;
  }
  G.results.push({
    year: G.year, week: G.week, comp: e.fx.compName, stage: e.fx.stage, home: e.fx.home, away: e.fx.away,
    hg: r.hg, ag: r.ag, pens: r.pens, winner: r.winner, rating: r.rating, goals: r.me.goals, assists: r.me.assists, role: e.sel.role,
  });
  if (G.results.length > 80) G.results.shift();
  if (plays) {
    G.flags = G.flags || {};
    const F = G.flags;
    if (p.age <= 16 && !F.debut16) {
      const prev = G.history.reduce((a, h) => a + h.apps, 0) + p.stats.league.apps + p.stats.cup.apps + p.stats.cont.apps;
      if (prev === 0) F.debut16 = true;
    }
    if (r.me.goals >= 3) F.hattrick = true;
    if (r.me.goals >= 4) F.poker = true;
    if (r.rating >= 9) F.nine = true;
    if (r.rating >= 10) F.ten = true;
    for (const ev of m.events) {
      if (ev.type !== 'moment' || !ev.success) continue;
      if (ev.moment.kind === 'penalty') F.penScored = true;
      if (ev.moment.kind === 'gkpen') F.penSaved = true;
    }
    S.apps++;
    if (e.sel.role === 'start') S.starts++;
    S.min += r.minutes;
    S.goals += r.me.goals;
    S.assists += r.me.assists;
    S.rsum += r.rating;
    S.rn++;
    const ga = m.score[1];
    if (ga === 0 && e.sel.role === 'start') S.cs++;
    if (r.me.card) S.yel++;
    if (r.me.red) {
      S.red++;
      st.suspended += rint(1, 2);
      st.trust = clamp(st.trust - 6, 0, 100);
    } else if (r.me.card && key === 'league') {
      st.yellows++;
      if (st.yellows >= 5) {
        st.yellows = 0;
        st.suspended += 1;
        msg(G, 'Suspendido', 'Acumulaste 5 amarillas: te pierdes el próximo partido de liga.', 'bad');
      }
    }
    if (r.rating >= 8.5) S.motm++;
    st.form = st.form * 0.7 + r.rating * 0.3;
    st.trust = clamp(st.trust + (r.rating - 6.6) * 3 * diff.trust, 0, 100);
    st.fans = clamp(st.fans + (r.rating - 6.6) * 1.5 + r.me.goals, 0, 100);
    const prestige = clubLeague(G, p.contract.club).prestige / 100;
    const big = e.fx.comp === 'cont' ? 1.5 : 1;
    if (r.rating >= 7.5) st.fame = clamp(st.fame + (r.rating - 7.3) * 0.8 * prestige * big, 0, 100);
    st.fame = clamp(st.fame + r.me.goals * 0.15 * prestige * big, 0, 100);
    // desgaste e lesiones
    const resF = 1.25 - (p.attrs.res / 20) * 0.5;
    st.condition = clamp(st.condition - (r.minutes / 90) * 20 * resF, 0, 100);
    injuryCheck(G, 0.011 * (r.minutes / 90));
    e.minutes = r.minutes;
  } else if (e.sel.role === 'youth') {
    // partido de reservas
    const club = G.clubs[p.contract.club];
    const lvl = club.strength - 17;
    const rr = Math.round(clamp(6.4 + (playerOvr(p) - lvl) * 0.04 + normal(0, 0.7), 4, 10) * 10) / 10;
    const share = { DC: 0.45, EXT: 0.25, MCO: 0.22, MC: 0.1, MCD: 0.05, DFC: 0.05, LAT: 0.04, POR: 0 }[p.pos];
    let g = 0;
    for (let i = 0; i < 3; i++) if (chance(share * 0.5)) g++;
    const Y = p.stats.youth;
    Y.apps++;
    Y.starts++;
    Y.min += 90;
    Y.goals += g;
    Y.rsum += rr;
    Y.rn++;
    st.form = st.form * 0.85 + rr * 0.15;
    st.trust = clamp(st.trust + (rr - 6.8) * 1.2, 0, 100);
    st.condition = clamp(st.condition - 15, 0, 100);
    e.youth = { rating: rr, goals: g };
    e.minutes = 45; // exposición reducida
  } else {
    if (e.sel.role === 'bench' || e.sel.role === 'out') st.trust = clamp(st.trust + (50 - st.trust) * 0.02, 0, 100);
    if (e.sel.role === 'suspended' && key === 'league') st.suspended = Math.max(0, st.suspended - 1);
    e.minutes = 0;
  }
  // compañeros: forma y apariciones
  for (const mate of G.squad) {
    mate.form = clamp(mate.form * 0.8 + normal(6.6, 0.6) * 0.2, 5, 8.5);
  }
  return r;
}

function injuryCheck(G, base) {
  if (!G.options.injuries) return;
  const p = G.player;
  const st = p.status;
  if (st.injury) return;
  const diff = DIFFICULTY[G.difficulty];
  let pr = base * (INTENSITY[p.plan.intensity]?.inj || 1) * diff.inj * (p.staff.fisio ? 0.72 : 1) * (p.age > 30 ? 1.25 : 1);
  if (st.condition < 70) pr *= 1 + (70 - st.condition) / 40;
  if (!chance(pr)) return;
  const r = rand();
  let weeks;
  let name;
  if (r < 0.58) {
    weeks = rint(1, 2);
    name = pick(['Contractura muscular', 'Golpe en el tobillo', 'Sobrecarga en el gemelo']);
  } else if (r < 0.87) {
    weeks = rint(3, 6);
    name = pick(['Desgarro en el isquiotibial', 'Esguince de tobillo', 'Lesión en el aductor']);
  } else if (r < 0.98) {
    weeks = rint(8, 16);
    name = pick(['Fractura de metatarsiano', 'Lesión de menisco', 'Rotura fibrilar grave']);
  } else {
    weeks = rint(26, 40);
    name = 'Rotura del ligamento cruzado';
    for (const k of ['vel', 'ace', 'agi']) p.pot[k] = Math.max(1, p.pot[k] - rnd(0.3, 1));
  }
  st.injury = { name, weeks };
  st.morale = clamp(st.morale - Math.min(15, weeks), 0, 100);
  msg(G, 'Lesión', `${name}. Estarás fuera unas ${weeks} semana${weeks > 1 ? 's' : ''}.`, 'bad');
  G.stopReason = 'Lesión';
}

/** Cierra la semana: resto de partidos, desarrollo, mercado, eventos y avance. */
export function finishWeek(G) {
  const p = G.player;
  const st = p.status;
  const cur = G.current || beginWeek(G);
  const summary = { week: G.week, year: G.year, matches: [], youth: null, intl: null, notes: [] };
  let weekMinutes = 0;
  let levelF = 1;
  for (const e of cur.entries) {
    applyPlayerMatch(G, e);
    weekMinutes += e.minutes || 0;
    if (e.youth) levelF = Math.min(levelF, 1);
    summary.matches.push({ fx: e.fx, sel: e.sel, result: e.result, youth: e.youth });
  }
  // sin partido de club esta semana: si es juvenil, igual juega en reservas en semanas de liga
  for (const fx of cur.others) {
    const hs = G.clubs[fx.home].strength;
    const as = G.clubs[fx.away].strength;
    const [hg, ag] = quickResult(hs, as, fx.neutral);
    const winner = fx.ko ? (hg > ag ? fx.home : hg < ag ? fx.away : penaltyWinner(fx.home, fx.away, hs, as)) : null;
    recordResult(G, fx, hg, ag, winner);
  }
  advanceCups(G, G.week);
  checkCupTitles(G);

  // Selección nacional
  if (INTL_WEEKS.includes(G.week) && p.contract) {
    if (nationCallup(G)) {
      const r1 = intlMatch(G, friendlyOpponent(G));
      const r2 = intlMatch(G, friendlyOpponent(G));
      summary.intl = [r1, r2];
      weekMinutes += (r1.min + r2.min) / 2;
      st.condition = clamp(st.condition - 12, 0, 100);
      if (p.caps === 2) msg(G, '¡Debut con la selección!', `Debutas con ${NATION_BY_CODE[p.nation].name}. Un sueño cumplido.`, 'good');
    }
  }

  // Desarrollo semanal
  const club = p.contract ? G.clubs[p.contract.club] : null;
  updateExposure(p, weekMinutes, club ? clamp(0.75 + clubLeague(G, club.id).prestige / 400, 0.75, 1) : 0);
  developWeek(p, {
    week: G.week,
    difficulty: G.difficulty,
    clubFacilities: club ? facilities(club) : 0.85,
    extraTraining: p.plan.activity === 'extra',
    video: p.plan.activity === 'video',
    preseason: G.week >= 4 && G.week <= 7,
  });
  if (p.plan.activity === 'extra') injuryCheck(G, 0.006);
  if (p.plan.intensity === 'alta') injuryCheck(G, 0.003);

  // Condición física y lesiones
  const intensity = INTENSITY[p.plan.intensity] || INTENSITY.normal;
  let rec = 24 + intensity.cond + (p.staff.nutri ? 4 : 0) + (p.staff.fisio ? 4 : 0);
  if (p.plan.activity === 'descanso') rec += 12;
  if (p.plan.activity === 'fisio') rec += 8;
  if (p.plan.activity === 'extra') rec -= 10;
  if (p.age > 30) rec *= 0.88;
  st.condition = clamp(st.condition + rec, 0, 100);
  if (st.injury) {
    st.injury.weeks -= p.plan.activity === 'fisio' || p.staff.fisio ? 1.3 : 1;
    if (st.injury.weeks <= 0) {
      msg(G, 'Recuperado', `Te recuperas de: ${st.injury.name}. Ya estás disponible.`, 'good');
      st.injury = null;
      st.condition = Math.min(st.condition, 80);
    }
  }
  // Compañeros: lesiones simples
  for (const m of G.squad || []) {
    if (m.injured) {
      m.injured--;
      if (m.injured <= 0) m.injured = 0;
    } else if (chance(0.012)) m.injured = rint(1, 5);
  }

  // Actividad semanal
  const act = p.plan.activity;
  if (act === 'familia') st.morale = clamp(st.morale + 4, 0, 100);
  if (act === 'descanso') st.morale = clamp(st.morale + 1, 0, 100);
  if (act === 'patrocinio') {
    p.lastSponsorEvent = abs(G);
    st.fame = clamp(st.fame + 0.5, 0, 100);
    st.condition = clamp(st.condition - 4, 0, 100);
  }
  if (act === 'prensa') {
    if (chance(0.2)) {
      st.fame = clamp(st.fame - 0.5, 0, 100);
      st.trust = clamp(st.trust - 3, 0, 100);
      msg(G, 'Declaraciones polémicas', 'Una frase tuya sacada de contexto molesta al cuerpo técnico.', 'bad');
    } else st.fame = clamp(st.fame + 0.8, 0, 100);
  }
  if (p.plan.intensity === 'alta') st.trust = clamp(st.trust + 0.4, 0, 100);
  if (p.plan.intensity === 'baja') st.trust = clamp(st.trust - 0.3, 0, 100);

  weeklyMoney(G);
  weeklyMorale(G);
  st.fame = clamp(st.fame - 0.04, 0, 100);

  // Mercado y contratos
  marketWeek(G);

  // Eventos
  if (p.age >= 18 && !p.agent && !p.agentAsked) {
    p.agentAsked = true;
    agentEvent(G);
  }
  if (G.week % 8 === 5 && st.fame >= 18 && p.sponsors.length < 1 + Math.floor(st.fame / 30) && chance(0.6)) sponsorEvent(G);
  sponsorCheck(G);
  frustrationEvent(G);
  maybeRandomEvent(G);

  // Rol en la plantilla (pretemporada y mitad de año)
  if (p.contract && (G.week === 7 || G.week === 27)) assignRole(G);
  // Ascenso al primer equipo para juveniles destacados
  if (p.contract && p.squadRole === 'Juvenil' && G.week % 6 === 0) {
    const mates = G.squad.filter((m) => m.pos === p.pos).map((m) => m.ovr).sort((a, b) => b - a);
    const backup = mates[POSITIONS[p.pos].slots] ?? 0;
    if (playerOvr(p) >= backup - 3 && p.stats.youth.rn >= 4 && p.stats.youth.rsum / p.stats.youth.rn >= 7) {
      p.squadRole = 'Suplente';
      st.trust = clamp(st.trust + 8, 0, 100);
      msg(G, '¡Subes al primer equipo!', 'Tus actuaciones en reservas convencieron al DT: ya eres parte del plantel principal.', 'good');
    }
  }

  // Inicio de mes: guarda atributos para mostrar flechas
  if (G.week % 4 === 0) {
    p.attrsPrevMonth = { ...p.attrsMonthStart };
    p.attrsMonthStart = { ...p.attrs };
  }

  notifyAchievements(G);
  G.lastWeek = summary;
  G.current = null;
  G.week++;
  let seasonEnd = null;
  if (G.week >= WEEKS) seasonEnd = endSeason(G);
  if (!G.player.retired) for (const e of G.pending) if (e.week === G.week) G.stopReason = G.stopReason || e.title;
  snapshot(G);
  return { summary, seasonEnd };
}

function checkCupTitles(G) {
  const p = G.player;
  if (!p.contract) return;
  const S = G.season;
  for (const cup of Object.values(S.cups)) {
    if (cup.winner && !cup.titled) {
      cup.titled = true;
      if (cup.winner === p.contract.club) addTrophy(G, { type: 'cup', name: cup.name, club: p.contract.club });
    }
  }
  for (const c of Object.values(S.cont)) {
    if (c.winner && !c.titled) {
      c.titled = true;
      if (c.winner === p.contract.club) addTrophy(G, { type: 'cont', tier: c.tier, name: c.name, club: p.contract.club });
    }
  }
}

function addTrophy(G, t) {
  const st = G.player.stats;
  const need = { league: 5, cup: 1, cont: 1 }[t.type] || 0;
  const have = t.type === 'league' ? st.league.apps : t.type === 'cup' ? st.cup.apps : t.type === 'cont' ? st.cont.apps : 99;
  if (have < need) {
    msg(G, `${G.clubs[t.club]?.name || 'Tu club'} gana ${t.name}`, 'Celebras con el equipo, pero no jugaste lo suficiente para sumarlo a tu palmarés.', 'info');
    return;
  }
  t.year = G.year;
  t.clubName = t.club ? G.clubs[t.club].name : '';
  G.trophies.push(t);
  G.season.titles = G.season.titles || [];
  G.season.titles.push(t);
  G.player.status.morale = clamp(G.player.status.morale + 12, 0, 100);
  G.player.status.fame = clamp(G.player.status.fame + ({ cont: 8, league: 5, cup: 3, wc: 15, natcont: 10 }[t.type] || 2), 0, 100);
  msg(G, '🏆 ¡Campeón!', `Ganas ${t.name}${t.clubName ? ' con ' + t.clubName : ''}.`, 'trophy');
}

function notifyAchievements(G) {
  for (const a of checkAchievements(G)) {
    msg(G, `🏅 Logro: ${a.n}`, a.d, 'trophy');
    G.newAchievements = (G.newAchievements || []).concat(a.n);
  }
}

function weeklyMoney(G) {
  const p = G.player;
  let income = 0;
  if (p.contract) income += (p.contract.wage / WEEKS) * (1 - (p.agent?.fee || 0));
  for (const s of p.sponsors) income += s.amount / WEEKS;
  let cost = 0;
  for (const k in p.staff) if (p.staff[k]) cost += STAFF[k].cost;
  for (const id of p.purchases) {
    const it = PURCHASES.find((x) => x.id === id);
    if (it) cost += it.price * 0.0015;
  }
  cost += income * 0.25; // gastos de vida e impuestos
  p.money += income - cost;
  p.lastIncome = Math.round(income);
  p.lastCost = Math.round(cost);
  if (p.money < 0) {
    let fired = false;
    for (const k in p.staff)
      if (p.staff[k]) {
        p.staff[k] = false;
        fired = true;
      }
    if (fired) msg(G, 'Sin dinero', 'No puedes pagar a tu equipo personal y tuviste que prescindir de ellos.', 'bad');
  }
}

function weeklyMorale(G) {
  const p = G.player;
  const st = p.status;
  let target = 58;
  for (const id of p.purchases) target += PURCHASES.find((x) => x.id === id)?.morale || 0;
  target = Math.min(target, 72);
  // frustración por minutos
  if (p.contract && p.expect.eligible >= 4) {
    let share = ROLES[p.squadRole]?.share ?? 0.5;
    share = Math.max(share, Math.min(0.9, share + (p.pers.amb - 10) * 0.02));
    const owed = share * p.expect.eligible - p.expect.inv;
    st.frustration = clamp((owed - 3) / 8, 0, 1) * (0.6 + (p.pers.amb / 20) * 0.8);
    target -= st.frustration * 28;
  }
  const recent = G.results.slice(-4);
  for (const r of recent) {
    const me = p.contract?.club;
    const won = r.winner ? r.winner === me : (r.home === me ? r.hg > r.ag : r.ag > r.hg);
    const lost = r.winner ? r.winner !== me : (r.home === me ? r.hg < r.ag : r.ag < r.hg);
    if (won) target += 2.5;
    if (lost) target -= 2.5;
  }
  target += (st.fans - 50) / 10;
  if (st.injury) target -= 10;
  if (st.promiseBroken) target -= 10;
  if (!p.contract) target -= 15;
  st.morale = clamp(st.morale + (target - st.morale) * 0.18, 0, 100);
}

function frustrationEvent(G) {
  const p = G.player;
  if (!p.contract || p.frustrationAsked === G.year || G.pending.length) return;
  if (p.status.frustration < 0.65) return;
  p.frustrationAsked = G.year;
  pushEvent(G, {
    kind: 'frustration',
    title: 'Frustración por falta de minutos',
    text: 'Llevas varias semanas sin jugar lo que esperabas. ¿Qué haces?',
    options: [
      { label: 'Hablar con el DT en privado', fx: {}, hook: 'talkCoach', text: '' },
      { label: 'Pedir el traspaso', fx: { fans: -12, trust: -10 }, hook: 'requestTransfer', text: '' },
      { label: 'Callar y entrenar más duro', fx: { trust: 4, morale: -3, pers: { pro: 1 } }, text: 'El DT nota tu actitud.' },
    ],
  });
}

function sponsorCheck(G) {
  const p = G.player;
  if (!p.sponsors.length) return;
  const since = abs(G) - p.lastSponsorEvent;
  if (since > 6) {
    for (const s of p.sponsors) {
      if (!s.warned) {
        s.warned = true;
        msg(G, `Aviso de ${s.brand}`, 'No has asistido a ningún evento de la marca en más de 6 semanas. Si no cumples pronto, cancelarán el contrato.', 'bad');
      }
    }
  }
  if (since > 10) {
    const lost = p.sponsors.map((s) => s.brand).join(', ');
    p.sponsors = [];
    msg(G, 'Patrocinios cancelados', `${lost} cancela tu contrato por incumplimiento.`, 'bad');
  }
  if (since <= 6) for (const s of p.sponsors) s.warned = false;
}

// ---------------------------------------------------------------- Mercado

function marketWeek(G) {
  const p = G.player;
  // expiran ofertas
  for (const o of G.offers) {
    if (o.status !== 'open') continue;
    const age = abs(G) - (o.year * WEEKS + o.week);
    const windowClosed = (o.kind === 'transfer' || o.kind === 'loan') && !inWindow(G.week) && !!p.contract;
    if (windowClosed || age > (o.kind === 'transfer' ? 3 : 4)) {
      o.status = 'expired';
      if (o.kind === 'renewal' && p.contract?.years <= 1) msg(G, 'Renovación expirada', 'Dejaste vencer la oferta de renovación de tu club.', 'bad');
    }
  }
  if (!p.contract || p.freeAgent) {
    generateOffers(G, G.week, chance(0.6));
    if (G.offers.some((o) => o.status === 'open' && o.week === G.week)) G.stopReason = G.stopReason || 'Nueva oferta';
    if (!p.contract && G.week >= SUMMER_WINDOW[1] && p.age >= 33 && !G.offers.some((o) => o.status === 'open')) {
      if (!p.retireAsked) {
        p.retireAsked = true;
        pushEvent(G, {
          kind: 'retire',
          title: 'Sin club',
          text: 'Ningún club te ha ofrecido contrato. ¿Es momento de colgar los botines?',
          options: [
            { label: 'Retirarme', fx: {}, hook: 'retire', text: '' },
            { label: 'Seguir esperando ofertas', fx: { morale: -5 }, text: 'Sigues entrenando por tu cuenta.' },
          ],
        });
      }
    }
    return;
  }
  if (inWindow(G.week)) {
    const before = G.offers.length;
    generateOffers(G, G.week);
    if (G.offers.length > before) {
      const o = G.offers[G.offers.length - 1];
      msg(G, 'Nueva oferta', `${G.clubs[o.club].name} quiere ficharte. Revisa la sección Mercado.`, 'offer');
      G.stopReason = G.stopReason || 'Nueva oferta';
    }
    // préstamos
    const lowMinutes = p.status.exposure < 0.4 && ['Suplente', 'Juvenil'].includes(p.squadRole);
    if (!p.contract.loanFrom && p.age <= 22 && (p.loanRequested || (lowMinutes && (G.week === 2 || G.week === 27))) && chance(p.loanRequested ? 0.5 : 0.7)) {
      if (!G.offers.some((o) => o.kind === 'loan' && o.status === 'open')) {
        const o = loanOffer(G, G.week);
        if (o) {
          msg(G, 'Propuesta de préstamo', `Tu club te propone ir a préstamo a ${G.clubs[o.club].name} para sumar minutos.`, 'offer');
          G.stopReason = G.stopReason || 'Propuesta de préstamo';
        }
      }
    }
  }
  // renovaciones
  const c = p.contract;
  if (!c.loanFrom && (G.week === 18 || G.week === 38) && !G.offers.some((o) => (o.kind === 'renewal' || o.kind === 'improve') && o.status === 'open')) {
    if (c.years <= 1) {
      const o = renewalOffer(G, G.week);
      if (o) {
        msg(G, 'Oferta de renovación', `${G.clubs[c.club].name} quiere renovar tu contrato.`, 'offer');
        G.stopReason = G.stopReason || 'Oferta de renovación';
      }
    } else if (playerOvr(p) - (c.ovrAtSign || 0) >= 6 && c.years >= 2) {
      const o = renewalOffer(G, G.week, true);
      if (o) {
        msg(G, 'Mejora de contrato', `${G.clubs[c.club].name} quiere mejorarte el contrato por tu progreso.`, 'offer');
        G.stopReason = G.stopReason || 'Mejora de contrato';
      }
    }
  }
}

/** El jugador acepta una oferta. Devuelve texto. */
export function acceptOffer(G, id) {
  const p = G.player;
  const o = G.offers.find((x) => x.id === id);
  if (!o || o.status !== 'open') return 'La oferta ya no está disponible.';
  if (o.kind === 'renewal' || o.kind === 'improve') {
    Object.assign(p.contract, { wage: o.wage, years: o.years, role: o.role, ovrAtSign: playerOvr(p) });
    o.status = 'accepted';
    p.status.morale = clamp(p.status.morale + 5, 0, 100);
    p.status.fans = clamp(p.status.fans + 4, 0, 100);
    msg(G, 'Renovación firmada', `Renuevas con ${G.clubs[o.club].name} por ${o.years} temporada${o.years > 1 ? 's' : ''}.`, 'good');
    return 'Contrato renovado.';
  }
  if (o.kind === 'loan') {
    const parent = { ...p.contract };
    o.status = 'accepted';
    joinClub(G, o.club, makeContract(G, o.club, parent.wage, 1, o.role, { loanFrom: parent.club, parent }));
    msg(G, 'Préstamo', `Te vas a préstamo a ${G.clubs[o.club].name} hasta final de temporada.`, 'good');
    closeOtherOffers(G);
    return `Te vas a préstamo a ${G.clubs[o.club].name}.`;
  }
  if (!clubAgreesToSell(G, o)) {
    o.status = 'blocked';
    p.status.morale = clamp(p.status.morale - 8, 0, 100);
    msg(G, 'Traspaso bloqueado', `${G.clubs[p.contract.club].name} rechaza vender a ${G.clubs[o.club].name}.`, 'bad');
    return 'Tu club rechazó el traspaso.';
  }
  o.status = 'accepted';
  const from = p.contract?.club;
  const fromName = from ? G.clubs[from].name : 'Sin club';
  if (from) recordStint(G, true);
  joinClub(G, o.club, makeContract(G, o.club, o.wage, o.years, o.role, { clause: o.clause }));
  p.money += o.fee * 0.03;
  G.transfers = G.transfers || [];
  G.transfers.push({ year: G.year, week: G.week, from: fromName, to: G.clubs[o.club].name, fee: o.fee });
  notifyAchievements(G);
  msg(G, '¡Fichaje cerrado!', `Firmas con ${G.clubs[o.club].name} por ${o.years} temporadas${o.fee ? ` (traspaso de ${fmtMoneyShort(o.fee)})` : ''}. Rol prometido: ${o.role}.`, 'good');
  closeOtherOffers(G);
  return `¡Nuevo club: ${G.clubs[o.club].name}!`;
}

function closeOtherOffers(G) {
  for (const x of G.offers) if (x.status === 'open' && (x.kind === 'transfer' || x.kind === 'loan' || x.kind === 'renewal' || x.kind === 'improve')) x.status = 'expired';
}

export function rejectOffer(G, id) {
  const o = G.offers.find((x) => x.id === id);
  if (o && o.status === 'open') o.status = 'rejected';
}

export function negotiateOffer(G, id, ask) {
  const o = G.offers.find((x) => x.id === id);
  if (!o) return '';
  return negotiate(G, o, ask);
}

// Estadísticas parciales cuando cambia de club a mitad de temporada.
function recordStint(G, midSeason) {
  const p = G.player;
  if (!p.contract) return;
  const t = totals(p.stats);
  G.stints = G.stints || [];
  G.stints.push({ club: p.contract.club, stats: JSON.parse(JSON.stringify(p.stats)), loan: !!p.contract.loanFrom });
  if (midSeason) p.stats = freshStats();
}

// ---------------------------------------------------------------- Acciones del jugador

export function talkToCoach(G, topic) {
  const p = G.player;
  const st = p.status;
  if (!p.contract) return 'No tienes club.';
  if (p.lastTalk && abs(G) - p.lastTalk < 4) return 'Ya hablaste con el DT hace poco. Espera unas semanas.';
  p.lastTalk = abs(G);
  if (topic === 'minutes') {
    const ok = st.trust + (st.form - 6.5) * 10 + rnd(-15, 15) > 55;
    if (ok) {
      st.trust = clamp(st.trust + 6, 0, 100);
      st.morale = clamp(st.morale + 5, 0, 100);
      return 'El DT te promete más oportunidades si sigues entrenando así.';
    }
    st.trust = clamp(st.trust - 4, 0, 100);
    return 'El DT te dice que tienes que ganarte el lugar en la cancha. No le gustó la conversación.';
  }
  if (topic === 'position') {
    return 'El DT anota tu inquietud y te probará en otra posición cuando lo vea oportuno.';
  }
  if (topic === 'praise') {
    st.trust = clamp(st.trust + 2, 0, 100);
    return 'Le agradeces la confianza. Una charla corta pero buena.';
  }
  return '';
}

export function requestTransfer(G) {
  const p = G.player;
  if (!p.contract || p.transferRequested) return 'Ya pediste salir.';
  p.transferRequested = true;
  if (!p.status.promiseBroken) {
    p.status.fans = clamp(p.status.fans - 15, 0, 100);
    p.status.trust = clamp(p.status.trust - 10, 0, 100);
  }
  return p.status.promiseBroken
    ? 'Pides salir y el club lo entiende: no cumplió lo prometido. Llegarán más ofertas en la próxima ventana.'
    : 'Pides el traspaso. A la afición no le gusta, pero llegarán más ofertas en la próxima ventana.';
}

export function requestLoan(G) {
  const p = G.player;
  if (!p.contract || p.contract.loanFrom) return 'No puedes pedir préstamo ahora.';
  if (p.age > 22) return 'El club solo cede jugadores jóvenes (22 años o menos).';
  p.loanRequested = true;
  return 'El club buscará un equipo donde puedas jugar en la próxima ventana.';
}

export function buy(G, id) {
  const p = G.player;
  const it = PURCHASES.find((x) => x.id === id);
  if (!it || p.purchases.includes(id)) return 'No disponible.';
  if (p.money < it.price) return 'No te alcanza el dinero.';
  p.money -= it.price;
  p.purchases.push(id);
  applyEffects(G, { fame: it.fame, fans: it.fans || 0, morale: it.morale });
  return `Compraste: ${it.n}.`;
}

export function sell(G, id) {
  const p = G.player;
  const it = PURCHASES.find((x) => x.id === id);
  if (!it || !p.purchases.includes(id)) return '';
  p.purchases = p.purchases.filter((x) => x !== id);
  p.money += it.price * 0.6;
  return `Vendiste: ${it.n} (recuperas el 60%).`;
}

export function toggleStaff(G, k) {
  const p = G.player;
  p.staff[k] = !p.staff[k];
  return p.staff[k] ? `Contratas: ${STAFF[k].n}.` : `Prescindes de: ${STAFF[k].n}.`;
}

// ---------------------------------------------------------------- Fin de temporada

function endSeason(G) {
  const p = G.player;
  const S = G.season;
  const { summary, qualifiers } = endOfSeasonWorld(G);
  const out = { year: G.year, summary };
  // Título de liga
  if (p.contract) {
    const lgId = G.clubs[p.contract.club].league;
    const champ = summary.champions[lgId];
    const pos = summary.positions[p.contract.club];
    out.position = pos;
    if (champ === p.contract.club) addTrophy(G, { type: 'league', name: G.leagues[pos.league].name, club: p.contract.club });
    if (summary.promoted[pos.league]?.includes(p.contract.club)) out.promoted = true;
    if (summary.relegated[pos.league]?.includes(p.contract.club)) out.relegated = true;
  }
  const ts = S.titles || [];
  if (ts.some((t) => t.type === 'league') && ts.some((t) => t.type === 'cup') && ts.some((t) => t.type === 'cont' && t.tier === 'top')) {
    G.flags = G.flags || {};
    G.flags.treble = true;
  }
  // Premios
  const lg = p.contract ? G.leagues[summary.positions[p.contract.club]?.league || G.clubs[p.contract.club].league] : Object.values(G.leagues)[0];
  const intlBonus = Math.min(10, p.stats.intl.apps * 1);
  const titles = (S.titles || []).slice();
  const aw = seasonAwards(G, { league: lg, titles, rounds: S.leagueRounds[lg.id].length, intlBonus });
  // Torneo internacional de verano
  const nextYear = G.year + 1;
  let tour = null;
  if (nextYear % 4 === 2) tour = nationalTournament(G, 'wc');
  else if (nextYear % 4 === 0) tour = nationalTournament(G, 'cont');
  if (tour) {
    G.tournaments.push({ year: nextYear, name: tour.name, champion: tour.champion, myStage: tour.myStage, called: tour.called, log: tour.log });
    if (tour.called && tour.champion === p.nation) addTrophy(G, { type: tour.type === 'wc' ? 'wc' : 'natcont', name: tour.name });
    out.tournament = tour;
  }
  for (const a of aw.list) {
    G.awards.push({ ...a, year: G.year });
    p.status.fame = clamp(p.status.fame + a.prestige / 3, 0, 100);
  }
  out.awards = aw;
  // Historial
  flushHistory(G, titles, aw.list.map((a) => a.name));
  p.ovrHistory.push({ year: G.year, age: p.age, ovr: playerOvr(p) });

  // Envejecer y contratos
  p.age++;
  G.year++;
  G.week = 0;
  p.status.yellows = 0;
  p.status.suspended = 0;
  p.stats = freshStats();
  p.frustrationAsked = null;
  p.retireAsked = false;
  if (p.contract) {
    if (p.contract.loanFrom) {
      const parent = p.contract.parent;
      const parentClub = parent.club;
      p.contract = { ...parent, years: parent.years - 1 };
      if (p.contract.years <= 0) {
        msg(G, 'Fin de préstamo y contrato', `Vuelves de tu préstamo, pero tu contrato con ${G.clubs[parentClub].name} terminó. Eres agente libre.`, 'bad');
        p.contract = null;
        p.freeAgent = true;
      } else {
        joinClub(G, parentClub, p.contract);
        msg(G, 'Vuelta del préstamo', `Regresas a ${G.clubs[parentClub].name}.`, 'info');
      }
    } else {
      p.contract.years--;
      if (p.contract.years <= 0) {
        msg(G, 'Agente libre', `Tu contrato con ${G.clubs[p.contract.club].name} terminó. Eres agente libre: revisa las ofertas en el Mercado.`, 'bad');
        p.contract = null;
        p.freeAgent = true;
      } else {
        const club = G.clubs[p.contract.club];
        G.squad = refreshSquad(G.squad, club.strength, club.country);
      }
    }
  }
  if (!p.contract) G.squad = [];
  p.expect = { eligible: 0, inv: 0 };
  p.transferRequested = false;
  p.loanRequested = false;
  setupSeason(G, qualifiers);
  // Retiro forzado por edad extrema
  if (p.age >= 41) {
    retire(G, 'Con 41 años tu cuerpo dice basta.');
  } else if (p.age >= 32 && !p.retired) {
    pushEvent(G, {
      kind: 'retire',
      title: 'Pensando en el futuro',
      text: `Tienes ${p.age} años. ¿Sigues una temporada más o te retiras?`,
      options: [
        { label: 'Seguir jugando', fx: {}, text: 'Todavía queda fútbol en tus piernas.' },
        { label: 'Retirarme ahora', fx: {}, hook: 'retire', text: '' },
      ],
    });
  }
  notifyAchievements(G);
  G.seasonEnd = out;
  G.stopReason = 'Fin de temporada';
  return out;
}

function flushHistory(G, titles = [], awardNames = []) {
  const p = G.player;
  recordStint(G, false);
  const stints = G.stints || [];
  G.stints = [];
  for (const sn of stints) {
    const t = totals(sn.stats);
    G.history.push({
      year: G.year,
      age: p.age,
      club: sn.club,
      clubName: G.clubs[sn.club].name,
      league: G.leagues[G.clubs[sn.club].league]?.name,
      tier: G.leagues[G.clubs[sn.club].league]?.tier,
      prestige: G.leagues[G.clubs[sn.club].league]?.prestige,
      country: G.clubs[sn.club].country,
      loan: sn.loan,
      apps: t.apps,
      starts: t.starts,
      goals: t.goals,
      assists: t.assists,
      rating: t.rn ? Math.round((t.rsum / t.rn) * 100) / 100 : null,
      youthApps: sn.stats.youth.apps,
      intlApps: sn.stats.intl.apps,
      intlGoals: sn.stats.intl.goals,
      ovr: playerOvr(p),
      cs: t.cs,
      titles: titles.filter((x) => x.club === sn.club).map((x) => x.name),
      awards: awardNames,
    });
  }
}

export function retire(G, reason = '') {
  const p = G.player;
  if (p.retired) return;
  if (p.contract && G.week >= 8) flushHistory(G, (G.season.titles || []).slice(), []);
  p.retired = true;
  notifyAchievements(G);
  const score = legacyScore(G);
  G.legacy = { score, tier: legacyTier(score), reason };
  G.stopReason = 'Retiro';
}

// hooks de eventos que necesitan funciones de este módulo
import { registerHook } from './events.js';
registerHook('retire', (G) => {
  retire(G, 'Decides colgar los botines.');
  return 'Anuncias tu retiro del fútbol profesional.';
});
registerHook('talkCoach', (G) => talkToCoach(G, 'minutes'));
registerHook('requestTransfer', (G) => requestTransfer(G));

// ---------------------------------------------------------------- Avance automático

/**
 * Avanza semanas automáticamente hasta que ocurra algo importante.
 * mode: 'week' | 'event' | 'month' | 'season'
 */
export function advance(G, mode) {
  const startYear = G.year;
  let n = 0;
  G.stopReason = null;
  const results = [];
  while (n < 60) {
    if (G.pending.length) {
      G.stopReason = G.stopReason || G.pending[0].title;
      break;
    }
    beginWeek(G);
    const r = finishWeek(G);
    results.push(r);
    n++;
    if (G.player.retired) break;
    if (mode === 'week') break;
    if (mode === 'month' && n >= 4) break;
    if (r.seasonEnd) break;
    if (G.stopReason && mode !== 'season') break;
    if (mode === 'season' && (G.pending.length || G.offers.some((o) => o.status === 'open' && o.week === G.week - 1))) break;
    if (mode === 'season' && G.year !== startYear) break;
  }
  return results;
}

export { ACHIEVEMENTS };
export { resolveEvent, playerOvr, marketValue, totals, playerName, bestXI };
