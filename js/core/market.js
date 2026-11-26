// Mercado: valor, sueldos, ofertas, préstamos y renovaciones.
import { rand, rnd, rint, chance, clamp, weightedPick, normal, shuffle } from './rng.js';
import { playerOvr, potentialRange, ROLES } from './player.js';
import { clubLeague } from './world.js';

export function marketValue(p) {
  const ovr = playerOvr(p);
  let v = Math.pow(10, (ovr - 50) / 12) * 100000;
  const age = p.age;
  let af = 1;
  if (age <= 18) af = 1.6;
  else if (age <= 21) af = 1.35;
  else if (age <= 24) af = 1.15;
  else if (age <= 27) af = 1;
  else if (age <= 29) af = 0.75;
  else if (age <= 31) af = 0.45;
  else if (age <= 33) af = 0.25;
  else af = 0.1;
  if (age <= 22) v *= 1 + Math.max(0, p.PA - ovr) / 40;
  v *= af * (1 + p.status.fame / 200);
  return roundMoney(v);
}

export function roundMoney(v) {
  if (v < 10000) return Math.round(v / 100) * 100;
  if (v < 1e6) return Math.round(v / 5000) * 5000;
  return Math.round(v / 50000) * 50000;
}

// Sueldo anual esperado por la calidad y la liga.
export function fairWage(G, ovr, clubId, role) {
  const lg = clubLeague(G, clubId);
  const club = G.clubs[clubId];
  const roleMult = { Estrella: 1.35, Importante: 1.05, 'Rotación': 0.8, Suplente: 0.6, Juvenil: 0.35 }[role] || 1;
  const w = Math.pow(10, (ovr - 50) / 14) * 30000 * (lg.wageMult || 0.5) * (0.75 + club.rep / 200) * roleMult;
  return roundMoney(Math.max(w, 6000));
}

// Rol que tendría el jugador en un club según su fuerza.
export function roleAt(G, p, clubId) {
  const s = G.clubs[clubId].strength;
  const d = playerOvr(p) - s;
  if (d >= 4) return 'Estrella';
  if (d >= 0) return 'Importante';
  if (d >= -4) return 'Rotación';
  if (d >= -9) return 'Suplente';
  if (p.age <= 20) return 'Juvenil';
  return null;
}

export function makeContract(G, clubId, wage, years, role, extra = {}) {
  return { club: clubId, wage, years, role, signedYear: G.year, ...extra };
}

let offerId = 1;
export function setOfferIdBase(n) {
  offerId = n;
}

/** Busca clubes interesados y genera ofertas (en ventana de pases). */
export function generateOffers(G, week, forced = false) {
  const p = G.player;
  if (p.retired) return [];
  const active = G.offers.filter((o) => o.status === 'open');
  if (active.length >= 3) return [];
  const ovr = playerOvr(p);
  const st = p.status;
  const agent = p.agent?.level || 0;
  const rating = seasonAvgRating(G);
  if (p.contract && p.joinedAbs != null && G.year * 52 + G.week - p.joinedAbs < 20 && !p.transferRequested && !forced) return [];
  let pOffer = 0.07 + st.fame / 350 + agent * 0.06 + (p.transferRequested ? 0.25 : 0) + (rating > 7 ? 0.12 : 0);
  if (p.age <= 21 && p.PA - ovr > 12) pOffer += 0.08;
  if (!p.contract || p.contract.years <= 0) pOffer += 0.3;
  if (forced) pOffer = 1;
  if (!chance(pOffer)) return [];

  const myClub = p.contract?.club;
  const cands = Object.values(G.clubs).filter((c) => {
    if (c.id === myClub || c.id === p.contract?.loanFrom) return false;
    if (G.offers.some((o) => o.club === c.id && o.status === 'open')) return false;
    const d = ovr - c.strength;
    const youngFit = p.age <= 21 && p.PA >= c.strength - 2 && d >= -14;
    return (d >= -8 && d <= 9) || youngFit;
  });
  if (!cands.length) return [];
  const club = weightedPick(cands, (c) => {
    let w = 1 + c.rep / 25;
    const lg = G.leagues[c.league];
    if (c.country === G.clubs[myClub]?.country) w *= 1.4;
    if (lg.tier === 2) w *= 0.7;
    // los grandes miran más a los jóvenes con potencial
    if (p.age <= 21 && c.rep > 75) w *= 1 + (p.PA - 75) / 15;
    return w;
  });
  let role = roleAt(G, p, club.id) || 'Suplente';
  const wage = Math.round(fairWage(G, ovr, club.id, role) * rnd(0.9, 1.2) * (1 + agent * 0.05));
  const value = marketValue(p);
  const underContract = p.contract && p.contract.years > 0 && !p.contract.loanFrom;
  const fee = underContract ? roundMoney(value * rnd(0.9, 1.35) * (1 + Math.min(p.contract.years, 4) * 0.05)) : 0;
  const years = p.age <= 23 ? rint(3, 5) : p.age <= 29 ? rint(2, 4) : rint(1, 2);
  const offer = {
    id: offerId++,
    kind: 'transfer',
    club: club.id,
    role,
    wage,
    years,
    fee,
    clause: chance(0.4) ? roundMoney(value * rnd(2, 4)) : 0,
    week,
    year: G.year,
    status: 'open',
    negotiated: false,
    interest: rnd(0.45, 0.9),
  };
  G.offers.push(offer);
  return [offer];
}

export function seasonAvgRating(G) {
  const s = G.player.stats;
  let rs = 0;
  let rn = 0;
  for (const k of ['league', 'cup', 'cont']) {
    rs += s[k].rsum;
    rn += s[k].rn;
  }
  return rn ? rs / rn : 6.5;
}

/** Negociación: pedir más sueldo o mejor rol. Devuelve texto de resultado. */
export function negotiate(G, offer, ask) {
  if (offer.negotiated) return 'Ya negociaste esta oferta.';
  offer.negotiated = true;
  const roles = Object.keys(ROLES);
  let difficulty = 0;
  if (ask === 'wage') difficulty = 0.25;
  if (ask === 'role') difficulty = 0.35;
  if (ask === 'years') difficulty = 0.1;
  const agent = G.player.agent?.level || 0;
  const pAccept = clamp(offer.interest - difficulty + agent * 0.07, 0.05, 0.95);
  if (rand() < pAccept) {
    if (ask === 'wage') offer.wage = roundMoney(offer.wage * 1.2);
    if (ask === 'role') {
      const i = roles.indexOf(offer.role);
      if (i > 0) offer.role = roles[i - 1];
    }
    if (ask === 'years') offer.years = Math.max(1, offer.years + (offer.years >= 4 ? -2 : 2));
    return 'El club acepta tu pedido.';
  }
  if (chance(0.45)) {
    offer.status = 'withdrawn';
    return 'El club se ofende y retira la oferta.';
  }
  return 'El club no cede, pero la oferta original sigue en pie.';
}

/** Probabilidad de que el club actual acepte vender. */
export function clubAgreesToSell(G, offer) {
  const p = G.player;
  const c = p.contract;
  if (!c || c.years <= 0 || c.loanFrom) return true;
  if (offer.clause && offer.fee >= offer.clause) return true;
  let pr = { Estrella: 0.35, Importante: 0.6, 'Rotación': 0.85, Suplente: 0.95, Juvenil: 0.9 }[c.role] ?? 0.8;
  if (p.transferRequested) pr += 0.3;
  if (offer.fee >= marketValue(p) * 1.25) pr += 0.2;
  return chance(clamp(pr, 0.05, 0.98));
}

/** Oferta de préstamo propuesta por el club (jóvenes con pocos minutos). */
export function loanOffer(G, week) {
  const p = G.player;
  const ovr = playerOvr(p);
  const cands = Object.values(G.clubs).filter((c) => c.id !== p.contract.club && c.strength <= ovr + 1 && c.strength >= ovr - 5);
  if (!cands.length) return null;
  const club = weightedPick(cands, (c) => (c.country === G.clubs[p.contract.club].country ? 2 : 1) * (1 + c.rep / 40));
  const offer = {
    id: offerId++,
    kind: 'loan',
    club: club.id,
    role: roleAt(G, p, club.id) || 'Importante',
    wage: p.contract.wage,
    years: 1,
    fee: 0,
    week,
    year: G.year,
    status: 'open',
    negotiated: true,
    interest: 0.8,
  };
  G.offers.push(offer);
  return offer;
}

/** Oferta de renovación del club actual. */
export function renewalOffer(G, week, improve = false) {
  const p = G.player;
  const c = p.contract;
  const ovr = playerOvr(p);
  const role = roleAt(G, p, c.club) || 'Suplente';
  if (!improve && (role === null || (role === 'Suplente' && p.age > 23) || (role === 'Juvenil' && p.PA < G.clubs[c.club].strength))) return null;
  const wage = roundMoney(Math.max(c.wage * (improve ? 1.25 : 1.05), fairWage(G, ovr, c.club, role) * rnd(0.95, 1.15)));
  const offer = {
    id: offerId++,
    kind: improve ? 'improve' : 'renewal',
    club: c.club,
    role,
    wage,
    years: p.age <= 28 ? rint(3, 5) : rint(1, 2),
    fee: 0,
    week,
    year: G.year,
    status: 'open',
    negotiated: false,
    interest: rnd(0.55, 0.9),
  };
  G.offers.push(offer);
  return offer;
}

export { potentialRange };
