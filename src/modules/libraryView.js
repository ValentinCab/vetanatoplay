function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function folderTree(store, parentId = null, depth = 0) {
  return store.getChildren(parentId).map((folder) => {
    const selected = folder.id === store.state.selectedFolderId;
    return `
      <li class="tree-item">
        <button class="tree-row ${selected ? 'is-selected' : ''}" data-action="select-folder" data-id="${folder.id}" style="--depth:${depth}">
          <span class="tree-chevron">›</span><span class="tree-icon">▰</span><span>${escapeHtml(folder.name)}</span>
        </button>
        <ul>${folderTree(store, folder.id, depth + 1)}</ul>
      </li>`;
  }).join('');
}

function breadcrumb(store, folderId) {
  const parts = [];
  let current = folderId ? store.getFolder(folderId) : null;
  while (current) {
    parts.unshift(current);
    current = current.parentId ? store.getFolder(current.parentId) : null;
  }
  return parts;
}

function folderOptions(store, currentId = null, excludeIds = new Set()) {
  const rows = ['<option value="">Biblioteca raíz</option>'];
  const walk = (parentId = null, depth = 0) => {
    for (const folder of store.getChildren(parentId)) {
      if (!excludeIds.has(folder.id)) {
        const selected = folder.id === currentId ? 'selected' : '';
        rows.push(`<option value="${folder.id}" ${selected}>${'— '.repeat(depth)}${escapeHtml(folder.name)}</option>`);
      }
      walk(folder.id, depth + 1);
    }
  };
  walk();
  return rows.join('');
}

export function renderLibrary(root, store) {
  const folderId = store.state.selectedFolderId;
  const selectedFolder = folderId ? store.getFolder(folderId) : null;
  const folders = store.getChildren(folderId);
  const maps = store.getMaps(folderId);
  const crumbs = breadcrumb(store, folderId);
  const admin = store.state.isAdmin;

  root.innerHTML = `
    <div class="app-shell">
      <header class="topbar">
        <div class="brand">
          <div class="brand-mark">V</div>
          <div><strong>VetAnatoPlay</strong><small>Aprendizaje por imágenes interactivas</small></div>
        </div>
        <div class="topbar-actions" style="display:flex;align-items:center;gap:10px">
          <span class="phase-badge">${admin ? 'Administrador' : 'Visitante'}</span>
          <button class="button secondary" data-action="${admin ? 'logout' : 'login'}">${admin ? 'Cerrar sesión' : 'Administrar'}</button>
        </div>
      </header>

      <main class="workspace">
        <aside class="sidebar">
          <div class="sidebar-head">
            <div><span class="eyebrow">Biblioteca</span><h2>Contenido</h2></div>
            ${admin ? '<button class="icon-button" data-action="new-root-folder" title="Nueva carpeta raíz">＋</button>' : ''}
          </div>
          <button class="root-link ${folderId === null ? 'is-selected' : ''}" data-action="select-folder" data-id="">
            <span>⌂</span> Biblioteca raíz
          </button>
          <ul class="tree">${folderTree(store)}</ul>
        </aside>

        <section class="content-panel">
          <div class="content-toolbar">
            <div>
              <div class="breadcrumbs">
                <button data-action="select-folder" data-id="">Biblioteca</button>
                ${crumbs.map((item) => `<span>/</span><button data-action="select-folder" data-id="${item.id}">${escapeHtml(item.name)}</button>`).join('')}
              </div>
              <h1>${selectedFolder ? escapeHtml(selectedFolder.name) : 'Biblioteca'}</h1>
              <p>${admin ? 'Modo edición: los cambios se guardan en Supabase.' : 'Elegí un mapa publicado para estudiar.'}</p>
            </div>
            ${admin ? `
              <div class="toolbar-actions">
                <button class="button secondary" data-action="new-folder">Nueva carpeta</button>
                <button class="button primary" data-action="new-map">Nuevo mapa</button>
              </div>` : ''}
          </div>

          ${admin && selectedFolder ? `
            <div class="folder-actions">
              <button data-action="rename-folder">Renombrar carpeta</button>
              <button data-action="move-folder">Mover carpeta</button>
              <button class="danger-link" data-action="delete-folder">Eliminar carpeta</button>
            </div>` : ''}

          <div class="section-title"><h3>Subcarpetas</h3><span>${folders.length}</span></div>
          <div class="folder-grid">
            ${folders.length ? folders.map((folder) => `
              <article class="folder-card" data-action="select-folder" data-id="${folder.id}">
                <div class="folder-card-icon">▰</div>
                <div><strong>${escapeHtml(folder.name)}</strong><small>${store.getChildren(folder.id).length} carpetas · ${store.getMaps(folder.id).length} mapas</small></div>
                <span>›</span>
              </article>`).join('') : '<div class="empty-inline">No hay subcarpetas en este nivel.</div>'}
          </div>

          <div class="section-title maps-title"><h3>Mapas</h3><span>${maps.length}</span></div>
          <div class="map-grid">
            ${maps.length ? maps.map((map) => `
              <article class="map-card">
                <div class="map-preview"><div class="preview-placeholder"><span>＋</span><small>${map.imageEdited || map.imageOriginal ? 'Imagen cargada' : 'Imagen pendiente'}</small></div></div>
                <div class="map-card-body">
                  <div><span class="map-kicker">${map.isPublished ? 'Publicado' : 'Borrador'}</span><h4>${escapeHtml(map.name)}</h4></div>
                  <div class="map-actions">
                    <button data-action="open-map" data-id="${map.id}">${admin ? 'Editar' : 'Jugar'}</button>
                    ${admin ? `
                      <button data-action="rename-map" data-id="${map.id}">Renombrar</button>
                      <button data-action="move-map" data-id="${map.id}">Mover</button>
                      <button class="danger-link" data-action="delete-map" data-id="${map.id}">Eliminar</button>` : ''}
                  </div>
                </div>
              </article>`).join('') : `
              <div class="empty-state">
                <div class="empty-icon">⌁</div>
                <h3>${admin ? 'Todavía no hay mapas acá' : 'No hay mapas publicados'}</h3>
                <p>${admin ? 'Creá un mapa para comenzar.' : 'El administrador todavía no publicó contenido en esta carpeta.'}</p>
                ${admin ? '<button class="button primary" data-action="new-map">Crear primer mapa</button>' : ''}
              </div>`}
          </div>
        </section>
      </main>

      <dialog id="move-dialog" class="modal">
        <form method="dialog" id="move-form">
          <h3 id="move-title">Mover</h3><p id="move-description"></p>
          <select id="move-target"></select>
          <div class="modal-actions">
            <button value="cancel" class="button secondary">Cancelar</button>
            <button value="default" class="button primary">Mover</button>
          </div>
        </form>
      </dialog>
      <div class="toast-region" aria-live="polite"></div>
    </div>`;

  const toast = (message, kind = 'info') => {
    const region = root.querySelector('.toast-region');
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = message;
    region.append(el);
    setTimeout(() => el.remove(), 3000);
  };

  const askName = (label, current = '') => {
    const value = window.prompt(label, current);
    return value === null ? null : value.trim();
  };

  const runSafe = async (fn) => {
    try { await fn(); } catch (error) { console.error(error); toast(error.message, 'error'); }
  };

  root.querySelectorAll('[data-action]').forEach((element) => {
    element.addEventListener('click', () => runSafe(async () => {
      const action = element.dataset.action;
      const id = element.dataset.id || null;

      if (action === 'login') {
        const email = window.prompt('Email de administrador:');
        if (!email) return;
        const password = window.prompt('Contraseña:');
        if (!password) return;
        await store.login(email.trim(), password);
        return;
      }

      if (action === 'logout') return store.logout();
      if (action === 'select-folder') return store.selectFolder(id);

      if (action === 'new-root-folder') {
        const name = askName('Nombre de la nueva carpeta raíz:');
        if (name) await store.createFolder(name, null);
      }
      if (action === 'new-folder') {
        const name = askName('Nombre de la nueva carpeta:');
        if (name) await store.createFolder(name, folderId);
      }
      if (action === 'new-map') {
        const name = askName('Nombre del nuevo mapa:');
        if (name) await store.createMap(name, folderId);
      }
      if (action === 'rename-folder' && selectedFolder) {
        const name = askName('Nuevo nombre de la carpeta:', selectedFolder.name);
        if (name) await store.renameFolder(selectedFolder.id, name);
      }
      if (action === 'delete-folder' && selectedFolder) {
        if (window.confirm(`Se eliminará “${selectedFolder.name}” y todo su contenido. ¿Continuar?`)) await store.deleteFolder(selectedFolder.id);
      }
      if (action === 'rename-map') {
        const map = store.getMap(id);
        const name = askName('Nuevo nombre del mapa:', map?.name ?? '');
        if (name) await store.renameMap(id, name);
      }
      if (action === 'delete-map') {
        const map = store.getMap(id);
        if (map && window.confirm(`¿Eliminar el mapa “${map.name}”?`)) await store.deleteMap(id);
      }
      if (action === 'open-map') {
        toast(admin ? 'Editor de imagen y marcadores: siguiente módulo.' : 'Modo de juego: se habilitará cuando el mapa tenga estructuras.');
      }
      if (action === 'move-folder' && selectedFolder) {
        const dialog = root.querySelector('#move-dialog');
        root.querySelector('#move-title').textContent = 'Mover carpeta';
        root.querySelector('#move-description').textContent = `Elegí el destino para “${selectedFolder.name}”.`;
        const excluded = new Set([selectedFolder.id, ...store.getDescendantIds(selectedFolder.id)]);
        root.querySelector('#move-target').innerHTML = folderOptions(store, selectedFolder.parentId, excluded);
        dialog.dataset.kind = 'folder'; dialog.dataset.itemId = selectedFolder.id; dialog.showModal();
      }
      if (action === 'move-map') {
        const map = store.getMap(id);
        const dialog = root.querySelector('#move-dialog');
        root.querySelector('#move-title').textContent = 'Mover mapa';
        root.querySelector('#move-description').textContent = `Elegí el destino para “${map.name}”.`;
        root.querySelector('#move-target').innerHTML = folderOptions(store, map.folderId);
        dialog.dataset.kind = 'map'; dialog.dataset.itemId = map.id; dialog.showModal();
      }
    }));
  });

  const dialog = root.querySelector('#move-dialog');
  root.querySelector('#move-form').addEventListener('submit', (event) => {
    if (event.submitter?.value === 'cancel') return;
    event.preventDefault();
    runSafe(async () => {
      const target = root.querySelector('#move-target').value || null;
      if (dialog.dataset.kind === 'folder') await store.moveFolder(dialog.dataset.itemId, target);
      if (dialog.dataset.kind === 'map') await store.moveMap(dialog.dataset.itemId, target);
      dialog.close();
    });
  });
}
