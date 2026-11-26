// Partido en vivo: marcador, vista 2D, relato, momentos clave y estadísticas.
import { esc, crest, ratingColor } from './common.js';
import { processBaseEvent, resolveMoment, autoChoice, finishPlayerMatch } from '../core/match.js';
import { rint, normal, clamp } from '../core/rng.js';
import { Pitch2D } from './pitch2d.js';

const ROLE_TXT = {
  start: 'Eres titular',
  sub: 'Empiezas en el banco',
  bench: 'Estás en el banco',
  out: 'No estás convocado',
  youth: 'Juegas con las reservas',
  injured: 'Estás lesionado',
  suspended: 'Estás suspendido',
};

function matchStats(m) {
  const gf = m.score[0];
  const ga = m.score[1];
  const poss = Math.round(clamp(50 + (m.myStr - m.oppStr) * 1.1 + normal(0, 4), 28, 72));
  const shotsF = gf + rint(3, 7) + Math.max(0, Math.round((m.myStr - m.oppStr) / 4));
  const shotsA = ga + rint(3, 7) + Math.max(0, Math.round((m.oppStr - m.myStr) / 4));
  return {
    poss: [poss, 100 - poss],
    shots: [shotsF, shotsA],
    onT: [gf + rint(1, Math.max(1, Math.round(shotsF / 3))), ga + rint(1, Math.max(1, Math.round(shotsA / 3)))],
    corners: [rint(1, 8), rint(1, 8)],
    fouls: [rint(7, 16), rint(7, 16)],
  };
}

function statRow(label, a, b, pct = false) {
  const t = a + b || 1;
  return `<div style="margin-top:8px"><div class="row between small"><b>${a}${pct ? '%' : ''}</b><span class="muted">${label}</span><b>${b}${pct ? '%' : ''}</b></div>
  <div class="row" style="gap:3px;margin-top:3px"><div class="meter grow" style="transform:scaleX(-1)"><i style="width:${(a / t) * 100}%;background:var(--accent)"></i></div><div class="meter grow"><i style="width:${(b / t) * 100}%;background:var(--accent2)"></i></div></div></div>`;
}

/**
 * Muestra un partido y llama a onDone cuando el jugador cierra la pantalla.
 */
export function playMatchView(G, entry, onDone) {
  const m = entry.m;
  const fx = entry.fx;
  const home = G.clubs[fx.home];
  const away = G.clubs[fx.away];
  const plays = entry.sel.role === 'start' || entry.sel.role === 'sub';
  const use2d = G.options.view2d !== false;
  const root = document.createElement('div');
  root.className = 'overlay';
  root.innerHTML = `<div class="sheet full"><div id="mvHead"></div><div id="mvPitch"></div><div id="mvCtl"></div><div id="mvFeed"></div></div>`;
  document.body.appendChild(root);
  const $ = (id) => root.querySelector(id);
  let minute = 0;
  let i = 0;
  let timer = null;
  let fast = false;
  const feed = [];
  const onPitch = (min) => plays && min >= entry.sel.on && min <= entry.sel.off && !m.me.red;

  let pitch = null;
  if (use2d) {
    pitch = new Pitch2D($('#mvPitch'), {
      home,
      away,
      meHome: m.home,
      myPos: G.player.pos,
      onPitch: (min) => onPitch(Math.max(1, min)),
      strengthDiff: m.home ? m.myStr - m.oppStr : m.oppStr - m.myStr,
    });
  }

  const scoreHome = () => (m.home ? m.score[0] : m.score[1]);
  const scoreAway = () => (m.home ? m.score[1] : m.score[0]);

  function head() {
    $('#mvHead').innerHTML = `<div class="row between small muted" style="margin-bottom:8px"><span>${esc(fx.compName)}${fx.stage ? ' · ' + esc(fx.stage) : ''}</span><span>${esc(ROLE_TXT[entry.sel.role])}</span></div>
    <div class="scoreboard">
      <div class="col" style="align-items:center;gap:6px">${crest(home, 'lg')}<b class="small">${esc(home.name)}</b></div>
      <div><div class="score">${scoreHome()} - ${scoreAway()}</div><div class="min">${m.done ? 'Final' : minute ? minute + "'" : 'Previa'}</div></div>
      <div class="col" style="align-items:center;gap:6px">${crest(away, 'lg')}<b class="small">${esc(away.name)}</b></div>
    </div>`;
    pitch?.setMinute(minute);
  }

  function renderFeed() {
    $('#mvFeed').innerHTML = `<div class="feed">${feed
      .slice()
      .reverse()
      .map((e) => `<div class="ev ${e.mine ? 'mine' : ''} ${e.against ? 'against' : ''}"><span class="m">${e.min}'</span><span>${esc(e.text)}</span></div>`)
      .join('')}</div>`;
  }

  function ctl(html) {
    $('#mvCtl').innerHTML = html;
  }

  function render(ctlHtml = '') {
    head();
    ctl(ctlHtml);
    renderFeed();
  }

  function intro() {
    let note = '';
    if (entry.sel.role === 'sub') note = `<div class="small muted center" style="margin-top:10px">El DT te hará entrar en el segundo tiempo.</div>`;
    const my = Math.round(m.myStr);
    const op = Math.round(m.oppStr);
    const diff = my - op;
    const fav = diff >= 4 ? 'Tu equipo es favorito.' : diff <= -4 ? 'El rival es favorito.' : 'Partido parejo.';
    note += `<div class="card flat" style="margin-top:12px"><div class="row between small"><span>Nivel de tu equipo</span><b>${my}</b></div><div class="row between small" style="margin-top:4px"><span>Nivel del rival</span><b>${op}</b></div><div class="small muted" style="margin-top:6px">${fav} ${G.options.moments ? 'Atento a los momentos clave: tú decides la jugada.' : ''}</div></div>`;
    render(`${note}<div class="btn-row" style="margin-top:12px"><button class="btn primary big" id="go">▶ Comenzar</button></div>
      <button class="btn ghost" id="skip" style="width:100%;margin-top:8px">Simular el partido completo</button>`);
    $('#go').onclick = () => run();
    $('#skip').onclick = () => {
      fast = true;
      run();
    };
  }

  function animate(ev) {
    if (!pitch || fast) return 0;
    const forUs = (ev.type === 'gf') || (ev.type === 'moment' && /GOOOL|Gol de/.test(ev.text || ''));
    const againstUs = ev.type === 'ga' || (ev.type === 'moment' && /Gol rival/.test(ev.text || ''));
    const usHome = m.home;
    if (forUs) {
      pitch.goal(usHome);
      return 1900;
    }
    if (againstUs) {
      pitch.goal(!usHome);
      return 1900;
    }
    if (ev.type === 'moment') {
      pitch.release();
      return 0;
    }
    if (ev.type === 'info' && /Remate|Atajada|prueba|Palo|responde/.test(ev.text || '')) {
      const ours = /Remate de|Atajada del arquero rival|Córner para/.test(ev.text);
      pitch.shot(ours === usHome ? 'home' : 'away', !/afuera|desviado/.test(ev.text));
      return 900;
    }
    return 0;
  }

  function step() {
    if (i >= m.events.length) {
      minute = 90;
      return finish();
    }
    const ev = m.events[i];
    minute = ev.min;
    if (ev.type === 'moment') {
      if (!onPitch(ev.min)) {
        ev.done = true;
        i++;
        return next();
      }
      if (fast || !G.options.moments) {
        resolveMoment(G, m, ev, autoChoice(ev.moment));
        ev.done = true;
        pushFeed(ev);
        i++;
        return next(animate(ev));
      }
      return askMoment(ev);
    }
    processBaseEvent(G, m, ev);
    ev.done = true;
    pushFeed(ev);
    i++;
    next(animate(ev));
  }

  function pushFeed(ev) {
    if (!ev.text) return;
    feed.push({ min: ev.min, text: ev.text, mine: ev.mine || (ev.type === 'moment' && ev.success), against: ev.type === 'ga' || (ev.type === 'moment' && /Gol rival/.test(ev.text)) });
  }

  function next(extra = 0) {
    if (fast) return step();
    render(`<div class="btn-row" style="margin-top:10px"><button class="btn ghost" id="sim">⏩ Simular el resto</button></div>`);
    $('#sim').onclick = () => {
      clearTimeout(timer);
      fast = true;
      step();
    };
    timer = setTimeout(step, (pitch ? 1100 : 750) + extra);
  }

  function askMoment(ev) {
    const mo = ev.moment;
    pitch?.focusMe();
    render(`<div class="moment"><div class="tiny" style="color:var(--accent2);font-weight:800;margin-bottom:4px">MOMENTO CLAVE · ${ev.min}'</div><div class="q">${esc(mo.text)}</div>
      ${mo.options.map((o, k) => `<button class="btn opt" data-k="${k}"><span>${esc(o.label)}</span><span class="prob" style="color:${o.p >= 0.6 ? 'var(--accent)' : o.p >= 0.3 ? 'var(--warn)' : 'var(--bad)'}">${Math.round(o.p * 100)}%</span></button>`).join('')}
      <div class="tiny muted" style="margin-top:8px">El porcentaje es la probabilidad estimada de que la jugada salga bien.</div></div>`);
    root.querySelectorAll('.opt').forEach((b) => {
      b.onclick = () => {
        resolveMoment(G, m, ev, Number(b.dataset.k));
        ev.done = true;
        pushFeed(ev);
        i++;
        next(animate(ev));
      };
    });
  }

  function finish() {
    m.done = true;
    const r = finishPlayerMatch(G, m);
    entry.preview = r;
    const st = matchStats(m);
    const L = m.home ? (k) => st[k] : (k) => [st[k][1], st[k][0]];
    const rt = r.rating;
    const roleNote = plays
      ? `<div class="row" style="justify-content:center;gap:14px;margin-top:14px"><div class="rating" style="background:${ratingColor(rt)};color:#081320">${rt.toFixed(1)}</div><div class="small"><b>Tu nota</b><br>${r.minutes} minutos · ${m.me.goals} gol${m.me.goals === 1 ? '' : 'es'} · ${m.me.assists} asist.${m.me.red ? '<br><span class="bad">Expulsado</span>' : m.me.card ? '<br>Amarilla' : ''}</div></div>`
      : `<div class="small muted center" style="margin-top:12px">${esc(ROLE_TXT[entry.sel.role])}.</div>`;
    const pens = r.pens ? `<div class="center small" style="margin-top:6px">Penales: gana <b>${esc(G.clubs[r.winner].name)}</b></div>` : '';
    const stats = `<div class="card flat" style="margin-top:12px"><div class="row between tiny muted"><span>${esc(home.short)}</span><span>ESTADÍSTICAS</span><span>${esc(away.short)}</span></div>
      ${statRow('Posesión', ...L('poss'), true)}${statRow('Remates', ...L('shots'))}${statRow('Al arco', ...L('onT'))}${statRow('Córners', ...L('corners'))}${statRow('Faltas', ...L('fouls'))}</div>`;
    render(`${pens}${roleNote}<button class="btn primary big" id="cont" style="margin-top:14px">Continuar</button>${stats}`);
    $('#cont').onclick = () => {
      pitch?.stop();
      root.remove();
      onDone();
    };
  }

  function run() {
    feed.push({ min: entry.sel.role === 'sub' ? 0 : 1, text: '¡Comienza el partido!' });
    pitch?.start();
    next();
  }

  intro();
}
