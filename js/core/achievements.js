// Logros: metas de carrera que se desbloquean jugando. No dan ventajas, solo orgullo.
import { playerOvr } from './player.js';
import { legacyScore } from './awards.js';

function careerTotals(G) {
  const t = { apps: 0, goals: 0, assists: 0 };
  for (const h of G.history) {
    t.apps += h.apps;
    t.goals += h.goals;
    t.assists += h.assists;
  }
  const s = G.player.stats;
  if (s) {
    for (const k of ['league', 'cup', 'cont']) {
      t.apps += s[k].apps;
      t.goals += s[k].goals;
      t.assists += s[k].assists;
    }
  }
  return t;
}

const has = (G, type, tier) => G.trophies.some((t) => t.type === type && (!tier || t.tier === tier));
const award = (G, key) => G.awards.some((a) => a.key === key);
const flag = (G, k) => !!G.flags?.[k];

function countries(G) {
  const set = new Set(G.history.map((h) => G.clubs[h.club]?.country).filter(Boolean));
  if (G.player.contract) set.add(G.clubs[G.player.contract.club].country);
  return set;
}

function playedTopLeague(G) {
  return G.history.some((h) => (h.prestige || 0) >= 88 && h.apps >= 5) || (G.player.contract && G.leagues[G.clubs[G.player.contract.club].league].prestige >= 88 && totalsNow(G) >= 5);
}

function totalsNow(G) {
  const s = G.player.stats;
  return s ? s.league.apps + s.cup.apps + s.cont.apps : 0;
}

export const ACHIEVEMENTS = [
  { id: 'debut', n: 'Debut profesional', d: 'Juega tu primer partido oficial con el primer equipo.', ok: (G) => careerTotals(G).apps >= 1 },
  { id: 'precoz', n: 'Precoz', d: 'Debuta en el primer equipo con 16 años.', ok: (G) => flag(G, 'debut16') },
  { id: 'gol1', n: 'Primer grito', d: 'Marca tu primer gol oficial.', ok: (G) => careerTotals(G).goals >= 1 },
  { id: 'hattrick', n: 'Hat-trick', d: 'Marca tres goles en un partido.', ok: (G) => flag(G, 'hattrick') },
  { id: 'poker', n: 'Póker', d: 'Marca cuatro goles en un partido.', ok: (G) => flag(G, 'poker') },
  { id: 'figura', n: 'Figura del partido', d: 'Consigue una nota de 9 o más.', ok: (G) => flag(G, 'nine') },
  { id: 'diez', n: 'Partido perfecto', d: 'Consigue una nota de 10.', ok: (G) => flag(G, 'ten') },
  { id: 'penal', n: 'Sangre fría', d: 'Convierte un penal en un momento clave.', ok: (G) => flag(G, 'penScored') },
  { id: 'atajapenal', n: 'Muro', d: 'Ataja un penal en un momento clave.', ok: (G) => flag(G, 'penSaved') },
  { id: 'g50', n: '50 goles', d: 'Llega a 50 goles oficiales en tu carrera.', ok: (G) => careerTotals(G).goals >= 50 },
  { id: 'g100', n: 'Centenario goleador', d: 'Llega a 100 goles oficiales.', ok: (G) => careerTotals(G).goals >= 100 },
  { id: 'g300', n: 'Máquina de goles', d: 'Llega a 300 goles oficiales.', ok: (G) => careerTotals(G).goals >= 300 },
  { id: 'a100', n: 'Asistidor', d: 'Llega a 100 asistencias oficiales.', ok: (G) => careerTotals(G).assists >= 100 },
  { id: 'p100', n: '100 partidos', d: 'Juega 100 partidos oficiales.', ok: (G) => careerTotals(G).apps >= 100 },
  { id: 'p500', n: 'Incombustible', d: 'Juega 500 partidos oficiales.', ok: (G) => careerTotals(G).apps >= 500 },
  { id: 'm80', n: 'Jugador de élite', d: 'Alcanza una media de 80.', ok: (G) => playerOvr(G.player) >= 80 || G.history.some((h) => h.ovr >= 80) },
  { id: 'm90', n: 'Clase mundial', d: 'Alcanza una media de 90.', ok: (G) => playerOvr(G.player) >= 90 || G.history.some((h) => h.ovr >= 90) },
  { id: 'titulo', n: 'Primer título', d: 'Gana tu primer trofeo.', ok: (G) => G.trophies.length >= 1 },
  { id: 'liga', n: 'Campeón de liga', d: 'Gana un campeonato de liga.', ok: (G) => has(G, 'league') },
  { id: 'copa', n: 'Rey de copas', d: 'Gana una copa nacional.', ok: (G) => has(G, 'cup') },
  { id: 'conti', n: 'Gloria continental', d: 'Gana la Champions League o la Libertadores.', ok: (G) => has(G, 'cont', 'top') },
  { id: 'triplete', n: 'Triplete', d: 'Gana liga, copa y torneo continental en la misma temporada.', ok: (G) => flag(G, 'treble') },
  { id: 'seleccion', n: 'Internacional', d: 'Debuta con tu selección.', ok: (G) => G.player.caps >= 1 },
  { id: 'caps100', n: 'Cien veces la camiseta', d: 'Juega 100 partidos con tu selección.', ok: (G) => G.player.caps >= 100 },
  { id: 'natcont', n: 'Campeón continental de selecciones', d: 'Gana la Eurocopa, la Copa América u otro torneo continental.', ok: (G) => has(G, 'natcont') },
  { id: 'mundial', n: 'Campeón del mundo', d: 'Gana la Copa del Mundo.', ok: (G) => has(G, 'wc') },
  { id: 'pichichi', n: 'Pichichi', d: 'Termina como goleador de una liga.', ok: (G) => award(G, 'pichichi') },
  { id: 'goldenboy', n: 'Golden Boy', d: 'Gana el Golden Boy.', ok: (G) => award(G, 'goldenboy') },
  { id: 'botaoro', n: 'Bota de Oro', d: 'Gana la Bota de Oro.', ok: (G) => award(G, 'botaoro') },
  { id: 'ballon', n: "Ballon d'Or", d: 'Gana el Ballon d’Or.', ok: (G) => award(G, 'ballon') },
  { id: 'elite', n: 'En la élite', d: 'Juega en una de las grandes ligas de Europa.', ok: (G) => playedTopLeague(G) },
  { id: 'ascenso', n: 'Del ascenso a la élite', d: 'Juega en segunda división y después en una gran liga europea.', ok: (G) => G.history.some((h) => h.tier === 2 && h.apps >= 5) && playedTopLeague(G) },
  { id: 'trotamundos', n: 'Trotamundos', d: 'Juega en cuatro países distintos.', ok: (G) => countries(G).size >= 4 },
  { id: 'fichajazo', n: 'Fichaje galáctico', d: 'Sé traspasado por 100 M€ o más.', ok: (G) => (G.transfers || []).some((t) => t.fee >= 100e6) },
  { id: 'millonario', n: 'Millonario', d: 'Junta 25 M€ de ahorros.', ok: (G) => G.player.money >= 25e6 },
  { id: 'veterano', n: 'Eterno', d: 'Juega un partido oficial con 38 años o más.', ok: (G) => G.player.age >= 38 && totalsNow(G) >= 1 },
  { id: 'unclub', n: 'Uno de los nuestros', d: 'Juega 10 temporadas o más sin cambiar de club.', ok: (G) => new Set(G.history.map((h) => h.club)).size === 1 && G.history.length >= 10 },
  { id: 'leyenda', n: 'Leyenda', d: 'Alcanza 400 puntos de legado.', ok: (G) => legacyScore(G) >= 400 },
];

/** Revisa los logros y devuelve los recién desbloqueados. */
export function checkAchievements(G) {
  G.achievements = G.achievements || {};
  const fresh = [];
  for (const a of ACHIEVEMENTS) {
    if (G.achievements[a.id]) continue;
    let ok = false;
    try {
      ok = a.ok(G);
    } catch (e) {
      ok = false;
    }
    if (ok) {
      G.achievements[a.id] = { year: G.year, week: G.week };
      fresh.push(a);
    }
  }
  return fresh;
}
