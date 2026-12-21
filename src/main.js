import './styles/app.css';
import { LibraryStore } from './core/store.js';
import { renderLibrary } from './modules/libraryView.js';

const root = document.querySelector('#app');
const store = new LibraryStore();

const render = () => renderLibrary(root, store);
store.subscribe(render);
root.innerHTML = '<div style="padding:32px;color:#cfd6e8">Cargando VetAnatoPlay…</div>';

try {
  await store.init();
  render();
} catch (error) {
  console.error(error);
  root.innerHTML = `<div style="padding:32px;color:#fff"><h2>No se pudo iniciar VetAnatoPlay</h2><p>${error.message}</p></div>`;
}
