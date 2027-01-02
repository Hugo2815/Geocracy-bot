// Vue joueur : carte, villes, territoires et troupes alliées (le serveur bloque le reste).
const PLAYER_PAGES = ['Carte', 'Villes', 'Territoires', 'Troupes'];

function applyRole() {
  if (role === 'admin' || !token) return;
  document.querySelectorAll('nav [data-page]').forEach(b => { if (!PLAYER_PAGES.includes(b.dataset.page)) b.remove(); });
  if (!PLAYER_PAGES.includes(page)) page = 'Carte';
  render();
}

const startBeforeRoles = start;
start = () => { startBeforeRoles(); applyRole(); };
const viewBeforeRoles = view;
view = () => role === 'admin' || PLAYER_PAGES.includes(page) ? viewBeforeRoles() : '';
applyRole();
