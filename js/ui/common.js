// Utilidades de interfaz: formato, iconos, escudos y avatar.

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function money(v) {
  const n = Math.round(v || 0);
  const a = Math.abs(n);
  const s = n < 0 ? '−' : '';
  if (a >= 1e6) return `${s}${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1).replace('.', ',')} M€`;
  if (a >= 1000) return `${s}${Math.round(a / 1000)} mil €`;
  return `${s}${a} €`;
}

export function seasonLabel(year) {
  return `${year}/${String((year + 1) % 100).padStart(2, '0')}`;
}

export function ovrColor(v) {
  if (v >= 85) return '#f6c445';
  if (v >= 78) return '#33d17a';
  if (v >= 70) return '#7bd88f';
  if (v >= 62) return '#2bb3ff';
  if (v >= 54) return '#93a3bd';
  return '#ff8a6b';
}

export function ratingColor(r) {
  if (r == null) return '#3a4a66';
  if (r >= 8) return '#33d17a';
  if (r >= 7) return '#7bd88f';
  if (r >= 6.3) return '#f6c445';
  if (r >= 5.5) return '#ffb547';
  return '#ff5d5d';
}

export function ovrChip(v) {
  return `<span class="ovr-chip" style="background:${ovrColor(v)}22;color:${ovrColor(v)};border:1px solid ${ovrColor(v)}66">${v}</span>`;
}

function luminance(hex) {
  const h = (hex || '#000').replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

export function crest(club, size = '') {
  if (!club) return `<div class="crest ${size}" style="background:#334">?</div>`;
  const fg = luminance(club.c1) > 0.6 ? '#111' : '#fff';
  const stripe = club.c2 || '#fff';
  return `<div class="crest ${size}" title="${esc(club.name)}" style="background:linear-gradient(90deg, ${club.c1} 0 38%, ${stripe} 38% 62%, ${club.c1} 62% 100%);color:${fg}"><span style="background:${club.c1};padding:0 2px;border-radius:3px">${esc(club.short)}</span></div>`;
}

export function meter(v, max = 100, color) {
  const pct = Math.max(0, Math.min(100, (v / max) * 100));
  const c = color || (pct >= 66 ? 'var(--accent)' : pct >= 40 ? 'var(--warn)' : 'var(--bad)');
  return `<div class="meter"><i style="width:${pct}%;background:${c}"></i></div>`;
}

export const ICONS = {
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7"/><path d="M5 10v10h14V10"/></svg>',
  player: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="7" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  club: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M12 2l8 3v6c0 5-3.5 9-8 11-4.5-2-8-6-8-11V5z"/></svg>',
  career: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 01-10 0z"/><path d="M17 5h3v2a3 3 0 01-3 3M7 5H4v2a3 3 0 003 3"/></svg>',
  life: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18M16 15h2"/></svg>',
  bell: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 16V11a6 6 0 1112 0v5l2 2H4z"/><path d="M10 21h4"/></svg>',
  gear: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z"/></svg>',
  ball: '<svg viewBox="0 0 64 64"><circle cx="32" cy="32" r="30" fill="#f4f7fb"/><path d="M32 17l10 7-4 12H26l-4-12z" fill="#1b2433"/><path d="M32 2v15M42 24l14-6M38 36l10 13M26 36L16 49M22 24L8 18" stroke="#1b2433" stroke-width="3"/></svg>',
  train: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 8v8M18 8v8M3 10v4M21 10v4M6 12h12"/></svg>',
  market: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 7h14l-3 9H8L5 3H2"/><circle cx="9" cy="20" r="1.5"/><circle cx="17" cy="20" r="1.5"/></svg>',
};

export function avatar(p, club, size = 64) {
  const a = p.avatar;
  const c1 = club?.c1 || '#2a4a7a';
  const c2 = club?.c2 || '#ffffff';
  const hairPaths = [
    'M18 26c0-10 7-16 14-16s14 6 14 16c-3-5-8-7-14-7s-11 2-14 7z',
    'M17 28c-1-12 6-19 15-19s16 7 15 19c-2-3-3-8-6-9-5 3-13 3-18 0-3 1-4 6-6 9z',
    'M19 22c2-8 7-11 13-11s11 3 13 11c-4-2-8-3-13-3s-9 1-13 3z',
    'M16 30c-2-14 5-21 16-21s18 7 16 21c-1-6-4-10-6-11l-1 4c-3-4-14-4-18 0l-1-4c-2 1-5 5-6 11z',
    'M20 20c3-6 7-8 12-8s9 2 12 8c-4-1-8-1-12-1s-8 0-12 1z',
  ];
  const beard = a.beard ? `<path d="M22 38c2 9 7 12 10 12s8-3 10-12c-2 4-6 6-10 6s-8-2-10-6z" fill="${a.hair}" opacity="0.85"/>` : '';
  return `<svg width="${size}" height="${size}" viewBox="0 0 64 64" style="flex:none;border-radius:16px;background:linear-gradient(180deg,#24406b,#162740)">
    <path d="M8 64c2-10 10-15 24-15s22 5 24 15z" fill="${c1}"/>
    <path d="M27 49l5 7 5-7" fill="none" stroke="${c2}" stroke-width="2"/>
    <text x="32" y="62" font-size="7" font-weight="800" text-anchor="middle" fill="${c2}">${p.number}</text>
    <rect x="27" y="40" width="10" height="10" rx="3" fill="${a.skin}"/>
    <ellipse cx="32" cy="30" rx="13" ry="15" fill="${a.skin}"/>
    <circle cx="27" cy="30" r="1.6" fill="#1a1a1a"/><circle cx="37" cy="30" r="1.6" fill="#1a1a1a"/>
    <path d="M28 38c2 1.5 6 1.5 8 0" stroke="#5a2e1e" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    ${beard}
    <path d="${hairPaths[a.style % hairPaths.length]}" fill="${a.hair}"/>
  </svg>`;
}

export function lineChart(points, opts = {}) {
  if (points.length < 2) return '<div class="muted small center">El gráfico aparece después de tu primera temporada.</div>';
  const w = 320;
  const h = 130;
  const pad = 22;
  const ys = points.map((p) => p.y);
  const min = Math.min(...ys) - 3;
  const max = Math.max(...ys) + 3;
  const x = (i) => pad + (i * (w - pad * 2)) / (points.length - 1);
  const y = (v) => h - pad + 4 - ((v - min) / (max - min)) * (h - pad * 1.6);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.y).toFixed(1)}`).join(' ');
  const area = `${d} L${x(points.length - 1)},${h - 12} L${x(0)},${h - 12} Z`;
  const dots = points.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.y)}" r="3" fill="var(--accent)"/><text x="${x(i)}" y="${y(p.y) - 7}" font-size="9" text-anchor="middle" fill="#e9eef7">${p.y}</text>`).join('');
  const labels = points.map((p, i) => (points.length <= 10 || i % 2 === 0 ? `<text x="${x(i)}" y="${h - 1}" font-size="8.5" text-anchor="middle" fill="#93a3bd">${p.x}</text>` : '')).join('');
  return `<svg class="chart" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
    <defs><linearGradient id="ga" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#33d17a" stop-opacity="0.35"/><stop offset="1" stop-color="#33d17a" stop-opacity="0"/></linearGradient></defs>
    <path d="${area}" fill="url(#ga)"/><path d="${d}" fill="none" stroke="var(--accent)" stroke-width="2.2"/>${dots}${labels}</svg>`;
}

export function toast(text) {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = text;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}
