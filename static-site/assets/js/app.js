import * as V from "./views.js";
import * as auth from "./auth.js";
import * as store from "./store.js";
import { renderRun, renderQuiz } from "./engine.js";

const routes = [
  [/^\/$/, V.home, "Home"],
  [/^\/certifications$/, V.browse, "Browse certifications"],
  [/^\/exam\/(?<exam>[\w-]+)$/, V.hub, "Certification hub"],
  [/^\/exam\/(?<exam>[\w-]+)\/kb$/, V.kb, "Knowledge base"],
  [/^\/exam\/(?<exam>[\w-]+)\/study$/, V.study, "Study guide"],
  [/^\/exam\/(?<exam>[\w-]+)\/examples$/, V.examplesView, "Examples"],
  [/^\/exam\/(?<exam>[\w-]+)\/mocks$/, V.mocks, "Mock exams"],
  [/^\/article\/(?<id>[\w-]+)$/, V.article, "Article"],
  [/^\/run\/(?<exam>[\w-]+)\/(?<set>[\w-]+)$/, renderRun, "Mock exam"],
  [/^\/quiz\/(?<exam>[\w-]+)\/(?<domain>\d+)$/, renderQuiz, "Practice this domain"],
  [/^\/results\/(?<id>[\w-]+)$/, V.results, "Results"],
  [/^\/progress$/, V.progress, "My progress"],
  [/^\/exam-day$/, V.examDay, "Exam-day checklist"],
  [/^\/online-rules$/, V.onlineRules, "What can end an online exam"],
  [/^\/testimonials$/, V.testimonials, "Share your story"],
  [/^\/account$/, V.account, "Account"],
  [/^\/about$/, V.about, "About"]
];

const main = document.getElementById("main");
const siteName = (window.SITE_CONFIG || {}).siteName || "CertPath";
let cleanup = null, seq = 0;

async function render() {
  const raw = location.hash.replace(/^#/, "") || "/";
  const [path, qs] = raw.split("?");
  const query = new URLSearchParams(qs || "");
  if (typeof cleanup === "function") { try { cleanup(); } catch (e) { /* ignore */ } }
  cleanup = null;
  const mine = ++seq;
  const hit = routes.map(([re, fn, title]) => [path.match(re), fn, title]).find(([m]) => m);
  const el = document.createElement("div");
  document.body.classList.toggle("running", path.startsWith("/run/"));
  try {
    if (!hit) { el.innerHTML = `<div class="wrap pad"><h1>Page not found</h1><p><a href="#/">Back to home</a></p></div>`; document.title = "Page not found · " + siteName; }
    else { const [m, fn, title] = hit; document.title = title + " · " + siteName; const c = await fn(el, m.groups || {}, query); if (mine !== seq) { if (typeof c === "function") c(); return; } cleanup = c; }
  } catch (err) {
    console.error(err);
    el.innerHTML = `<div class="wrap pad"><h1>Something went wrong</h1><p>${String(err.message || err).replace(/</g, "&lt;")}</p><p><a href="#/">Back to home</a></p></div>`;
  }
  if (mine !== seq) return;
  main.replaceChildren(el);
  const h1 = main.querySelector("h1"); if (h1) { h1.setAttribute("tabindex", "-1"); h1.focus({ preventScroll: true }); }
  if (!path.startsWith("/run/")) window.scrollTo(0, 0);
  document.querySelectorAll(".topnav a").forEach(a => a.setAttribute("aria-current", path === a.getAttribute("href").slice(1) ? "page" : "false"));
}

function navAccount(user) {
  const a = document.getElementById("acctLink");
  a.textContent = user ? "Account" : auth.configured() ? "Sign up" : "About";
  a.setAttribute("href", user || auth.configured() ? "#/account" : "#/about");
}

window.addEventListener("hashchange", render);
auth.onAuth(user => {
  navAccount(user);
  if (user) { const next = store.takePendingNext(); if (next) { location.hash = "#" + next; return; } }
  if (!location.hash.startsWith("#/run/")) render();
});
navAccount(null);
auth.init();
// After a sign-in link, Supabase lands on the bare page with ?code=; keep the hash route tidy.
if (!location.hash) history.replaceState(null, "", location.pathname + location.search + "#/");
render();
