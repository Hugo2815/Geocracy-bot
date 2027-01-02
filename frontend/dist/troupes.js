// Page "Troupes" : alliées pour tous, ennemies pour l'administrateur seulement. Jamais additionnées.
const UNITS = ['soldat', 'protecteur', 'convoyeur', 'archer', 'eclaireur', 'chevrier', 'heraut'];
const UNIT_NAMES = ['Soldat', 'Protecteur', 'Convoyeur', 'Archer', 'Éclaireur', 'Chevrier', 'Héraut'];
let army = null, armyError = '';

async function loadArmy() {
  if (!token) return;
  try { army = await api('troupes'); armyError = ''; } catch (e) { army = null; armyError = e.message; }
  if (page === 'Troupes') render();
}

const fr = n => n === null || n === undefined ? '—' : Number(n).toLocaleString('fr-FR');
const day = v => v ? esc(String(v).slice(0, 10).split('-').reverse().join('/')) : '—';
const totals = list => stats(UNITS.map((u, i) => [fr(list.reduce((sum, p) => sum + Number(p.unites[u] || 0), 0)), UNIT_NAMES[i]]));

function allies(list) {
  if (!list.length) return '<div class="item">Aucune troupe alliée reçue.</div>';
  return '<p class="muted">' + list.length + ' joueur(s)</p>' + totals(list)
    + table(['Joueur', ...UNIT_NAMES, 'Mise à jour'], list.map(p => [esc(p.joueur), ...UNITS.map(u => fr(p.unites[u])), day(p.date)]));
}

function enemies(list) {
  if (!list.length) return '<div class="item">Aucun relevé ennemi reçu.</div>';
  const power = list.reduce((sum, p) => sum + Number(p.puissance || 0), 0);
  const sorted = [...list].sort((a, b) => Number(b.puissance || 0) - Number(a.puissance || 0));
  return '<p class="muted">' + list.length + ' joueur(s), puissance connue : ' + fr(power) + '. Les quantités illisibles ne sont pas comptées.</p>' + totals(list)
    + table(['Joueur', 'Alliance', 'Puissance', ...UNIT_NAMES, 'Relevé'], sorted.map(p => [esc(p.joueur), esc(p.alliance), fr(p.puissance), ...UNITS.map(u => fr(p.unites[u])), day(p.date)]));
}

function troops() {
  if (!army) return '<div class="item">' + esc(armyError || 'Chargement…') + '</div>';
  if (!army.updated) return '<div class="item">En attente du premier envoi du bot.</div>';
  return '<p class="muted">Dernier envoi : ' + new Date(army.updated * 1000).toLocaleString('fr-FR') + '</p>'
    + '<h3>Troupes de l’alliance</h3>' + allies(army.allies)
    + (role === 'admin' && army.ennemis ? '<h3>Troupes ennemies</h3>' + enemies(army.ennemis) : '');
}

const viewBeforeTroops = view;
view = () => page === 'Troupes' ? troops() : viewBeforeTroops();
pages.splice(pages.indexOf('Territoires') + 1, 0, 'Troupes');
document.querySelector('nav [data-page="Territoires"]')?.insertAdjacentHTML('afterend', '<button data-page="Troupes">Troupes</button>');
document.addEventListener('click', e => { if (e.target.closest('[data-page="Troupes"]')) loadArmy(); });
// Un changement de compte ne doit jamais réafficher les données du compte précédent.
document.addEventListener('click', e => { if (e.target.closest('[data-out]')) army = null; });
setInterval(() => { if (page === 'Troupes') loadArmy(); }, 60000);
