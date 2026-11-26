// Premios de fin de temporada, selección nacional y legado.
import { rand, rint, normal, chance, pick, shuffle, clamp, weightedPick, poisson } from './rng.js';
import { playerOvr, randomName, NATION_BY_CODE } from './player.js';
import { NATIONS } from '../data/names.js';
import { expectedGoals, penaltyWinner } from './world.js';

const SHARE = { DC: 1, EXT: 0.6, MCO: 0.5, MC: 0.25, MCD: 0.12, DFC: 0.12, LAT: 0.08, POR: 0 };

function totals(stats, keys = ['league', 'cup', 'cont']) {
  const t = { apps: 0, starts: 0, min: 0, goals: 0, assists: 0, rsum: 0, rn: 0, cs: 0, yel: 0, red: 0, motm: 0 };
  for (const k of keys) for (const f in t) t[f] += stats[k]?.[f] || 0;
  return t;
}
export { totals };

function fakeWinner(G, minRep = 70) {
  const clubs = Object.values(G.clubs).filter((c) => c.rep >= minRep);
  const club = pick(clubs.length ? clubs : Object.values(G.clubs));
  const nat = weightedPick(NATIONS, (n) => n.strength * n.strength);
  const nm = randomName(nat.code);
  return `${nm.first} ${nm.last} (${club.name})`;
}

/** Calcula los premios del jugador al final de la temporada. */
export function seasonAwards(G, ctx) {
  const p = G.player;
  const t = totals(p.stats);
  const lg = ctx.league;
  const avg = t.rn ? t.rsum / t.rn : 0;
  const res = [];
  const contCups = ctx.titles.filter((x) => x.type === 'cont' && x.tier === 'top').length;
  const score =
    (t.rn >= 12 ? avg * 10 : 0) +
    t.goals * 0.6 * (lg.prestige / 100) +
    t.assists * 0.35 * (lg.prestige / 100) +
    (['POR', 'DFC', 'LAT'].includes(p.pos) ? t.cs * 0.5 * (lg.prestige / 100) : 0) +
    ctx.titles.length * 4 +
    contCups * 10 +
    lg.prestige * 0.12 +
    ctx.intlBonus;
  const leagueGoals = (p.stats.league?.goals || 0);
  const rounds = ctx.rounds;
  const lgTop = Math.round(rounds * 0.55 * Math.max(0.7, normal(1, 0.12)));
  const leagueBest = normal(86 + lg.prestige * 0.12, 4);
  const ballon = normal(125, 5);
  const out = { list: res, score, others: {} };

  if (t.rn >= 15 && score > leagueBest) res.push({ key: 'mvp', name: `Mejor jugador de ${lg.name}`, prestige: 12 });
  else out.others.mvp = fakeWinner(G, 0);
  if (leagueGoals >= lgTop && leagueGoals >= 8) res.push({ key: 'pichichi', name: `Goleador de ${lg.name} (${leagueGoals} goles)`, prestige: 10 });
  if (t.rn >= 15 && score > leagueBest - 9) res.push({ key: 'xi', name: `Equipo ideal de ${lg.name}`, prestige: 5 });
  if (p.age <= 21 && t.rn >= 10 && score > leagueBest - 14) res.push({ key: 'joven', name: `Mejor joven de ${lg.name}`, prestige: 6 });
  if (p.age <= 21 && lg.continent === 'EU' && score > normal(96, 5)) res.push({ key: 'goldenboy', name: 'Golden Boy', prestige: 15 });
  const coef = lg.prestige >= 88 ? 2 : lg.prestige >= 65 ? 1.5 : 1;
  if (lg.continent === 'EU' && leagueGoals * coef > normal(58, 4)) res.push({ key: 'botaoro', name: 'Bota de Oro', prestige: 20 });
  const bscore = score * (0.62 + 0.38 * (lg.prestige / 100));
  if (bscore > ballon) res.push({ key: 'ballon', name: "Ballon d'Or", prestige: 50 });
  else if (bscore > ballon - 14) out.nominated = Math.max(2, Math.min(30, Math.round((ballon - bscore) * 2)));
  if (!res.some((r) => r.key === 'ballon')) out.others.ballon = fakeWinner(G, 85);
  return out;
}

// ---------- Selección nacional ----------

export function callupThreshold(nation) {
  return 49 + nation.strength * 0.33;
}

export function nationCallup(G) {
  const p = G.player;
  if (p.status.injury || p.retired) return false;
  const nat = NATION_BY_CODE[p.nation];
  if (!nat) return false;
  const score = playerOvr(p) + (p.status.form - 6.5) * 2 + p.status.fame / 25 + normal(0, 1.2);
  return score >= callupThreshold(nat);
}

function natStrength(code) {
  return 45 + (NATION_BY_CODE[code]?.strength || 50) * 0.45;
}

/** Simula el partido de la selección con la actuación del jugador. */
export function intlMatch(G, oppCode, neutral = false, ko = false) {
  const p = G.player;
  const my = natStrength(p.nation);
  const op = natStrength(oppCode);
  const [lh, la] = expectedGoals(my, op, neutral);
  let gf = poisson(lh);
  let ga = poisson(la);
  const starts = playerOvr(p) >= callupThreshold(NATION_BY_CODE[p.nation]) + 3 || chance(0.5);
  const min = starts ? 90 : rint(15, 35);
  let goals = 0;
  for (let i = 0; i < gf; i++) if (chance(SHARE[p.pos] * 0.32 * (min / 90))) goals++;
  let r = 6.4 + (playerOvr(p) - op) * 0.03 + goals * 0.9 + (gf > ga ? 0.3 : gf < ga ? -0.3 : 0) + normal(0, 0.5);
  if (min < 30) r = 6.2 + (r - 6.2) * 0.6;
  r = Math.round(clamp(r, 3, 10) * 10) / 10;
  let winner = null;
  if (ko) winner = gf > ga ? 'me' : gf < ga ? 'opp' : penaltyWinner('me', 'opp', my, op);
  p.caps++;
  p.intGoals += goals;
  p.stats.intl.apps++;
  p.stats.intl.min += min;
  p.stats.intl.goals += goals;
  p.stats.intl.rsum += r;
  p.stats.intl.rn++;
  p.status.fame = clamp(p.status.fame + 0.6 + goals * 0.8, 0, 100);
  return { opp: oppCode, gf, ga, goals, rating: r, min, winner };
}

export function friendlyOpponent(G) {
  const me = NATION_BY_CODE[G.player.nation];
  const pool = NATIONS.filter((n) => n.code !== me.code && Math.abs(n.strength - me.strength) < 22);
  return pick(pool.length ? pool : NATIONS).code;
}

/** Torneo de verano (Mundial o continental). */
export function nationalTournament(G, type) {
  const p = G.player;
  const me = NATION_BY_CODE[p.nation];
  let teams;
  let name;
  if (type === 'wc') {
    name = `Copa del Mundo ${G.year + 1}`;
    const sorted = NATIONS.slice().sort((a, b) => b.strength + normal(0, 6) - (a.strength + normal(0, 6)));
    teams = sorted.slice(0, 32).map((n) => n.code);
  } else {
    const conf = me.confed;
    name = { UEFA: 'Eurocopa', CONMEBOL: 'Copa América', CONCACAF: 'Copa Oro', CAF: 'Copa Africana de Naciones', AFC: 'Copa Asiática' }[conf] + ` ${G.year + 1}`;
    let pool = NATIONS.filter((n) => n.confed === conf);
    if (conf === 'CONMEBOL') pool = pool.concat(NATIONS.filter((n) => n.confed === 'CONCACAF'));
    teams = pool.sort((a, b) => b.strength - a.strength).slice(0, 16).map((n) => n.code);
    while (teams.length % 4) teams.pop();
  }
  const inTournament = teams.includes(p.nation);
  const called = inTournament && nationCallup(G);
  const log = [];
  const str = (c) => natStrength(c);
  // fase de grupos
  const groups = [];
  const sh = shuffle(teams);
  for (let i = 0; i < sh.length; i += 4) groups.push(sh.slice(i, i + 4));
  const advance = [];
  let myStage = inTournament ? 'Fase de grupos' : null;
  for (const g of groups) {
    const pts = Object.fromEntries(g.map((c) => [c, 0]));
    for (let a = 0; a < 4; a++)
      for (let b = a + 1; b < 4; b++) {
        const A = g[a];
        const B = g[b];
        let gf;
        let ga;
        if (called && (A === p.nation || B === p.nation)) {
          const opp = A === p.nation ? B : A;
          const r = intlMatch(G, opp, true);
          gf = A === p.nation ? r.gf : r.ga;
          ga = A === p.nation ? r.ga : r.gf;
          log.push({ stage: 'Grupos', opp, my: r.gf, their: r.ga, goals: r.goals, rating: r.rating });
        } else {
          const [lh, la] = expectedGoals(str(A), str(B), true);
          gf = poisson(lh);
          ga = poisson(la);
        }
        if (gf > ga) pts[A] += 3;
        else if (ga > gf) pts[B] += 3;
        else {
          pts[A]++;
          pts[B]++;
        }
      }
    const order = g.slice().sort((x, y) => pts[y] - pts[x] + normal(0, 0.3));
    advance.push(order[0], order[1]);
  }
  let alive = [];
  for (let i = 0; i < advance.length; i += 4) alive.push(advance[i], advance[i + 3], advance[i + 2], advance[i + 1]);
  const stageNames = { 16: 'Octavos de final', 8: 'Cuartos de final', 4: 'Semifinal', 2: 'Final' };
  while (alive.length > 1) {
    const next = [];
    const stage = stageNames[alive.length] || 'Eliminatoria';
    if (alive.includes(p.nation)) myStage = stage;
    for (let i = 0; i < alive.length; i += 2) {
      const A = alive[i];
      const B = alive[i + 1];
      let w;
      if (called && (A === p.nation || B === p.nation)) {
        const opp = A === p.nation ? B : A;
        const r = intlMatch(G, opp, true, true);
        w = r.winner === 'me' ? p.nation : opp;
        log.push({ stage, opp, my: r.gf, their: r.ga, goals: r.goals, rating: r.rating, pens: r.gf === r.ga });
      } else {
        const [lh, la] = expectedGoals(str(A), str(B), true);
        const a = poisson(lh);
        const b = poisson(la);
        w = a > b ? A : b > a ? B : penaltyWinner(A, B, str(A), str(B));
      }
      next.push(w);
    }
    alive = next;
  }
  const champion = alive[0];
  if (champion === p.nation) myStage = 'Campeón';
  return { name, type, champion, inTournament, called, myStage, log };
}

// ---------- Legado ----------

export function legacyScore(G) {
  const p = G.player;
  let s = 0;
  const all = G.history.reduce(
    (acc, h) => {
      acc.apps += h.apps;
      acc.goals += h.goals;
      acc.assists += h.assists;
      return acc;
    },
    { apps: 0, goals: 0, assists: 0 }
  );
  s += all.apps / 8 + all.goals / 4 + all.assists / 6;
  for (const t of G.trophies) s += { league: 12, cup: 5, cont: t.tier === 'top' ? 30 : 12, wc: 60, natcont: 25 }[t.type] || 3;
  for (const a of G.awards) s += a.prestige || 3;
  s += p.caps / 3 + p.intGoals / 2;
  const peak = Math.max(...G.history.map((h) => h.ovr), playerOvr(p));
  s += Math.max(0, peak - 60) * 2;
  return Math.round(s);
}

export function legacyTier(score) {
  if (score >= 600) return 'Leyenda eterna';
  if (score >= 400) return 'Leyenda';
  if (score >= 250) return 'Ídolo';
  if (score >= 150) return 'Gran jugador';
  if (score >= 80) return 'Profesional respetado';
  return 'Carrera modesta';
}
