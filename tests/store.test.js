import test from 'node:test';
import assert from 'node:assert/strict';
import { LibraryStore } from '../src/core/store.js';

function makeStore() {
  const store = new LibraryStore();
  store.state.folders = [
    { id: 'a', name: 'A', parentId: null, order: 0 },
    { id: 'b', name: 'B', parentId: 'a', order: 0 },
    { id: 'c', name: 'C', parentId: 'b', order: 0 },
    { id: 'd', name: 'D', parentId: 'a', order: 1 }
  ];
  store.state.maps = [
    { id: 'm1', name: 'Mapa 1', folderId: 'a', order: 0 },
    { id: 'm2', name: 'Mapa 2', folderId: 'b', order: 0 }
  ];
  return store;
}

test('inicia con estado de editor separado de la biblioteca', () => {
  const store = new LibraryStore();
  assert.equal(store.state.currentMapId, null);
  assert.deepEqual(store.state.editor.structures, []);
  assert.deepEqual(store.state.editor.markers, []);
});

test('obtiene hijos directos sin mezclar niveles', () => {
  const store = makeStore();
  assert.deepEqual(store.getChildren('a').map((f) => f.id), ['b', 'd']);
  assert.deepEqual(store.getChildren('b').map((f) => f.id), ['c']);
});

test('calcula todos los descendientes de una carpeta', () => {
  const store = makeStore();
  assert.deepEqual(new Set(store.getDescendantIds('a')), new Set(['b', 'c', 'd']));
});

test('una carpeta puede contener mapas y subcarpetas simultáneamente', () => {
  const store = makeStore();
  assert.equal(store.getChildren('a').length, 2);
  assert.equal(store.getMaps('a').length, 1);
});

test('seleccionar una carpeta inexistente produce error', () => {
  const store = makeStore();
  assert.throws(() => store.selectFolder('no-existe'), /no existe/);
});

test('cerrar un mapa limpia el estado del editor', () => {
  const store = makeStore();
  store.state.currentMapId = 'm1';
  store.state.editor.structures = [{ id: 's1' }];
  store.state.editor.markers = [{ id: 'p1' }];
  store.closeMap();
  assert.equal(store.state.currentMapId, null);
  assert.equal(store.state.editor.structures.length, 0);
  assert.equal(store.state.editor.markers.length, 0);
});
