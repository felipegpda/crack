// Atributos, posiciones y curvas de madurez.

export const FAMILIES = {
  fis: 'Físico',
  tec: 'Técnico',
  men: 'Mental',
  por: 'Portero',
};

export const ATTRS = [
  { k: 'vel', n: 'Velocidad', f: 'fis' },
  { k: 'ace', n: 'Aceleración', f: 'fis' },
  { k: 'res', n: 'Resistencia', f: 'fis' },
  { k: 'fue', n: 'Fuerza', f: 'fis' },
  { k: 'sal', n: 'Salto', f: 'fis' },
  { k: 'agi', n: 'Agilidad', f: 'fis' },
  { k: 'pas', n: 'Pase', f: 'tec' },
  { k: 'con', n: 'Control', f: 'tec' },
  { k: 'reg', n: 'Regate', f: 'tec' },
  { k: 'rem', n: 'Remate', f: 'tec' },
  { k: 'cen', n: 'Centros', f: 'tec' },
  { k: 'cab', n: 'Cabezazo', f: 'tec' },
  { k: 'ent', n: 'Entradas', f: 'tec' },
  { k: 'mar', n: 'Marcaje', f: 'tec' },
  { k: 'vis', n: 'Visión', f: 'men' },
  { k: 'dec', n: 'Decisiones', f: 'men' },
  { k: 'psc', n: 'Posicionamiento', f: 'men' },
  { k: 'cmp', n: 'Compostura', f: 'men' },
  { k: 'equ', n: 'Trabajo en equipo', f: 'men' },
  { k: 'lid', n: 'Liderazgo', f: 'men' },
  { k: 'ref', n: 'Reflejos', f: 'por' },
  { k: 'mam', n: 'Mano a mano', f: 'por' },
  { k: 'aer', n: 'Juego aéreo', f: 'por' },
  { k: 'saq', n: 'Saque', f: 'por' },
  { k: 'col', n: 'Colocación', f: 'por' },
];

export const ATTR_BY_KEY = Object.fromEntries(ATTRS.map((a) => [a.k, a]));

export const POSITIONS = {
  POR: { n: 'Portero', line: 'POR', slots: 1 },
  DFC: { n: 'Defensa central', line: 'DEF', slots: 2 },
  LAT: { n: 'Lateral', line: 'DEF', slots: 2 },
  MCD: { n: 'Mediocentro defensivo', line: 'MED', slots: 1 },
  MC: { n: 'Mediocentro', line: 'MED', slots: 1 },
  MCO: { n: 'Mediapunta', line: 'MED', slots: 1 },
  EXT: { n: 'Extremo', line: 'DEL', slots: 2 },
  DC: { n: 'Delantero centro', line: 'DEL', slots: 1 },
};
export const POS_KEYS = Object.keys(POSITIONS);

// Pesos de cada atributo para la media según la posición.
const W = {
  POR: { ref: 5, mam: 4, aer: 3, saq: 2, col: 4, agi: 2, sal: 1, cmp: 2, dec: 1, psc: 1, pas: 1 },
  DFC: { mar: 5, ent: 5, cab: 4, psc: 4, fue: 3, sal: 3, vel: 2, cmp: 2, dec: 2, pas: 1, con: 1, equ: 1, lid: 1, ace: 1 },
  LAT: { vel: 4, ace: 3, res: 3, ent: 4, mar: 3, cen: 3, psc: 3, pas: 2, con: 2, reg: 1, equ: 2, dec: 1, agi: 1 },
  MCD: { ent: 4, mar: 3, psc: 4, pas: 4, dec: 3, equ: 3, res: 3, fue: 2, con: 2, vis: 2, cmp: 2, lid: 1 },
  MC: { pas: 5, vis: 4, con: 4, dec: 4, equ: 3, res: 3, cmp: 2, reg: 2, ent: 2, psc: 2, rem: 1, ace: 1 },
  MCO: { pas: 4, vis: 5, con: 4, reg: 4, rem: 3, dec: 3, cmp: 3, agi: 2, ace: 2, psc: 1 },
  EXT: { vel: 5, ace: 4, reg: 5, cen: 3, con: 3, rem: 3, agi: 3, pas: 2, dec: 2, vis: 1, cmp: 1, res: 1 },
  DC: { rem: 6, cmp: 4, psc: 4, con: 3, cab: 3, ace: 3, vel: 2, fue: 2, reg: 2, dec: 2, sal: 1, agi: 1 },
};
export const POS_WEIGHTS = W;

export function overall(attrs, pos) {
  const w = W[pos];
  let s = 0;
  let t = 0;
  for (const k in w) {
    s += (attrs[k] ?? 1) * w[k];
    t += w[k];
  }
  return Math.round((s / t) * 5);
}

// Madurez (fracción del potencial alcanzable) según la edad, por familia.
// Curvas inspiradas en el modelo de Open Football: lo físico llega y se va antes,
// lo mental madura tarde y dura más, los porteros alcanzan su techo más tarde.
const CURVES = {
  fis: [[14, 0.6], [16, 0.72], [18, 0.85], [20, 0.94], [22, 0.99], [26, 1], [28, 0.98], [30, 0.93], [32, 0.86], [34, 0.78], [36, 0.7], [40, 0.58]],
  tec: [[14, 0.55], [16, 0.66], [18, 0.79], [20, 0.88], [23, 0.96], [26, 1], [30, 0.99], [32, 0.95], [34, 0.89], [36, 0.83], [40, 0.74]],
  men: [[14, 0.48], [16, 0.57], [18, 0.68], [20, 0.78], [23, 0.88], [26, 0.95], [29, 1], [33, 1], [35, 0.96], [38, 0.9], [40, 0.86]],
  por: [[14, 0.48], [16, 0.57], [18, 0.67], [20, 0.76], [23, 0.86], [26, 0.94], [29, 0.99], [32, 1], [34, 0.97], [36, 0.92], [40, 0.82]],
};

// Parte del techo que solo se abre jugando partidos.
export const MATCH_SHARE = { fis: 0.03, tec: 0.08, men: 0.12, por: 0.14 };

export function maturity(age, fam) {
  const c = CURVES[fam];
  if (age <= c[0][0]) return c[0][1];
  for (let i = 1; i < c.length; i++) {
    if (age <= c[i][0]) {
      const [a0, v0] = c[i - 1];
      const [a1, v1] = c[i];
      return v0 + ((age - a0) / (a1 - a0)) * (v1 - v0);
    }
  }
  return c[c.length - 1][1];
}

// Atributos relevantes (con peso) para una posición; los demás crecen menos.
export function relevance(pos, k) {
  const w = W[pos][k] || 0;
  return w;
}
