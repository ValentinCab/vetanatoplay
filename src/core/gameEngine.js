export function normalizeAnswer(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, ' ');
}

export function acceptedAnswers(structure) {
  return [structure.name, ...(structure.synonyms ?? [])]
    .map(normalizeAnswer)
    .filter(Boolean);
}

function structureMap(structures) {
  return new Map(structures.map((s) => [s.id, s]));
}

function markerMap(markers) {
  return new Map(markers.map((m) => [m.id, m]));
}

function relationMarkerIds(relationId, relationMarkers) {
  return relationMarkers.filter((rm) => rm.relation_id === relationId).map((rm) => rm.marker_id);
}

function buildItems(mode, structures, markers, relations, relationMarkers) {
  const sMap = structureMap(structures);
  const byStructure = new Map();
  for (const marker of markers) {
    const arr = byStructure.get(marker.structure_id) ?? [];
    arr.push(marker.id);
    byStructure.set(marker.structure_id, arr);
  }

  if (mode === 'name_to_location') {
    return structures
      .filter((s) => (byStructure.get(s.id) ?? []).length)
      .map((s) => ({
        id: `structure:${s.id}`,
        kind: 'click',
        prompt: s.name,
        correctMarkerIds: byStructure.get(s.id),
        logicalId: s.id
      }));
  }

  if (mode === 'location_to_name') {
    return structures
      .filter((s) => (byStructure.get(s.id) ?? []).length)
      .map((s) => ({
        id: `structure:${s.id}`,
        kind: 'text',
        prompt: '¿Qué estructura está señalada?',
        targetMarkerId: byStructure.get(s.id)[0],
        answers: acceptedAnswers(s),
        logicalId: s.id
      }));
  }

  const relationType =
    mode === 'muscle_to_origin' || mode === 'origin_to_muscle' ? 'origin' :
    mode === 'muscle_to_insertion' || mode === 'insertion_to_muscle' ? 'insertion' :
    null;

  if (relationType) {
    return relations
      .filter((r) => r.relation_type === relationType)
      .map((r) => ({ relation: r, markerIds: relationMarkerIds(r.id, relationMarkers) }))
      .filter((x) => x.markerIds.length)
      .map(({ relation, markerIds }) => {
        const muscle = sMap.get(relation.muscle_structure_id);
        if (!muscle) return null;

        if (mode.startsWith('muscle_to_')) {
          return {
            id: `relation:${relation.id}`,
            kind: 'click',
            prompt: muscle.name,
            prefix: relationType === 'origin' ? 'Origen de:' : 'Inserción de:',
            correctMarkerIds: markerIds,
            logicalId: relation.id
          };
        }

        return {
          id: `relation:${relation.id}`,
          kind: 'text',
          prompt: relationType === 'origin' ? '¿Qué músculo se origina aquí?' : '¿Qué músculo se inserta aquí?',
          targetMarkerId: markerIds[0],
          answers: acceptedAnswers(muscle),
          logicalId: relation.id
        };
      })
      .filter(Boolean);
  }

  if (mode === 'complete_map') {
    return structures
      .filter((s) => (byStructure.get(s.id) ?? []).length)
      .map((s) => ({
        id: `structure:${s.id}`,
        kind: 'complete',
        answers: acceptedAnswers(s),
        correctMarkerIds: byStructure.get(s.id),
        logicalId: s.id,
        name: s.name
      }));
  }

  throw new Error('Modalidad de juego no soportada.');
}

export function colorForErrors(errors) {
  if (errors === 0) return 'green';
  if (errors <= 2) return 'yellow';
  return 'red';
}

export class GameSession {
  constructor({ mode, structures, markers, relations = [], relationMarkers = [], timerEnabled = true, now = () => Date.now() }) {
    this.mode = mode;
    this.structures = structures;
    this.markers = markers;
    this.relations = relations;
    this.relationMarkers = relationMarkers;
    this.timerEnabled = timerEnabled;
    this.now = now;
    this.items = buildItems(mode, structures, markers, relations, relationMarkers);
    if (!this.items.length) throw new Error('Este mapa no tiene contenido suficiente para esta modalidad.');

    this.index = 0;
    this.errorsForCurrent = 0;
    this.incorrectAttempts = 0;
    this.correctFirstTry = 0;
    this.completedIds = new Set();
    this.markerColors = new Map();
    this.startedAt = this.now();
    this.finishedAt = null;
  }

  get current() {
    return this.items[this.index] ?? null;
  }

  get done() {
    return this.completedIds.size === this.items.length;
  }

  get progress() {
    return { completed: this.completedIds.size, total: this.items.length };
  }

  elapsedMs() {
    if (!this.timerEnabled) return null;
    const end = this.finishedAt ?? this.now();
    return Math.max(0, end - this.startedAt);
  }

  markItem(item, color) {
    this.completedIds.add(item.id);
    for (const markerId of item.correctMarkerIds ?? []) this.markerColors.set(markerId, color);
    if (item.targetMarkerId) this.markerColors.set(item.targetMarkerId, color);
  }

  finishIfNeeded() {
    if (this.done && this.finishedAt === null) this.finishedAt = this.now();
  }

  advance() {
    if (this.done) return;
    do {
      this.index = (this.index + 1) % this.items.length;
    } while (this.completedIds.has(this.items[this.index].id));
    this.errorsForCurrent = 0;
  }

  submitMarker(markerId) {
    const item = this.current;
    if (!item || item.kind !== 'click') return { correct: false, ignored: true };
    if (!item.correctMarkerIds.includes(markerId)) {
      this.errorsForCurrent += 1;
      this.incorrectAttempts += 1;
      return { correct: false, errors: this.errorsForCurrent };
    }

    const color = colorForErrors(this.errorsForCurrent);
    if (this.errorsForCurrent === 0) this.correctFirstTry += 1;
    this.markItem(item, color);
    this.finishIfNeeded();
    if (!this.done) this.advance();
    return { correct: true, color, done: this.done };
  }

  submitText(value) {
    if (this.mode === 'complete_map') return this.submitComplete(value);

    const item = this.current;
    if (!item || item.kind !== 'text') return { correct: false, ignored: true };
    const normalized = normalizeAnswer(value);
    if (!item.answers.includes(normalized)) {
      this.errorsForCurrent += 1;
      this.incorrectAttempts += 1;
      return { correct: false, errors: this.errorsForCurrent };
    }

    const color = colorForErrors(this.errorsForCurrent);
    if (this.errorsForCurrent === 0) this.correctFirstTry += 1;
    this.markItem(item, color);
    this.finishIfNeeded();
    if (!this.done) this.advance();
    return { correct: true, color, done: this.done };
  }

  submitComplete(value) {
    const normalized = normalizeAnswer(value);
    const pending = this.items.find((item) => !this.completedIds.has(item.id) && item.answers.includes(normalized));
    if (!pending) {
      this.incorrectAttempts += 1;
      return { correct: false };
    }

    this.correctFirstTry += 1;
    this.markItem(pending, 'green');
    this.finishIfNeeded();
    return { correct: true, color: 'green', done: this.done, item: pending };
  }

  result() {
    const totalItems = this.items.length;
    const attempts = totalItems + this.incorrectAttempts;
    const accuracyPercent = Math.round((totalItems / attempts) * 10000) / 100;
    const counts = { green: 0, yellow: 0, red: 0 };
    for (const color of this.markerColors.values()) counts[color] += 1;

    return {
      mode: this.mode,
      elapsedMs: this.elapsedMs(),
      timerEnabled: this.timerEnabled,
      accuracyPercent,
      correctFirstTry: this.correctFirstTry,
      incorrectAttempts: this.incorrectAttempts,
      greenCount: counts.green,
      yellowCount: counts.yellow,
      redCount: counts.red,
      totalItems
    };
  }
}
