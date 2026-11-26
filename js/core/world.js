// Mundo: clubes, ligas, calendario, tablas, copas nacionales y continentales.
import { LEAGUES, COUNTRIES, CONTINENTAL, NATIONAL_CUPS } from '../data/leagues.js';
import { rand, normal, poisson, shuffle, clamp, chance } from './rng.js';

export const WEEKS = 52;
export const MATCH_START = 8;
export const MATCH_SPAN = 44;
export const SUMMER_WINDOW = [0, 7];
export const WINTER_WINDOW = [26, 29];
export const INTL_WEEKS = [13, 20, 36, 44];
const CUP_WEEKS = [10, 15, 21, 28, 35, 42, 49];
const GROUP_WEEKS = [11, 14, 17, 21, 25, 31];
const KO_WEEKS = { 16: [37, 41, 45, 50], 8: [41, 45, 50], 4: [45, 50], 2: [50] };

export const repToStrength = (rep) => 47 + rep * 0.41;

export function inWindow(week) {
  return (week >= SUMMER_WINDOW[0] && week <= SUMMER_WINDOW[1]) || (week >= WINTER_WINDOW[0] && week <= WINTER_WINDOW[1]);
}

export function initWorld(G, overrides = {}) {
  G.clubs = {};
  G.leagues = {};
  let n = 1;
  for (const L of LEAGUES) {
    const { clubs, ...rest } = L;
    const lg = { ...rest, clubIds: [] };
    if (overrides['L:' + L.id]?.name) lg.name = overrides['L:' + L.id].name;
    lg.continent = COUNTRIES[L.country]?.continent || 'EU';
    G.leagues[L.id] = lg;
    for (const c of clubs) {
      const id = 'c' + n++;
      const [name, short, rep, c1, c2] = c;
      const o = overrides[name] || {};
      G.clubs[id] = {
        id,
        orig: name,
        name: o.name || name,
        short: o.short || short,
        rep,
        c1: o.c1 || c1 || '#335',
        c2: o.c2 || c2 || '#fff',
        country: L.country,
        league: L.id,
        strength: Math.round((repToStrength(rep) + normal(0, 1.2)) * 10) / 10,
        rep0: rep,
      };
      lg.clubIds.push(id);
    }
  }
}

export function leagueOfCountry(G, country, tier) {
  return Object.values(G.leagues).find((l) => l.country === country && l.tier === tier);
}

export function facilities(club) {
  return 0.85 + (club.rep / 100) * 0.3;
}

// ---------- Calendario ----------

function roundRobin(ids, double) {
  const teams = ids.slice();
  if (teams.length % 2) teams.push(null);
  const n = teams.length;
  const rounds = [];
  const arr = teams.slice();
  for (let r = 0; r < n - 1; r++) {
    const round = [];
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a && b) round.push(r % 2 === 0 ? [a, b] : [b, a]);
    }
    rounds.push(round);
    arr.splice(1, 0, arr.pop());
  }
  if (double) {
    const second = rounds.map((rd) => rd.map(([a, b]) => [b, a]));
    return rounds.concat(second);
  }
  return rounds;
}

function emptyRow() {
  return { p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0, form: [] };
}

export function setupSeason(G, qualifiers) {
  const S = {
    year: G.year,
    leagueRounds: {},
    roundWeek: {},
    tables: {},
    cups: {},
    cont: {},
    scorers: {},
  };
  for (const lg of Object.values(G.leagues)) {
    const rounds = roundRobin(shuffle(lg.clubIds), lg.format !== 'single');
    S.leagueRounds[lg.id] = rounds;
    S.roundWeek[lg.id] = rounds.map((_, r) => MATCH_START + Math.floor((r * MATCH_SPAN) / rounds.length));
    S.tables[lg.id] = Object.fromEntries(lg.clubIds.map((id) => [id, emptyRow()]));
  }
  // Copas nacionales
  for (const country of Object.keys(COUNTRIES)) {
    const ids = Object.values(G.clubs)
      .filter((c) => c.country === country)
      .sort((a, b) => b.rep - a.rep)
      .map((c) => c.id);
    let size = 32;
    while (size > ids.length) size /= 2;
    if (size < 4) continue;
    const parts = ids.slice(0, size);
    const nRounds = Math.log2(size);
    S.cups[country] = {
      key: country,
      name: NATIONAL_CUPS?.[country] || 'Copa Nacional',
      alive: shuffle(parts),
      weeks: CUP_WEEKS.slice(CUP_WEEKS.length - nRounds),
      round: 0,
      log: [],
      winner: null,
    };
  }
  // Copas continentales
  for (const [cont, names] of Object.entries(CONTINENTAL)) {
    const used = new Set();
    for (const tier of ['top', 'second']) {
      const raw = qualifiers?.[cont]?.[tier] || defaultQualifiers(G, cont, tier);
      const teams = [...new Set(raw)].filter((id) => !used.has(id) && G.clubs[id]);
      if (teams.length < 16) {
        const fill = Object.values(G.clubs)
          .filter((c) => G.leagues[c.league].continent === cont && G.leagues[c.league].tier === 1 && !used.has(c.id) && !teams.includes(c.id))
          .sort((a, b) => b.strength - a.strength);
        for (const c of fill) {
          if (teams.length >= 16) break;
          teams.push(c.id);
        }
      }
      teams.forEach((id) => used.add(id));
      if (teams.length < 16) continue;
      const size = teams.length >= 32 ? 32 : 16;
      const sel = teams.slice(0, size);
      const groups = [];
      const pots = shuffle(sel);
      for (let g = 0; g < size / 4; g++) groups.push(pots.slice(g * 4, g * 4 + 4));
      S.cont[`${cont}-${tier}`] = {
        key: `${cont}-${tier}`,
        name: names[tier],
        tier,
        groups,
        groupRounds: groups.map((g) => roundRobin(g, true)),
        groupTables: groups.map((g) => Object.fromEntries(g.map((id) => [id, emptyRow()]))),
        groupWeeks: GROUP_WEEKS,
        ko: null,
        koWeeks: KO_WEEKS[size / 2],
        koRound: 0,
        log: [],
        winner: null,
      };
    }
  }
  G.season = S;
}

function defaultQualifiers(G, cont, tier) {
  const out = [];
  const leagues = Object.values(G.leagues).filter((l) => l.continent === cont && l.tier === 1 && l.cont && l.cont.top + l.cont.second > 0);
  const extra = [];
  for (const lg of leagues) {
    const sorted = lg.clubIds.map((id) => G.clubs[id]).sort((a, b) => b.strength - a.strength);
    const from = tier === 'top' ? 0 : lg.cont.top;
    const count = tier === 'top' ? lg.cont.top : lg.cont.second;
    out.push(...sorted.slice(from, from + count).map((c) => c.id));
    extra.push(...sorted.slice(lg.cont.top + lg.cont.second, lg.cont.top + lg.cont.second + 3));
  }
  return fillQualifiers(G, out, extra, tier);
}

function fillQualifiers(G, out, extra, tier) {
  const target = out.length > 16 ? 32 : 16;
  extra.sort((a, b) => b.strength - a.strength);
  const pool = tier === 'top' ? extra : extra.slice(Math.floor(extra.length / 3));
  for (const c of pool) {
    if (out.length >= target) break;
    if (!out.includes(c.id)) out.push(c.id);
  }
  return out;
}

export function sortTable(table) {
  return Object.entries(table)
    .map(([id, r]) => ({ id, ...r }))
    .sort((a, b) => b.pts - a.pts || b.gf - b.ga - (a.gf - a.ga) || b.gf - a.gf);
}

// ---------- Simulación de partidos ----------

export function expectedGoals(sh, sa, neutral) {
  // diferencia saturada: un gigante no golea 6-0 todas las semanas
  const d = 16 * Math.tanh((sh - sa) / 16);
  const home = neutral ? 0 : 0.1;
  return [1.3 * Math.exp(0.058 * d + home), 1.12 * Math.exp(-0.058 * d - (neutral ? 0 : 0.02))];
}

export function quickResult(sh, sa, neutral) {
  const [lh, la] = expectedGoals(sh, sa, neutral);
  return [poisson(lh), poisson(la)];
}

export function applyResult(table, h, a, hg, ag) {
  const H = table[h];
  const A = table[a];
  if (!H || !A) return;
  H.p++;
  A.p++;
  H.gf += hg;
  H.ga += ag;
  A.gf += ag;
  A.ga += hg;
  if (hg > ag) {
    H.w++;
    A.l++;
    H.pts += 3;
    H.form.push('V');
    A.form.push('D');
  } else if (hg < ag) {
    A.w++;
    H.l++;
    A.pts += 3;
    H.form.push('D');
    A.form.push('V');
  } else {
    H.d++;
    A.d++;
    H.pts++;
    A.pts++;
    H.form.push('E');
    A.form.push('E');
  }
  if (H.form.length > 5) H.form.shift();
  if (A.form.length > 5) A.form.shift();
}

export function penaltyWinner(h, a, sh, sa) {
  return rand() < 0.5 + (sh - sa) * 0.01 ? h : a;
}

/**
 * Devuelve los partidos de la semana. Cada uno: { comp, compName, home, away, neutral, ko, ref }
 */
export function weekFixtures(G, week) {
  const S = G.season;
  const out = [];
  for (const lg of Object.values(G.leagues)) {
    S.roundWeek[lg.id].forEach((w, r) => {
      if (w !== week) return;
      for (const [h, a] of S.leagueRounds[lg.id][r]) {
        out.push({ comp: 'league', compKey: lg.id, compName: lg.name, home: h, away: a, round: r });
      }
    });
  }
  for (const cup of Object.values(S.cups)) {
    if (cup.winner || cup.weeks[cup.round] !== week) continue;
    const alive = cup.alive;
    const isFinal = alive.length === 2;
    for (let i = 0; i + 1 < alive.length; i += 2) {
      const [h, a] = G.clubs[alive[i]].rep < G.clubs[alive[i + 1]].rep ? [alive[i], alive[i + 1]] : [alive[i + 1], alive[i]];
      out.push({ comp: 'cup', compKey: cup.key, compName: cup.name, home: h, away: a, ko: true, neutral: isFinal, stage: koStageName(alive.length) });
    }
  }
  for (const c of Object.values(S.cont)) {
    if (c.winner) continue;
    const gi = c.groupWeeks.indexOf(week);
    if (gi >= 0 && !c.ko) {
      c.groups.forEach((g, idx) => {
        for (const [h, a] of c.groupRounds[idx][gi]) {
          out.push({ comp: 'cont', compKey: c.key, compName: c.name, home: h, away: a, group: idx, stage: `Fase de grupos (${gi + 1}/6)` });
        }
      });
    }
    if (c.ko && c.koWeeks[c.koRound] === week) {
      const alive = c.ko;
      for (let i = 0; i + 1 < alive.length; i += 2) {
        out.push({ comp: 'cont', compKey: c.key, compName: c.name, home: alive[i], away: alive[i + 1], ko: true, neutral: alive.length === 2, stage: koStageName(alive.length) });
      }
    }
  }
  return out;
}

export function koStageName(n) {
  return { 2: 'Final', 4: 'Semifinal', 8: 'Cuartos de final', 16: 'Octavos de final', 32: 'Dieciseisavos de final', 64: 'Primera ronda' }[n] || 'Eliminatoria';
}

/** Registra un resultado (de cualquier competición). winner solo para eliminatorias. */
export function recordResult(G, fx, hg, ag, winner) {
  const S = G.season;
  if (fx.comp === 'league') {
    applyResult(S.tables[fx.compKey], fx.home, fx.away, hg, ag);
  } else if (fx.comp === 'cup') {
    const cup = S.cups[fx.compKey];
    cup.log.push({ stage: fx.stage, home: fx.home, away: fx.away, hg, ag, winner });
    cup._winners = cup._winners || [];
    cup._winners.push(winner);
  } else if (fx.comp === 'cont') {
    const c = S.cont[fx.compKey];
    if (fx.ko) {
      c.log.push({ stage: fx.stage, home: fx.home, away: fx.away, hg, ag, winner });
      c._winners = c._winners || [];
      c._winners.push(winner);
    } else {
      applyResult(c.groupTables[fx.group], fx.home, fx.away, hg, ag);
    }
  }
}

/** Cierra la semana de copas: avanza rondas y arma eliminatorias. */
export function advanceCups(G, week) {
  const S = G.season;
  for (const cup of Object.values(S.cups)) {
    if (cup.weeks[cup.round] === week && cup._winners) {
      cup.alive = shuffle(cup._winners);
      cup._winners = null;
      cup.round++;
      if (cup.alive.length === 1) cup.winner = cup.alive[0];
    }
  }
  for (const c of Object.values(S.cont)) {
    if (!c.ko && week === c.groupWeeks[c.groupWeeks.length - 1]) {
      const first = [];
      const second = [];
      c.groupTables.forEach((t) => {
        const s = sortTable(t);
        first.push(s[0].id);
        second.push(s[1].id);
      });
      const sec = shuffle(second);
      c.ko = [];
      first.forEach((f, i) => c.ko.push(sec[i], f));
    } else if (c.ko && c.koWeeks[c.koRound] === week && c._winners) {
      c.ko = c._winners;
      c._winners = null;
      c.koRound++;
      if (c.ko.length === 1) c.winner = c.ko[0];
    }
  }
}

// ---------- Fin de temporada ----------

export function endOfSeasonWorld(G) {
  const S = G.season;
  const summary = { champions: {}, promoted: {}, relegated: {}, positions: {} };
  const qualifiers = {};
  for (const lg of Object.values(G.leagues)) {
    const sorted = sortTable(S.tables[lg.id]);
    summary.champions[lg.id] = sorted[0].id;
    sorted.forEach((r, i) => (summary.positions[r.id] = { league: lg.id, pos: i + 1, of: sorted.length }));
    // reputación según resultado frente a lo esperado
    const byStrength = lg.clubIds.slice().sort((a, b) => G.clubs[b].strength - G.clubs[a].strength);
    sorted.forEach((r, i) => {
      const exp = byStrength.indexOf(r.id);
      const c = G.clubs[r.id];
      c.rep = clamp(c.rep + (exp - i) * 0.35 + (i === 0 ? 2 : 0), 5, 99);
    });
    if (lg.tier === 1 && lg.cont && (lg.cont.top || lg.cont.second)) {
      const cont = lg.continent;
      qualifiers[cont] = qualifiers[cont] || { top: [], second: [], extraTop: [], extraSecond: [] };
      qualifiers[cont].top.push(...sorted.slice(0, lg.cont.top).map((r) => r.id));
      qualifiers[cont].second.push(...sorted.slice(lg.cont.top, lg.cont.top + lg.cont.second).map((r) => r.id));
      qualifiers[cont].extraTop.push(...sorted.slice(lg.cont.top + lg.cont.second, lg.cont.top + lg.cont.second + 3).map((r) => G.clubs[r.id]));
    }
  }
  // Ascensos y descensos
  for (const lg of Object.values(G.leagues)) {
    if (lg.tier !== 1 || !lg.relegate) continue;
    const lower = leagueOfCountry(G, lg.country, 2);
    if (!lower) continue;
    const top = sortTable(S.tables[lg.id]);
    const low = sortTable(S.tables[lower.id]);
    const down = top.slice(top.length - lg.relegate).map((r) => r.id);
    // los filiales (Jong ..., ... B) no pueden ascender
    const up = low.filter((r) => !/^Jong | B$/.test(G.clubs[r.id].name)).slice(0, lower.promote || lg.relegate).map((r) => r.id);
    summary.relegated[lg.id] = down;
    summary.promoted[lower.id] = up;
    lg.clubIds = lg.clubIds.filter((id) => !down.includes(id)).concat(up);
    lower.clubIds = lower.clubIds.filter((id) => !up.includes(id)).concat(down);
    down.forEach((id) => {
      G.clubs[id].league = lower.id;
      G.clubs[id].rep = clamp(G.clubs[id].rep - 4, 5, 99);
    });
    up.forEach((id) => {
      G.clubs[id].league = lg.id;
      G.clubs[id].rep = clamp(G.clubs[id].rep + 4, 5, 99);
    });
  }
  // Evolución de fuerza (la reputación tiene techo según la liga y vuelve hacia su historia)
  for (const c of Object.values(G.clubs)) {
    const lgc = G.leagues[c.league];
    const cap = 45 + (lgc.tier === 1 ? lgc.prestige : lgc.prestige * 0.9) * 0.5;
    c.rep = clamp(c.rep + ((c.rep0 ?? c.rep) - c.rep) * 0.1, 5, Math.max(cap, Math.min(c.rep0 ?? 0, cap + 6)));
    const target = repToStrength(c.rep);
    c.strength = Math.round((c.strength + (target - c.strength) * 0.35 + normal(0, 1.1)) * 10) / 10;
  }
  const finalQ = {};
  for (const [cont, q] of Object.entries(qualifiers)) {
    finalQ[cont] = {
      top: fillQualifiers(G, q.top.slice(), q.extraTop, 'top'),
      second: fillQualifiers(G, q.second.slice(), q.extraTop.filter((c) => !q.top.includes(c.id)), 'second'),
    };
  }
  summary.cupWinners = Object.fromEntries(Object.values(S.cups).map((c) => [c.key, c.winner]));
  summary.contWinners = Object.fromEntries(Object.values(S.cont).map((c) => [c.key, c.winner]));
  return { summary, qualifiers: finalQ };
}

export function clubLeague(G, clubId) {
  return G.leagues[G.clubs[clubId].league];
}

export function contOf(G, clubId) {
  return G.leagues[G.clubs[clubId].league].continent;
}

export { COUNTRIES, chance };
