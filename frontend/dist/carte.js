// Page "Carte" : centre de commandement territorial (zoom, modes, filtres).
// Fond de carte : github.com/gregoiredavid/france-geojson
const GEO = 'https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/departements-version-simplifiee.geojson';
const FULL = '0 0 1035 1000';
const MODES = { politique: 'Politique', conflits: 'Conflits', joueurs: 'Joueurs', admin: 'Administrative' };
let shapes = null, geoError = '', picked = '', mapAlly = '', mapPlayer = '', mode = 'politique', box = FULL.split(' ').map(Number), dragged = false;

document.head.insertAdjacentHTML('beforeend', '<style>'
  + '.hq{display:grid;grid-template-columns:210px minmax(0,1fr) 300px;gap:14px;align-items:start}'
  + '.hq aside{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:12px;max-height:80vh;overflow:auto}'
  + '.hq aside button,.hq aside select{display:block;width:100%;margin-bottom:6px;text-align:left}'
  + '.hq h3{margin:4px 0 10px;font-size:13px;color:var(--muted)}'
  + '#fr{display:block;width:100%;height:80vh;background:#0b1413;border:1px solid var(--line);border-radius:6px;touch-action:none;cursor:grab}'
  + '#fr path{vector-effect:non-scaling-stroke;transition:fill-opacity .3s}#fr path:hover{filter:brightness(1.35)}'
  + '.zoom{display:flex;gap:6px;margin-bottom:8px}'
  + '@media(max-width:1100px){.hq{grid-template-columns:1fr}.hq .map{order:-1}#fr{height:65vh}}'
  + '</style>');

const plain = v => String(v ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

function deptCode(value) {
  const raw = String(value ?? '').trim();
  const number = raw.match(/^0*(2[ABab]|\d{1,2})(?!\d)/);
  if (number) return number[1].toUpperCase().padStart(2, '0');
  const found = shapes.find(s => s.key === plain(raw));
  return found ? found.code : '';
}

function buildShapes(geo) {
  const x = lon => (lon + 5.3) * 69;
  const y = lat => (51.2 - lat) * 100;
  return geo.features.map(f => {
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    const d = polys.flat().map(ring => 'M' + ring.map(p => x(p[0]).toFixed(1) + ',' + y(p[1]).toFixed(1)).join('L') + 'Z').join('');
    return { code: f.properties.code, name: f.properties.nom, key: plain(f.properties.nom), d };
  });
}

fetch(GEO).then(r => { if (!r.ok) throw new Error(); return r.json(); })
  .then(g => { shapes = buildShapes(g); })
  .catch(() => { geoError = 'Fond de carte indisponible, rechargez la page.'; })
  .finally(() => { if (page === 'Carte') render(); });

const named = list => group(list, ally).filter(g => g[0] !== 'Sans alliance');

function style(list) {
  const ranking = named(list);
  const none = { fill: '#1d2c2a', opacity: 1 };
  if (mode === 'admin') return { fill: '#243b38', opacity: 1 };
  if (!list.length) return none;
  if (mode === 'joueurs') return { fill: '#6fa8a0', opacity: Math.min(1, 0.25 + group(list, t => t.joueur).length / 10) };
  if (mode === 'conflits') {
    return ranking.length > 1 ? { fill: '#e8c547', opacity: Math.min(1, 0.35 + ranking[1][1].length / list.length) } : { fill: '#4a5754', opacity: 1 };
  }
  if (mapAlly) {
    const n = list.filter(t => ally(t) === mapAlly).length;
    return n ? { fill: color(mapAlly), opacity: 0.35 + 0.65 * n / list.length } : none;
  }
  if (!ranking.length) return { fill: '#5b6f6b', opacity: 1 };
  if (ranking[1] && ranking[1][1].length === ranking[0][1].length) return { fill: '#f4f1e4', opacity: 1 };
  return { fill: color(ranking[0][0]), opacity: 0.35 + 0.65 * ranking[0][1].length / list.length };
}

function carte() {
  if (!shapes) return '<div class="item">' + (geoError || 'Chargement de la carte…') + '</div>';
  const everything = active();
  const rows = everything.filter(t => !mapPlayer || t.joueur === mapPlayer);
  const byDept = new Map();
  let unplaced = 0;
  rows.forEach(t => {
    const code = deptCode(t.dept);
    if (!shapes.some(s => s.code === code)) { unplaced++; return; }
    if (!byDept.has(code)) byDept.set(code, []);
    byDept.get(code).push(t);
  });
  const contested = [...byDept.values()].filter(l => named(l).length > 1).length;
  const paths = shapes.map(s => {
    const list = byDept.get(s.code) || [];
    const st = style(list);
    const lead = named(list)[0];
    const label = s.code + ' ' + s.name + ', ' + list.length + ' territoire(s)' + (lead ? ', en tête : ' + lead[0] : '');
    return '<path data-dept="' + s.code + '" d="' + s.d + '" fill="' + st.fill + '" fill-opacity="' + st.opacity + '" stroke="' + (s.code === picked ? '#fff' : '#5f7a75') + '" stroke-width="' + (s.code === picked ? 2.5 : 0.7) + '"><title>' + esc(label) + '</title></path>';
  }).join('');

  const option = v => '<option' + (mapPlayer === v ? ' selected' : '') + '>' + esc(v) + '</option>';
  const left = '<aside><h3>Mode de carte</h3>'
    + Object.entries(MODES).map(([k, v]) => '<button data-mode="' + k + '" class="' + (mode === k ? 'on' : '') + '">' + v + '</button>').join('')
    + '<h3>Joueur</h3><select data-player aria-label="Filtrer par joueur"><option value="">Tous les joueurs</option>'
    + group(everything, t => t.joueur).map(g => g[0]).sort().map(option).join('') + '</select>'
    + '<h3>Alliances</h3>' + named(everything).map(g => '<button data-map-ally="' + esc(g[0]) + '" class="' + (mapAlly === g[0] ? 'on' : '') + '">' + tag(g[0]) + ' (' + g[1].length + ')</button>').join('')
    + '</aside>';

  const shape = shapes.find(s => s.code === picked);
  let right = '<h3>Situation</h3>' + stats([[rows.length, 'territoires'], [byDept.size, 'départements'], [contested, 'disputés']]);
  if (shape) {
    const list = byDept.get(picked) || [];
    right += '<h2>' + esc(shape.code + ' ' + shape.name) + '</h2>' + (list.length
      ? '<p>' + group(list, t => t.joueur).length + ' joueur(s), ' + list.length + ' territoire(s)' + (named(list).length > 1 ? ', disputé' : '') + '</p>'
        + table(['Alliance', 'Territoires'], group(list, ally).map(g => [tag(g[0]), g[1].length]))
        + table(['Ville', 'Joueur'], list.map(t => [esc(t.ville), esc(t.joueur)]))
      : '<p>Aucun territoire connu.</p>');
  } else {
    right += '<h3>Classement territorial</h3>' + table(['Alliance', 'Territoires'], named(rows).map(g => [tag(g[0]), g[1].length]));
  }
  if (unplaced) right += '<p class="muted">' + unplaced + ' territoire(s) hors carte.</p>';

  return (everything.length ? '' : empty)
    + '<div class="hq">' + left
    + '<div class="map"><div class="zoom"><button data-zoom="0.7" aria-label="Zoomer">+</button><button data-zoom="1.4" aria-label="Dézoomer">−</button><button data-zoom="0">France entière</button></div>'
    + '<svg id="fr" viewBox="' + box.join(' ') + '" role="img" aria-label="Carte de France par département">' + paths + '</svg></div>'
    + '<aside>' + right + '</aside></div>';
}

const baseView = view;
view = () => page === 'Carte' ? carte() : baseView();
pages.splice(1, 0, 'Carte');
const firstTab = document.querySelector('nav [data-page]');
if (firstTab) firstTab.insertAdjacentHTML('afterend', '<button data-page="Carte">Carte</button>');

function zoom(factor) {
  const width = Math.min(1035, Math.max(60, box[2] * factor));
  const k = width / box[2];
  box = [box[0] + box[2] * (1 - k) / 2, box[1] + box[3] * (1 - k) / 2, width, box[3] * k];
  const svg = $('#fr');
  if (svg) svg.setAttribute('viewBox', box.join(' '));
}

// Déplacement à un doigt, pincement à deux doigts, molette à la souris.
const fingers = new Map();
let travelled = 0;
document.addEventListener('pointerdown', e => {
  if (!e.target.closest('#fr')) return;
  if (!fingers.size) { travelled = 0; dragged = false; }
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
});
document.addEventListener('pointermove', e => {
  const before = fingers.get(e.pointerId), svg = $('#fr');
  if (!before || !svg) return;
  const others = [...fingers].filter(f => f[0] !== e.pointerId);
  if (others.length) {
    const o = others[0][1];
    const was = Math.hypot(before[0] - o[0], before[1] - o[1]);
    const now = Math.hypot(e.clientX - o[0], e.clientY - o[1]);
    if (now > 0) zoom(was / now);
    dragged = true;
  } else {
    const scale = Math.max(box[2] / svg.clientWidth, box[3] / svg.clientHeight);
    box[0] -= (e.clientX - before[0]) * scale;
    box[1] -= (e.clientY - before[1]) * scale;
    travelled += Math.abs(e.clientX - before[0]) + Math.abs(e.clientY - before[1]);
    if (travelled > 6) dragged = true;
    svg.setAttribute('viewBox', box.join(' '));
  }
  fingers.set(e.pointerId, [e.clientX, e.clientY]);
});
['pointerup', 'pointercancel'].forEach(type => document.addEventListener(type, e => fingers.delete(e.pointerId)));
document.addEventListener('wheel', e => {
  if (!e.target.closest('#fr')) return;
  e.preventDefault();
  zoom(e.deltaY > 0 ? 1.15 : 0.87);
}, { passive: false });

document.addEventListener('change', e => {
  if (!('player' in e.target.dataset)) return;
  mapPlayer = e.target.value;
  e.target.blur();
  render();
});
document.addEventListener('click', e => {
  const d = e.target.closest('[data-dept],[data-map-ally],[data-mode],[data-zoom]')?.dataset;
  if (!d) return;
  if (d.zoom !== undefined) {
    if (d.zoom === '0') { box = FULL.split(' ').map(Number); render(); } else zoom(Number(d.zoom));
    return;
  }
  if (d.dept) { if (dragged) return; picked = picked === d.dept ? '' : d.dept; }
  else if (d.mode) mode = d.mode;
  else { mapAlly = mapAlly === d.mapAlly ? '' : d.mapAlly; mode = 'politique'; }
  render();
});
