// Desarrollo semanal de atributos: techos por edad, minutos, entrenamiento y declive.
import { ATTRS, maturity, MATCH_SHARE, POS_WEIGHTS, FAMILIES } from './attributes.js';
import { rnd, clamp, chance } from './rng.js';

export const INTENSITY = {
  baja: { n: 'Baja', dev: 0.8, inj: 0.75, cond: 6 },
  normal: { n: 'Normal', dev: 1, inj: 1, cond: 0 },
  alta: { n: 'Alta', dev: 1.25, inj: 1.45, cond: -8 },
};

export const FOCUS = {
  fis: 'Físico',
  tec: 'Técnico',
  men: 'Mental',
  por: 'Portero',
  pos: 'Según mi posición',
  attrs: 'Dos atributos concretos',
};

export const DIFFICULTY = {
  promesa: { n: 'Promesa', dev: 1.2, inj: 0.7, trust: 1.3 },
  profesional: { n: 'Profesional', dev: 1, inj: 1, trust: 1 },
  leyenda: { n: 'Leyenda', dev: 0.85, inj: 1.2, trust: 0.8 },
};

function focusMult(plan, attr, pos) {
  const f = plan.focus;
  if (f === 'attrs') return plan.attrs.includes(attr.k) ? 2.2 : 0.8;
  if (f === 'pos') return POS_WEIGHTS[pos][attr.k] ? 1.35 : 0.75;
  return attr.f === f ? 1.6 : 0.8;
}

/**
 * Aplica una semana de desarrollo.
 * ctx: { clubFacilities (0.85-1.15), ratingAvg (forma), difficulty, extraTraining, video }
 */
export function developWeek(p, ctx) {
  const ageF = p.age + (ctx.week || 0) / 52;
  const injured = !!p.status.injury;
  const intensity = INTENSITY[p.plan.intensity] || INTENSITY.normal;
  const diff = DIFFICULTY[ctx.difficulty] || DIFFICULTY.profesional;
  const pro = p.pers.pro; // 1-20
  const proMult = 0.8 + (pro - 1) * (0.4 / 19);
  const ratingMult = clamp(0.85 + (p.status.form - 6.0) * 0.17, 0.8, 1.2);
  const staffMult = (p.staff.pt ? 1.12 : 1) * (p.staff.nutri ? 1.04 : 1);
  const exposure = p.status.exposure;

  for (const a of ATTRS) {
    if (a.f === 'por' && p.pos !== 'POR') continue;
    const mat = maturity(ageF, a.f);
    const ageCeil = p.pot[a.k] * mat;
    const fullCeil = ageCeil * (1 - MATCH_SHARE[a.f] * (1 - exposure));
    const cur = p.attrs[a.k];

    if (cur > ageCeil + 0.05) {
      // Declive por edad: más lento con profesionalismo, nutricionista y fisio.
      const protect = (1.35 - (pro / 20) * 0.6) * (p.staff.nutri ? 0.85 : 1) * (p.staff.fisio ? 0.92 : 1);
      p.attrs[a.k] = Math.max(ageCeil, cur - (cur - ageCeil) * 0.05 * protect);
      continue;
    }
    if (injured) continue;
    if (cur >= fullCeil) continue;

    let speed = 0.03;
    speed *= focusMult(p.plan, a, p.pos);
    speed *= intensity.dev * proMult * ratingMult * staffMult * diff.dev;
    speed *= ctx.clubFacilities || 1;
    if (ctx.extraTraining) speed *= 1.25;
    if (ctx.video && a.f === 'men') speed *= 1.4;
    if (ctx.preseason && a.f === 'fis') speed *= 1.4;
    speed *= rnd(0.6, 1.4);
    p.attrs[a.k] = Math.min(fullCeil, cur + (fullCeil - cur) * speed);
  }
}

// Actualiza la exposición a partidos (media móvil lenta: un mes sin jugar casi no la mueve).
export function updateExposure(p, weekMinutes, levelFactor) {
  const target = clamp((weekMinutes * levelFactor) / 80, 0, 1);
  p.status.exposure = clamp(p.status.exposure * 0.955 + target * 0.045, 0, 1);
}

export function attrChanges(p) {
  const out = {};
  for (const a of ATTRS) out[a.k] = p.attrs[a.k] - (p.attrsMonthStart[a.k] ?? p.attrs[a.k]);
  return out;
}

export { FAMILIES };
