// Page "Villes" : un point par commune sur une vraie carte, recherches, liste et export CSV.
// Coordonnées : geo.api.gouv.fr. Fond : OpenStreetMap.
const LEAFLET = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
const communes = new Map();
const query = { ville: '', joueur: '', alliance: '', dept: '' };
let cityMap = null, dots = null, refit = true, shown = [];

const root = document.createElement('div');
root.innerHTML = '<div class="bar">'
  + '<input data-q="ville" placeholder="Rechercher une ville" aria-label="Rechercher une ville">'
  + '<input data-q="joueur" placeholder="Rechercher un pseudo" aria-label="Rechercher un pseudo">'
  + '<select data-q="alliance" aria-label="Alliance"></select><select data-q="dept" aria-label="Département"></select>'
  + '<button data-city="reset">Réinitialiser</button><button data-city="csv">Exporter CSV</button></div>'
  + '<p class="muted" id="city-count"></p><div id="city-map" style="height:65vh;border:1px solid var(--line);border-radius:6px;background:#0b1413"></div>'
  + '<div class="legend" id="city-legend" style="margin-top:10px"></div><div id="city-list"></div>';

document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="' + LEAFLET + 'leaflet.min.css">'
  + '<style>#city-map .leaflet-tile{filter:invert(1) hue-rotate(180deg) brightness(.85) saturate(.5)}#city-map{isolation:isolate}.leaflet-popup-content-wrapper,.leaflet-popup-tip{background:var(--panel);color:var(--text)}</style>');
const script = document.createElement('script');
script.src = LEAFLET + 'leaflet.min.js';
script.onload = () => { if (page === 'Villes') render(); };
document.head.appendChild(script);

const cityKey = name => plain(String(name ?? '').replace(/\bste\b\.?/gi, 'sainte').replace(/\bst\b\.?/gi, 'saint'));
const codeOf = t => { try { return deptCode(t.dept); } catch (e) { return ''; } };

function loadDept(code) {
  if (!code || communes.has(code)) return;
  communes.set(code, null);
  fetch('https://geo.api.gouv.fr/departements/' + code + '/communes?fields=nom,centre')
    .then(r => r.ok ? r.json() : [])
    .then(list => communes.set(code, new Map(list.map(c => [cityKey(c.nom), [c.centre.coordinates[1], c.centre.coordinates[0]]]))))
    .catch(() => communes.delete(code))
    .finally(() => { if (page === 'Villes') update(); });
}

const position = t => communes.get(codeOf(t))?.get(cityKey(t.ville));

function options(key, label, values) {
  const select = root.querySelector('[data-q="' + key + '"]');
  if (document.activeElement === select) return;
  select.innerHTML = '<option value="">' + label + '</option>' + values.map(v => '<option' + (query[key] === v ? ' selected' : '') + '>' + esc(v) + '</option>').join('');
}

function update() {
  const all = active();
  options('alliance', 'Toutes les alliances', group(all, ally).map(g => g[0]));
  options('dept', 'Tous les départements', group(all, t => String(t.dept || '')).map(g => g[0]).sort());
  shown = all.filter(t => plain(t.ville).includes(plain(query.ville)) && plain(t.joueur).includes(plain(query.joueur))
    && (!query.alliance || ally(t) === query.alliance) && (!query.dept || String(t.dept) === query.dept));
  shown.forEach(t => loadDept(codeOf(t)));
  const placed = shown.filter(position);
  const pending = [...communes.values()].includes(null);
  $('#city-count').textContent = shown.length + ' ville(s), ' + group(shown, t => t.joueur).length + ' joueur(s), ' + placed.length + ' sur la carte'
    + (pending ? ' (localisation en cours…)' : shown.length - placed.length ? ', ' + (shown.length - placed.length) + ' non localisée(s)' : '');
  $('#city-legend').innerHTML = group(shown, ally).map(g => '<button data-city-ally="' + esc(g[0]) + '">' + tag(g[0]) + ' ' + g[1].length + '</button>').join('');
  $('#city-list').innerHTML = table(['Ville', 'Alliance', 'Joueur', 'Département'], shown.slice(0, 500).map(t => [
    '<button data-city-id="' + esc(t.id) + '">' + esc(t.ville) + '</button>', tag(ally(t)), esc(t.joueur), esc(t.dept)]));
  if (!window.L) return;
  if (!cityMap) {
    cityMap = L.map('city-map', { preferCanvas: true }).setView([46.6, 2.4], 5);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(cityMap);
    dots = L.layerGroup().addTo(cityMap);
  }
  cityMap.invalidateSize();
  dots.clearLayers();
  placed.forEach(t => L.circleMarker(position(t), { radius: 7, color: '#0b1413', weight: 1.5, fillColor: color(ally(t)), fillOpacity: 0.95 })
    .bindPopup('<b>' + esc(t.ville) + '</b><br>' + esc(t.joueur || 'Propriétaire inconnu') + '<br>' + esc(ally(t))).addTo(dots));
  if (refit && placed.length && !pending) {
    cityMap.fitBounds(placed.map(position), { padding: [30, 30], maxZoom: 11 });
    refit = false;
  }
}

function exportCsv() {
  const cell = v => { let s = String(v ?? ''); if (/^[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
  const lines = [['Ville', 'Alliance', 'Joueur', 'Département'], ...shown.map(t => [t.ville, ally(t), t.joueur, t.dept])];
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\ufeff' + lines.map(l => l.map(cell).join(';')).join('\r\n')], { type: 'text/csv' }));
  link.download = 'geocracy-villes.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}

const renderBeforeCities = render;
render = () => {
  if (page !== 'Villes' || !$('#view')) return renderBeforeCities();
  $('h2').textContent = page;
  document.querySelectorAll('[data-page]').forEach(b => b.classList.toggle('on', b.dataset.page === page));
  if (root.parentNode !== $('#view')) $('#view').replaceChildren(root);
  update();
};
pages.splice(pages.indexOf('Territoires'), 0, 'Villes');
document.querySelector('nav [data-page="Territoires"]')?.insertAdjacentHTML('beforebegin', '<button data-page="Villes">Villes</button>');

function changed(e) {
  const key = e.target.dataset?.q;
  if (!key) return;
  query[key] = e.target.value;
  refit = true;
  update();
}
root.addEventListener('input', changed);
root.addEventListener('change', changed);
root.addEventListener('click', e => {
  const d = e.target.closest('button')?.dataset;
  if (!d) return;
  if (d.cityId !== undefined) {
    const town = shown.find(t => String(t.id) === d.cityId);
    const spot = town && position(town);
    if (spot && cityMap) {
      cityMap.setView(spot, 12);
      L.popup().setLatLng(spot).setContent('<b>' + esc(town.ville) + '</b><br>' + esc(town.joueur) + '<br>' + esc(ally(town))).openOn(cityMap);
      $('#city-map').scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    return;
  }
  if (d.cityAlly !== undefined) query.alliance = query.alliance === d.cityAlly ? '' : d.cityAlly;
  else if (d.city === 'reset') { Object.keys(query).forEach(k => query[k] = ''); root.querySelectorAll('input').forEach(i => i.value = ''); }
  else if (d.city === 'csv') return exportCsv();
  else return;
  refit = true;
  e.target.closest('button').blur();
  update();
});
