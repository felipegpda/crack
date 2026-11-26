// Guardado: copia local en el navegador + copia en la nube (cuenta de Claude) cuando la página
// corre como Artifact. La copia local responde al instante; la nube se sincroniza en segundo plano.
const KEY = 'crack-slot-';
const HALL = 'crack-hall';
const LAST = 'crack-last';
const OVR = 'crack-club-overrides';
const CHUNK = 150000;

const mem = new Map(); // respaldo si el navegador bloquea localStorage

function lsGet(k) {
  try {
    const v = localStorage.getItem(k);
    if (v != null) return v;
  } catch (e) {
    /* sin acceso */
  }
  return mem.has(k) ? mem.get(k) : null;
}

function lsSet(k, v) {
  mem.set(k, v);
  try {
    localStorage.setItem(k, v);
  } catch (e) {
    /* sin acceso: queda en memoria */
  }
}

function lsDel(k) {
  mem.delete(k);
  try {
    localStorage.removeItem(k);
  } catch (e) {
    /* sin acceso */
  }
}

// ---------------------------------------------------------------- Nube

const cloud = { db: null, uid: null, ready: false, status: 'local', timers: {} };

export function cloudStatus() {
  return cloud.status;
}

function col() {
  return cloud.db.collection('data/users/' + cloud.uid);
}

async function gzip(text) {
  if (typeof CompressionStream === 'undefined') return { gz: false, s: text };
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'));
  const buf = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = '';
  for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000));
  return { gz: true, s: btoa(bin) };
}

async function gunzip(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Response(stream).text();
}

async function withRetry(fn) {
  try {
    return await fn();
  } catch (e) {
    if (e && e.code === 'unavailable') {
      await new Promise((r) => setTimeout(r, 600 + Math.random() * 900));
      return fn();
    }
    throw e;
  }
}

async function pushSlot(slot) {
  if (!cloud.ready) return;
  const raw = lsGet(KEY + slot);
  const c = col();
  if (!raw) {
    const meta = await c.doc('slot' + slot).get();
    const n = meta.exists ? meta.data().n || 0 : 0;
    await withRetry(() => c.doc('slot' + slot).delete());
    for (let i = 0; i < n; i++) await withRetry(() => c.doc(`slot${slot}_c${i}`).delete());
    return;
  }
  const G = JSON.parse(raw);
  const { gz, s } = await gzip(raw);
  const n = Math.ceil(s.length / CHUNK);
  for (let i = 0; i < n; i++) {
    const part = s.slice(i * CHUNK, (i + 1) * CHUNK);
    await withRetry(() => c.doc(`slot${slot}_c${i}`).set({ part }));
  }
  await withRetry(() => c.doc('slot' + slot).set({ savedAt: G.savedAt || Date.now(), n, gz, info: infoOf(G) }));
}

function schedulePush(slot, delay = 3000) {
  if (!cloud.ready) return;
  clearTimeout(cloud.timers[slot]);
  cloud.timers[slot] = setTimeout(() => {
    cloud.status = 'syncing';
    pushSlot(slot)
      .then(() => (cloud.status = 'cloud'))
      .catch((e) => {
        console.warn('No se pudo guardar en la nube', e);
        cloud.status = e?.code === 'quota_exceeded' ? 'full' : 'error';
      });
  }, delay);
}

async function pullAll() {
  const c = col();
  for (const slot of [1, 2, 3]) {
    const meta = await withRetry(() => c.doc('slot' + slot).get());
    if (!meta.exists) continue;
    const m = meta.data();
    const localRaw = lsGet(KEY + slot);
    const localAt = localRaw ? JSON.parse(localRaw).savedAt || 0 : 0;
    if (m.savedAt <= localAt) {
      if (m.savedAt < localAt) schedulePush(slot, 500);
      continue;
    }
    let s = '';
    for (let i = 0; i < m.n; i++) {
      const d = await withRetry(() => c.doc(`slot${slot}_c${i}`).get());
      if (!d.exists) throw new Error('Partida incompleta en la nube');
      s += d.data().part;
    }
    const text = m.gz ? await gunzip(s) : s;
    lsSet(KEY + slot, text);
  }
  // copias locales que la nube no tiene
  for (const slot of [1, 2, 3]) {
    const meta = await c.doc('slot' + slot).get();
    if (!meta.exists && lsGet(KEY + slot)) schedulePush(slot, 800);
  }
  const hall = await withRetry(() => c.doc('hall').get());
  if (hall.exists) {
    const cloudHall = hall.data().list || [];
    const merged = mergeHall(getHall(), cloudHall);
    lsSet(HALL, JSON.stringify(merged));
    if (merged.length !== cloudHall.length) pushHall();
  } else if (getHall().length) pushHall();
}

function pushHall() {
  if (!cloud.ready) return;
  col()
    .doc('hall')
    .set({ list: getHall() })
    .catch((e) => console.warn('Salón de la fama sin sincronizar', e));
}

/** Conecta con el almacenamiento de la cuenta (solo dentro de un Artifact). Devuelve true si trajo cambios. */
export async function initCloud() {
  const c = typeof window !== 'undefined' ? window.claude : null;
  if (!c || typeof c.use !== 'function') return false;
  try {
    const [db, user] = await Promise.all([c.use('db'), c.use('user')]);
    if (!db || !user) return false;
    const uid = await user.id();
    if (!uid) return false;
    cloud.db = db;
    cloud.uid = uid;
    cloud.ready = true;
    cloud.status = 'syncing';
    await pullAll();
    cloud.status = 'cloud';
    return true;
  } catch (e) {
    console.warn('Nube no disponible', e);
    cloud.status = cloud.ready ? 'error' : 'local';
    return false;
  }
}

// ---------------------------------------------------------------- API

function infoOf(G) {
  const p = G.player;
  return {
    name: p.nick || `${p.first} ${p.last}`,
    age: p.age,
    club: p.contract ? G.clubs[p.contract.club]?.name : p.retired ? 'Retirado' : 'Sin club',
    year: G.year,
    retired: !!p.retired,
  };
}

export function saveSlot(slot, G) {
  try {
    G.savedAt = Date.now();
    lsSet(KEY + slot, JSON.stringify(G));
    lsSet(LAST, String(slot));
    schedulePush(slot);
    return true;
  } catch (e) {
    console.warn(e);
    return false;
  }
}

export function loadSlot(slot) {
  const s = lsGet(KEY + slot);
  try {
    return s ? JSON.parse(s) : null;
  } catch (e) {
    return null;
  }
}

export function deleteSlot(slot) {
  lsDel(KEY + slot);
  schedulePush(slot, 0);
}

export function getOverrides() {
  try {
    return JSON.parse(lsGet(OVR) || '{}');
  } catch (e) {
    return {};
  }
}

export function saveOverrides(o) {
  lsSet(OVR, JSON.stringify(o));
}

export function lastSlot() {
  return Number(lsGet(LAST)) || null;
}

export function slotInfo(slot) {
  const G = loadSlot(slot);
  return G ? { slot, ...infoOf(G) } : null;
}

export function getHall() {
  try {
    return JSON.parse(lsGet(HALL) || '[]');
  } catch (e) {
    return [];
  }
}

function mergeHall(a, b) {
  const map = new Map();
  for (const x of [...a, ...b]) map.set(x.id, x);
  return [...map.values()].sort((x, y) => y.score - x.score).slice(0, 50);
}

export function addToHall(entry) {
  const h = getHall();
  if (h.some((x) => x.id === entry.id)) return;
  lsSet(HALL, JSON.stringify(mergeHall(h, [entry])));
  pushHall();
}

/** Exporta la partida a un archivo. En el PC usa una descarga normal; en Claude, la capacidad "downloads". */
export async function exportGame(G) {
  const p = G.player;
  const filename = `crack-${(p.last || 'carrera').toLowerCase().replace(/[^a-z0-9]+/gi, '-')}-${G.year}.json`;
  const data = JSON.stringify(G);
  const c = window.claude;
  if (c && typeof c.use === 'function') {
    const dl = await c.use('downloads');
    if (!dl) return 'Exportar no está disponible aquí.';
    try {
      const r = await dl.save({ filename, data });
      return r.status === 'saved' ? 'Partida exportada.' : 'Archivo enviado.';
    } catch (e) {
      return 'No se exportó la partida.';
    }
  }
  const blob = new Blob([data], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 500);
  return 'Partida exportada.';
}

export function importGame(file) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => {
      try {
        const G = JSON.parse(r.result);
        if (!G.player || !G.clubs) throw new Error('Archivo no válido');
        resolve(G);
      } catch (e) {
        reject(e);
      }
    };
    r.onerror = reject;
    r.readAsText(file);
  });
}
