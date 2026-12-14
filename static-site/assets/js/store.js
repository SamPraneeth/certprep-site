// Everything a visitor does is kept in this browser first (guest mode).
// When they sign in, attempts and study ticks are copied to their account (see auth.js).
const KEY = "certpath.v1";
const blank = () => ({ attempts: {}, runs: {}, study: {}, pendingNext: null });

let state = blank();
try {
  const v = JSON.parse(localStorage.getItem(KEY));
  if (v && typeof v === "object" && v.attempts && v.runs) state = { ...blank(), ...v };
} catch (e) { /* storage blocked or corrupt: start fresh */ }

const listeners = new Set();
export function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { /* private mode */ }
  listeners.forEach(fn => fn());
}
export const onChange = fn => listeners.add(fn);

// In-progress timed runs, one per exam+set.
export const getRun = key => state.runs[key] || null;
export function putRun(key, run) { state.runs[key] = run; save(); }
export function dropRun(key) { delete state.runs[key]; save(); }

// Finished attempts (timed mocks and domain quizzes).
export const getAttempt = id => state.attempts[id] || null;
export const allAttempts = () => Object.values(state.attempts).sort((a, b) => b.finishedAt - a.finishedAt);
export function addAttempt(a) { state.attempts[a.id] = a; save(); }
export function markSynced(ids) { ids.forEach(id => { if (state.attempts[id]) state.attempts[id].synced = true; }); save(); }
export function mergeRemoteAttempts(list) {
  for (const a of list) if (!state.attempts[a.id]) state.attempts[a.id] = { ...a, synced: true };
  save();
}

// Study guide ticks: { "ccao-f:1.1": true }
export const getStudy = () => state.study;
export function setStudy(key, val) { if (val) state.study[key] = true; else delete state.study[key]; state.studyDirty = true; save(); }
export function mergeStudy(remote) { state.study = { ...remote, ...state.study }; save(); }
export function studyClean() { state.studyDirty = false; save(); }
export const studyDirty = () => !!state.studyDirty;

// Where to send someone after they sign in (e.g. back to their results).
export function setPendingNext(path) { state.pendingNext = path; save(); }
export function takePendingNext() { const p = state.pendingNext; state.pendingNext = null; save(); return p; }

export function newId() {
  const b = new Uint8Array(8);
  (window.crypto || {}).getRandomValues ? crypto.getRandomValues(b) : b.forEach((_, i) => b[i] = Math.random() * 256);
  return Date.now().toString(36) + "-" + Array.from(b, x => x.toString(16).padStart(2, "0")).join("");
}
