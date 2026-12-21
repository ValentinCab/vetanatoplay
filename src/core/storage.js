import { DEFAULT_STATE, STORAGE_KEY } from './constants.js';

export function cloneDefaultState() {
  return structuredClone(DEFAULT_STATE);
}

export function loadState(storage = globalThis.localStorage) {
  if (!storage) return cloneDefaultState();
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return cloneDefaultState();
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== DEFAULT_STATE.version) return cloneDefaultState();
    return {
      ...cloneDefaultState(),
      ...parsed,
      folders: Array.isArray(parsed.folders) ? parsed.folders : [],
      maps: Array.isArray(parsed.maps) ? parsed.maps : []
    };
  } catch {
    return cloneDefaultState();
  }
}

export function saveState(state, storage = globalThis.localStorage) {
  if (!storage) return;
  storage.setItem(STORAGE_KEY, JSON.stringify(state));
}
