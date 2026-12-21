import test from 'node:test';
import assert from 'node:assert/strict';
import { LibraryStore } from '../src/core/store.js';

class MemoryStorage {
  constructor() { this.data = new Map(); }
  getItem(key) { return this.data.get(key) ?? null; }
  setItem(key, value) { this.data.set(key, String(value)); }
}

function createStore() {
  return new LibraryStore({ storage: new MemoryStorage() });
}

test('crea carpetas anidadas sin límite rígido', () => {
  const store = createStore();
  let parent = null;
  for (let i = 0; i < 12; i += 1) {
    parent = store.createFolder(`Nivel ${i + 1}`, parent).id;
  }
  assert.equal(store.state.folders.length, 12);
  assert.equal(store.getFolder(parent).name, 'Nivel 12');
});

test('una carpeta puede contener subcarpetas y mapas simultáneamente', () => {
  const store = createStore();
  const root = store.createFolder('Equino');
  store.createFolder('Huesos', root.id);
  store.createMap('Miembro torácico', root.id);
  assert.equal(store.getChildren(root.id).length, 1);
  assert.equal(store.getMaps(root.id).length, 1);
});

test('impide ciclos al mover carpetas', () => {
  const store = createStore();
  const a = store.createFolder('A');
  const b = store.createFolder('B', a.id);
  const c = store.createFolder('C', b.id);
  assert.throws(() => store.moveFolder(a.id, c.id), /subcarpetas/);
});

test('mueve mapas entre carpetas', () => {
  const store = createStore();
  const a = store.createFolder('A');
  const b = store.createFolder('B');
  const map = store.createMap('Húmero', a.id);
  store.moveMap(map.id, b.id);
  assert.equal(store.getMap(map.id).folderId, b.id);
});

test('elimina en cascada subcarpetas y mapas', () => {
  const store = createStore();
  const a = store.createFolder('A');
  const b = store.createFolder('B', a.id);
  store.createMap('Uno', a.id);
  store.createMap('Dos', b.id);
  store.deleteFolder(a.id);
  assert.equal(store.state.folders.length, 0);
  assert.equal(store.state.maps.length, 0);
});

test('persiste el estado y lo recupera', () => {
  const storage = new MemoryStorage();
  const storeA = new LibraryStore({ storage });
  const folder = storeA.createFolder('Persistente');
  storeA.createMap('Mapa persistente', folder.id);

  const storeB = new LibraryStore({ storage });
  assert.equal(storeB.state.folders.length, 1);
  assert.equal(storeB.state.maps.length, 1);
  assert.equal(storeB.state.maps[0].name, 'Mapa persistente');
});
