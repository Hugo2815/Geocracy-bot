// Page "Carte" : départements colorés selon l'alliance dominante.
// Fond de carte : github.com/gregoiredavid/france-geojson
const GEO = 'https://raw.githubusercontent.com/gregoiredavid/france-geojson/master/departements-version-simplifiee.geojson';
let shapes = null, geoError = '', pickedDept = '', pickedAlly = '';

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

function carte() {
  if (!shapes) return '<div class="item">' + (geoError || 'Chargement de la carte…') + '</div>';
  const rows = active();
  if (!rows.length) return empty;
  const byDept = new Map();
  let unplaced = 0;
  rows.forEach(t => {
    const code = deptCode(t.dept);
    if (!shapes.some(s => s.code === code)) { unplaced++; return; }
    if (!byDept.has(code)) byDept.set(code, []);
    byDept.get(code).push(t);
  });
  const paths = shapes.map(s => {
    const list = byDept.get(s.code) || [];
    const ranking = group(list, ally);
    const named = ranking.filter(g => g[0] !== 'Sans alliance');
    let fill = '#253634', opacity = 1, label = 'aucun territoire connu';
    if (pickedAlly) {
      const n = list.filter(t => ally(t) === pickedAlly).length;
      if (n) { fill = color(pickedAlly); opacity = 0.35 + 0.65 * n / list.length; }
      label = n + ' territoire(s) sur ' + list.length + ' pour ' + pickedAlly;
    } else if (named.length) {
      const tie = named[1] && named[1][1].length === named[0][1].length;
      fill = tie ? '#f4f1e4' : color(named[0][0]);
      opacity = tie ? 1 : 0.35 + 0.65 * named[0][1].length / list.length;
      label = tie ? 'égalité' : named[0][0] + ' : ' + named[0][1].length + ' sur ' + list.length;
    } else if (list.length) {
      fill = '#5b6f6b';
      label = list.length + ' territoire(s) sans alliance';
    }
    const stroke = s.code === pickedDept ? '#fff' : '#14201f';
    return '<path data-dept="' + s.code + '" d="' + s.d + '" fill="' + fill + '" fill-opacity="' + opacity + '" stroke="' + stroke + '" stroke-width="' + (s.code === pickedDept ? 3 : 1) + '" style="cursor:pointer"><title>' + esc(s.code + ' ' + s.name + ', ' + label) + '</title></path>';
  }).join('');
  const legend = group(rows, ally).filter(g => g[0] !== 'Sans alliance').map(g =>
    '<button data-map-ally="' + esc(g[0]) + '" class="' + (pickedAlly === g[0] ? 'on' : '') + '">' + tag(g[0]) + ' ' + g[1].length + '</button>').join('');
  let detail = '<p class="muted">Touchez un département pour voir le détail.</p>';
  const shape = shapes.find(s => s.code === pickedDept);
  if (shape) {
    const list = byDept.get(pickedDept) || [];
    detail = '<h3>' + esc(shape.code + ' ' + shape.name) + '</h3>' + (list.length
      ? table(['Alliance', 'Territoires'], group(list, ally).map(g => [tag(g[0]), g[1].length]))
        + table(['Ville', 'Joueur', 'Alliance'], list.map(t => [esc(t.ville), esc(t.joueur), tag(ally(t))]))
      : '<p>Aucun territoire connu.</p>');
  }
  return '<p class="muted">Couleur : alliance dominante. Plus elle est vive, plus sa part est forte. Blanc : égalité. Touchez une alliance pour voir sa seule présence.</p>'
    + '<div class="legend">' + legend + '</div>'
    + '<svg viewBox="0 0 1035 1000" role="img" aria-label="Carte de France par département" style="display:block;width:100%;max-width:820px;height:auto">' + paths + '</svg>'
    + (unplaced ? '<p class="muted">' + unplaced + ' territoire(s) hors carte (département absent, non reconnu ou outre-mer).</p>' : '')
    + detail;
}

const baseView = view;
view = () => page === 'Carte' ? carte() : baseView();
pages.splice(1, 0, 'Carte');
const firstTab = document.querySelector('nav [data-page]');
if (firstTab) firstTab.insertAdjacentHTML('afterend', '<button data-page="Carte">Carte</button>');

document.addEventListener('click', e => {
  const dept = e.target.closest('[data-dept]');
  const button = e.target.closest('[data-map-ally]');
  if (dept) pickedDept = dept.dataset.dept;
  else if (button) pickedAlly = pickedAlly === button.dataset.mapAlly ? '' : button.dataset.mapAlly;
  else return;
  render();
});
