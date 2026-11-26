// Creación del jugador protagonista y de los compañeros generados.
import { ATTRS, POSITIONS, POS_KEYS, overall, maturity, MATCH_SHARE, POS_WEIGHTS } from './attributes.js';
import { rand, rnd, rint, normal, pick, chance, clamp, weightedPick } from './rng.js';
import { NATIONS, NAME_POOLS } from '../data/names.js';

export const NATION_BY_CODE = Object.fromEntries(NATIONS.map((n) => [n.code, n]));

export function nationName(code) {
  return NATION_BY_CODE[code]?.name || code;
}

export function randomName(nationCode) {
  const lang = NATION_BY_CODE[nationCode]?.lang || 'es';
  const pool = NAME_POOLS[lang] || NAME_POOLS.es;
  return { first: pick(pool.first), last: pick(pool.last) };
}

export const ORIGINS = {
  academia: { n: 'Promesa de academia grande', d: 'Potencial alto, club grande, mucha competencia.', pa: [85, 4.5, 74, 96], start: [0.97, 1.0] },
  barrio: { n: 'Talento de barrio', d: 'Potencial alto pero incierto. Empiezas en un club modesto.', pa: [81, 8, 64, 97], start: [0.9, 0.98] },
  trabajador: { n: 'Trabajador incansable', d: 'Potencial medio, gran profesionalismo.', pa: [76, 4, 68, 86], start: [0.95, 1.0] },
  aleatorio: { n: 'Al azar', d: 'Todo se decide con los dados.', pa: [78, 9, 60, 97], start: [0.9, 1.0] },
};

export const ROLES = {
  Estrella: { share: 0.92, order: 0 },
  Importante: { share: 0.72, order: 1 },
  'Rotación': { share: 0.45, order: 2 },
  Suplente: { share: 0.2, order: 3 },
  Juvenil: { share: 0.05, order: 4 },
};
export const ROLE_KEYS = Object.keys(ROLES);

function buildPotential(pos, PA, height) {
  const w = POS_WEIGHTS[pos];
  const pot = {};
  for (const a of ATTRS) {
    if (w[a.k]) {
      pot[a.k] = PA / 5 + normal(0, 1.3);
    } else if (a.f === 'por') {
      pot[a.k] = pos === 'POR' ? PA / 5 : rnd(2, 5);
    } else if (pos === 'POR' && a.f === 'tec') {
      pot[a.k] = rnd(3, 8);
    } else {
      pot[a.k] = (PA / 5) * rnd(0.5, 0.85);
    }
  }
  // Altura: más juego aéreo y salto, menos agilidad y aceleración.
  const h = (height - 180) / 10;
  pot.sal += h * 1.2;
  pot.cab += h * 1.0;
  pot.aer += h * 1.0;
  pot.agi -= h * 0.8;
  pot.ace -= h * 0.6;
  // Ajusta para que la media del potencial sea exactamente PA.
  for (let i = 0; i < 6; i++) {
    for (const k in pot) pot[k] = clamp(pot[k], 1, 20);
    const diff = (PA - overall(pot, pos)) / 5;
    if (Math.abs(diff) < 0.05) break;
    for (const k in w) pot[k] += diff;
  }
  for (const k in pot) pot[k] = clamp(pot[k], 1, 20);
  return pot;
}

export function currentFromPotential(pot, age, exposure = 0.3, factor = 1) {
  const attrs = {};
  for (const a of ATTRS) {
    const m = maturity(age, a.f) * (1 - MATCH_SHARE[a.f] * (1 - exposure));
    attrs[a.k] = clamp(pot[a.k] * m * factor * rnd(0.94, 1.02), 1, 20);
  }
  return attrs;
}

export function createPlayer(opts) {
  const o = ORIGINS[opts.origin] || ORIGINS.aleatorio;
  const bonus = opts.paBonus || 0;
  const PA = Math.round(clamp(normal(o.pa[0] + bonus, o.pa[1]), o.pa[2], Math.min(97, o.pa[3] + bonus)));
  const height = opts.height || rint(168, 192);
  const pot = buildPotential(opts.pos, PA, height);
  const attrs = currentFromPotential(pot, 16, 0.25, rnd(o.start[0], o.start[1]));
  const pers = {
    pro: opts.origin === 'trabajador' ? rint(16, 19) : rint(7, 17),
    amb: rint(8, 18),
    tem: rint(4, 16),
    lea: rint(5, 17),
  };
  const skins = ['#f1c9a5', '#e0ac69', '#c68642', '#8d5524', '#5c3a21', '#ffdbac'];
  const hairs = ['#1b1b1b', '#3b2314', '#6a4e2e', '#b5884f', '#d8b25a', '#7a2e12'];
  return {
    first: opts.first,
    last: opts.last,
    nick: opts.nick || '',
    nation: opts.nation,
    pos: opts.pos,
    pos2: opts.pos2 || null,
    foot: opts.foot || 'Derecho',
    height,
    age: 16,
    number: rint(14, 40),
    PA,
    pot,
    attrs,
    attrsMonthStart: { ...attrs },
    pers,
    persKnown: {},
    origin: opts.origin,
    status: {
      condition: 100,
      morale: 65,
      form: 6.5,
      trust: 45,
      fame: 2,
      fans: 50,
      exposure: 0.25,
      injury: null,
      yellows: 0,
      suspended: 0,
      frustration: 0,
      promiseBroken: false,
    },
    contract: null,
    money: 2000,
    staff: { fisio: false, nutri: false, pt: false },
    purchases: [],
    sponsors: [],
    agent: null,
    plan: { focus: 'tec', attrs: [], intensity: 'normal', activity: 'descanso' },
    lastSponsorEvent: 0,
    avatar: {
      skin: opts.skin || pick(skins),
      hair: pick(hairs),
      style: rint(0, 4),
      beard: chance(0.3),
    },
    ovrHistory: [],
    caps: 0,
    intGoals: 0,
    transferRequested: false,
    loanRequested: false,
  };
}

export function playerOvr(p, pos = p.pos) {
  return overall(p.attrs, pos);
}

// Rango estimado del potencial que ve el jugador.
export function potentialRange(p, revealed) {
  const ovr = playerOvr(p);
  if (revealed) return [p.PA, p.PA];
  const err = Math.max(2, 11 - (p.age - 16) * 1.3);
  // centro ligeramente desplazado pero estable (sin aleatoriedad por cada vista)
  const bias = ((p.PA * 7) % 5) - 2;
  const lo = Math.max(ovr, Math.round(p.PA - err + bias * 0.5));
  const hi = Math.min(99, Math.round(p.PA + err + bias * 0.5));
  return [Math.min(lo, hi), hi];
}

// ---------- Compañeros generados (modelo simple) ----------

const SQUAD_TEMPLATE = { POR: 3, DFC: 4, LAT: 4, MCD: 2, MC: 3, MCO: 2, EXT: 4, DC: 3 };

let mateId = 1;
export function setMateIdBase(n) {
  mateId = n;
}

export function makeMate(pos, ovr, age, nation) {
  const nm = randomName(nation);
  const pa = Math.round(age < 23 ? ovr + rint(2, 14) : ovr + rint(0, 2));
  return {
    id: mateId++,
    name: `${nm.first} ${nm.last}`,
    nation,
    pos,
    age,
    ovr: Math.round(clamp(ovr, 35, 94)),
    pa: Math.round(clamp(pa, ovr, 96)),
    form: 6.5,
    apps: 0,
    goals: 0,
  };
}

export function mateNation(country) {
  if (chance(0.68)) return country;
  return weightedPick(NATIONS, (n) => n.strength);
}

// Genera una plantilla alrededor de la fuerza del club.
export function generateSquad(strength, country) {
  const squad = [];
  for (const pos of POS_KEYS) {
    const n = SQUAD_TEMPLATE[pos];
    const slots = POSITIONS[pos].slots;
    for (let i = 0; i < n; i++) {
      let ovr;
      let age;
      if (i < slots) {
        ovr = normal(strength + 1, 2.2);
        age = rint(22, 32);
      } else if (i === slots) {
        ovr = normal(strength - 3, 2.5);
        age = rint(20, 33);
      } else {
        const young = chance(0.5);
        ovr = young ? normal(strength - 10, 3) : normal(strength - 6, 3);
        age = young ? rint(17, 21) : rint(22, 34);
      }
      squad.push(makeMate(pos, ovr, age, mateNation(country)));
    }
  }
  return squad;
}

export function ageMate(m) {
  m.age += 1;
  let d;
  if (m.age <= 21) d = rint(1, 5);
  else if (m.age <= 24) d = rint(0, 3);
  else if (m.age <= 28) d = rint(-1, 1);
  else if (m.age <= 31) d = rint(-3, 0);
  else d = rint(-5, -1);
  if (d > 0) m.ovr = Math.min(m.pa, m.ovr + d);
  else m.ovr = Math.max(35, m.ovr + d);
  m.apps = 0;
  m.goals = 0;
}

// Renovación de plantilla al final de temporada: salen algunos, llegan otros.
export function refreshSquad(squad, strength, country) {
  for (const m of squad) ageMate(m);
  const leaving = squad
    .filter((m) => m.age >= 34 || (m.age >= 30 && chance(0.25)) || chance(0.12))
    .slice(0, 7);
  const kept = squad.filter((m) => !leaving.includes(m));
  // repone por posición hasta la plantilla tipo
  for (const pos of POS_KEYS) {
    const have = kept.filter((m) => m.pos === pos).length;
    for (let i = have; i < SQUAD_TEMPLATE[pos]; i++) {
      const young = chance(0.35);
      const ovr = young ? normal(strength - 8, 3) : normal(strength, 3);
      kept.push(makeMate(pos, ovr, young ? rint(17, 21) : rint(22, 31), mateNation(country)));
    }
  }
  return kept;
}
