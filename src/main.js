import './styles/app.css';
import { LibraryStore } from './core/store.js';
import { renderLibrary } from './modules/libraryView.js';

const root = document.querySelector('#app');
const store = new LibraryStore();

if (!store.state.folders.length && !store.state.maps.length) {
  store.seedDemo();
}

const render = () => renderLibrary(root, store);
store.subscribe(render);
render();
