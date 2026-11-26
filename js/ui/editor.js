// Editor de nombres: cambia nombres, abreviaturas y colores de clubes y ligas.
// Los cambios se aplican a la partida abierta y a todas las partidas nuevas.
import { esc, crest } from './common.js';
import { LEAGUES, COUNTRIES } from '../data/leagues.js';

/** Lista de ligas con sus clubes, desde la partida abierta o desde los datos base. */
function source(G, overrides) {
  if (G) {
    return Object.values(G.leagues).map((lg) => ({
      id: lg.id,
      country: lg.country,
      name: lg.name,
      clubs: lg.clubIds.map((id) => G.clubs[id]),
    }));
  }
  return LEAGUES.map((L) => ({
    id: L.id,
    country: L.country,
    name: overrides['L:' + L.id]?.name || L.name,
    clubs: L.clubs.map(([name, short, , c1, c2]) => {
      const o = overrides[name] || {};
      return { orig: name, name: o.name || name, short: o.short || short, c1: o.c1 || c1, c2: o.c2 || c2 };
    }),
  }));
}

export function editorSheet(G, ui, overrides) {
  const leagues = source(G, overrides);
  const sel = leagues.find((l) => l.id === ui.editLeague) || leagues[0];
  return `<div class="overlay" data-act="close"><div class="sheet" data-stop="1">
    <div class="row between" style="margin-bottom:8px"><h2>Editar clubes</h2><button class="btn sm" data-act="close">Listo</button></div>
    <div class="small muted" style="margin-bottom:10px">Los cambios se guardan solos y valen para ${G ? 'esta partida y ' : ''}todas las partidas nuevas.</div>
    <label class="field"><span>Liga</span><select data-act="editleague">${leagues
      .map((l) => `<option value="${l.id}" ${l.id === sel.id ? 'selected' : ''}>${esc(COUNTRIES[l.country].name)} — ${esc(l.name)}</option>`)
      .join('')}</select></label>
    <label class="field" style="margin-top:8px"><span>Nombre de la liga</span><input type="text" maxlength="40" data-edit="league" data-id="${sel.id}" value="${esc(sel.name)}"></label>
    <div class="col" style="gap:8px;margin-top:12px">
      ${sel.clubs
        .map(
          (c) => `<div class="card flat" style="padding:10px">
        <div class="row">${crest(c)}<input type="text" maxlength="40" data-edit="name" data-orig="${esc(c.orig)}" value="${esc(c.name)}" aria-label="Nombre del club"></div>
        <div class="row" style="margin-top:8px">
          <label class="field" style="width:90px"><span>Sigla</span><input type="text" maxlength="3" data-edit="short" data-orig="${esc(c.orig)}" value="${esc(c.short)}"></label>
          <label class="field grow"><span>Color 1</span><input type="color" data-edit="c1" data-orig="${esc(c.orig)}" value="${c.c1}" style="width:100%;height:40px;padding:2px"></label>
          <label class="field grow"><span>Color 2</span><input type="color" data-edit="c2" data-orig="${esc(c.orig)}" value="${c.c2}" style="width:100%;height:40px;padding:2px"></label>
        </div>
      </div>`
        )
        .join('')}
    </div>
  </div></div>`;
}

/** Aplica un cambio del editor. Devuelve el mapa de cambios actualizado. */
export function applyEdit(G, overrides, el) {
  const kind = el.dataset.edit;
  let value = el.value.trim();
  if (kind === 'league') {
    if (!value) return overrides;
    const id = el.dataset.id;
    overrides['L:' + id] = { name: value };
    if (G?.leagues[id]) G.leagues[id].name = value;
    return overrides;
  }
  const orig = el.dataset.orig;
  if (kind === 'short') value = value.toUpperCase().slice(0, 3);
  if (!value) return overrides;
  overrides[orig] = { ...(overrides[orig] || {}), [kind]: value };
  if (G) {
    const c = Object.values(G.clubs).find((x) => x.orig === orig);
    if (c) c[kind] = value;
  }
  return overrides;
}
