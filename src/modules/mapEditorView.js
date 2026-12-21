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
          <button class="phase-badge" data-action="toggle-publish" style="cursor:pointer">${map.isPublished ? 'Publicado' : 'Borrador'}</button>
          ${admin && imageUrl ? '<button class="button secondary" data-action="edit-image">Editar imagen</button>' : ''}
          ${admin && map.imageEdited ? '<button class="button secondary" data-action="restore-original">Volver a original</button>' : ''}
          ${admin ? '<label class="button primary upload-button">Cargar imagen<input id="image-upload" type="file" accept="image/*" hidden></label>' : ''}
        </div>
      </header>

      <main class="editor-layout">
        <section class="editor-canvas-panel">
          <div class="editor-help" style="display:flex;align-items:center;gap:12px">
            <span>${loading ? 'Cargando mapa…' : imageUrl
              ? (admin ? 'Hacé clic para crear estructuras. Arrastrá puntos para moverlos.' : 'Vista previa del mapa.')
              : (admin ? 'Cargá una imagen para comenzar.' : 'Este mapa todavía no tiene una imagen disponible.')}</span>
            ${imageUrl ? '<div class="zoom-controls"><button data-action="zoom-out">−</button><span class="zoom-value" id="zoom-value">100%</span><button data-action="zoom-in">＋</button><button data-action="zoom-reset">1:1</button></div>' : ''}
          </div>

          <div class="image-workspace">
            ${imageUrl ? `
              <div class="image-stage" id="image-stage">
                <img id="map-image" src="${imageUrl}" alt="${esc(map.name)}" draggable="false">
                <div class="marker-layer">
                  ${markers.map((marker) => {
                    if (marker.line_end_x === null || marker.line_end_y === null) return '';
                    const dx = (marker.line_end_x - marker.x) * 100;
                    const dy = (marker.line_end_y - marker.y) * 100;
                    const length = Math.hypot(dx, dy);
                    const angle = Math.atan2(dy, dx) * 180 / Math.PI;
                    return `<span class="marker-line" style="left:${marker.x * 100}%;top:${marker.y * 100}%;width:${length}%;transform:rotate(${angle}deg)"></span>`;
                  }).join('')}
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
                    <div style="display:flex;gap:6px;flex-wrap:wrap;justify-content:flex-end">
                      <button class="mini-button" data-action="edit-structure" data-id="${structure.id}">Editar</button>
                      <button class="mini-button" data-action="add-marker-existing" data-id="${structure.id}" title="Agregar otro marcador">＋ punto</button>
                      <button class="mini-button" data-action="delete-structure" data-id="${structure.id}" style="color:#f49ab0">Eliminar</button>
                    </div>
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

  root.querySelector('[data-action="toggle-publish"]')?.addEventListener('click', () => safe(async () => {
    if (!admin) return;
    const next = !map.isPublished;
    if (next && !window.confirm('Al publicar, este mapa será visible para visitantes. ¿Continuar?')) return;
    await store.setMapPublished(map.id, next);
    toast(next ? 'Mapa publicado.' : 'Mapa pasado a borrador.');
  }));

  root.querySelector('[data-action="restore-original"]')?.addEventListener('click', () => safe(async () => {
    if (!window.confirm('Se descartará la imagen editada y se volverá a la original. ¿Continuar?')) return;
    await store.restoreOriginalImage(map.id);
    toast('Imagen original restaurada.');
  }));

  const upload = root.querySelector('#image-upload');
  upload?.addEventListener('change', () => safe(async () => {
    const file = upload.files?.[0];
    if (!file) return;
    await store.uploadOriginalImage(map.id, file);
    toast('Imagen guardada.');
  }));

  root.querySelector('[data-action="edit-image"]')?.addEventListener('click', () => {
    if (!imageUrl) return;
    const workspace = root.querySelector('.image-workspace');
    workspace.innerHTML = `
      <div class="pixel-editor">
        <div class="pixel-toolbar">
          <label>Color <input id="brush-color" type="color" value="#ffffff"></label>
          <label>Tamaño <input id="brush-size" type="range" min="2" max="80" value="18"></label>
          <button class="button secondary" id="eyedropper-toggle">Cuentagotas</button>
          <button class="button secondary" id="undo-image">Deshacer</button>
          <button class="button secondary" id="cancel-image-edit">Cancelar</button>
          <button class="button primary" id="save-image-edit">Guardar cambios</button>
        </div>
        <div class="pixel-canvas-wrap"><canvas id="pixel-canvas"></canvas></div>
      </div>`;

    const canvas = workspace.querySelector('#pixel-canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    const img = new Image();
    const undoStack = [];
    let drawing = false;
    let eyedropper = false;
    let last = null;

    const pushUndo = () => {
      if (undoStack.length >= 20) undoStack.shift();
      undoStack.push(ctx.getImageData(0, 0, canvas.width, canvas.height));
    };

    const canvasPoint = (event) => {
      const rect = canvas.getBoundingClientRect();
      return {
        x: (event.clientX - rect.left) * canvas.width / rect.width,
        y: (event.clientY - rect.top) * canvas.height / rect.height
      };
    };

    const stroke = (a, b) => {
      ctx.strokeStyle = workspace.querySelector('#brush-color').value;
      ctx.lineWidth = Number(workspace.querySelector('#brush-size').value);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };

    img.onload = () => {
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      ctx.drawImage(img, 0, 0);
    };
    img.src = imageUrl;

    canvas.addEventListener('pointerdown', (event) => {
      const p = canvasPoint(event);
      if (eyedropper) {
        const px = ctx.getImageData(Math.round(p.x), Math.round(p.y), 1, 1).data;
        const hex = '#' + [px[0], px[1], px[2]].map((v) => v.toString(16).padStart(2, '0')).join('');
        workspace.querySelector('#brush-color').value = hex;
        eyedropper = false;
        workspace.querySelector('#eyedropper-toggle').classList.remove('is-active');
        return;
      }
      pushUndo();
      drawing = true;
      last = p;
      canvas.setPointerCapture(event.pointerId);
    });

    canvas.addEventListener('pointermove', (event) => {
      if (!drawing) return;
      const p = canvasPoint(event);
      stroke(last, p);
      last = p;
    });

    const stopDrawing = (event) => {
      if (!drawing) return;
      drawing = false;
      last = null;
      if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId);
    };
    canvas.addEventListener('pointerup', stopDrawing);
    canvas.addEventListener('pointercancel', stopDrawing);

    workspace.querySelector('#eyedropper-toggle').addEventListener('click', (event) => {
      eyedropper = !eyedropper;
      event.currentTarget.classList.toggle('is-active', eyedropper);
    });

    workspace.querySelector('#undo-image').addEventListener('click', () => {
      const previous = undoStack.pop();
      if (previous) ctx.putImageData(previous, 0, 0);
    });

    const keyHandler = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        const previous = undoStack.pop();
        if (previous) ctx.putImageData(previous, 0, 0);
      }
    };
    window.addEventListener('keydown', keyHandler);

    workspace.querySelector('#cancel-image-edit').addEventListener('click', () => {
      window.removeEventListener('keydown', keyHandler);
      renderMapEditor(root, store);
    });

    workspace.querySelector('#save-image-edit').addEventListener('click', () => safe(async () => {
      if (!window.confirm('¿Guardar definitivamente estos cambios sobre la imagen editada? La imagen original se conservará.')) return;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('No se pudo generar la imagen editada.');
      window.removeEventListener('keydown', keyHandler);
      await store.saveEditedImage(map.id, blob);
      toast('Imagen editada guardada.');
    }));
  });

  let addToStructureId = null;
  root.querySelectorAll('[data-action="edit-structure"]').forEach((button) => {
    button.addEventListener('click', () => safe(async () => {
      const structure = structures.find((item) => item.id === button.dataset.id);
      if (!structure) return;
      const name = window.prompt('Nombre principal:', structure.name);
      if (name === null) return;
      const synonymsText = window.prompt('Sinónimos separados por coma:', (structure.synonyms ?? []).join(', '));
      if (synonymsText === null) return;
      const category = window.prompt('Categoría opcional:', structure.category ?? '');
      if (category === null) return;
      const notes = window.prompt('Notas personales:', structure.notes ?? '');
      if (notes === null) return;
      await store.updateStructure(structure.id, {
        name,
        synonyms: synonymsText.split(',').map((item) => item.trim()).filter(Boolean),
        category: category.trim(),
        notes: notes.trim()
      });
      toast('Estructura actualizada.');
    }));
  });

  root.querySelectorAll('[data-action="delete-structure"]').forEach((button) => {
    button.addEventListener('click', () => safe(async () => {
      const structure = structures.find((item) => item.id === button.dataset.id);
      if (!structure) return;
      if (!window.confirm(`¿Eliminar “${structure.name}” y todos sus marcadores?`)) return;
      await store.deleteStructure(structure.id);
      toast('Estructura eliminada.');
    }));
  });

  root.querySelectorAll('[data-action="add-marker-existing"]').forEach((button) => {
    button.addEventListener('click', () => {
      addToStructureId = button.dataset.id;
      const structure = structures.find((item) => item.id === addToStructureId);
      toast(`Hacé clic en la imagen para agregar otro punto a “${structure?.name}”.`);
    });
  });

  const stage = root.querySelector('#image-stage');

  if (stage) {
    let zoom = 1;
    const applyZoom = () => {
      stage.style.transformOrigin = 'top left';
      stage.style.transform = `scale(${zoom})`;
      const value = root.querySelector('#zoom-value');
      if (value) value.textContent = `${Math.round(zoom * 100)}%`;
    };
    root.querySelector('[data-action="zoom-in"]')?.addEventListener('click', () => {
      zoom = Math.min(3, +(zoom + 0.25).toFixed(2));
      applyZoom();
    });
    root.querySelector('[data-action="zoom-out"]')?.addEventListener('click', () => {
      zoom = Math.max(0.5, +(zoom - 0.25).toFixed(2));
      applyZoom();
    });
    root.querySelector('[data-action="zoom-reset"]')?.addEventListener('click', () => {
      zoom = 1;
      applyZoom();
    });
  }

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
    markerEl.addEventListener('dblclick', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const marker = markers.find((item) => item.id === markerEl.dataset.markerId);
      if (!marker) return;

      if (marker.line_end_x !== null && marker.line_end_y !== null) {
        if (window.confirm('Este marcador ya tiene una línea. ¿Querés quitarla?')) {
          safe(() => store.setMarkerLine(marker.id, null));
        }
        return;
      }

      toast('Hacé clic en la imagen donde querés que termine la línea indicadora.');
      const once = (clickEvent) => {
        if (clickEvent.target.closest('.editor-marker')) return;
        stage.removeEventListener('click', once, true);
        const point = relativePoint(clickEvent);
        safe(() => store.setMarkerLine(marker.id, point));
      };
      stage.addEventListener('click', once, true);
    });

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
