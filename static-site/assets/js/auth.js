// Free Supabase accounts. If config.js has no Supabase values yet, the site runs in guest-only mode.
import * as store from "./store.js";

const cfg = window.SITE_CONFIG || {};
export const configured = () => !!(cfg.supabaseUrl && cfg.supabaseAnonKey);

let client = null, user = null, ready = null;
const subs = new Set();
export const onAuth = fn => subs.add(fn);
export const currentUser = () => user;
const emit = () => subs.forEach(fn => fn(user));

export function init() {
  if (!configured()) return (ready = Promise.resolve(null));
  ready = import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm").then(async ({ createClient }) => {
    client = createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
      auth: { flowType: "pkce", detectSessionInUrl: true, persistSession: true }
    });
    const { data } = await client.auth.getSession();
    user = data.session ? data.session.user : null;
    client.auth.onAuthStateChange((_evt, session) => {
      const was = user && user.id;
      user = session ? session.user : null;
      if (user && user.id !== was) sync();
      emit();
    });
    if (user) sync();
    emit();
    return client;
  }).catch(err => { console.warn("Accounts unavailable:", err); return null; });
  return ready;
}

// Email sign-in link: no password. `next` is where to return afterwards, e.g. "/results/abc".
export async function sendLink(email, next) {
  const c = await ready;
  if (!c) throw new Error("Accounts aren't switched on for this site yet.");
  if (next) store.setPendingNext(next);
  const redirect = location.origin + location.pathname; // no hash: the router reads pendingNext after sign-in
  const { error } = await c.auth.signInWithOtp({ email, options: { emailRedirectTo: redirect, shouldCreateUser: true } });
  if (error) throw error;
}

export async function signOut() { const c = await ready; if (c) await c.auth.signOut(); }

// Guest scores move into the account the first time the person signs in, then stay in step.
export async function sync() {
  const c = await ready;
  if (!c || !user) return;
  const local = store.allAttempts().filter(a => !a.synced);
  if (local.length) {
    const rows = local.map(a => ({
      id: a.id, user_id: user.id, exam: a.exam, set_id: a.setId, mode: a.mode, exam_version: a.examVersion,
      score: a.score, correct: a.correct, total: a.total, seconds: a.seconds,
      by_domain: a.byDomain, answers: a.answers, finished_at: new Date(a.finishedAt).toISOString()
    }));
    const { error } = await c.from("attempts").upsert(rows);
    if (!error) store.markSynced(local.map(a => a.id)); else console.warn("Score upload failed:", error.message);
  }
  const { data, error } = await c.from("attempts").select("*").order("finished_at", { ascending: false }).limit(500);
  if (!error && data) store.mergeRemoteAttempts(data.map(r => ({
    id: r.id, exam: r.exam, setId: r.set_id, mode: r.mode, examVersion: r.exam_version, score: Number(r.score),
    correct: r.correct, total: r.total, seconds: r.seconds, byDomain: r.by_domain || {}, answers: r.answers || [],
    finishedAt: Date.parse(r.finished_at)
  })));
  const s = await c.from("study").select("ticks").eq("user_id", user.id).maybeSingle();
  if (!s.error && s.data && s.data.ticks) store.mergeStudy(s.data.ticks);
  if (store.studyDirty() || (s.data == null && Object.keys(store.getStudy()).length)) {
    const up = await c.from("study").upsert({ user_id: user.id, ticks: store.getStudy(), updated_at: new Date().toISOString() });
    if (!up.error) store.studyClean();
  }
}

export async function submitTestimonial(row) {
  const c = await ready;
  if (!c) throw new Error("The form isn't connected yet.");
  const { error } = await c.from("testimonials").insert({ ...row, status: "pending" });
  if (error) throw error;
}
