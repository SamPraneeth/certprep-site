import * as data from "./data.js";
import * as store from "./store.js";
import * as auth from "./auth.js";
import { esc, go, pct, fmtDate, statusTag, srcLinks, srcItem, qSource, qTag } from "./ui.js";
import { optText, isRight, fmtDuration } from "./engine.js";

const cfg = window.SITE_CONFIG || {};
const crumbs = list => `<nav class="crumbs" aria-label="Breadcrumb"><ol>${list.map((c, i) => i < list.length - 1
  ? `<li><a href="#${c[1]}">${esc(c[0])}</a></li>` : `<li aria-current="page">${esc(c[0])}</li>`).join("")}</ol></nav>`;
const notFound = (el, what) => { el.innerHTML = `<div class="wrap pad"><h1>${esc(what)} not found</h1><p><a href="#/">Back to home</a></p></div>`; };

// Domain accuracy across every attempt for an exam: { "1": {c, t} }
function domainStats(examId) {
  const out = {};
  for (const a of store.allAttempts().filter(a => a.exam === examId))
    for (const [d, v] of Object.entries(a.byDomain || {})) { const o = out[d] || (out[d] = { c: 0, t: 0 }); o.c += v.c; o.t += v.t; }
  return out;
}
// Practice readiness: accuracy per domain, weighted by the official domain weights. Only domains with answers count.
function readiness(exam) {
  const st = domainStats(exam.id); let w = 0, s = 0;
  for (const d of exam.domains) if (st[d.id] && st[d.id].t) { w += d.weight; s += d.weight * st[d.id].c / st[d.id].t; }
  return w ? { value: s / w, covered: w } : null;
}
const bar = (v, label) => `<span class="meter" role="img" aria-label="${esc(label)}"><i style="width:${Math.round(v * 100)}%"></i></span>`;
const draftBanner = () => data.showDrafts() ? `<p class="banner warn">Preview build: questions and articles marked <b>Draft</b>, <b>Placeholder</b> or <b>Held for a decision</b> haven't been checked yet and won't show on the public site until they are.</p>` : "";

// ---------- Home ----------

// A rule's source links, when we last checked them, and a reminder to confirm with the vendor.
const confirmLine = (sources, on) => `Source: ${srcLinks(sources)}. Last checked ${fmtDate(on)}. Confirm with the vendor before your exam.`;
const factSrc = s => s ? ` <span class="small">(${srcItem(s)}, checked ${fmtDate(s.checkedOn)})</span>` : "";

export async function home(el) {
  const cat = await data.catalog();
  const cards = cat.exams.map(e => { const r = readiness(e); return `
    <a class="card hubcard" href="#/exam/${e.id}">
      <span class="eyebrow">${esc(e.vendor)} · ${esc(e.code)}</span>
      <h3>${esc(e.name)}</h3>
      <p>${e.questions ? `${e.questions} questions in ` : ""}${e.minutes} minutes on exam day.${e.eligibility ? " Partner Network staff only." : ""}</p>
      ${r ? `<p class="small">Your practice readiness: <b>${pct(r.value)}</b></p>` : `<p class="small">Not started</p>`}
    </a>`; }).join("");
  el.innerHTML = `
    <section class="hero"><div class="wrap">
      <span class="tag">Free, original practice</span>
      <h1>Prepare for the certification that moves your career</h1>
      <p class="lead">Study guides, a knowledge base, worked examples and timed mock exams that feel like the real thing. No cost, no sign-up needed.</p>
      <form class="search" role="search" id="heroSearch"><label class="sr" for="q">Find your certification</label>
        <input id="q" name="q" type="search" placeholder="Find your certification, e.g. “Claude” or “AWS”" autocomplete="off">
        <button class="main" type="submit">Find certification</button></form>
      <ul class="stats"><li><b>${cat.exams.length}</b> certification hubs</li><li><b id="qcount">…</b> practice questions</li><li><b>${fmtDate(cat.checkedOn)}</b> exam facts last checked</li></ul>
    </div></section>
    <div class="wrap pad">${draftBanner()}
      <h2>Certification hubs</h2><div class="grid2">${cards}</div>
      <h2 class="mt">How the study loop works</h2>
      <ol class="loop">
        <li><b>Learn.</b> Read short knowledge base articles mapped to each exam domain.</li>
        <li><b>See it done.</b> Walk through worked examples before you try questions.</li>
        <li><b>Test yourself.</b> Take timed mock exams at the real exam's pace.</li>
        <li><b>Review.</b> Read every explanation, then practice your weakest domain.</li>
      </ol>
      <h2 class="mt">Before exam day</h2>
      <p>Online exams can end over small things, like looking away from the camera or a phone on the desk. <a href="#/exam-day">Use the exam-day checklist</a> and read <a href="#/online-rules">what can end an online exam</a>.</p>
    </div>`;
  el.querySelector("#heroSearch").onsubmit = e => { e.preventDefault(); go("/certifications?q=" + encodeURIComponent(el.querySelector("#q").value.trim())); };
  const counts = await Promise.all(cat.exams.map(e => data.questions(e.id).then(q => q.length)));
  el.querySelector("#qcount").textContent = counts.reduce((a, b) => a + b, 0);
}

// ---------- Browse ----------
export async function browse(el, _p, query) {
  const cat = await data.catalog(), q = (query.get("q") || "").toLowerCase(), vendor = query.get("vendor") || "";
  const vendors = [...new Set(cat.exams.map(e => e.vendor))];
  const list = cat.exams.filter(e => (!vendor || e.vendor === vendor) &&
    (!q || [e.name, e.short, e.code, e.vendor].join(" ").toLowerCase().includes(q)));
  el.innerHTML = `<div class="wrap pad">${crumbs([["Home", "/"], ["Certifications", ""]])}
    <h1>Browse certifications</h1><p class="lead">Every hub uses original practice questions mapped to the official exam guide.</p>
    <div class="chips" role="group" aria-label="Filter by vendor">
      <a class="chip" href="#/certifications${q ? "?q=" + encodeURIComponent(q) : ""}" aria-current="${!vendor}">All</a>
      ${vendors.map(v => `<a class="chip" href="#/certifications?vendor=${encodeURIComponent(v)}${q ? "&q=" + encodeURIComponent(q) : ""}" aria-current="${vendor === v}">${esc(v)}</a>`).join("")}</div>
    <p class="small">${list.length} certification${list.length === 1 ? "" : "s"}${q ? ` matching “${esc(q)}”` : ""}</p>
    <div class="grid2">${list.map(e => `<a class="card hubcard" href="#/exam/${e.id}"><span class="eyebrow">${esc(e.vendor)} · ${esc(e.level)}</span>
      <h3>${esc(e.name)} (${esc(e.code)})</h3><p>${esc(e.questionTypes)}</p><span class="tag ok">Hub ready</span></a>`).join("") || `<p>No hub matches yet. <a href="#/certifications">Show all</a></p>`}</div></div>`;
}

// ---------- Hub ----------
export async function hub(el, { exam: id }) {
  const e = await data.exam(id); if (!e) return notFound(el, "Certification");
  const [arts, sets] = await Promise.all([data.articles(id), data.sets(id)]);
  const st = domainStats(id), r = readiness(e);
  const best = setId => { const a = store.allAttempts().filter(x => x.exam === id && x.setId === setId); return a.length ? Math.max(...a.map(x => x.score)) : null; };
  el.innerHTML = `<div class="wrap pad">${crumbs([["Home", "/"], ["Certifications", "/certifications"], [e.short, ""]])}
    ${e.eligibility ? `<div class="banner info" role="note"><strong>Who can take this exam:</strong> ${esc(e.eligibility)} <a href="${esc(e.eligibilitySource)}" target="_blank" rel="noopener">Read Anthropic's eligibility page</a>.${e.notEligible ? `<br>${esc(e.notEligible.text)} <a href="${esc(e.notEligible.url)}" target="_blank" rel="noopener">${esc(e.notEligible.label)}</a>.` : ""} Anyone can use the practice material here.</div>` : ""}
    <span class="eyebrow">${esc(e.vendor)} · ${esc(e.code)} · version ${esc(e.version)}</span>
    <h1>${esc(e.name)}</h1>
    ${r ? `<p class="lead">Practice readiness <b>${pct(r.value)}</b> across the domains you've practiced (${r.covered}% of the exam).</p>` : `<p class="lead">Start with the study guide, or take a short test to see where you stand.</p>`}
    <nav class="tabs" aria-label="${esc(e.short)} sections">
      <a href="#/exam/${id}/study">Study guide</a><a href="#/exam/${id}/kb">Knowledge base</a><a href="#/exam/${id}/examples">Examples</a><a href="#/exam/${id}/mocks">Mock exams</a><a href="#/exam-day">Exam day</a></nav>
    <h2>Exam facts</h2>
    <dl class="facts">
      <div><dt>Questions</dt><dd>${e.questions ? `${e.questions}${e.scored ? ` (${e.scored} scored)` : ""}` : esc(e.questionsNote || "Not confirmed yet")}${factSrc(e.questionsSource)}</dd></div>
      <div><dt>Time</dt><dd>${e.minutes} minutes${factSrc(e.minutesSource)}</dd></div>
      <div><dt>Passing score</dt><dd>${esc(e.passing)}</dd></div>
      <div><dt>Question types</dt><dd>${esc(e.questionTypes)}</dd></div>
      <div><dt>Delivery</dt><dd>${esc(e.delivery)}</dd></div>
      <div><dt>Price</dt><dd>${esc(e.price)}</dd></div>
      <div><dt>Version</dt><dd>${esc(e.version)}${e.effective ? `, in force since ${fmtDate(e.effective)}` : ""}</dd></div>
      <div><dt>Retirement</dt><dd>${e.retires ? fmtDate(e.retires) : esc(e.retiresNote)}</dd></div>
    </dl>
    <p class="small">Checked on ${fmtDate((await data.catalog()).checkedOn)} at: ${srcLinks(e.sources)}</p>
    <h2 class="mt">Exam domains</h2>
    <div class="table" role="table" aria-label="Domains, weights and your score">
      <div role="row" class="tr th"><span role="columnheader">Domain</span><span role="columnheader">Weight</span><span role="columnheader">Your score</span><span role="columnheader"><span class="sr">Actions</span></span></div>
      ${e.domains.map(d => { const s = st[d.id]; const n = arts.filter(a => a.domain === d.id).length; return `
      <div role="row" class="tr"><span role="cell"><b>${d.id}. ${esc(d.name)}</b><br><span class="small">${n} article${n === 1 ? "" : "s"} · ${d.tasks.length} tasks</span></span>
        <span role="cell">${d.weight}%</span>
        <span role="cell">${s && s.t ? `${bar(s.c / s.t, pct(s.c / s.t))} ${pct(s.c / s.t)}` : `<span class="small">Not practiced</span>`}</span>
        <span role="cell"><a class="btn sm" href="#/quiz/${id}/${d.id}">Practice this domain</a></span></div>`; }).join("")}
    </div>
    <h2 class="mt">Mock exams</h2>
    <div class="grid3">${sets.filter(s => s.kind !== "test").map(s => { const b = best(s.id); return `
      <div class="card"><h3>${esc(s.name)}</h3><p>${esc(s.desc)}</p><p class="small">${s.minutes} min · best ${b == null ? "not taken" : pct(b)}</p>
      <a class="btn main" href="#/run/${id}/${s.id}">${store.getRun(id + ":" + s.id) ? "Resume" : "Start"}</a></div>`; }).join("")}</div>
    <p><a href="#/exam/${id}/mocks">See all mock exams</a></p>
    <h2 class="mt">Latest articles</h2>
    <ul class="links">${arts.slice(0, 4).map(a => `<li><a href="#/article/${a.id}">${esc(a.title)}</a> ${statusTag(a)}</li>`).join("")}</ul>
  </div>`;
}

// ---------- Knowledge base (filtered list) ----------
export async function kb(el, { exam: id }, query) {
  const e = await data.exam(id); if (!e) return notFound(el, "Certification");
  const dom = query.get("domain") || "";
  const all = await data.articles(id), list = all.filter(a => !dom || a.domain === dom);
  el.innerHTML = `<div class="wrap pad">${crumbs([["Home", "/"], [e.short, "/exam/" + id], ["Knowledge base", ""]])}
    <h1>${esc(e.short)} knowledge base</h1>${draftBanner()}
    <div class="chips" role="group" aria-label="Filter by domain"><a class="chip" href="#/exam/${id}/kb" aria-current="${!dom}">All domains</a>
      ${e.domains.map(d => `<a class="chip" href="#/exam/${id}/kb?domain=${d.id}" aria-current="${dom === d.id}">${d.id}. ${esc(d.name)}</a>`).join("")}</div>
    <div class="list">${list.map(a => `<a class="card row" href="#/article/${a.id}"><span class="eyebrow">Domain ${a.domain} · ${a.tasks.map(t => esc(data.taskName(e, t))).join(", ")} · ${a.minutes} min read</span>
      <h3>${esc(a.title)} ${statusTag(a)}</h3><p>${esc(a.summary)}</p></a>`).join("") || "<p>No articles for this domain yet.</p>"}</div></div>`;
}

export async function article(el, { id }) {
  const a = await data.article(id); if (!a) return notFound(el, "Article");
  const e = await data.exam(a.exam), d = data.domainOf(e, a.domain);
  el.innerHTML = `<div class="wrap pad narrow">${crumbs([[e.short, "/exam/" + e.id], ["Knowledge base", "/exam/" + e.id + "/kb"], [d.name, "/exam/" + e.id + "/kb?domain=" + d.id], [a.title, ""]])}
    <article><span class="eyebrow">${a.minutes} min read · ${a.reviewed ? "Last reviewed " + fmtDate(a.reviewed) : "Not yet reviewed"}</span>
    <h1>${esc(a.title)}</h1>${statusTag(a)}<p class="lead">${esc(a.summary)}</p>
    ${a.sections.map(s => `<h2>${esc(s.h)}</h2>${(s.p || []).map(p => `<p>${esc(p)}</p>`).join("")}${s.list ? `<ul>${s.list.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}`).join("")}
    <h2>Sources</h2><p>${srcLinks(a.sources)}</p></article>
    <div class="nav"><a class="btn main" href="#/quiz/${e.id}/${d.id}">Practice this domain</a><a class="btn" href="#/exam/${e.id}/kb">All articles</a></div></div>`;
}

// ---------- Examples ----------
export async function examplesView(el, { exam: id }) {
  const e = await data.exam(id); if (!e) return notFound(el, "Certification");
  const list = await data.examples(id);
  el.innerHTML = `<div class="wrap pad narrow">${crumbs([["Home", "/"], [e.short, "/exam/" + id], ["Examples", ""]])}
    <h1>Worked examples</h1><p class="lead">Each one shows a common weak approach, a better one, and why.</p>${draftBanner()}
    ${list.map(x => `<section class="card ex"><span class="eyebrow">Domain ${x.domain} · ${esc(data.taskName(e, x.task))}</span><h2 class="h3">${esc(x.title)} ${statusTag(x)}</h2>
      <p>${esc(x.situation)}</p><div class="ba"><div class="before"><b>Weak</b><p>${esc(x.before)}</p></div><div class="after"><b>Better</b><p>${esc(x.after)}</p></div></div>
      <p><b>Why:</b> ${esc(x.why)}</p><a href="#/quiz/${id}/${x.domain}?task=${x.task}">Practice: ${esc(data.taskName(e, x.task))}</a></section>`).join("")}</div>`;
}

// ---------- Mock exams list ----------
export async function mocks(el, { exam: id }) {
  const e = await data.exam(id); if (!e) return notFound(el, "Certification");
  const sets = await data.sets(id), qs = await data.questions(id);
  const kinds = [["full", "Full-length exams"], ["test", "Short tests"], ["warmup", "Warm-up sets"]];
  const card = s => { const n = s.from.reduce((k, src) => k + qs.filter(q => q.set === src).length, 0);
    const at = store.allAttempts().filter(x => x.exam === id && x.setId === s.id), b = at.length ? Math.max(...at.map(x => x.score)) : null, run = store.getRun(id + ":" + s.id);
    return `<div class="card"><h3>${esc(s.name)}</h3><p>${esc(s.desc)}</p>
      <p class="small">${s.minutes} min · ${n} questions · ${at.length} attempt${at.length === 1 ? "" : "s"} · best ${b == null ? "not taken" : pct(b)}</p>
      <a class="btn main" href="#/run/${id}/${s.id}">${run ? "Resume" : at.length ? "Retake" : "Start"}</a></div>`; };
  el.innerHTML = `<div class="wrap pad">${crumbs([["Home", "/"], [e.short, "/exam/" + id], ["Mock exams", ""]])}
    <h1>${esc(e.short)} mock exams</h1>
    <p class="lead">Original practice sets for exam version ${esc(e.version)}. Full mock exams are timed at the exam's ${e.minutes}-minute limit. The ${pct(e.practiceTarget)} practice target is only a goal; it doesn't guarantee a pass.</p>${draftBanner()}
    ${kinds.map(([k, t]) => { const g = sets.filter(s => s.kind === k); return g.length ? `<h2 class="mt">${t}</h2>${k === "test" ? `<p class="small">Tests 1 to 5 make up full exam 1 and tests 6 to 10 make up full exam 2, so skip these if you want the full exams to be new.</p>` : ""}<div class="grid3">${g.map(card).join("")}</div>` : ""; }).join("")}
    <p class="small mt">These are original practice questions, not real exam questions, and this site isn't affiliated with ${esc(e.vendor)}. Every question was generated with AI to follow the official exam guide. Each one is labeled: some have an answer backed by an official page, and others are not yet backed by an official source.</p></div>`;
}

// ---------- Results ----------
export async function results(el, { id }, query) {
  const a = store.getAttempt(id); if (!a) return notFound(el, "Result");
  const e = await data.exam(a.exam), all = await data.questions(a.exam), byId = Object.fromEntries(all.map(q => [q.id, q]));
  const setDef = a.mode === "timed" ? await data.set(a.exam, a.setId) : null;
  const title = setDef ? setDef.name : "Domain practice";
  const filter = query.get("show") || "missed";
  const user = auth.currentUser();
  const weakest = Object.entries(a.byDomain).filter(([, v]) => v.t).sort((x, y) => x[1].c / x[1].t - y[1].c / y[1].t)[0];
  const rows = a.answers.map((ans, i) => ({ ans, i, q: byId[ans.qid] })).filter(r => r.q)
    .filter(r => filter === "all" || (filter === "flagged" ? r.ans.flagged : !isRight(r.q, r.ans.sel)));
  el.innerHTML = `<section class="band"><div class="wrap">
    ${crumbs([[e.short, "/exam/" + e.id], [title + " results", ""]])}
    <div class="score"><div class="big">${pct(a.score)}</div><div><h1>${a.score >= e.practiceTarget ? "You reached the practice target" : "Keep going: here's where to focus"}</h1>
      <p>${a.correct} of ${a.total} right · ${fmtDuration(a.seconds)}${a.timeUp ? " · time ran out" : ""} · practice target ${pct(e.practiceTarget)}</p></div></div>
    ${user ? `<p class="small">Saved to your account.</p>` : auth.configured()
      ? `<div class="keep"><p><b>Keep this score.</b> Create a free account to save scores across devices. You'll come straight back here.</p><a class="btn main" href="#/account?next=${encodeURIComponent("/results/" + id)}">Create a free account</a></div>`
      : `<p class="small">Saved in this browser.</p>`}
    <div class="acts">${setDef ? `<a class="btn" href="#/run/${e.id}/${a.setId}">Retake this exam</a>` : ""}<a class="btn" href="#/exam/${e.id}/mocks">All mock exams</a><a class="btn" href="#/progress">My progress</a></div>
  </div></section>
  <div class="wrap pad">
    <h2>Score by domain</h2>
    <div class="table" role="table" aria-label="Score by domain">${e.domains.filter(d => a.byDomain[d.id]).map(d => { const v = a.byDomain[d.id]; return `
      <div role="row" class="tr"><span role="cell"><b>${d.id}. ${esc(d.name)}</b></span><span role="cell">${v.c} of ${v.t}</span>
      <span role="cell">${bar(v.c / v.t, pct(v.c / v.t))} ${pct(v.c / v.t)}</span><span role="cell"><a class="btn sm" href="#/quiz/${e.id}/${d.id}">Practice this domain</a></span></div>`; }).join("")}</div>
    ${weakest ? `<div class="card focus"><h3>Focus next: ${esc(data.domainOf(e, weakest[0]).name)}</h3><p>Read the domain article, then take a short practice quiz.</p>
      <div class="nav"><a class="btn" href="#/exam/${e.id}/kb?domain=${weakest[0]}">Read the article</a><a class="btn main" href="#/quiz/${e.id}/${weakest[0]}">Practice this domain</a></div></div>` : ""}
    <h2 class="mt">Answers and explanations</h2>
    <div class="chips" role="group" aria-label="Show">${[["missed", "Missed"], ["flagged", "Flagged"], ["all", "All"]].map(([k, t]) => `<a class="chip" href="#/results/${id}?show=${k}" aria-current="${filter === k}">${t}</a>`).join("")}</div>
    ${rows.map(({ ans, i, q }) => { const ok = isRight(q, ans.sel); return `<div class="rv">
      <p class="qhead"><span>Question ${i + 1} · ${esc(data.domainOf(e, q.domain).name)}, ${esc(data.taskName(e, q.task))}</span><span class="tag ${ok ? "ok" : "bad"}">${ok ? "Right" : ans.sel.length ? "Missed" : "Not answered"}</span></p>
      ${q.role ? `<p class="small"><b>${esc(q.role.title)}.</b> ${esc(q.role.text)}</p>` : ""}<p class="stem">${esc(q.stem)}</p>
      ${ans.opts.map(n => { const right = n < q.correct.length, picked = ans.sel.includes(n);
        return (right || picked) ? `<div class="ro ${right ? "ok" : "no"}"><em>${right && picked ? "Your answer, right" : right ? "Right answer" : "Your answer"}</em>${esc(optText(q, n))}</div>` : ""; }).join("")}
      <p class="why"><b>Why:</b> ${esc(q.why)}</p><p class="small">${qSource(q)} ${qTag(q)}</p></div>`; }).join("") || `<p>Nothing to show here. ${filter === "missed" ? "You got every question right." : ""}</p>`}
  </div>`;
}

// ---------- Study guide ----------
export async function study(el, { exam: id }) {
  const e = await data.exam(id); if (!e) return notFound(el, "Certification");
  const arts = await data.articles(id), ticks = store.getStudy(), st = domainStats(id);
  const total = e.domains.reduce((n, d) => n + d.tasks.length, 0), done = e.domains.reduce((n, d) => n + d.tasks.filter(t => ticks[id + ":" + t.id]).length, 0);
  el.innerHTML = `<div class="wrap pad">${crumbs([["Home", "/"], [e.short, "/exam/" + id], ["Study guide", ""]])}
    <h1>${esc(e.short)} study guide</h1>
    <p class="lead">Every task statement in the official guide (version ${esc(e.version)}), in order. Tick a task when you can explain it and get its practice questions right.</p>
    <p>${bar(done / total, done + " of " + total)} <b>${done} of ${total}</b> tasks ticked</p>
    <h2>A simple two-week plan</h2>
    <ol class="loop"><li><b>Days 1 to 4.</b> Read one domain article a day and do its practice quiz.</li><li><b>Day 5.</b> Take a short test and note your weakest domain.</li>
      <li><b>Days 6 to 10.</b> Work through the remaining domains, worst first, and the worked examples.</li><li><b>Days 11 to 14.</b> Take a full-length mock, review every miss, then take the second one. Read the <a href="#/exam-day">exam-day checklist</a>.</li></ol>
    ${e.domains.map(d => { const a = arts.find(x => x.domain === d.id), s = st[d.id]; return `<section class="card study">
      <h2 class="h3">${d.id}. ${esc(d.name)} <span class="small">${d.weight}% of the exam${s && s.t ? ` · your score ${pct(s.c / s.t)}` : ""}</span></h2>
      <ul class="ticks">${d.tasks.map(t => `<li><label><input type="checkbox" data-k="${id}:${t.id}" ${ticks[id + ":" + t.id] ? "checked" : ""}> <b>${t.id}</b> ${esc(t.name)}</label>
        <a class="small" href="#/quiz/${id}/${d.id}?task=${t.id}">Practice</a></li>`).join("")}</ul>
      <p class="small">${a ? `Read: <a href="#/article/${a.id}">${esc(a.title)}</a>` : "Article coming soon"}</p></section>`; }).join("")}
    <p class="small">Source: ${srcLinks(e.sources.slice(0, 1))}</p></div>`;
  el.querySelectorAll("input[data-k]").forEach(b => b.onchange = () => { store.setStudy(b.dataset.k, b.checked); auth.sync(); study(el, { exam: id }); });
}

// ---------- Progress ----------
export async function progress(el) {
  const cat = await data.catalog(), user = auth.currentUser();
  const sections = await Promise.all(cat.exams.map(async e => {
    const at = store.allAttempts().filter(a => a.exam === e.id), st = domainStats(e.id), r = readiness(e), sets = await data.sets(e.id);
    const ticks = store.getStudy(), total = e.domains.reduce((n, d) => n + d.tasks.length, 0), done = e.domains.reduce((n, d) => n + d.tasks.filter(t => ticks[e.id + ":" + t.id]).length, 0);
    const name = a => a.mode === "timed" ? (sets.find(s => s.id === a.setId) || {}).name || a.setId : "Practice: domain " + a.setId.replace(/^domain-/, "").replace("-", ", task ");
    return `<section class="mt"><h2>${esc(e.short)}</h2>
      <div class="cols"><div class="stat"><b>${r ? pct(r.value) : "—"}</b><span>practice readiness</span></div><div class="stat"><b>${at.length}</b><span>attempts</span></div><div class="stat"><b>${done}/${total}</b><span>study tasks ticked</span></div></div>
      <div class="table" role="table" aria-label="${esc(e.short)} domain accuracy">${e.domains.map(d => { const s = st[d.id]; return `<div role="row" class="tr"><span role="cell">${d.id}. ${esc(d.name)} <span class="small">(${d.weight}%)</span></span>
        <span role="cell">${s && s.t ? `${bar(s.c / s.t, pct(s.c / s.t))} ${pct(s.c / s.t)} <span class="small">of ${s.t}</span>` : `<span class="small">Not practiced</span>`}</span><span role="cell"><a class="btn sm" href="#/quiz/${e.id}/${d.id}">Practice</a></span></div>`; }).join("")}</div>
      ${at.length ? `<h3 class="mt">Recent attempts</h3><ul class="links">${at.slice(0, 8).map(a => `<li><a href="#/results/${a.id}">${esc(name(a))}</a>: ${pct(a.score)} · ${new Date(a.finishedAt).toLocaleDateString()}</li>`).join("")}</ul>` : `<p><a href="#/exam/${e.id}/mocks">Take your first mock exam</a></p>`}
    </section>`; }));
  el.innerHTML = `<div class="wrap pad"><h1>My progress</h1>
    <p class="lead">${user ? `Signed in as ${esc(user.email)}. Your scores are saved to your account.` : auth.configured() ? `Your progress is saved in this browser. <a href="#/account?next=%2Fprogress">Create a free account</a> to keep it across devices.` : "Your progress is saved in this browser."}</p>
    <p class="small">Practice readiness averages your accuracy in each domain you've practiced, weighted by the official domain weights. It's a study guide, not a prediction of your exam score.</p>
    ${sections.join("")}</div>`;
}

// ---------- Exam day ----------
export async function examDay(el, _p, query) {
  const d = await data.examDay(), cat = await data.catalog(), only = query.get("exam") || "";
  const fits = x => !only || (x.exams || []).includes(only);
  el.innerHTML = `<div class="wrap pad narrow">${crumbs([["Home", "/"], ["Exam-day checklist", ""]])}
    <h1>Exam-day checklist</h1><p class="lead">${esc(d.note)}</p>
    <div class="chips" role="group" aria-label="Exam"><a class="chip" href="#/exam-day" aria-current="${!only}">Both exams</a>${cat.exams.map(e => `<a class="chip" href="#/exam-day?exam=${e.id}" aria-current="${only === e.id}">${esc(e.short)}</a>`).join("")}</div>
    ${d.checklist.map(g => `<h2>${esc(g.when)}</h2><ul class="ticks">${g.items.filter(fits).map(x => `<li><label><input type="checkbox"> ${esc(x.text)}</label> <span class="small">${confirmLine([x.source], x.checkedOn || d.checkedOn)}</span></li>`).join("")}</ul>`).join("")}
    <p class="small">Rules checked on ${fmtDate(d.checkedOn)}. Ticks on this page aren't saved.</p>
    <p><a href="#/online-rules">Read what can end an online exam</a></p></div>`;
}

export async function onlineRules(el) {
  const d = await data.examDay(), cat = await data.catalog();
  const names = ids => ids.map(i => (cat.exams.find(e => e.id === i) || {}).short).join(" and ");
  el.innerHTML = `<div class="wrap pad narrow">${crumbs([["Home", "/"], ["What can end an online exam", ""]])}
    <h1>Small things that can end an online exam</h1>
    <p class="lead">Online proctors watch the whole session, and breaking one of these rules can end an online exam. Each rule comes from the vendor's own policy page and links to it. This is not a complete list, and rules change, so confirm every rule with the vendor before your exam.</p>
    <ol class="rules">${d.endRules.map(r => `<li><h2 class="h3">${esc(r.rule)}</h2><p>${esc(r.detail)}</p><p class="small">Applies to: ${esc(names(r.exams))}. ${confirmLine(r.sources, r.checkedOn || d.checkedOn)}</p></li>`).join("")}</ol>
    <h2>If something goes wrong</h2><ul>${d.ifItHappens.map(x => `<li>${esc(x.text)} <span class="small">${confirmLine([x.source], x.checkedOn || d.checkedOn)}</span></li>`).join("")}</ul>
    <p class="small">If the online rules are hard to meet at home, a test center may be the safer choice. This page is a study aid, not official guidance. Checked on ${fmtDate(d.checkedOn)}.</p></div>`;
}

// ---------- Testimonial intake ----------
export async function testimonials(el) {
  const cat = await data.catalog(), on = auth.configured();
  el.innerHTML = `<div class="wrap pad narrow">${crumbs([["Home", "/"], ["Share your story", ""]])}
    <h1>Share your story</h1><p class="lead">Passed with help from this site? Tell other learners what helped. We read every story before showing it, and we check badge links.</p>
    ${on ? "" : `<p class="banner warn">The form isn't connected yet, so stories can't be sent right now.</p>`}
    <form id="tform" class="form" novalidate>
      <label>Your name <span class="small">(first name and last initial)</span><input name="name" required minlength="2" maxlength="60" autocomplete="off"></label>
      <label>Certification<select name="exam" required><option value="">Choose a certification</option>${cat.exams.map(e => `<option value="${e.id}">${esc(e.name)}</option>`).join("")}</select></label>
      <label>Badge link <span class="small">(optional, must start with https://)</span><input name="badge_url" type="url" maxlength="300" placeholder="https://"></label>
      <label>Study time <span class="small">(optional, e.g. 3 weeks)</span><input name="study_time" maxlength="60"></label>
      <label>Your story<textarea name="story" required minlength="20" maxlength="2000" rows="6" placeholder="What helped you most?"></textarea></label>
      <label class="check"><input type="checkbox" name="consent" required> I agree that this site can show my name, certification and story to other learners.</label>
      <p id="terr" class="err" role="alert"></p>
      <button class="main" type="submit" ${on ? "" : "disabled"}>Send my story</button></form></div>`;
  const f = el.querySelector("#tform"), err = el.querySelector("#terr");
  f.onsubmit = async ev => {
    ev.preventDefault(); err.textContent = "";
    const v = Object.fromEntries(new FormData(f)); v.consent = !!f.consent.checked;
    if (!f.checkValidity() || !v.consent) { err.textContent = "Please fill in your name, certification and a story of at least 20 characters, and tick the agreement."; return; }
    if (v.badge_url && !/^https:\/\//.test(v.badge_url)) { err.textContent = "The badge link must start with https://"; return; }
    try {
      f.querySelector("button").disabled = true;
      await auth.submitTestimonial({ name: v.name.trim(), exam: v.exam, badge_url: v.badge_url || null, study_time: v.study_time || null, story: v.story.trim(), consent: true });
      el.querySelector(".narrow").innerHTML = `<h1>Thank you</h1><p class="lead">Your story was sent. We'll read it before it appears anywhere.</p><p><a href="#/">Back to home</a></p>`;
    } catch (e2) { err.textContent = "Your story couldn't be sent: " + (e2.message || e2); f.querySelector("button").disabled = false; }
  };
}

// ---------- Account ----------
export async function account(el, _p, query) {
  const next = query.get("next") || "", user = auth.currentUser();
  if (user) {
    el.innerHTML = `<div class="wrap pad narrow"><h1>Your account</h1><p class="lead">Signed in as ${esc(user.email)}. Your scores and study ticks are saved to your account.</p>
      <div class="nav">${next ? `<a class="btn main" href="#${esc(next)}">Continue</a>` : ""}<a class="btn" href="#/progress">My progress</a><button type="button" id="out">Sign out</button></div></div>`;
    el.querySelector("#out").onclick = async () => { await auth.signOut(); go("/"); };
    return;
  }
  el.innerHTML = `<div class="wrap pad narrow"><h1>Create your free account</h1>
    <p class="lead">Save every score, track your readiness for each certification and pick up on any device. Scores you've already earned in this browser move into your account.</p>
    ${auth.configured() ? `<form id="aform" class="form"><label>Email<input name="email" type="email" required autocomplete="email" placeholder="you@example.com"></label>
      <p class="small">No password needed. We email you a sign-in link${next.startsWith("/results/") ? ", and it brings you back to your results" : ""}.</p>
      <p id="aerr" class="err" role="alert"></p><button class="main" type="submit">Email me a sign-in link</button></form>`
    : `<p class="banner warn">Accounts aren't switched on yet. Your progress is saved in this browser in the meantime.</p>`}
    <p><a href="#${esc(next || "/")}">${next ? "Go back without an account" : "Back to home"}</a></p></div>`;
  const f = el.querySelector("#aform"); if (!f) return;
  f.onsubmit = async ev => {
    ev.preventDefault(); const err = el.querySelector("#aerr"); err.textContent = "";
    if (!f.checkValidity()) { err.textContent = "Enter a valid email address."; return; }
    try { f.querySelector("button").disabled = true; await auth.sendLink(f.email.value.trim(), next || "/progress");
      el.querySelector(".narrow").innerHTML = `<h1>Check your email</h1><p class="lead">We sent a sign-in link to ${esc(f.email.value.trim())}. Open it on this device to finish.</p>`;
    } catch (e2) { err.textContent = "We couldn't send the link: " + (e2.message || e2); f.querySelector("button").disabled = false; }
  };
}

export async function about(el) {
  el.innerHTML = `<div class="wrap pad narrow"><h1>About this site</h1>
    <p>${esc(cfg.siteName || "This site")} is a free study site. It isn't affiliated with or endorsed by Anthropic, Amazon Web Services or any exam provider.</p>
    <p>All practice questions are original and are not real exam questions. Each question links to the part of the official exam guide it practices. Exam facts link to the vendor's own pages and were checked on the date shown.</p>
    <p>Your progress is stored in your browser. If you create an account, your scores and study ticks are stored with Supabase so they follow you between devices.</p></div>`;
}
