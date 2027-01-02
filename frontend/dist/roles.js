// Vue joueur : uniquement la carte et les territoires (le serveur bloque le reste).
const PLAYER_PAGES = ['Carte', 'Territoires'];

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
