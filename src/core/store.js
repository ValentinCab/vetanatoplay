import {
  getStoredSession, getCurrentUser, isAdmin, signIn, signOut,
  selectTable, insertRow, updateRows, deleteRows,
  uploadStorageObject, fetchStorageObjectUrl, deleteStorageObjects, invokeFunction
} from './supabaseApi.js';
import { GameSession } from './gameEngine.js';

function sortByOrder(items) {
  return [...items].sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name, 'es'));
}

function mapFolder(row) {
  return {
    id: row.id,
    name: row.name,
    parentId: row.parent_id,
    order: row.display_order,
    isPublished: row.is_published,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapMap(row) {
  return {
    id: row.id,
    name: row.name,
    slug: row.slug,
    folderId: row.folder_id,
    imageOriginal: row.original_image_path,
    imageEdited: row.edited_image_path,
    visualPreferences: row.visual_preferences,
    gameConfig: row.game_config,
    isPublished: row.is_published,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function slugify(value) {
  const base = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'mapa';
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}

export class LibraryStore {
  constructor() {
    this.state = {
      selectedFolderId: null,
      folders: [],
      maps: [],
      session: getStoredSession(),
      user: null,
      isAdmin: false,
      loading: true,
      currentMapId: null,
      currentView: 'library',
      editor: {
        structures: [],
        markers: [],
        relations: [],
        relationMarkers: [],
        imageUrl: null,
        loading: false
      }
    };
    this.listeners = new Set();
    this.gameSession = null;
  }

  async init() {
    if (this.state.session) {
      this.state.user = await getCurrentUser(this.state.session);
      this.state.session = getStoredSession();
      this.state.isAdmin = this.state.user ? await isAdmin(this.state.session) : false;
    }
    await this.reload();
    this.state.loading = false;
    this.emit();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  emit() {
    for (const listener of this.listeners) listener(this.getSnapshot());
  }

  getSnapshot() {
    return structuredClone(this.state);
  }

  async reload() {
    const session = this.state.isAdmin ? this.state.session : null;
    const [folders, maps] = await Promise.all([
      selectTable('folders', 'select=*&order=display_order.asc,name.asc', session),
      selectTable('maps', 'select=*&order=created_at.asc', session)
    ]);
    this.state.folders = (folders ?? []).map(mapFolder);
    this.state.maps = (maps ?? []).map(mapMap);
    if (this.state.selectedFolderId && !this.getFolder(this.state.selectedFolderId)) {
      this.state.selectedFolderId = null;
    }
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

  requireAdmin() {
    if (!this.state.isAdmin || !this.state.session) throw new Error('Iniciá sesión como administrador para editar.');
  }

  async login(email, password) {
    this.state.session = await signIn(email, password);
    this.state.user = await getCurrentUser(this.state.session);
    this.state.isAdmin = this.state.user ? await isAdmin(this.state.session) : false;
    if (!this.state.isAdmin) {
      signOut();
      this.state.session = null;
      this.state.user = null;
      throw new Error('Este usuario no tiene permisos de administrador.');
    }
    await this.reload();
    this.emit();
  }

  async logout() {
    signOut();
    this.state.session = null;
    this.state.user = null;
    this.state.isAdmin = false;
    this.state.selectedFolderId = null;
    await this.reload();
    this.emit();
  }

  selectFolder(folderId = null) {
    if (folderId !== null && !this.getFolder(folderId)) throw new Error('La carpeta no existe.');
    this.state.selectedFolderId = folderId;
    this.emit();
  }

  async createFolder(name, parentId = null) {
    this.requireAdmin();
    const cleanName = name.trim();
    if (!cleanName) throw new Error('El nombre de la carpeta no puede estar vacío.');
    if (parentId && !this.getFolder(parentId)) throw new Error('La carpeta padre no existe.');
    const row = await insertRow('folders', {
      name: cleanName,
      parent_id: parentId,
      display_order: this.getChildren(parentId).length,
      is_published: false
    }, this.state.session);
    this.state.folders.push(mapFolder(row));
    this.state.selectedFolderId = row.id;
    this.emit();
    return row;
  }

  async renameFolder(folderId, name) {
    this.requireAdmin();
    const folder = this.getFolder(folderId);
    if (!folder) throw new Error('La carpeta no existe.');
    const cleanName = name.trim();
    if (!cleanName) throw new Error('El nombre de la carpeta no puede estar vacío.');
    await updateRows('folders', `id=eq.${folderId}`, { name: cleanName }, this.state.session);
    folder.name = cleanName;
    this.emit();
  }

  async moveFolder(folderId, newParentId = null) {
    this.requireAdmin();
    const folder = this.getFolder(folderId);
    if (!folder) throw new Error('La carpeta no existe.');
    if (folderId === newParentId) throw new Error('Una carpeta no puede contenerse a sí misma.');
    if (newParentId && !this.getFolder(newParentId)) throw new Error('La carpeta destino no existe.');
    const descendants = new Set(this.getDescendantIds(folderId));
    if (newParentId && descendants.has(newParentId)) throw new Error('No se puede mover una carpeta dentro de una de sus subcarpetas.');
    const order = this.getChildren(newParentId).filter((item) => item.id !== folderId).length;
    await updateRows('folders', `id=eq.${folderId}`, { parent_id: newParentId, display_order: order }, this.state.session);
    folder.parentId = newParentId;
    folder.order = order;
    this.emit();
  }

  async deleteFolder(folderId) {
    this.requireAdmin();
    await deleteRows('folders', `id=eq.${folderId}`, this.state.session);
    await this.reload();
    this.emit();
  }

  async createMap(name, folderId = this.state.selectedFolderId) {
    this.requireAdmin();
    const cleanName = name.trim();
    if (!cleanName) throw new Error('El nombre del mapa no puede estar vacío.');
    if (folderId && !this.getFolder(folderId)) throw new Error('La carpeta no existe.');
    const row = await insertRow('maps', {
      name: cleanName,
      slug: slugify(cleanName),
      folder_id: folderId,
      visual_preferences: { markerStyle: 'outline' },
      game_config: { timerDefault: true },
      is_published: false
    }, this.state.session);
    this.state.maps.push(mapMap(row));
    this.emit();
    return row;
  }

  async renameMap(mapId, name) {
    this.requireAdmin();
    const map = this.getMap(mapId);
    if (!map) throw new Error('El mapa no existe.');
    const cleanName = name.trim();
    if (!cleanName) throw new Error('El nombre del mapa no puede estar vacío.');
    await updateRows('maps', `id=eq.${mapId}`, { name: cleanName }, this.state.session);
    map.name = cleanName;
    this.emit();
  }

  async moveMap(mapId, folderId = null) {
    this.requireAdmin();
    const map = this.getMap(mapId);
    if (!map) throw new Error('El mapa no existe.');
    if (folderId && !this.getFolder(folderId)) throw new Error('La carpeta destino no existe.');
    await updateRows('maps', `id=eq.${mapId}`, { folder_id: folderId }, this.state.session);
    map.folderId = folderId;
    this.emit();
  }

  async deleteMap(mapId) {
    this.requireAdmin();
    await deleteRows('maps', `id=eq.${mapId}`, this.state.session);
    this.state.maps = this.state.maps.filter((map) => map.id !== mapId);
    this.emit();
  }

  async openMap(mapId) {
    const map = this.getMap(mapId);
    if (!map) throw new Error('El mapa no existe.');
    this.state.currentMapId = mapId;
    this.state.currentView = this.state.isAdmin ? 'editor' : 'gameSetup';
    this.state.editor.loading = true;
    this.emit();

    const session = this.state.isAdmin ? this.state.session : null;
    const structures = await selectTable('structures', `select=*&map_id=eq.${mapId}&order=display_order.asc,name.asc`, session);
    const structureIds = (structures ?? []).map((item) => item.id);
    let markers = [];
    if (structureIds.length) {
      const filter = structureIds.map((id) => `structure_id.eq.${id}`).join(',');
      markers = await selectTable('markers', `select=*&or=(${filter})&order=display_order.asc`, session);
    }

    const relations = await selectTable('anatomical_relations', `select=*&map_id=eq.${mapId}&order=created_at.asc`, session);
    let relationMarkers = [];
    if ((relations ?? []).length) {
      const filter = relations.map((r) => `relation_id.eq.${r.id}`).join(',');
      relationMarkers = await selectTable('relation_markers', `select=*&or=(${filter})`, session);
    }

    if (this.state.editor.imageUrl) URL.revokeObjectURL(this.state.editor.imageUrl);
    const imagePath = map.imageEdited || map.imageOriginal;
    let imageUrl = null;
    if (imagePath) imageUrl = await fetchStorageObjectUrl('map-images', imagePath, session);

    this.state.editor = {
      structures: structures ?? [],
      markers: markers ?? [],
      relations: relations ?? [],
      relationMarkers: relationMarkers ?? [],
      imageUrl,
      loading: false
    };
    this.emit();
  }

  closeMap() {
    if (this.state.editor.imageUrl) URL.revokeObjectURL(this.state.editor.imageUrl);
    this.state.currentMapId = null;
    this.state.currentView = 'library';
    this.gameSession = null;
    this.state.editor = { structures: [], markers: [], relations: [], relationMarkers: [], imageUrl: null, loading: false };
    this.emit();
  }

  startGame(mode, timerEnabled = true) {
    const map = this.getMap(this.state.currentMapId);
    if (!map) throw new Error('El mapa no está abierto.');
    this.gameSession = new GameSession({
      mode,
      structures: this.state.editor.structures,
      markers: this.state.editor.markers,
      relations: this.state.editor.relations,
      relationMarkers: this.state.editor.relationMarkers,
      timerEnabled
    });
    this.state.currentView = 'game';
    this.emit();
  }

  finishGame() {
    if (!this.gameSession?.done) return;
    this.state.currentView = 'results';
    this.emit();
  }

  backToGameSetup() {
    this.gameSession = null;
    this.state.currentView = 'gameSetup';
    this.emit();
  }

  async fetchLeaderboard() {
    if (!this.gameSession) return [];
    const timed = this.gameSession.timerEnabled ? 'true' : 'false';
    const order = this.gameSession.timerEnabled
      ? 'accuracy_percent.desc,elapsed_ms.asc'
      : 'accuracy_percent.desc,submitted_at.asc';
    return selectTable(
      'game_results',
      `select=player_name,accuracy_percent,elapsed_ms,submitted_at&map_id=eq.${this.state.currentMapId}&mode=eq.${this.gameSession.mode}&timer_enabled=eq.${timed}&order=${order}&limit=10`,
      null
    );
  }

  async submitCurrentResult(playerName) {
    if (!this.gameSession?.done) throw new Error('La partida todavía no terminó.');
    const result = this.gameSession.result();
    return invokeFunction('submit-result', {
      mapId: this.state.currentMapId,
      mode: result.mode,
      playerName,
      elapsedMs: result.elapsedMs,
      timerEnabled: result.timerEnabled,
      correctFirstTry: result.correctFirstTry,
      incorrectAttempts: result.incorrectAttempts,
      greenCount: result.greenCount,
      yellowCount: result.yellowCount,
      redCount: result.redCount,
      totalItems: result.totalItems
    });
  }

  async uploadOriginalImage(mapId, file) {
    this.requireAdmin();
    const map = this.getMap(mapId);
    if (!map) throw new Error('El mapa no existe.');
    if (!file?.type?.startsWith('image/')) throw new Error('Seleccioná un archivo de imagen válido.');

    const ext = (file.name.split('.').pop() || 'img').toLowerCase().replace(/[^a-z0-9]/g, '') || 'img';
    const path = `${mapId}/original.${ext}`;
    await uploadStorageObject('map-images', path, file, this.state.session, { upsert: true });
    await updateRows('maps', `id=eq.${mapId}`, {
      original_image_path: path,
      edited_image_path: null
    }, this.state.session);

    map.imageOriginal = path;
    map.imageEdited = null;
    if (this.state.editor.imageUrl) URL.revokeObjectURL(this.state.editor.imageUrl);
    this.state.editor.imageUrl = await fetchStorageObjectUrl('map-images', path, this.state.session);
    this.emit();
  }

  async saveEditedImage(mapId, blob) {
    this.requireAdmin();
    const map = this.getMap(mapId);
    if (!map) throw new Error('El mapa no existe.');
    const path = `${mapId}/edited.png`;
    await uploadStorageObject('map-images', path, blob, this.state.session, { upsert: true });
    await updateRows('maps', `id=eq.${mapId}`, { edited_image_path: path }, this.state.session);
    map.imageEdited = path;
    if (this.state.editor.imageUrl) URL.revokeObjectURL(this.state.editor.imageUrl);
    this.state.editor.imageUrl = await fetchStorageObjectUrl('map-images', path, this.state.session);
    this.emit();
  }

  async restoreOriginalImage(mapId) {
    this.requireAdmin();
    const map = this.getMap(mapId);
    if (!map?.imageOriginal) throw new Error('No hay una imagen original guardada.');
    if (map.imageEdited) {
      try { await deleteStorageObjects('map-images', [map.imageEdited], this.state.session); } catch {}
    }
    await updateRows('maps', `id=eq.${mapId}`, { edited_image_path: null }, this.state.session);
    map.imageEdited = null;
    if (this.state.editor.imageUrl) URL.revokeObjectURL(this.state.editor.imageUrl);
    this.state.editor.imageUrl = await fetchStorageObjectUrl('map-images', map.imageOriginal, this.state.session);
    this.emit();
  }

  async setMapPublished(mapId, published) {
    this.requireAdmin();
    const map = this.getMap(mapId);
    if (!map) throw new Error('El mapa no existe.');

    if (published && map.folderId) {
      const ids = [];
      let folder = this.getFolder(map.folderId);
      while (folder) {
        ids.push(folder.id);
        folder = folder.parentId ? this.getFolder(folder.parentId) : null;
      }
      for (const id of ids) {
        await updateRows('folders', `id=eq.${id}`, { is_published: true }, this.state.session);
        const local = this.getFolder(id);
        if (local) local.isPublished = true;
      }
    }

    await updateRows('maps', `id=eq.${mapId}`, { is_published: published }, this.state.session);
    map.isPublished = published;
    this.emit();
  }

  async updateStructure(structureId, patch) {
    this.requireAdmin();
    const structure = this.state.editor.structures.find((item) => item.id === structureId);
    if (!structure) throw new Error('La estructura no existe.');
    const dbPatch = {};
    if (patch.name !== undefined) dbPatch.name = patch.name.trim();
    if (patch.synonyms !== undefined) dbPatch.synonyms = patch.synonyms;
    if (patch.notes !== undefined) dbPatch.notes = patch.notes || null;
    if (patch.category !== undefined) dbPatch.category = patch.category || null;
    if (dbPatch.name !== undefined && !dbPatch.name) throw new Error('El nombre no puede estar vacío.');
    const rows = await updateRows('structures', `id=eq.${structureId}`, dbPatch, this.state.session);
    Object.assign(structure, rows?.[0] ?? dbPatch);
    this.emit();
  }

  async deleteStructure(structureId) {
    this.requireAdmin();
    await deleteRows('structures', `id=eq.${structureId}`, this.state.session);
    this.state.editor.structures = this.state.editor.structures.filter((item) => item.id !== structureId);
    this.state.editor.markers = this.state.editor.markers.filter((item) => item.structure_id !== structureId);
    this.emit();
  }

  async createRelation(mapId, muscleStructureId, relationType, targetStructureId = null, label = '') {
    this.requireAdmin();
    if (!['origin', 'insertion'].includes(relationType)) throw new Error('Tipo de relación inválido.');
    const relation = await insertRow('anatomical_relations', {
      map_id: mapId,
      muscle_structure_id: muscleStructureId,
      relation_type: relationType,
      target_structure_id: targetStructureId,
      label: label.trim() || null
    }, this.state.session);
    this.state.editor.relations.push(relation);
    this.emit();
    return relation;
  }

  async toggleRelationMarker(relationId, markerId) {
    this.requireAdmin();
    const existing = this.state.editor.relationMarkers.find(
      (item) => item.relation_id === relationId && item.marker_id === markerId
    );
    if (existing) {
      await deleteRows('relation_markers', `relation_id=eq.${relationId}&marker_id=eq.${markerId}`, this.state.session);
      this.state.editor.relationMarkers = this.state.editor.relationMarkers.filter(
        (item) => !(item.relation_id === relationId && item.marker_id === markerId)
      );
    } else {
      const row = await insertRow('relation_markers', {
        relation_id: relationId,
        marker_id: markerId
      }, this.state.session);
      this.state.editor.relationMarkers.push(row);
    }
    this.emit();
  }

  async deleteRelation(relationId) {
    this.requireAdmin();
    await deleteRows('anatomical_relations', `id=eq.${relationId}`, this.state.session);
    this.state.editor.relations = this.state.editor.relations.filter((item) => item.id !== relationId);
    this.state.editor.relationMarkers = this.state.editor.relationMarkers.filter((item) => item.relation_id !== relationId);
    this.emit();
  }

  async createStructureWithMarker(mapId, name, x, y) {
    this.requireAdmin();
    const cleanName = name.trim();
    if (!cleanName) throw new Error('El nombre de la estructura no puede estar vacío.');
    const structure = await insertRow('structures', {
      map_id: mapId,
      name: cleanName,
      display_order: this.state.editor.structures.length
    }, this.state.session);
    const marker = await insertRow('markers', {
      structure_id: structure.id,
      x,
      y,
      display_order: 0
    }, this.state.session);
    this.state.editor.structures.push(structure);
    this.state.editor.markers.push(marker);
    this.emit();
    return { structure, marker };
  }

  async addMarkerToStructure(structureId, x, y) {
    this.requireAdmin();
    const count = this.state.editor.markers.filter((m) => m.structure_id === structureId).length;
    const marker = await insertRow('markers', {
      structure_id: structureId,
      x,
      y,
      display_order: count
    }, this.state.session);
    this.state.editor.markers.push(marker);
    this.emit();
    return marker;
  }

  async moveMarker(markerId, x, y) {
    this.requireAdmin();
    const marker = this.state.editor.markers.find((item) => item.id === markerId);
    if (!marker) throw new Error('El marcador no existe.');
    await updateRows('markers', `id=eq.${markerId}`, { x, y }, this.state.session);
    marker.x = x;
    marker.y = y;
    this.emit();
  }

  async setMarkerLine(markerId, lineEnd = null) {
    this.requireAdmin();
    const marker = this.state.editor.markers.find((item) => item.id === markerId);
    if (!marker) throw new Error('El marcador no existe.');
    const patch = lineEnd
      ? { line_end_x: lineEnd.x, line_end_y: lineEnd.y }
      : { line_end_x: null, line_end_y: null };
    await updateRows('markers', `id=eq.${markerId}`, patch, this.state.session);
    marker.line_end_x = patch.line_end_x;
    marker.line_end_y = patch.line_end_y;
    this.emit();
  }

  async deleteMarker(markerId) {
    this.requireAdmin();
    await deleteRows('markers', `id=eq.${markerId}`, this.state.session);
    this.state.editor.markers = this.state.editor.markers.filter((item) => item.id !== markerId);
    this.emit();
  }
}
