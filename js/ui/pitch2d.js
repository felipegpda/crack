// Vista 2D del partido: 22 jugadores en una cancha vista desde arriba.
// Es una representación visual del relato: la posesión, los ataques y los goles
// siguen los eventos que genera el motor del partido.

// 4-3-3 atacando hacia la derecha (x: 0 = arco propio, 1 = arco rival; y: 0 arriba, 1 abajo)
const SHAPE = [
  { pos: 'POR', x: 0.05, y: 0.5 },
  { pos: 'LAT', x: 0.22, y: 0.14 },
  { pos: 'DFC', x: 0.19, y: 0.37 },
  { pos: 'DFC', x: 0.19, y: 0.63 },
  { pos: 'LAT', x: 0.22, y: 0.86 },
  { pos: 'MC', x: 0.42, y: 0.28 },
  { pos: 'MCD', x: 0.36, y: 0.5 },
  { pos: 'MCO', x: 0.44, y: 0.72 },
  { pos: 'EXT', x: 0.66, y: 0.17 },
  { pos: 'DC', x: 0.71, y: 0.5 },
  { pos: 'EXT', x: 0.66, y: 0.83 },
];

function hexRgb(h) {
  const s = (h || '#888').replace('#', '');
  const n = parseInt(s.length === 3 ? s.split('').map((c) => c + c).join('') : s, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function dist(a, b) {
  const x = hexRgb(a);
  const y = hexRgb(b);
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

export class Pitch2D {
  /**
   * opts: { home, away (clubes), meHome (bool), myPos, myNumber, onPitch(min)->bool, strengthDiff }
   */
  constructor(container, opts) {
    this.o = opts;
    this.canvas = document.createElement('canvas');
    this.canvas.style.cssText = 'width:100%;display:block;border-radius:14px;margin-top:10px';
    this.canvas.setAttribute('role', 'img');
    this.canvas.setAttribute('aria-label', 'Vista 2D del partido');
    container.appendChild(this.canvas);
    this.reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const hc = opts.home.c1;
    let ac = opts.away.c1;
    if (dist(hc, ac) < 90) ac = dist(hc, opts.away.c2) > 90 ? opts.away.c2 : '#f2f2f2';
    this.colors = { home: hc, away: ac, homeRing: opts.home.c2, awayRing: ac === opts.away.c1 ? opts.away.c2 : opts.away.c1 };
    this.players = [];
    for (const side of ['home', 'away']) {
      SHAPE.forEach((s, i) => {
        const bx = side === 'home' ? s.x : 1 - s.x;
        const by = side === 'home' ? s.y : 1 - s.y;
        this.players.push({ side, i, pos: s.pos, bx, by, x: bx, y: by, ph: Math.random() * 6.28 });
      });
    }
    const mySide = opts.meHome ? 'home' : 'away';
    const meIdx = SHAPE.findIndex((s) => s.pos === opts.myPos);
    this.me = this.players.find((p) => p.side === mySide && p.i === (meIdx < 0 ? 9 : meIdx));
    this.me.isMe = true;
    this.ball = { x: 0.5, y: 0.5, tx: 0.5, ty: 0.5, speed: 0.9 };
    this.poss = 'home';
    this.holder = null;
    this.hold = 0;
    this.flash = null;
    this.minute = 0;
    this.running = false;
    this.lastT = 0;
    this.resize = this.resize.bind(this);
    window.addEventListener('resize', this.resize);
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || 340;
    const h = Math.round(w * 0.6);
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.canvas.width = w * dpr;
    this.canvas.height = h * dpr;
    this.canvas.style.height = h + 'px';
    this.w = w;
    this.h = h;
    this.ctx = this.canvas.getContext('2d');
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.draw();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.kickoff('home');
    const loop = (t) => {
      if (!this.running) return;
      const dt = Math.min(0.05, (t - (this.lastT || t)) / 1000);
      this.lastT = t;
      this.update(dt);
      this.draw();
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    window.removeEventListener('resize', this.resize);
  }

  setMinute(m) {
    this.minute = m;
  }

  kickoff(side) {
    this.poss = side;
    this.ball.x = this.ball.tx = 0.5;
    this.ball.y = this.ball.ty = 0.5;
    this.holder = this.players.find((p) => p.side === side && p.pos === 'DC');
    this.hold = 0.6;
    this.script = null;
  }

  // ---- eventos del relato ----
  goal(forHome) {
    const side = forHome ? 'home' : 'away';
    const target = side === 'home' ? 1 : 0;
    const shooter = this.pickAttacker(side);
    this.poss = side;
    this.script = [
      { holder: shooter, t: 0.5 },
      { ballTo: [target === 1 ? 0.995 : 0.005, 0.45 + Math.random() * 0.1], t: 0.7, speed: 2.2 },
      { flash: '¡GOL!', t: 1.2 },
      { kickoff: side === 'home' ? 'away' : 'home', t: 0.1 },
    ];
  }

  shot(side, saved = true) {
    const target = side === 'home' ? 1 : 0;
    const shooter = this.pickAttacker(side);
    this.poss = side;
    const gk = this.players.find((p) => p.side !== side && p.pos === 'POR');
    this.script = [
      { holder: shooter, t: 0.45 },
      { ballTo: saved ? [gk.x, gk.y] : [target === 1 ? 1 : 0, Math.random() < 0.5 ? 0.3 : 0.7], t: 0.6, speed: 2 },
      { holder: saved ? gk : null, t: 0.5 },
    ];
  }

  focusMe() {
    const side = this.me.side;
    this.poss = side;
    this.script = [{ holder: this.me, t: 99 }];
  }

  release() {
    this.script = null;
    this.hold = 0.3;
  }

  pickAttacker(side) {
    const att = this.players.filter((p) => p.side === side && ['DC', 'EXT', 'MCO'].includes(p.pos));
    return att[Math.floor(Math.random() * att.length)];
  }

  // ---- simulación visual ----
  update(dt) {
    const sp = this.reduced ? 0.4 : 1;
    // guion de evento
    if (this.script && this.script.length) {
      const s = this.script[0];
      if (!s.started) {
        s.started = true;
        s.left = s.t;
        if (s.holder !== undefined) this.holder = s.holder;
        if (s.ballTo) {
          this.holder = null;
          this.ball.tx = s.ballTo[0];
          this.ball.ty = s.ballTo[1];
          this.ball.speed = s.speed || 1.2;
        }
        if (s.flash) this.flash = { text: s.flash, left: s.t };
        if (s.kickoff) {
          this.kickoff(s.kickoff);
          return;
        }
      }
      s.left -= dt;
      if (s.left <= 0) this.script.shift();
      if (!this.script.length) this.script = null;
    } else {
      // juego normal: pases dentro del equipo con posesión
      this.hold -= dt;
      if (this.hold <= 0) {
        const mates = this.players.filter((p) => p.side === this.poss && p !== this.holder && p.pos !== 'POR');
        const forward = (p) => (this.poss === 'home' ? p.x : 1 - p.x);
        const next = mates.sort((a, b) => forward(b) - forward(a) + (Math.random() - 0.5) * 0.9)[Math.floor(Math.random() * 4)];
        if (Math.random() < 0.16 + (this.poss === 'home' ? -1 : 1) * (this.o.strengthDiff || 0) * 0.006) {
          this.poss = this.poss === 'home' ? 'away' : 'home';
          this.holder = this.players.filter((p) => p.side === this.poss && p.pos !== 'POR')[Math.floor(Math.random() * 10)];
        } else this.holder = next;
        this.hold = 0.5 + Math.random() * 0.7;
      }
    }
    if (this.holder) {
      this.ball.tx = this.holder.x + (this.holder.side === 'home' ? 0.012 : -0.012);
      this.ball.ty = this.holder.y;
      this.ball.speed = 1.1;
    }
    // balón
    const bdx = this.ball.tx - this.ball.x;
    const bdy = this.ball.ty - this.ball.y;
    const bd = Math.hypot(bdx, bdy);
    const step = this.ball.speed * dt * sp;
    if (bd > step) {
      this.ball.x += (bdx / bd) * step;
      this.ball.y += (bdy / bd) * step;
    } else {
      this.ball.x = this.ball.tx;
      this.ball.y = this.ball.ty;
    }
    // jugadores
    const t = performance.now() / 1000;
    for (const p of this.players) {
      const attacking = p.side === this.poss;
      const dir = p.side === 'home' ? 1 : -1;
      let tx = p.bx + dir * (attacking ? 0.12 : -0.03);
      let ty = p.by;
      if (p.pos !== 'POR') {
        // se acercan al balón según cercanía
        const d = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);
        const pull = Math.max(0, 0.32 - d) * (attacking ? 0.9 : 1.6);
        tx += (this.ball.x - p.x) * pull;
        ty += (this.ball.y - p.y) * pull;
        tx += Math.sin(t * 0.7 + p.ph) * 0.012;
        ty += Math.cos(t * 0.6 + p.ph) * 0.015;
      } else {
        ty = 0.5 + (this.ball.y - 0.5) * 0.25;
      }
      if (p === this.holder) {
        tx = p.x + dir * 0.01;
        ty = p.y;
      }
      tx = Math.max(0.02, Math.min(0.98, tx));
      ty = Math.max(0.04, Math.min(0.96, ty));
      const k = Math.min(1, dt * 2.2 * sp);
      p.x += (tx - p.x) * k;
      p.y += (ty - p.y) * k;
    }
    if (this.flash) {
      this.flash.left -= dt;
      if (this.flash.left <= 0) this.flash = null;
    }
  }

  draw() {
    const c = this.ctx;
    if (!c) return;
    const { w, h } = this;
    const X = (x) => 8 + x * (w - 16);
    const Y = (y) => 8 + y * (h - 16);
    // césped
    for (let i = 0; i < 10; i++) {
      c.fillStyle = i % 2 ? '#2f7a43' : '#2a703d';
      c.fillRect((w / 10) * i, 0, w / 10 + 1, h);
    }
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 1.5;
    c.strokeRect(X(0), Y(0), X(1) - X(0), Y(1) - Y(0));
    c.beginPath();
    c.moveTo(X(0.5), Y(0));
    c.lineTo(X(0.5), Y(1));
    c.stroke();
    c.beginPath();
    c.arc(X(0.5), Y(0.5), (h - 16) * 0.15, 0, Math.PI * 2);
    c.stroke();
    for (const side of [0, 1]) {
      const x0 = side ? X(1 - 0.16) : X(0);
      c.strokeRect(x0, Y(0.2), X(0.16) - X(0), Y(0.8) - Y(0.2));
      const x1 = side ? X(1 - 0.055) : X(0);
      c.strokeRect(x1, Y(0.36), X(0.055) - X(0), Y(0.64) - Y(0.36));
      c.fillStyle = 'rgba(255,255,255,0.9)';
      c.fillRect(side ? X(1) : X(0) - 4, Y(0.44), 4, Y(0.56) - Y(0.44));
    }
    // jugadores
    const r = Math.max(5, w / 70);
    for (const p of this.players) {
      if (p.isMe && this.o.onPitch && !this.o.onPitch(this.minute)) continue;
      c.beginPath();
      c.arc(X(p.x), Y(p.y), p.isMe ? r * 1.35 : r, 0, Math.PI * 2);
      c.fillStyle = p.pos === 'POR' ? (p.side === 'home' ? '#f6c445' : '#9b59ff') : this.colors[p.side];
      c.fill();
      c.lineWidth = p.isMe ? 2.5 : 1.4;
      c.strokeStyle = p.isMe ? '#ffffff' : this.colors[p.side + 'Ring'];
      c.stroke();
      if (p.isMe) {
        c.beginPath();
        c.arc(X(p.x), Y(p.y), r * 2.1 + Math.sin(performance.now() / 220) * 1.5, 0, Math.PI * 2);
        c.strokeStyle = 'rgba(51,209,122,0.85)';
        c.lineWidth = 2;
        c.stroke();
        c.fillStyle = '#ffffff';
        c.font = `800 ${Math.round(r * 1.1)}px system-ui, sans-serif`;
        c.textAlign = 'center';
        c.fillText('TÚ', X(p.x), Y(p.y) - r * 2.4);
      }
    }
    // balón
    c.beginPath();
    c.arc(X(this.ball.x), Y(this.ball.y), r * 0.55, 0, Math.PI * 2);
    c.fillStyle = '#ffffff';
    c.fill();
    c.strokeStyle = '#111';
    c.lineWidth = 1;
    c.stroke();
    if (this.flash) {
      c.fillStyle = 'rgba(0,0,0,0.45)';
      c.fillRect(0, h / 2 - 28, w, 56);
      c.fillStyle = '#ffffff';
      c.font = `900 ${Math.round(h / 7)}px system-ui, sans-serif`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(this.flash.text, w / 2, h / 2);
      c.textBaseline = 'alphabetic';
    }
  }
}
