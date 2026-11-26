// Partidos del club del jugador: convocatoria, momentos clave, nota y estadísticas.
import { POSITIONS } from './attributes.js';
import { rand, rnd, rint, normal, poisson, chance, pick, clamp, weightedPick } from './rng.js';
import { playerOvr, randomName } from './player.js';
import { expectedGoals, penaltyWinner } from './world.js';

const SCORE_SHARE = { DC: 0.19, EXT: 0.11, MCO: 0.09, MC: 0.05, MCD: 0.025, DFC: 0.03, LAT: 0.018, POR: 0 };
const ASSIST_SHARE = { DC: 0.09, EXT: 0.14, MCO: 0.16, MC: 0.11, MCD: 0.05, DFC: 0.025, LAT: 0.08, POR: 0.01 };
const ATTACKERS = ['DC', 'EXT', 'MCO'];
const DEFENDERS = ['DFC', 'LAT', 'MCD', 'POR'];

export function emptyStats() {
  return { apps: 0, starts: 0, min: 0, goals: 0, assists: 0, rsum: 0, rn: 0, cs: 0, yel: 0, red: 0, motm: 0 };
}

// Mejor once del club según el modelo simple de compañeros.
export function bestXI(squad, player, includePlayer) {
  const xi = [];
  for (const pos of Object.keys(POSITIONS)) {
    const slots = POSITIONS[pos].slots;
    const mates = squad.filter((m) => m.pos === pos && !m.injured).sort((a, b) => b.ovr - a.ovr);
    let take = slots;
    if (includePlayer && player.pos === pos) {
      xi.push({ me: true, pos, ovr: playerOvr(player), name: playerName(player) });
      take--;
    }
    xi.push(...mates.slice(0, take));
  }
  return xi;
}

export function playerName(p) {
  return p.nick || `${p.first} ${p.last}`;
}

export function teamStrength(xi, baseStrength) {
  const avg = xi.reduce((s, m) => s + m.ovr, 0) / xi.length;
  // mezcla con la fuerza "institucional" del club para que no dependa solo del modelo simple
  return avg * 0.7 + baseStrength * 0.3;
}

function selectionScore(G, p, fx) {
  const st = p.status;
  let s = playerOvr(p) + (st.form - 6.5) * 3 + (st.trust - 50) / 8 + normal(0, 1.6);
  if (st.condition < 75) s -= (75 - st.condition) / 3;
  if (fx.comp === 'cup' && p.age <= 21 && (fx.stage || '').match(/Primera|Dieciseisavos|Octavos/)) s += 4;
  return s;
}

/** Decide si el jugador es titular, suplente, juega en reservas o no está disponible. */
export function selection(G, fx) {
  const p = G.player;
  if (p.status.injury) return { role: 'injured' };
  if (p.status.suspended > 0 && fx.comp === 'league') return { role: 'suspended' };
  const mates = G.squad.filter((m) => m.pos === p.pos);
  const my = selectionScore(G, p, fx);
  const better = mates.filter((m) => m.ovr + (m.form - 6.5) * 2 + normal(0, 1.6) > my).length;
  const slots = POSITIONS[p.pos].slots;
  const cupRotation = fx.comp === 'cup' && fx.stage !== 'Final' && fx.stage !== 'Semifinal' && better === slots && chance(0.5);
  if (better < slots || cupRotation) {
    let off = 90;
    if (chance(p.pos === 'POR' ? 0.02 : 0.28) || p.status.condition < 60) off = rint(58, 86);
    return { role: 'start', on: 0, off };
  }
  const youthCup = fx.comp === 'cup' && p.age <= 21;
  if (p.squadRole === 'Juvenil' && !youthCup) return chance(0.12) && better < slots + 2 ? { role: 'sub', on: rint(70, 85), off: 90 } : { role: 'youth' };
  if (better < slots + 2 && chance(better === slots ? 0.55 : 0.25)) {
    const on = rint(55, 82);
    return { role: 'sub', on, off: 90 };
  }
  if (better < slots + 2) return { role: 'bench' };
  return { role: p.age <= 21 ? 'youth' : chance(0.5) ? 'bench' : 'out' };
}

// ---------- Momentos clave ----------

function S(p, weights) {
  let s = 0;
  let t = 0;
  for (const k in weights) {
    s += p.attrs[k] * weights[k];
    t += weights[k];
  }
  return (s / t) * 5;
}

const P = (base, score, opp, k) => clamp(base + (score - opp) * k, 0.04, 0.93);

function momentTemplates(p) {
  const pos = p.pos;
  const list = [];
  if (pos === 'POR') return ['gk', 'gk', 'gkpen', 'gkcross'];
  if (pos === 'DC') list.push('chance', 'chance', 'chance', 'aerial', 'penalty');
  if (pos === 'EXT') list.push('wing', 'wing', 'chance', 'penalty');
  if (pos === 'MCO') list.push('build', 'chance', 'build', 'penalty');
  if (pos === 'MC') list.push('build', 'build', 'defend', 'chance');
  if (pos === 'MCD') list.push('defend', 'build', 'defend');
  if (pos === 'LAT') list.push('defend', 'wing', 'defend');
  if (pos === 'DFC') list.push('defend', 'defend', 'aerial', 'defend');
  return list;
}

/** Construye un momento con opciones y probabilidades visibles. */
function buildMoment(kind, p, opp) {
  const m = { kind, options: [] };
  const o = (label, prob, onOk, onFail, extra = {}) => m.options.push({ label, p: prob, ok: onOk, fail: onFail, ...extra });
  switch (kind) {
    case 'chance':
      m.text = pick(['Recibes en el área con un defensa encima.', 'Un rebote te deja la pelota frente al arco.', 'Te filtran un pase y quedas de frente al arquero.']);
      o('Rematar de primera', P(0.2, S(p, { rem: 0.6, cmp: 0.25, dec: 0.15 }), opp, 0.008), { goal: 1, r: 0.2 }, { r: -0.1 });
      o('Recortar y definir', P(0.15, S(p, { reg: 0.45, agi: 0.2, rem: 0.35 }), opp, 0.009), { goal: 1, r: 0.35 }, { r: -0.15 });
      o('Pase al compañero libre', P(0.3, S(p, { pas: 0.5, vis: 0.3, dec: 0.2 }), opp, 0.007) * 0.75, { assist: 1, r: 0.15 }, { r: -0.05 });
      break;
    case 'wing':
      m.text = pick(['Desbordas por la banda y llegas al fondo.', 'Quedas mano a mano con el lateral rival.']);
      o('Centro al área', P(0.17, S(p, { cen: 0.7, vis: 0.15, dec: 0.15 }), opp, 0.008), { assist: 1, r: 0.15 }, { r: -0.05 });
      o('Encarar hacia el arco', P(0.12, S(p, { reg: 0.4, vel: 0.2, ace: 0.15, rem: 0.25 }), opp, 0.008), { goal: 1, r: 0.35 }, { r: -0.12 });
      o('Pase atrás al mediapunta', P(0.13, S(p, { pas: 0.6, vis: 0.4 }), opp, 0.007), { assist: 1, r: 0.12 }, { r: 0 });
      break;
    case 'build':
      m.text = pick(['Tienes la pelota en tres cuartos de cancha.', 'Recuperas en el medio y el rival está desordenado.']);
      o('Pase filtrado', P(0.16, S(p, { vis: 0.5, pas: 0.4, dec: 0.1 }), opp, 0.007), { assist: 1, r: 0.25 }, { r: -0.1 });
      o('Disparo de media distancia', P(0.07, S(p, { rem: 0.6, cmp: 0.2, fue: 0.2 }), opp, 0.005), { goal: 1, r: 0.45 }, { r: -0.08 });
      o('Asegurar la posesión', P(0.86, S(p, { con: 0.4, pas: 0.4, cmp: 0.2 }), opp, 0.005), { r: 0.12 }, { r: -0.2, goalAgainst: 0.25 });
      break;
    case 'defend':
      m.text = pick(['El delantero rival te encara en el área.', 'Contragolpe rival: estás solo contra dos.', 'El extremo rival viene lanzado hacia ti.']);
      o('Entrada fuerte', P(0.55, S(p, { ent: 0.5, fue: 0.25, dec: 0.25 }), opp, 0.012), { r: 0.3 }, { r: -0.3, goalAgainst: 0.5, card: 0.35 });
      o('Temporizar y cerrar', P(0.62, S(p, { mar: 0.45, psc: 0.4, vel: 0.15 }), opp, 0.011), { r: 0.2 }, { r: -0.25, goalAgainst: 0.4 });
      o('Falta táctica', 0.97, { r: 0, card: 1 }, { r: -0.2, goalAgainst: 0.3 });
      break;
    case 'aerial':
      m.text = 'Córner a favor: subes al área.';
      o('Cabezazo al arco', P(0.12, S(p, { cab: 0.6, sal: 0.3, fue: 0.1 }), opp, 0.007), { goal: 1, r: 0.35 }, { r: 0 });
      o('Peinarla al segundo palo', P(0.11, S(p, { cab: 0.5, dec: 0.3, vis: 0.2 }), opp, 0.006), { assist: 1, r: 0.2 }, { r: 0 });
      o('Quedarte cubriendo atrás', 0.95, { r: 0.05 }, { r: 0 });
      break;
    case 'penalty': {
      m.text = '¡Penal a favor! Tomas la pelota.';
      const base = clamp(0.76 + (S(p, { rem: 0.6, cmp: 0.4 }) - opp) * 0.006, 0.55, 0.92);
      o('Al palo izquierdo', base, { goal: 1, r: 0.15 }, { r: -0.4 }, { side: 0 });
      o('Al medio', base - 0.04, { goal: 1, r: 0.2 }, { r: -0.5 }, { side: 1 });
      o('Al palo derecho', base, { goal: 1, r: 0.15 }, { r: -0.4 }, { side: 2 });
      break;
    }
    case 'gk':
      m.text = pick(['Mano a mano con el delantero rival.', 'El rival se escapa solo hacia tu arco.']);
      o('Salir a achicar', P(0.5, S(p, { mam: 0.6, agi: 0.2, dec: 0.2 }), opp, 0.012), { r: 0.4 }, { r: -0.25, goalAgainst: 1 });
      o('Quedarte en la línea', P(0.42, S(p, { ref: 0.6, col: 0.4 }), opp, 0.012), { r: 0.35 }, { r: -0.2, goalAgainst: 1 });
      o('Esperar el amague', P(0.46, S(p, { cmp: 0.5, mam: 0.3, dec: 0.2 }), opp, 0.012), { r: 0.4 }, { r: -0.25, goalAgainst: 1 });
      break;
    case 'gkcross':
      m.text = 'Centro peligroso al área chica.';
      o('Salir a cortar', P(0.66, S(p, { aer: 0.6, sal: 0.2, dec: 0.2 }), opp, 0.01), { r: 0.25 }, { r: -0.35, goalAgainst: 0.6 });
      o('Quedarte bajo los palos', P(0.6, S(p, { ref: 0.6, col: 0.4 }), opp, 0.01), { r: 0.15 }, { r: -0.2, goalAgainst: 0.45 });
      break;
    case 'gkpen':
      m.text = '¡Penal en contra! Te paras bajo los palos.';
      o('Tirarte a la izquierda', 0.3, { r: 0.7 }, { r: 0, goalAgainst: 1 }, { side: 0 });
      o('Quedarte al medio', 0.18, { r: 0.7 }, { r: 0, goalAgainst: 1 }, { side: 1 });
      o('Tirarte a la derecha', 0.3, { r: 0.7 }, { r: 0, goalAgainst: 1 }, { side: 2 });
      break;
  }
  return m;
}

function momentCount(sel) {
  if (sel.role === 'start') return 1 + (chance(0.6) ? 1 : 0) + (chance(0.15) ? 1 : 0);
  if (sel.role === 'sub') return chance(0.6) ? 1 : 0;
  return 0;
}

// ---------- Preparación y resolución ----------

export function preparePlayerMatch(G, fx, sel) {
  const p = G.player;
  const clubId = p.contract.club;
  const home = fx.home === clubId;
  const oppId = home ? fx.away : fx.home;
  const opp = G.clubs[oppId];
  const club = G.clubs[clubId];
  const plays = sel.role === 'start' || sel.role === 'sub';
  const xi = bestXI(G.squad, p, sel.role === 'start');
  const myStr = teamStrength(xi, club.strength);
  const oppStr = opp.strength;
  let [lh, la] = expectedGoals(home ? myStr : oppStr, home ? oppStr : myStr, fx.neutral);
  let lFor = home ? lh : la;
  let lAg = home ? la : lh;
  const isAtt = ATTACKERS.includes(p.pos) || p.pos === 'MC';
  const isDef = DEFENDERS.includes(p.pos);
  if (plays && isAtt) lFor *= 0.86;
  if (plays && isDef) lAg *= 0.88;

  const m = {
    fx,
    home,
    clubId,
    oppId,
    sel,
    myStr,
    oppStr,
    xi,
    events: [],
    moments: [],
    score: [0, 0], // [nosotros, ellos]
    me: { goals: 0, assists: 0, r: 0, card: 0, red: false },
    oppNames: Array.from({ length: 11 }, () => {
      const n = randomName(opp.country);
      return n.last;
    }),
    done: false,
  };
  const goalsFor = poisson(lFor);
  const goalsAg = poisson(lAg);
  for (let i = 0; i < goalsFor; i++) m.events.push({ min: rint(1, 90), type: 'gf' });
  for (let i = 0; i < goalsAg; i++) m.events.push({ min: rint(1, 90), type: 'ga' });
  if (plays) {
    const n = momentCount(sel);
    const tpl = momentTemplates(p);
    const used = new Set();
    for (let i = 0; i < n; i++) {
      let kind = pick(tpl);
      if ((kind === 'penalty' || kind === 'gkpen') && (used.has(kind) || !chance(0.35))) kind = tpl[0];
      used.add(kind);
      const min = rint(Math.max(1, sel.on + 1), Math.min(90, sel.off - 1));
      const mo = buildMoment(kind, p, oppStr);
      mo.min = min;
      m.events.push({ min, type: 'moment', moment: mo });
    }
  }
  // Relato de ambiente
  const myNames = xi.filter((x) => !x.me).map((x) => x.name.split(' ').slice(-1)[0]);
  const flav = [
    () => `Remate de ${pick(myNames)} que se va desviado.`,
    () => `Atajada del arquero rival ante un disparo de ${pick(myNames)}.`,
    () => `Tarjeta amarilla para ${pick(m.oppNames)}.`,
    () => `${pick(m.oppNames)} prueba de lejos: afuera.`,
    () => `Tu arquero responde bien ante ${pick(m.oppNames)}.`,
    () => `Tarjeta amarilla para ${pick(myNames)}.`,
    () => `Córner para ${club.short}, la defensa rival despeja.`,
    () => `Gran jugada colectiva de ${club.short}, pero falta el último pase.`,
    () => `${opp.short} aprieta arriba y obliga a jugar largo.`,
    () => `¡Palo de ${pick(m.oppNames)}! Se salva tu equipo.`,
  ];
  const nf = rint(4, 7);
  for (let i = 0; i < nf; i++) m.events.push({ min: rint(3, 89), type: 'info', text: pick(flav)() });
  m.events.push({ min: 45, type: 'info', text: 'Final del primer tiempo.', ht: true });
  if (sel.role === 'sub') m.events.push({ min: sel.on, type: 'info', text: '¡Entras a la cancha!', mineInfo: true });
  else if (sel.role === 'start' && sel.off < 90) m.events.push({ min: sel.off, type: 'info', text: 'El DT te cambia. Sales de la cancha.', mineInfo: true });
  m.events.sort((a, b) => a.min - b.min || (a.ht ? -1 : 0));
  return m;
}

function onPitch(m, min) {
  return (m.sel.role === 'start' || m.sel.role === 'sub') && min >= m.sel.on && min <= m.sel.off && !m.me.red;
}

function mateScorer(m, excludeMe) {
  const pool = m.xi.filter((x) => !x.me || !excludeMe);
  const w = weightedPick(pool, (x) => (SCORE_SHARE[x.pos] || 0.02) * Math.pow(x.ovr / 60, 2));
  return w;
}

/** Procesa un evento base (gol a favor o en contra). Devuelve el texto. */
export function processBaseEvent(G, m, ev) {
  const p = G.player;
  if (ev.type === 'gf') {
    m.score[0]++;
    const on = onPitch(m, ev.min);
    const minsShare = 1;
    let scorer = null;
    let assist = null;
    if (on) {
      const meX = m.xi.find((x) => x.me) || { pos: p.pos, ovr: playerOvr(p) };
      const sc = (SCORE_SHARE[p.pos] || 0) * Math.pow((p.attrs.rem * 5) / m.myStr, 1.6) * minsShare;
      if (chance(sc)) scorer = 'me';
      else if (chance((ASSIST_SHARE[p.pos] || 0) * Math.pow((((p.attrs.pas + p.attrs.vis) / 2) * 5) / m.myStr, 1.4))) assist = 'me';
      void meX;
    }
    if (scorer === 'me') {
      m.me.goals++;
      m.me.r += 0.75;
      const a = chance(0.7) ? mateScorer(m, true) : null;
      ev.text = `¡GOOOL! Marcas tú${a ? ` tras pase de ${a.name}` : ''}.`;
      ev.mine = true;
    } else {
      const s = mateScorer(m, true);
      if (assist === 'me') {
        m.me.assists++;
        m.me.r += 0.45;
        ev.text = `¡Gol de ${s?.name || 'tu equipo'}! Asistencia tuya.`;
        ev.mine = true;
      } else {
        ev.text = `Gol de ${s?.name || 'tu equipo'}.`;
      }
    }
  } else if (ev.type === 'ga') {
    m.score[1]++;
    ev.text = `Gol rival: ${pick(m.oppNames)}.`;
  } else if (ev.type === 'info') {
    if (ev.mineInfo) ev.mine = true;
  }
  return ev.text;
}

/** Resuelve un momento clave con la opción elegida. */
export function resolveMoment(G, m, ev, idx) {
  const mo = ev.moment;
  if (!onPitch(m, ev.min)) {
    ev.text = '';
    ev.skipped = true;
    return ev;
  }
  const opt = mo.options[idx];
  let success = rand() < opt.p;
  if (opt.side !== undefined) {
    // el arquero (o el pateador rival) elige un lado
    const guess = weightedPick([0, 1, 2], (s) => (s === 1 ? 0.2 : 0.4));
    if (mo.kind === 'penalty') success = guess === opt.side ? rand() < opt.p * 0.4 : rand() < Math.min(0.97, opt.p * 1.12);
    if (mo.kind === 'gkpen') success = guess === opt.side ? rand() < 0.55 : false;
  }
  const res = success ? opt.ok : opt.fail;
  ev.choice = idx;
  ev.success = success;
  m.me.r += res.r || 0;
  const parts = [];
  if (res.goal) {
    m.score[0]++;
    m.me.goals++;
    m.me.r += 0.75;
    parts.push('¡GOOOL! La metes tú.');
  }
  if (res.assist) {
    m.score[0]++;
    m.me.assists++;
    m.me.r += 0.45;
    const s = mateScorer(m, true);
    parts.push(`¡Gol de ${s?.name || 'un compañero'}! Tu asistencia fue clave.`);
  }
  if (res.goalAgainst && chance(res.goalAgainst)) {
    m.score[1]++;
    parts.push(`Gol rival: ${pick(m.oppNames)}.`);
  }
  if (res.card && chance(res.card)) {
    if (m.me.card >= 1) {
      m.me.red = true;
      m.me.r -= 1;
      parts.push('Segunda amarilla: ¡expulsado!');
    } else {
      m.me.card = 1;
      m.me.r -= 0.2;
      parts.push('Tarjeta amarilla.');
    }
  }
  if (!parts.length) parts.push(success ? pick(['Bien resuelto.', 'Jugada correcta.', 'Buena decisión.']) : pick(['No salió.', 'El rival se queda con la pelota.', 'Se perdió la oportunidad.']));
  if (mo.kind === 'gk' || mo.kind === 'gkcross' || mo.kind === 'gkpen') {
    if (success) parts.unshift(pick(['¡Atajadón!', '¡Qué parada!', 'Te quedas con la pelota.']));
  }
  if (mo.kind === 'defend' && success && !res.card) parts.unshift(pick(['¡Cierre perfecto!', 'Le quitas la pelota limpia.']));
  ev.text = parts.join(' ');
  return ev;
}

/** Elección automática: mayor valor esperado. */
export function autoChoice(mo) {
  let best = 0;
  let bv = -Infinity;
  mo.options.forEach((o, i) => {
    const v = o.p * ((o.ok.goal ? 1.2 : 0) + (o.ok.assist ? 0.8 : 0) + (o.ok.r || 0)) - (1 - o.p) * ((o.fail.goalAgainst || 0) * 1.2 + (o.fail.card || 0) * 0.3 - (o.fail.r || 0));
    const vv = v + rnd(-0.05, 0.05);
    if (vv > bv) {
      bv = vv;
      best = i;
    }
  });
  return best;
}

/** Calcula nota, aplica resultados y devuelve el resumen del partido. */
export function finishPlayerMatch(G, m) {
  if (m.final) return m.final;
  const p = G.player;
  const st = p.status;
  const plays = m.sel.role === 'start' || m.sel.role === 'sub';
  let hg = m.home ? m.score[0] : m.score[1];
  let ag = m.home ? m.score[1] : m.score[0];
  let winner = null;
  let pens = false;
  if (m.fx.ko && hg === ag) {
    pens = true;
    const hs = m.home ? m.myStr : m.oppStr;
    const as = m.home ? m.oppStr : m.myStr;
    winner = penaltyWinner(m.fx.home, m.fx.away, hs, as);
  } else if (m.fx.ko) winner = hg > ag ? m.fx.home : m.fx.away;

  let rating = null;
  let minutes = 0;
  if (plays) {
    const off = m.me.red ? Math.min(m.sel.off, 70) : m.sel.off;
    minutes = Math.max(1, off - m.sel.on);
    const gf = m.score[0];
    const ga = m.score[1];
    const result = gf > ga ? 0.35 : gf < ga ? -0.35 : 0;
    const posAdj = { POR: 0.1, DFC: 0.22, LAT: 0.25, MCD: 0.22, MC: 0.2, MCO: 0.02, EXT: -0.1, DC: -0.15 }[p.pos] || 0;
    let r = 6.55 + posAdj + (playerOvr(p) - m.oppStr) * 0.025 + result + m.me.r;
    if (DEFENDERS.includes(p.pos)) {
      if (ga === 0) r += p.pos === 'POR' ? 0.6 : p.pos === 'MCD' ? 0.25 : 0.45;
      r -= ga * (p.pos === 'POR' ? 0.25 : 0.12);
    }
    r += (st.form - 6.5) * 0.12 + ((st.morale - 50) / 100) * 0.4;
    if (st.condition < 70) r -= (70 - st.condition) / 60;
    r += normal(0, 0.5);
    if (minutes < 30) r = 6.2 + (r - 6.2) * 0.6;
    rating = Math.round(clamp(r, 3, 10) * 10) / 10;
  }
  m.final = { hg, ag, winner, pens, rating, minutes, me: m.me };
  return m.final;
}

export { ATTACKERS, DEFENDERS };
