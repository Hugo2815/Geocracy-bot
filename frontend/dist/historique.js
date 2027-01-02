// Page "Historique" : évolution par alliance et derniers changements.
let past = null, pastError = '';

async function loadPast() {
  if (!token) return;
  try { past = await api('historique'); pastError = ''; } catch (e) { pastError = e.message; }
  if (page === 'Historique') render();
}

function chart(releves) {
  const days = [...new Set(releves.map(r => r.jour))].slice(-60);
  if (days.length < 2) return '<div class="item">La courbe apparaîtra après deux jours de relevés.</div>';
  const recent = releves.filter(r => days.includes(r.jour));
  const last = recent.filter(r => r.jour === days[days.length - 1]);
  const names = last.filter(r => r.alliance !== 'Sans alliance').sort((a, b) => b.total - a.total).slice(0, 8).map(r => r.alliance);
  const max = Math.max(1, ...recent.filter(r => names.includes(r.alliance)).map(r => r.total));
  const lines = names.map(name => {
    const points = days.map((d, i) => {
      const found = recent.find(r => r.jour === d && r.alliance === name);
      return (i * 800 / (days.length - 1)).toFixed(1) + ',' + (210 - (found ? found.total : 0) * 200 / max).toFixed(1);
    }).join(' ');
    return '<polyline fill="none" stroke="' + color(name) + '" stroke-width="3" points="' + points + '"/>';
  }).join('');
  return '<p class="muted">Territoires par alliance, du ' + esc(days[0]) + ' au ' + esc(days[days.length - 1]) + ' (maximum : ' + max + ')</p>'
    + '<svg viewBox="0 0 800 220" style="width:100%;height:auto" role="img" aria-label="Évolution des territoires">' + lines + '</svg>'
    + '<div class="legend">' + names.map(tag).join(' ') + '</div>';
}

function history() {
  if (!past) return '<div class="item">' + esc(pastError || 'Chargement…') + '</div>';
  const warning = past.temporaire ? '<div class="item bad">Stockage temporaire : cet historique sera effacé au prochain redéploiement.</div>' : '';
  const events = past.changements.map(c => '<div class="item"><b>' + esc(c.ville) + '</b> (' + esc(c.dept) + ') : ' + esc(c.type)
    + '<br>' + esc([c.avant, c.apres].filter(Boolean).join(' → '))
    + '<br><small class="muted">' + new Date(c.date * 1000).toLocaleString('fr-FR') + ', synchronisation du bot</small></div>').join('');
  return warning + chart(past.releves) + '<h3>Derniers changements</h3>' + (events || '<div class="item">Aucun changement détecté pour le moment.</div>');
}

const viewBeforeHistory = view;
view = () => page === 'Historique' ? history() : viewBeforeHistory();
pages.splice(pages.indexOf('Missions'), 0, 'Historique');
const missionsTab = document.querySelector('nav [data-page="Missions"]');
if (missionsTab) missionsTab.insertAdjacentHTML('beforebegin', '<button data-page="Historique">Historique</button>');
document.addEventListener('click', e => { if (e.target.closest('[data-page="Historique"]')) loadPast(); });
setInterval(() => { if (page === 'Historique') loadPast(); }, 60000);
