function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function markerStyle(marker, structures) {
  const structure = structures.find((item) => item.id === marker.structure_id);
  return `left:${marker.x * 100}%;top:${marker.y * 100}%`;
}

export function renderMapEditor(root, store) {
  const map = store.getMap(store.state.currentMapId);
  if (!map) {
    store.closeMap();
    return;
  }
  const { structures, markers, imageUrl, loading } = store.state.editor;
  const admin = store.state.isAdmin;

  root.innerHTML = `
    <div class="editor-shell">
      <header class="editor-topbar">
        <div class="editor-title-group">
          <button class="button secondary" data-action="back-library">← Biblioteca</button>
          <div>
            <span class="eyebrow">Editor de mapa</span>
            <h1>${esc(map.name)}</h1>
          </div>
        </div>
        <div class="editor-actions">
          <span class="phase-badge">${map.isPublished ? 'Publicado' : 'Borrador'}</span>
          ${admin ? '<label class="button primary upload-button">Cargar imagen<input id="image-upload" type="file" accept="image/*" hidden></label>' : ''}
        </div>
      </header>

      <main class="editor-layout">
        <section class="editor-canvas-panel">
          <div class="editor-help">
            ${loading ? 'Cargando mapa…' : imageUrl
              ? (admin ? 'Hacé clic en la imagen para crear una estructura. Arrastrá un punto para moverlo.' : 'Vista previa del mapa.')
              : (admin ? 'Cargá una imagen para comenzar a ubicar estructuras.' : 'Este mapa todavía no tiene una imagen disponible.')}
          </div>

          <div class="image-workspace">
            ${imageUrl ? `
              <div class="image-stage" id="image-stage">
                <img id="map-image" src="${imageUrl}" alt="${esc(map.name)}" draggable="false">
                <div class="marker-layer">
                  ${markers.map((marker) => {
                    const structure = structures.find((item) => item.id === marker.structure_id);
                    return `
                      <button
                        class="editor-marker"
                        data-marker-id="${marker.id}"
                        data-structure-id="${marker.structure_id}"
                        style="${markerStyle(marker, structures)}"
                        title="${esc(structure?.name || 'Estructura')}"
                        aria-label="${esc(structure?.name || 'Estructura')}">
                      </button>`;
                  }).join('')}
                </div>
              </div>` : `
              <div class="editor-empty">
                <div class="empty-icon">⌁</div>
                <h3>Sin imagen</h3>
                <p>${admin ? 'Usá “Cargar imagen” para subir la ilustración original.' : 'El administrador todavía no cargó una imagen.'}</p>
              </div>`}
          </div>
        </section>

        <aside class="structure-panel">
          <div class="structure-panel-head">
            <div>
              <span class="eyebrow">Contenido</span>
              <h2>Estructuras</h2>
            </div>
            <span class="structure-count">${structures.length}</span>
          </div>

          <div class="structure-list">
            ${structures.length ? structures.map((structure) => {
              const count = markers.filter((marker) => marker.structure_id === structure.id).length;
              return `
                <article class="structure-card">
                  <div>
                    <strong>${esc(structure.name)}</strong>
                    <small>${count} marcador${count === 1 ? '' : 'es'}</small>
                  </div>
                  ${admin ? `
                    <button class="mini-button" data-action="add-marker-existing" data-id="${structure.id}" title="Agregar otro marcador">＋ punto</button>
                  ` : ''}
                </article>`;
            }).join('') : '<div class="empty-inline">Todavía no hay estructuras.</div>'}
          </div>

          ${admin ? `
            <div class="editor-tip">
              <strong>Puntos asociados</strong>
              <p>Si una misma estructura aparece en dos vistas, usá “＋ punto” para agregar otra ubicación a la estructura existente.</p>
            </div>` : ''}
        </aside>
      </main>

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

  const safe = async (fn) => {
    try { await fn(); }
    catch (error) { console.error(error); toast(error.message, 'error'); }
  };

  root.querySelector('[data-action="back-library"]')?.addEventListener('click', () => store.closeMap());

  const upload = root.querySelector('#image-upload');
  upload?.addEventListener('change', () => safe(async () => {
    const file = upload.files?.[0];
    if (!file) return;
    await store.uploadOriginalImage(map.id, file);
    toast('Imagen guardada.');
  }));

  let addToStructureId = null;
  root.querySelectorAll('[data-action="add-marker-existing"]').forEach((button) => {
    button.addEventListener('click', () => {
      addToStructureId = button.dataset.id;
      const structure = structures.find((item) => item.id === addToStructureId);
      toast(`Hacé clic en la imagen para agregar otro punto a “${structure?.name}”.`);
    });
  });

  const stage = root.querySelector('#image-stage');
  if (!stage || !admin) return;

  const relativePoint = (event) => {
    const rect = stage.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height))
    };
  };

  stage.addEventListener('click', (event) => safe(async () => {
    if (event.target.closest('.editor-marker')) return;
    const point = relativePoint(event);

    if (addToStructureId) {
      await store.addMarkerToStructure(addToStructureId, point.x, point.y);
      addToStructureId = null;
      toast('Marcador asociado agregado.');
      return;
    }

    const name = window.prompt('Nombre de la estructura:');
    if (!name?.trim()) return;
    await store.createStructureWithMarker(map.id, name.trim(), point.x, point.y);
    toast('Estructura creada.');
  }));

  root.querySelectorAll('.editor-marker').forEach((markerEl) => {
    markerEl.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      markerEl.setPointerCapture(event.pointerId);
      markerEl.classList.add('is-dragging');

      const move = (moveEvent) => {
        const point = relativePoint(moveEvent);
        markerEl.style.left = `${point.x * 100}%`;
        markerEl.style.top = `${point.y * 100}%`;
      };

      const up = (upEvent) => {
        markerEl.releasePointerCapture(upEvent.pointerId);
        markerEl.classList.remove('is-dragging');
        markerEl.removeEventListener('pointermove', move);
        markerEl.removeEventListener('pointerup', up);
        const point = relativePoint(upEvent);
        safe(() => store.moveMarker(markerEl.dataset.markerId, point.x, point.y));
      };

      markerEl.addEventListener('pointermove', move);
      markerEl.addEventListener('pointerup', up);
    });

    markerEl.addEventListener('contextmenu', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const structure = structures.find((item) => item.id === markerEl.dataset.structureId);
      if (window.confirm(`¿Eliminar este marcador de “${structure?.name}”?`)) {
        safe(() => store.deleteMarker(markerEl.dataset.markerId));
      }
    });
  });
}
