import { createId } from './id.js';
import { loadState, saveState } from './storage.js';

function sortByOrder(items) {
  return [...items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'es'));
}

export class LibraryStore {
  constructor({ storage } = {}) {
    this.storage = storage ?? globalThis.localStorage;
    this.state = loadState(this.storage);
    this.listeners = new Set();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit() {
    saveState(this.state, this.storage);
    for (const listener of this.listeners) listener(this.getSnapshot());
  }

  getSnapshot() {
    return structuredClone(this.state);
  }

  getFolder(folderId) {
    return this.state.folders.find((folder) => folder.id === folderId) ?? null;
  }

  getMap(mapId) {
    return this.state.maps.find((map) => map.id === mapId) ?? null;
  }

  getChildren(parentId = null) {
    return sortByOrder(this.state.folders.filter((folder) => folder.parentId === parentId));
  }

  getMaps(folderId = null) {
    return sortByOrder(this.state.maps.filter((map) => map.folderId === folderId));
  }

  getDescendantIds(folderId) {
    const ids = new Set();
    const visit = (id) => {
      for (const child of this.getChildren(id)) {
        if (!ids.has(child.id)) {
          ids.add(child.id);
          visit(child.id);
        }
      }
    };
    visit(folderId);
    return [...ids];
  }

  createFolder(name, parentId = null) {
    const cleanName = name.trim();
    if (!cleanName) throw new Error('El nombre de la carpeta no puede estar vacío.');
    if (parentId && !this.getFolder(parentId)) throw new Error('La carpeta padre no existe.');

    const siblings = this.getChildren(parentId);
    const folder = {
      id: createId('folder'),
      name: cleanName,
      parentId,
      order: siblings.length,
      createdAt: new Date().toISOString()
    };

    this.state.folders.push(folder);
    this.state.selectedFolderId = folder.id;
    this.emit();
    return folder;
  }

  renameFolder(folderId, name) {
    const folder = this.getFolder(folderId);
    if (!folder) throw new Error('La carpeta no existe.');
    const cleanName = name.trim();
    if (!cleanName) throw new Error('El nombre de la carpeta no puede estar vacío.');
    folder.name = cleanName;
    this.emit();
  }

  moveFolder(folderId, newParentId = null) {
    const folder = this.getFolder(folderId);
    if (!folder) throw new Error('La carpeta no existe.');
    if (folderId === newParentId) throw new Error('Una carpeta no puede contenerse a sí misma.');
    if (newParentId && !this.getFolder(newParentId)) throw new Error('La carpeta destino no existe.');

    const descendants = new Set(this.getDescendantIds(folderId));
    if (newParentId && descendants.has(newParentId)) {
      throw new Error('No se puede mover una carpeta dentro de una de sus subcarpetas.');
    }

    folder.parentId = newParentId;
    folder.order = this.getChildren(newParentId).filter((item) => item.id !== folderId).length;
    this.emit();
  }

  deleteFolder(folderId) {
    if (!this.getFolder(folderId)) return;
    const ids = new Set([folderId, ...this.getDescendantIds(folderId)]);
    this.state.folders = this.state.folders.filter((folder) => !ids.has(folder.id));
    this.state.maps = this.state.maps.filter((map) => !ids.has(map.folderId));
    if (ids.has(this.state.selectedFolderId)) this.state.selectedFolderId = null;
    this.emit();
  }

  selectFolder(folderId = null) {
    if (folderId !== null && !this.getFolder(folderId)) throw new Error('La carpeta no existe.');
    this.state.selectedFolderId = folderId;
    this.emit();
  }

  createMap(name, folderId = this.state.selectedFolderId) {
    const cleanName = name.trim();
    if (!cleanName) throw new Error('El nombre del mapa no puede estar vacío.');
    if (folderId && !this.getFolder(folderId)) throw new Error('La carpeta no existe.');

    const siblings = this.getMaps(folderId);
    const map = {
      id: createId('map'),
      name: cleanName,
      folderId,
      order: siblings.length,
      imageOriginal: null,
      imageEdited: null,
      visualPreferences: { markerStyle: 'outline' },
      gameConfig: { timerDefault: true },
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    };

    this.state.maps.push(map);
    this.emit();
    return map;
  }

  renameMap(mapId, name) {
    const map = this.getMap(mapId);
    if (!map) throw new Error('El mapa no existe.');
    const cleanName = name.trim();
    if (!cleanName) throw new Error('El nombre del mapa no puede estar vacío.');
    map.name = cleanName;
    map.updatedAt = new Date().toISOString();
    this.emit();
  }

  moveMap(mapId, folderId = null) {
    const map = this.getMap(mapId);
    if (!map) throw new Error('El mapa no existe.');
    if (folderId && !this.getFolder(folderId)) throw new Error('La carpeta destino no existe.');
    map.folderId = folderId;
    map.order = this.getMaps(folderId).filter((item) => item.id !== mapId).length;
    map.updatedAt = new Date().toISOString();
    this.emit();
  }

  deleteMap(mapId) {
    this.state.maps = this.state.maps.filter((map) => map.id !== mapId);
    this.emit();
  }

  seedDemo() {
    if (this.state.folders.length || this.state.maps.length) return;

    const equino = this.createFolder('Equino');
    const toracico = this.createFolder('Miembro torácico', equino.id);
    const huesos = this.createFolder('Huesos', toracico.id);
    const humero = this.createFolder('Húmero', huesos.id);
    this.createMap('Húmero, vista anterior', humero.id);
    this.createMap('Húmero, vista posterior', humero.id);
    this.selectFolder(humero.id);
  }
}
