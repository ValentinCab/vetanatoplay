import test from 'node:test';
import assert from 'node:assert/strict';
import { GameSession, normalizeAnswer, colorForErrors } from '../src/core/gameEngine.js';

const structures = [
  { id: 's1', name: 'Cabeza del húmero', synonyms: ['Cabeza humeral'] },
  { id: 's2', name: 'Supraespinoso', synonyms: [] },
  { id: 's3', name: 'Tubérculo mayor', synonyms: [] }
];

const markers = [
  { id: 'm1', structure_id: 's1' },
  { id: 'm2', structure_id: 's1' },
  { id: 'm3', structure_id: 's3' }
];

const relations = [
  { id: 'r1', muscle_structure_id: 's2', relation_type: 'insertion', target_structure_id: 's3' }
];

const relationMarkers = [
  { relation_id: 'r1', marker_id: 'm3' }
];

test('normaliza mayúsculas, tildes y espacios', () => {
  assert.equal(normalizeAnswer('  Cabeza   DEL HÚMERO '), 'cabeza del humero');
});

test('aplica verde amarillo y rojo según errores previos', () => {
  assert.equal(colorForErrors(0), 'green');
  assert.equal(colorForErrors(1), 'yellow');
  assert.equal(colorForErrors(2), 'yellow');
  assert.equal(colorForErrors(3), 'red');
});

test('nombre a ubicación acepta cualquiera de los marcadores asociados', () => {
  const game = new GameSession({
    mode: 'name_to_location',
    structures: [structures[0]],
    markers: markers.slice(0, 2),
    now: () => 1000
  });
  assert.equal(game.submitMarker('m2').correct, true);
  assert.equal(game.markerColors.get('m1'), 'green');
  assert.equal(game.markerColors.get('m2'), 'green');
});

test('ubicación a nombre acepta sinónimo normalizado', () => {
  const game = new GameSession({
    mode: 'location_to_name',
    structures: [structures[0]],
    markers: markers.slice(0, 2),
    now: () => 1000
  });
  assert.equal(game.submitText('cabeza humeral').correct, true);
});

test('tres errores previos producen rojo al acertar', () => {
  const game = new GameSession({
    mode: 'name_to_location',
    structures: [structures[0]],
    markers: markers.slice(0, 2),
    now: () => 1000
  });
  game.submitMarker('x');
  game.submitMarker('x');
  game.submitMarker('x');
  const result = game.submitMarker('m1');
  assert.equal(result.color, 'red');
});

test('modo muscular utiliza relaciones independientes', () => {
  const game = new GameSession({
    mode: 'muscle_to_insertion',
    structures,
    markers,
    relations,
    relationMarkers,
    now: () => 1000
  });
  assert.equal(game.current.prompt, 'Supraespinoso');
  assert.equal(game.submitMarker('m3').correct, true);
});

test('completar mapa acepta respuestas en cualquier orden', () => {
  const game = new GameSession({
    mode: 'complete_map',
    structures: [structures[0], structures[2]],
    markers,
    now: () => 1000
  });
  assert.equal(game.submitText('Tubérculo mayor').correct, true);
  assert.equal(game.submitText('Cabeza del humero').correct, true);
  assert.equal(game.done, true);
});

test('precisión penaliza intentos incorrectos', () => {
  const game = new GameSession({
    mode: 'name_to_location',
    structures: [structures[0]],
    markers: markers.slice(0, 2),
    now: () => 1000
  });
  game.submitMarker('x');
  game.submitMarker('m1');
  assert.equal(game.result().accuracyPercent, 50);
});
