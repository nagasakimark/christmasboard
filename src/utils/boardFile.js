// The "board file": one JSON file with everything on the board, made by the editor's
// "Download board file" button. Images are inside it already (data: URLs); picked audio/video
// files are added under "files". Mark sends this file to Claude, who puts it on the website
// with scripts/apply-board-file.mjs — or loads it back into the editor with "Open board file".
import { pendingFiles, addPendingFile } from './publish';

const toDataUrl = (blob) =>
  new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = reject;
    r.readAsDataURL(blob);
  });

const dataUrlToFile = async (dataUrl, name) => {
  const blob = await (await fetch(dataUrl)).blob();
  return new File([blob], name, { type: blob.type });
};

// Which picked files does the board actually use?
const usedStrings = (obj, set = new Set()) => {
  if (typeof obj === 'string') { set.add(obj); set.add(`assets/videos/${obj}`); }
  else if (Array.isArray(obj)) obj.forEach((v) => usedStrings(v, set));
  else if (obj && typeof obj === 'object') Object.values(obj).forEach((v) => usedStrings(v, set));
  return set;
};

export const buildBoardFile = async (monthKey, monthData, tags) => {
  const used = usedStrings(monthData);
  const files = {};
  for (const [path, file] of pendingFiles) {
    if (used.has(path)) files[path] = await toDataUrl(file);
  }
  return {
    kind: 'christmasboard',
    version: 1,
    savedAt: new Date().toISOString(),
    month: monthKey,
    board: monthData,
    tags: tags || [],
    files,
  };
};

export const downloadJson = (obj, name) => {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export const boardFileName = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `christmasboard-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}.json`;
};

// Accepts a board file, or an older plain month file ({items, decorations, …}).
// Returns { board, tags } and puts any audio/video back into the publish queue.
export const readBoardFile = async (data) => {
  if (data && data.kind === 'christmasboard' && data.board) {
    for (const [path, url] of Object.entries(data.files || {})) {
      addPendingFile(path, await dataUrlToFile(url, path.split('/').pop()));
    }
    return { board: data.board, tags: data.tags };
  }
  if (data && Array.isArray(data.items)) return { board: data, tags: null };
  throw new Error('This is not a board file.');
};

// ---------------------------------------------------------------- autosave (IndexedDB)
// Edits are kept in this browser as you go, so a refresh or a closed tab doesn't lose them.
const DB = 'christmasboard-editor';
const open = () =>
  new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore('drafts');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
const tx = async (mode, fn) => {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction('drafts', mode);
    const req = fn(t.objectStore('drafts'));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
  });
};

export const saveDraft = async (monthKey, monthData, tags) => {
  const used = usedStrings(monthData);
  const files = {};
  for (const [path, file] of pendingFiles) if (used.has(path)) files[path] = file;
  try {
    await tx('readwrite', (s) => s.put({ savedAt: Date.now(), board: monthData, tags, files }, monthKey));
  } catch (e) { console.warn('Autosave failed', e); }
};
export const loadDraft = async (monthKey) => {
  try { return (await tx('readonly', (s) => s.get(monthKey))) || null; } catch { return null; }
};
export const clearDraft = async (monthKey) => {
  try { await tx('readwrite', (s) => s.delete(monthKey)); } catch { /* ignore */ }
};
export const restoreDraftFiles = (draft) => {
  for (const [path, file] of Object.entries(draft.files || {})) addPendingFile(path, file);
};
