// Eventos con decisiones: vida en el club, prensa, representante y patrocinios.
import { rand, rint, chance, pick, clamp } from './rng.js';
import { playerOvr } from './player.js';

let evId = 1;
export function setEventIdBase(n) {
  evId = n;
}

const BRANDS = ['Vortex Sports', 'Kaiju Energy', 'Nimbus Boots', 'Atlas Watches', 'Pulse Headphones', 'Andes Telecom', 'Brava Motors', 'Solaris Bank', 'Delta Gaming', 'Faro Seguros', 'Kanu Drinks', 'Orbit Wear'];

export function sponsorAmount(fame) {
  return Math.round(Math.pow(10, fame / 22) * 1000 / 1000) * 1000;
}

export function pushEvent(G, ev) {
  ev.id = evId++;
  ev.week = G.week;
  ev.year = G.year;
  G.pending.push(ev);
  return ev;
}

export function msg(G, title, body, kind = 'info') {
  G.inbox.unshift({ id: evId++, title, body, kind, week: G.week, year: G.year, read: false });
  if (G.inbox.length > 120) G.inbox.length = 120;
}

// Cada opción tiene "fx": efectos simples aplicados por applyEffects.
export function applyEffects(G, fx = {}) {
  const st = G.player.status;
  const p = G.player;
  if (fx.morale) st.morale = clamp(st.morale + fx.morale, 0, 100);
  if (fx.trust) st.trust = clamp(st.trust + fx.trust, 0, 100);
  if (fx.fame) st.fame = clamp(st.fame + fx.fame, 0, 100);
  if (fx.fans) st.fans = clamp(st.fans + fx.fans, 0, 100);
  if (fx.condition) st.condition = clamp(st.condition + fx.condition, 0, 100);
  if (fx.money) p.money += fx.money;
  if (fx.pers) for (const k in fx.pers) p.pers[k] = clamp(p.pers[k] + fx.pers[k], 1, 20);
  if (fx.attr) for (const k in fx.attr) p.attrs[k] = clamp(p.attrs[k] + fx.attr[k], 1, Math.max(p.attrs[k], p.pot[k]));
}

// Opciones con resultado aleatorio: { p, ok:{fx,text}, fail:{fx,text} }
function opt(label, fx, text, risk, extra) {
  return { label, fx, text, risk, extra };
}

const RANDOM_EVENTS = [
  {
    id: 'fiesta',
    when: (G) => G.player.age >= 18,
    make: () => ({
      title: 'Fiesta del plantel',
      text: 'Tus compañeros organizan una fiesta en la noche previa a un día libre. ¿Vas?',
      options: [
        opt('Ir y pasarlo bien', { morale: 6, condition: -8 }, 'Te diviertes y te acercas al grupo.', { p: 0.25, fx: { trust: -6, fans: -3 }, text: 'Circulan fotos tuyas a las 4 AM. Al DT no le gustó nada.' }),
        opt('Pasar un rato y volver temprano', { morale: 3 }, 'Cumples con el grupo sin excesos.'),
        opt('Quedarte descansando', { condition: 4, morale: -2 }, 'Algunos compañeros lo toman como desaire.'),
      ],
    }),
  },
  {
    id: 'consejo',
    when: (G) => G.player.age >= 25,
    make: () => ({
      title: 'Un juvenil te pide consejo',
      text: 'Un chico de la cantera te pide ayuda: está nervioso por su debut.',
      options: [
        opt('Dedicarle tiempo después del entrenamiento', { morale: 3, trust: 3, condition: -3, attr: { lid: 0.3 } }, 'El chico debuta bien y lo cuenta en una entrevista. Tu liderazgo crece.'),
        opt('Darle un par de consejos rápidos', { morale: 1 }, 'Te lo agradece.'),
      ],
    }),
  },
  {
    id: 'redes',
    when: () => true,
    make: () => ({
      title: 'Polémica en redes',
      text: 'Un hincha rival te insulta en redes sociales tras el último partido.',
      options: [
        opt('Ignorarlo', { morale: -1 }, 'No le das importancia.'),
        opt('Responder con humor', { fame: 2 }, 'Tu respuesta se hace viral para bien.', { p: 0.3, fx: { fame: 1, fans: -2 }, text: 'Algunos lo tomaron mal, pero no pasó a mayores.' }),
        opt('Responder con todo', { fame: 3, fans: 2 }, 'Tus hinchas te apoyan.', { p: 0.5, fx: { trust: -5, fame: 2, pers: { tem: 1 } }, text: 'La prensa arma un escándalo y el club te pide calma.' }),
      ],
    }),
  },
  {
    id: 'posicion',
    when: (G) => G.player.pos !== 'POR',
    make: (G) => {
      const alt = { DC: 'EXT', EXT: 'MCO', MCO: 'MC', MC: 'MCD', MCD: 'DFC', DFC: 'LAT', LAT: 'EXT' }[G.player.pos];
      return {
        title: 'El DT te prueba en otra posición',
        text: `El entrenador cree que podrías rendir como ${alt} en algunos partidos.`,
        data: { alt },
        options: [
          opt('Aceptar con gusto', { trust: 7, morale: -1 }, 'El DT valora tu disposición.', null, { setPos2: alt }),
          opt('Decirle que prefieres tu puesto', { trust: -3 }, 'El DT lo acepta, aunque no muy convencido.'),
        ],
      };
    },
  },
  {
    id: 'entrevista',
    when: () => true,
    make: () => ({
      title: 'Entrevista después del partido',
      text: 'Un periodista te pregunta por tus objetivos esta temporada.',
      options: [
        opt('Humilde: "Partido a partido"', { trust: 2, fans: 1 }, 'Respuesta correcta, sin titulares.'),
        opt('Confiado: "Vamos por el título"', { fame: 2, morale: 2 }, 'Los hinchas se entusiasman.', { p: 0.25, fx: { fame: 1, trust: -2 }, text: 'El DT preferiría menos presión pública.' }),
        opt('Polémico: criticar al árbitro', { fame: 3, fans: 3 }, 'Tus hinchas aplauden.', { p: 0.55, fx: { trust: -4, morale: -3 }, text: 'Te abren un expediente y el club te multa.' }),
      ],
    }),
  },
  {
    id: 'familia',
    when: () => true,
    make: () => ({
      title: 'Cumpleaños familiar',
      text: 'Tu familia celebra un cumpleaños importante el mismo día de un entrenamiento opcional.',
      options: [
        opt('Ir con la familia', { morale: 6 }, 'Un día que recordarás.'),
        opt('Ir al entrenamiento', { trust: 3, morale: -3, attr: {} }, 'El cuerpo técnico nota tu compromiso.'),
      ],
    }),
  },
  {
    id: 'caridad',
    when: (G) => G.player.status.fame >= 15,
    make: (G) => ({
      title: 'Partido benéfico',
      text: 'Te invitan a un partido benéfico para una fundación de tu barrio.',
      options: [
        opt('Participar', { fame: 3, fans: 3, condition: -5, morale: 3 }, 'La gente de tu barrio te recibe como héroe.'),
        opt(`Donar en vez de jugar (${fmtMoneyShort(Math.max(2000, Math.round(G.player.contract?.wage / 50 || 2000)))})`, { fame: 1, money: -Math.max(2000, Math.round(G.player.contract?.wage / 50 || 2000)), morale: 2 }, 'La fundación te lo agradece públicamente.'),
        opt('No ir', { morale: -1 }, 'Pasó desapercibido.'),
      ],
    }),
  },
  {
    id: 'extra',
    when: () => true,
    make: () => ({
      title: 'Sesión extra con el preparador',
      text: 'El preparador físico ofrece sesiones extra de velocidad durante un mes.',
      options: [
        opt('Aceptar', { condition: -10, attr: { ace: 0.25, vel: 0.15 }, trust: 2 }, 'Terminas agotado, pero más rápido.', { p: 0.12, fx: { condition: -15 }, text: 'Terminas con una sobrecarga muscular.' }),
        opt('Rechazar', {}, 'Prefieres dosificar tu cuerpo.'),
      ],
    }),
  },
];

function fmtMoneyShort(v) {
  return v >= 1e6 ? `${(v / 1e6).toFixed(1)} M€` : `${Math.round(v / 1000)} mil €`;
}

export function maybeRandomEvent(G) {
  if (G.pending.length || !G.player.contract) return;
  if (!chance(0.09)) return;
  const pool = RANDOM_EVENTS.filter((e) => e.when(G) && e.id !== G.lastEventId);
  if (!pool.length) return;
  const e = pick(pool);
  G.lastEventId = e.id;
  const ev = e.make(G);
  ev.kind = 'random';
  pushEvent(G, ev);
}

/** Resuelve un evento pendiente; devuelve el texto de resultado. */
export function resolveEvent(G, evIdToResolve, idx) {
  const i = G.pending.findIndex((e) => e.id === evIdToResolve);
  if (i < 0) return '';
  const ev = G.pending[i];
  const o = ev.options[idx];
  G.pending.splice(i, 1);
  let text = o.text || '';
  if (o.risk && rand() < o.risk.p) {
    applyEffects(G, o.risk.fx);
    text = o.risk.text;
  } else {
    applyEffects(G, o.fx);
  }
  if (o.action) text = (o.action(G) || '') + (text ? ' ' + text : '');
  if (o.extra?.setPos2) G.player.pos2 = o.extra.setPos2;
  if (o.hook) text = runHook(G, o.hook, o.data) || text;
  msg(G, ev.title, `${o.label}. ${text}`, 'event');
  return text;
}

// Algunas opciones requieren lógica fuera de los efectos simples.
const HOOKS = {};
export function registerHook(name, fn) {
  HOOKS[name] = fn;
}
function runHook(G, name, data) {
  return HOOKS[name] ? HOOKS[name](G, data) : '';
}

// ----- Representante -----
export function agentEvent(G) {
  const fame = G.player.status.fame;
  const options = [
    { label: 'Novato con ganas (comisión 5%)', fx: {}, hook: 'agent', data: { level: 1, fee: 0.05, name: pick(['Martín Oyarce', 'Daniel Ruiz', 'Tomás Herrera']) }, text: 'Firmas con un representante joven.' },
  ];
  if (fame >= 8 || playerOvr(G.player) >= 62) options.push({ label: 'Agencia reconocida (comisión 8%)', fx: {}, hook: 'agent', data: { level: 2, fee: 0.08, name: pick(['Grupo Sports Link', 'Prime Talent', 'Talentia']) }, text: 'Una agencia seria lleva tu carrera.' });
  if (fame >= 30 || playerOvr(G.player) >= 75) options.push({ label: 'Superagente (comisión 12%)', fx: {}, hook: 'agent', data: { level: 3, fee: 0.12, name: pick(['Jorge Mendívil', 'Mino Rafaeli', 'Pini Zahar']) }, text: 'El representante más poderoso del mercado te quiere.' });
  options.push({ label: 'Seguir sin representante', fx: {}, text: 'Prefieres manejarte solo por ahora.' });
  pushEvent(G, {
    kind: 'agent',
    title: 'Representantes interesados',
    text: 'Varios representantes quieren llevar tu carrera. Uno mejor consigue más ofertas y mejores sueldos, pero cobra más comisión.',
    options,
  });
}

registerHook('agent', (G, d) => {
  G.player.agent = { ...d };
  return `Tu nuevo representante es ${d.name}.`;
});

// ----- Patrocinios -----
export function sponsorEvent(G) {
  const fame = G.player.status.fame;
  const brand = pick(BRANDS.filter((b) => !G.player.sponsors.some((s) => s.brand === b)));
  if (!brand) return;
  const amount = sponsorAmount(fame);
  pushEvent(G, {
    kind: 'sponsor',
    title: `Oferta de patrocinio: ${brand}`,
    text: `${brand} te ofrece ${fmtMoneyShort(amount)} al año. A cambio debes asistir a un evento de la marca al menos una vez cada 6 semanas (actividad "Evento de patrocinador").`,
    options: [
      { label: 'Aceptar', fx: { fame: 1 }, hook: 'sponsor', data: { brand, amount }, text: '' },
      { label: 'Rechazar', fx: {}, text: 'Prefieres no comprometerte.' },
    ],
  });
}

registerHook('sponsor', (G, d) => {
  G.player.sponsors.push({ brand: d.brand, amount: d.amount, since: G.year, warned: false });
  G.player.lastSponsorEvent = G.year * 52 + G.week;
  return `Firmas con ${d.brand}.`;
});

export { fmtMoneyShort };
