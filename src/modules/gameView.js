let timerHandle = null;

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function formatTime(ms) {
  if (ms === null || ms === undefined) return 'Sin cronómetro';
  const total = Math.floor(ms / 1000);
  const min = Math.floor(total / 60);
  const sec = total % 60;
  const tenth = Math.floor((ms % 1000) / 100);
  return `${String(min).padStart(2,'0')}:${String(sec).padStart(2,'0')}.${tenth}`;
}

function modeLabel(mode) {
  return {
    name_to_location: 'Nombre → ubicación',
    location_to_name: 'Ubicación → nombre',
    muscle_to_origin: 'Músculo → origen',
    muscle_to_insertion: 'Músculo → inserción',
    origin_to_muscle: 'Origen → músculo',
    insertion_to_muscle: 'Inserción → músculo',
    complete_map: 'Completar mapa'
  }[mode] ?? mode;
}

function markerClass(session, markerId, current) {
  const color = session?.markerColors?.get(markerId);
  const target = current?.targetMarkerId === markerId;
  return ['game-marker', color ? `is-${color}` : '', target ? 'is-target' : ''].filter(Boolean).join(' ');
}

function availableModes(store) {
  const { structures, markers, relations, relationMarkers } = store.state.editor;
  const hasStructures = structures.some((s) => markers.some((m) => m.structure_id === s.id));
  const hasOrigin = relations.some((r) => r.relation_type === 'origin' && relationMarkers.some((rm) => rm.relation_id === r.id));
  const hasInsertion = relations.some((r) => r.relation_type === 'insertion' && relationMarkers.some((rm) => rm.relation_id === r.id));
  return [
    ['name_to_location', hasStructures],
    ['location_to_name', hasStructures],
    ['muscle_to_origin', hasOrigin],
    ['muscle_to_insertion', hasInsertion],
    ['origin_to_muscle', hasOrigin],
    ['insertion_to_muscle', hasInsertion],
    ['complete_map', hasStructures]
  ];
}

export function renderGameSetup(root, store) {
  if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
  const map = store.getMap(store.state.currentMapId);
  const modes = availableModes(store);

  root.innerHTML = `
    <div class="game-shell">
      <header class="game-header">
        <button class="button secondary" data-action="back">← Biblioteca</button>
        <div><span class="eyebrow">Elegir modalidad</span><h1>${esc(map?.name)}</h1></div>
      </header>

      <main class="game-setup">
        <section>
          <h2>¿Cómo querés estudiar?</h2>
          <p>Elegí una modalidad. Sólo se habilitan las que tienen contenido suficiente en este mapa.</p>
          <div class="mode-grid">
            ${modes.map(([mode, enabled]) => `
              <button class="mode-card" data-mode="${mode}" ${enabled ? '' : 'disabled'}>
                <strong>${esc(modeLabel(mode))}</strong>
                <small>${enabled ? 'Disponible' : 'Sin contenido suficiente'}</small>
              </button>`).join('')}
          </div>
          <label class="timer-choice">
            <input type="checkbox" id="timer-enabled" checked>
            Jugar con cronómetro
          </label>
        </section>
      </main>
      <div class="toast-region" aria-live="polite"></div>
    </div>`;

  root.querySelector('[data-action="back"]')?.addEventListener('click', () => store.closeMap());
  root.querySelectorAll('[data-mode]').forEach((button) => {
    button.addEventListener('click', () => {
      try {
        store.startGame(button.dataset.mode, root.querySelector('#timer-enabled').checked);
      } catch (error) {
        const region = root.querySelector('.toast-region');
        const el = document.createElement('div');
        el.className = 'toast error';
        el.textContent = error.message;
        region.append(el);
        setTimeout(() => el.remove(), 3000);
      }
    });
  });
}

export function renderGame(root, store) {
  if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
  const map = store.getMap(store.state.currentMapId);
  const session = store.gameSession;
  const current = session?.current;
  const { markers, imageUrl } = store.state.editor;
  if (!session || !current || !imageUrl) return;

  const isText = current.kind === 'text' || session.mode === 'complete_map';
  const prompt = session.mode === 'complete_map'
    ? 'Escribí cualquier estructura pendiente'
    : current.prefix
      ? `${current.prefix} ${current.prompt}`
      : current.prompt;

  root.innerHTML = `
    <div class="game-shell">
      <header class="game-bar">
        <button class="button secondary" data-action="quit">Salir</button>
        <div class="game-prompt">
          <span class="game-mode">${esc(modeLabel(session.mode))}</span>
          <strong>${esc(prompt)}</strong>
        </div>
        <div class="game-status">
          <span id="game-time">${formatTime(session.elapsedMs())}</span>
          <span>${session.progress.completed}/${session.progress.total}</span>
        </div>
      </header>

      <main class="game-stage-wrap">
        <div class="game-stage" id="game-stage">
          <img src="${imageUrl}" alt="${esc(map?.name)}" draggable="false">
          ${markers.map((marker) => {
            if (marker.line_end_x === null || marker.line_end_y === null) return '';
            const dx = (marker.line_end_x - marker.x) * 100;
            const dy = (marker.line_end_y - marker.y) * 100;
            const length = Math.hypot(dx, dy);
            const angle = Math.atan2(dy, dx) * 180 / Math.PI;
            return `<span class="game-marker-line" style="left:${marker.x * 100}%;top:${marker.y * 100}%;width:${length}%;transform:rotate(${angle}deg)"></span>`;
          }).join('')}
          ${markers.map((marker) => `
            <button
              class="${markerClass(session, marker.id, current)}"
              data-marker-id="${marker.id}"
              style="left:${marker.x * 100}%;top:${marker.y * 100}%"
              aria-label="Punto interactivo"
              ${current.kind === 'click' ? '' : 'tabindex="-1"'}>
            </button>`).join('')}
        </div>
      </main>

      ${isText ? `
        <form class="game-answer" id="game-answer-form">
          <input id="game-answer-input" autocomplete="off" placeholder="Escribí la respuesta…" autofocus>
          <button class="button primary">Responder</button>
        </form>` : ''}

      <div class="game-feedback" id="game-feedback"></div>
    </div>`;

  const feedback = root.querySelector('#game-feedback');
  const showFeedback = (message, ok) => {
    feedback.textContent = message;
    feedback.className = `game-feedback show ${ok ? 'ok' : 'bad'}`;
    setTimeout(() => feedback.className = 'game-feedback', 500);
  };

  const afterAnswer = (result) => {
    if (result.ignored) return;
    if (!result.correct) {
      showFeedback('Incorrecto', false);
      return;
    }
    showFeedback('Correcto', true);
    if (result.done) {
      store.finishGame();
    } else {
      renderGame(root, store);
    }
  };

  root.querySelector('[data-action="quit"]')?.addEventListener('click', () => store.backToGameSetup());

  if (current.kind === 'click') {
    root.querySelectorAll('[data-marker-id]').forEach((button) => {
      button.addEventListener('click', () => afterAnswer(session.submitMarker(button.dataset.markerId)));
    });
  }

  const form = root.querySelector('#game-answer-form');
  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    const input = root.querySelector('#game-answer-input');
    const value = input.value;
    if (!value.trim()) return;
    const result = session.submitText(value);
    afterAnswer(result);
    if (!result.correct) {
      input.select();
    }
  });

  if (session.timerEnabled) {
    timerHandle = setInterval(() => {
      const time = root.querySelector('#game-time');
      if (time) time.textContent = formatTime(session.elapsedMs());
    }, 100);
  }
}

export function renderResults(root, store) {
  if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
  const map = store.getMap(store.state.currentMapId);
  const result = store.gameSession?.result();
  if (!result) return;

  root.innerHTML = `
    <div class="results-shell">
      <main class="results-card">
        <span class="eyebrow">Partida terminada</span>
        <h1>${esc(map?.name)}</h1>
        <p class="results-mode">${esc(modeLabel(result.mode))}</p>

        <div class="results-grid">
          <div><strong>${result.accuracyPercent}%</strong><span>Precisión</span></div>
          <div><strong>${formatTime(result.elapsedMs)}</strong><span>${result.timerEnabled ? 'Tiempo' : 'Cronómetro'}</span></div>
          <div><strong>${result.incorrectAttempts}</strong><span>Errores</span></div>
        </div>

        <div class="color-summary">
          <span class="dot green"></span> ${result.greenCount} verdes
          <span class="dot yellow"></span> ${result.yellowCount} amarillos
          <span class="dot red"></span> ${result.redCount} rojos
        </div>

        <form id="save-result-form" class="save-result-form">
          <input id="player-name" maxlength="40" placeholder="Tu nombre para el ranking" required>
          <button class="button primary">Guardar resultado</button>
        </form>
        <p id="save-status"></p>

        <section class="leaderboard">
          <h2>Top 10</h2>
          <div id="leaderboard-body">Cargando…</div>
        </section>

        <div class="results-actions">
          <button class="button primary" data-action="replay">Volver a jugar</button>
          <button class="button secondary" data-action="library">Biblioteca</button>
        </div>
      </main>
    </div>`;

  const leaderboardBody = root.querySelector('#leaderboard-body');
  const loadLeaderboard = async () => {
    try {
      const rows = await store.fetchLeaderboard();
      leaderboardBody.innerHTML = rows?.length ? `
        <ol class="leaderboard-list">
          ${rows.map((row) => `
            <li>
              <span>${esc(row.player_name)}</span>
              <strong>${Number(row.accuracy_percent).toFixed(2)}%</strong>
              <small>${result.timerEnabled ? formatTime(row.elapsed_ms) : 'Sin tiempo'}</small>
            </li>`).join('')}
        </ol>` : '<p class="empty-inline">Todavía no hay resultados para esta modalidad.</p>';
    } catch (error) {
      leaderboardBody.textContent = error.message;
    }
  };
  loadLeaderboard();

  root.querySelector('#save-result-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const status = root.querySelector('#save-status');
    try {
      const name = root.querySelector('#player-name').value.trim();
      if (!name) return;
      await store.submitCurrentResult(name);
      status.textContent = 'Resultado guardado.';
      event.currentTarget.querySelector('button').disabled = true;
      await loadLeaderboard();
    } catch (error) {
      status.textContent = error.message;
    }
  });

  root.querySelector('[data-action="replay"]').addEventListener('click', () => store.backToGameSetup());
  root.querySelector('[data-action="library"]').addEventListener('click', () => store.closeMap());
}
