let relationAssociationId = null;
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
  const { structures, markers, relations, relationMarkers, imageUrl, loading } = store.state.editor;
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
                    if (marker.line_end_x === null || marker.line_end_y === null) return '';
                    return `<button class="line-handle" data-line-marker-id="${marker.id}" style="left:${marker.line_end_x * 100}%;top:${marker.line_end_y * 100}%" title="Mover extremo de línea"></button>`;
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
            </div>

            <div class="section-title" style="margin-top:24px">
              <h3>Relaciones musculares</h3><span>${relations.length}</span>
            </div>
            <button class="button secondary" data-action="new-relation" style="width:100%;margin-bottom:10px">Nueva relación</button>
            <div class="structure-list">
              ${relations.length ? relations.map((relation) => {
                const muscle = structures.find((s) => s.id === relation.muscle_structure_id);
                const target = structures.find((s) => s.id === relation.target_structure_id);
                const count = relationMarkers.filter((rm) => rm.relation_id === relation.id).length;
                const active = relationAssociationId === relation.id;
                return `
                  <article class="structure-card">
                    <div>
                      <strong>${relation.relation_type === 'origin' ? 'Origen' : 'Inserción'} · ${esc(muscle?.name || '')}</strong>
                      <small>${esc(target?.name || relation.label || 'Sin representación')} · ${count} punto${count === 1 ? '' : 's'}</small>
                    </div>
                    <div style="display:flex;gap:5px;flex-wrap:wrap;justify-content:flex-end">
                      <button class="mini-button ${active ? 'is-active' : ''}" data-action="relation-points" data-id="${relation.id}">${active ? 'Fin' : 'Puntos'}</button>
                      <button class="mini-button" data-action="delete-relation" data-id="${relation.id}" style="color:#f49ab0">Eliminar</button>
                    </div>
                  </article>`;
              }).join('') : '<div class="empty-inline">No hay relaciones cargadas.</div>'}
            </div>
          ` : ''}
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

  root.querySelector('[data-action="back-library"]')?.addEventListener('click', () => {
    relationAssociationId = null;
    window.removeEventListener('paste', pasteHandler);
    window.__vetanatoPasteHandler = null;
    store.closeMap();
  });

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

  const uploadImageFile = async (file) => {
    if (!file) return;
    if (!file.type?.startsWith('image/')) throw new Error('El contenido pegado no es una imagen.');
    await store.uploadOriginalImage(map.id, file);
    toast('Imagen guardada.');
  };

  const upload = root.querySelector('#image-upload');
  upload?.addEventListener('change', () => safe(async () => {
    const file = upload.files?.[0];
    if (!file) return;
    await uploadImageFile(file);
  }));

  if (window.__vetanatoPasteHandler) {
    window.removeEventListener('paste', window.__vetanatoPasteHandler);
  }

  const pasteHandler = (event) => {
    if (!admin) return;
    const item = [...(event.clipboardData?.items ?? [])].find((entry) => entry.type?.startsWith('image/'));
    if (!item) return;
    event.preventDefault();
    const blob = item.getAsFile();
    if (!blob) return;
    const extension = blob.type.split('/')[1] || 'png';
    const file = new File([blob], `portapapeles.${extension}`, { type: blob.type });
    safe(() => uploadImageFile(file));
  };
  window.__vetanatoPasteHandler = pasteHandler;
  window.addEventListener('paste', pasteHandler);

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
  root.querySelector('[data-action="new-relation"]')?.addEventListener('click', () => safe(async () => {
    if (structures.length === 0) throw new Error('Primero cargá estructuras en el mapa.');
    const menu = structures.map((s, i) => `${i + 1}. ${s.name}`).join('\n');
    const muscleRaw = window.prompt(`Elegí el músculo por número:\n\n${menu}`);
    if (muscleRaw === null) return;
    const muscle = structures[Number(muscleRaw) - 1];
    if (!muscle) throw new Error('Músculo inválido.');

    const typeRaw = window.prompt('Tipo de relación: escribí "origen" o "insercion"');
    if (typeRaw === null) return;
    const normalizedType = typeRaw.trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const relationType = normalizedType === 'origen' ? 'origin' : normalizedType === 'insercion' ? 'insertion' : null;
    if (!relationType) throw new Error('Escribí origen o inserción.');

    const targetRaw = window.prompt(`Estructura/superficie asociada por número. Escribí 0 si no aparece en este mapa:\n\n0. No representada en esta imagen\n${menu}`);
    if (targetRaw === null) return;
    const targetIndex = Number(targetRaw);
    let target = null;
    let label = '';
    if (targetIndex === 0) {
      label = window.prompt('Descripción de la estructura o superficie no representada:')?.trim() ?? '';
      if (!label) throw new Error('Indicá una descripción.');
    } else {
      target = structures[targetIndex - 1];
      if (!target) throw new Error('Estructura asociada inválida.');
    }

    const relation = await store.createRelation(map.id, muscle.id, relationType, target?.id ?? null, label);
    relationAssociationId = relation.id;
    toast('Relación creada. Hacé clic en los puntos que pertenecen a esta relación; luego pulsá “Fin”.');
  }));

  root.querySelectorAll('[data-action="relation-points"]').forEach((button) => {
    button.addEventListener('click', () => {
      relationAssociationId = relationAssociationId === button.dataset.id ? null : button.dataset.id;
      renderMapEditor(root, store);
    });
  });

  root.querySelectorAll('[data-action="delete-relation"]').forEach((button) => {
    button.addEventListener('click', () => safe(async () => {
      if (!window.confirm('¿Eliminar esta relación anatómica? Las estructuras y marcadores no se eliminarán.')) return;
      if (relationAssociationId === button.dataset.id) relationAssociationId = null;
      await store.deleteRelation(button.dataset.id);
      toast('Relación eliminada.');
    }));
  });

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

  root.querySelectorAll('.line-handle').forEach((handle) => {
    handle.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      event.stopPropagation();
      handle.setPointerCapture(event.pointerId);
      const move = (moveEvent) => {
        const point = relativePoint(moveEvent);
        handle.style.left = `${point.x * 100}%`;
        handle.style.top = `${point.y * 100}%`;
      };
      const up = (upEvent) => {
        if (handle.hasPointerCapture(upEvent.pointerId)) handle.releasePointerCapture(upEvent.pointerId);
        handle.removeEventListener('pointermove', move);
        handle.removeEventListener('pointerup', up);
        const point = relativePoint(upEvent);
        safe(() => store.setMarkerLine(handle.dataset.lineMarkerId, point));
      };
      handle.addEventListener('pointermove', move);
      handle.addEventListener('pointerup', up);
    });
  });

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

      if (relationAssociationId) {
        safe(async () => {
          await store.toggleRelationMarker(relationAssociationId, markerEl.dataset.markerId);
          const linked = relationMarkers.some(
            (item) => item.relation_id === relationAssociationId && item.marker_id === markerEl.dataset.markerId
          );
          toast(linked ? 'Punto quitado de la relación.' : 'Punto agregado a la relación.');
        });
        return;
      }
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
