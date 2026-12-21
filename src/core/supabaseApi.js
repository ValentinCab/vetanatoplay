const SUPABASE_URL = 'https://obtphncaxgahraijdgvr.supabase.co';
const SUPABASE_KEY = 'sb_publishable_sHgFu52xraprDwr4sd9dwQ_te3RDL5a';
const SESSION_KEY = 'vetanatoplay.supabase.session';

async function request(path, { method = 'GET', body, token, headers = {} } = {}) {
  const response = await fetch(`${SUPABASE_URL}${path}`, {
    method,
    headers: {
      apikey: SUPABASE_KEY,
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });

  if (!response.ok) {
    let message = `Error ${response.status}`;
    try {
      const data = await response.json();
      message = data.message || data.error_description || data.error || data.hint || message;
    } catch {}
    throw new Error(message);
  }

  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function storage() {
  return globalThis.localStorage ?? null;
}

export function getStoredSession() {
  try {
    const value = storage()?.getItem(SESSION_KEY);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

function saveSession(session) {
  const target = storage();
  if (!target) return;
  if (session) target.setItem(SESSION_KEY, JSON.stringify(session));
  else target.removeItem(SESSION_KEY);
}

export async function signIn(email, password) {
  const session = await request('/auth/v1/token?grant_type=password', {
    method: 'POST',
    body: { email, password }
  });
  saveSession(session);
  return session;
}

export function signOut() {
  saveSession(null);
}

export async function getCurrentUser(session) {
  if (!session?.access_token) return null;
  try {
    return await request('/auth/v1/user', { token: session.access_token });
  } catch {
    if (!session.refresh_token) return null;
    try {
      const refreshed = await request('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: { refresh_token: session.refresh_token }
      });
      saveSession(refreshed);
      return await request('/auth/v1/user', { token: refreshed.access_token });
    } catch {
      saveSession(null);
      return null;
    }
  }
}

export async function isAdmin(session) {
  if (!session?.access_token) return false;
  const rows = await request('/rest/v1/admin_users?select=user_id&limit=1', { token: session.access_token });
  return Array.isArray(rows) && rows.length === 1;
}

export async function selectTable(table, query = '', session = null) {
  return request(`/rest/v1/${table}?${query}`, { token: session?.access_token });
}

export async function insertRow(table, row, session) {
  const rows = await request(`/rest/v1/${table}`, {
    method: 'POST',
    token: session?.access_token,
    headers: { Prefer: 'return=representation' },
    body: row
  });
  return rows?.[0] ?? null;
}

export async function updateRows(table, filter, patch, session) {
  return request(`/rest/v1/${table}?${filter}`, {
    method: 'PATCH',
    token: session?.access_token,
    headers: { Prefer: 'return=representation' },
    body: patch
  });
}

export async function deleteRows(table, filter, session) {
  return request(`/rest/v1/${table}?${filter}`, {
    method: 'DELETE',
    token: session?.access_token,
    headers: { Prefer: 'return=minimal' }
  });
}


export async function uploadStorageObject(bucket, path, file, session, { upsert = false } = {}) {
  const response = await fetch(`${SUPABASE_URL}/storage/v1/object/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      Authorization: `Bearer ${session?.access_token ?? ''}`,
      'Content-Type': file.type || 'application/octet-stream',
      'x-upsert': upsert ? 'true' : 'false'
    },
    body: file
  });
  if (!response.ok) {
    let message = `Error ${response.status}`;
    try {
      const data = await response.json();
      message = data.message || data.error || message;
    } catch {}
    throw new Error(message);
  }
  return response.json();
}

export async function fetchStorageObjectUrl(bucket, path, session = null) {
  const response = await fetch(`${SUPABASE_URL}/storage/v1/object/authenticated/${bucket}/${path.split('/').map(encodeURIComponent).join('/')}`, {
    headers: {
      apikey: SUPABASE_KEY,
      ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {})
    }
  });
  if (!response.ok) throw new Error(`No se pudo leer la imagen (${response.status}).`);
  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

export async function deleteStorageObjects(bucket, paths, session) {
  if (!paths.length) return;
  return request(`/storage/v1/object/${bucket}`, {
    method: 'DELETE',
    token: session?.access_token,
    body: { prefixes: paths }
  });
}


export async function invokeFunction(name, payload) {
  const response = await fetch(`${SUPABASE_URL}/functions/v1/${encodeURIComponent(name)}`, {
    method: 'POST',
    headers: {
      apikey: SUPABASE_KEY,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Error ${response.status}`);
  return data;
}
