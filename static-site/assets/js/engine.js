// Mock exam engine (timed sets) and "practice this domain" quizzes.
import * as data from "./data.js";
import * as store from "./store.js";
import { esc, go, qTag, qSource } from "./ui.js";

const L = "ABCDEFG";
const rng = seed => () => (seed = seed * 16807 % 2147483647) / 2147483647;
function shuffle(arr, r) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
// Options are stored correct-first; option index n < correct.length means a right answer.
export const optText = (q, n) => n < q.correct.length ? q.correct[n] : q.wrong[n - q.correct.length];
export const isRight = (q, sel) => sel.length === q.correct.length && sel.every(n => n < q.correct.length);
const fmt = s => { s = Math.max(0, Math.round(s)); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), x = s % 60; return (h ? h + ":" + String(m).padStart(2, "0") : m) + ":" + String(x).padStart(2, "0"); };
export const fmtDuration = s => { const m = Math.round(s / 60); return m < 1 ? "under a minute" : m === 1 ? "1 minute" : m + " minutes"; };

function layout(qs, seed) {
  const r = rng(seed);
  return shuffle(qs, r).map(q => ({ qid: q.id, opts: shuffle([...q.correct, ...q.wrong].map((_, n) => n), r) }));
}

function questionHTML(q, opts, sel, name, locked) {
  const multi = q.correct.length > 1;
  const role = q.role ? `<aside class="role"><p class="eyebrow">Your role</p><h3>${esc(q.role.title)}</h3><p>${esc(q.role.text)}</p></aside>` : "";
  const items = opts.map((n, i) => `
    <label class="opt${locked ? (n < q.correct.length ? " ok" : sel.includes(n) ? " no" : "") : ""}">
      <input type="${multi ? "checkbox" : "radio"}" name="${name}" value="${n}" ${sel.includes(n) ? "checked" : ""} ${locked ? "disabled" : ""}>
      <b aria-hidden="true">${L[i]}</b><span>${esc(optText(q, n))}</span>
    </label>`).join("");
  return `<div class="${q.role ? "split" : ""}">${role}<div>
    <p class="stem">${esc(q.stem)}</p>
    <fieldset><legend class="sel">${multi ? `Select ${q.correct.length} answers.` : "Select one answer."}</legend>${items}</fieldset>
  </div></div>`;
}

function readSel(el, q) {
  const vals = [...el.querySelectorAll("input:checked")].map(i => Number(i.value));
  return vals.slice(0, q.correct.length > 1 ? q.correct.length : 1);
}

function score(exam, qs, answers) {
  const byId = Object.fromEntries(qs.map(q => [q.id, q]));
  const byDomain = {}; let correct = 0;
  for (const a of answers) {
    const q = byId[a.qid]; if (!q) continue;
    const ok = isRight(q, a.sel); if (ok) correct++;
    const d = byDomain[q.domain] || (byDomain[q.domain] = { c: 0, t: 0 }); d.t++; if (ok) d.c++;
  }
  return { correct, total: answers.length, score: answers.length ? correct / answers.length : 0, byDomain };
}

// ---------- Timed mock ----------
export async function renderRun(el, { exam: examId, set: setId }) {
  const exam = await data.exam(examId), setDef = await data.set(examId, setId);
  if (!exam || !setDef) { el.innerHTML = `<div class="wrap pad"><h1>Exam not found</h1><p><a href="#/">Back to home</a></p></div>`; return; }
  const qs = await data.questionsForSet(examId, setDef);
  if (!qs.length) { el.innerHTML = `<div class="wrap pad"><h1>${esc(setDef.name)}</h1><p>No checked questions are published for this set yet.</p></div>`; return; }
  const key = examId + ":" + setId;
  let run = store.getRun(key);
  const byId = Object.fromEntries(qs.map(q => [q.id, q]));
  if (run && run.order.some(o => !byId[o.qid])) run = null; // question set changed since this run began
  if (!run) {
    run = { key, exam: examId, setId, examVersion: exam.version, seed: Math.floor(Math.random() * 2147483646) + 1,
      answers: {}, flags: {}, pos: 0, remaining: Math.round(setDef.minutes * 60), total: Math.round(setDef.minutes * 60), startedAt: Date.now(), view: "q" };
    run.order = layout(qs, run.seed);
    store.putRun(key, run);
  }
  let timer = null, last = performance.now();
  const save = () => store.putRun(key, run);

  el.innerHTML = `
    <div class="runbar"><div class="wrap">
      <strong>${esc(exam.short)} · ${esc(setDef.name)}</strong>
      <span id="clock" role="timer" aria-label="Time left"></span>
      <button id="pauseBtn" type="button">Pause</button>
      <button id="reviewBtn" type="button">Review</button>
    </div><div class="prog"><i id="prog"></i></div></div>
    <div class="wrap run" id="runBody"></div>
    <p id="live" class="sr" aria-live="polite"></p>`;
  const body = el.querySelector("#runBody"), clock = el.querySelector("#clock");

  function tick() {
    const now = performance.now();
    if (run.view !== "paused") { run.remaining -= (now - last) / 1000; }
    last = now;
    clock.textContent = fmt(run.remaining);
    clock.classList.toggle("low", run.remaining < 300);
    if (run.remaining <= 0) { finish(true); return; }
    save();
  }
  function progress() {
    const done = run.order.filter(o => (run.answers[o.qid] || []).length).length;
    el.querySelector("#prog").style.width = (100 * done / run.order.length) + "%";
    return done;
  }
  function showQ() {
    run.view = "q"; const o = run.order[run.pos], q = byId[o.qid], sel = run.answers[o.qid] || [];
    body.innerHTML = `
      <div class="qhead"><span>Question ${run.pos + 1} of ${run.order.length}</span>
        <span>${qTag(q)}<button type="button" class="flag" aria-pressed="${!!run.flags[o.qid]}">${run.flags[o.qid] ? "Flagged" : "Flag for review"}</button></span></div>
      <form id="qform">${questionHTML(q, o.opts, sel, "q", false)}</form>
      <div class="nav"><button type="button" id="prev" ${run.pos === 0 ? "disabled" : ""}>Previous</button><span class="sp"></span>
        ${run.pos < run.order.length - 1 ? `<button type="button" class="main" id="next">Next</button>` : `<button type="button" class="main" id="toRev">Review and submit</button>`}</div>`;
    const form = body.querySelector("#qform");
    form.addEventListener("change", e => {
      const multi = q.correct.length > 1;
      if (multi) { const boxes = [...form.querySelectorAll("input:checked")]; if (boxes.length > q.correct.length) e.target.checked = false; }
      run.answers[o.qid] = readSel(form, q); save(); progress();
    });
    body.querySelector(".flag").onclick = e => { run.flags[o.qid] = !run.flags[o.qid]; if (!run.flags[o.qid]) delete run.flags[o.qid]; save(); showQ(); body.querySelector(".flag").focus(); };
    body.querySelector("#prev").onclick = () => { run.pos--; save(); showQ(); };
    const nx = body.querySelector("#next"); if (nx) nx.onclick = () => { run.pos++; save(); showQ(); };
    const tr = body.querySelector("#toRev"); if (tr) tr.onclick = showReview;
    progress(); window.scrollTo(0, 0);
    const first = body.querySelector("input"); if (first && document.activeElement === document.body) first.focus({ preventScroll: true });
  }
  function showReview() {
    run.view = "r"; save();
    const done = progress(), flagged = Object.keys(run.flags).length, left = run.order.length - done;
    body.innerHTML = `<h1>Review your answers</h1>
      <p class="lead">${done} of ${run.order.length} answered${flagged ? `, ${flagged} flagged` : ""}. ${left ? `${left} unanswered will count as wrong.` : "Every question has an answer."}</p>
      <div class="qgrid" role="list">${run.order.map((o, i) => `<button type="button" role="listitem" data-i="${i}" class="${(run.answers[o.qid] || []).length ? "done" : ""} ${run.flags[o.qid] ? "fl" : ""}" aria-label="Question ${i + 1}${(run.answers[o.qid] || []).length ? ", answered" : ", not answered"}${run.flags[o.qid] ? ", flagged" : ""}">${i + 1}</button>`).join("")}</div>
      <p class="legend"><span class="k done"></span> Answered <span class="k fl"></span> Flagged <span class="k"></span> Not answered</p>
      <div class="nav"><button type="button" id="backQ">Back to questions</button><span class="sp"></span><button type="button" class="main" id="submit">Submit exam</button></div>`;
    body.querySelectorAll(".qgrid button").forEach(b => b.onclick = () => { run.pos = Number(b.dataset.i); showQ(); });
    body.querySelector("#backQ").onclick = showQ;
    body.querySelector("#submit").onclick = () => {
      if (left && !confirm(`${left} question${left > 1 ? "s are" : " is"} unanswered. Submit anyway?`)) return;
      finish(false);
    };
  }
  function showPaused() {
    run.view = "paused"; save();
    body.innerHTML = `<h1>Paused</h1><p class="msg">The clock has stopped and the question is hidden. Your answers are saved in this browser. The real exam has no pause.</p>
      <div class="nav"><button type="button" class="main" id="resume">Resume exam</button><a class="btn" href="#/exam/${examId}/mocks">Leave and come back later</a></div>`;
    body.querySelector("#resume").onclick = () => { last = performance.now(); showQ(); };
  }
  function finish(timeUp) {
    clearInterval(timer); timer = null;
    const answers = run.order.map(o => ({ qid: o.qid, opts: o.opts, sel: run.answers[o.qid] || [], flagged: !!run.flags[o.qid] }));
    const s = score(exam, qs, answers);
    const attempt = { id: store.newId(), exam: examId, setId, mode: "timed", examVersion: run.examVersion, ...s,
      seconds: Math.round(run.total - Math.max(0, run.remaining)), timeUp, answers, finishedAt: Date.now() };
    store.addAttempt(attempt); store.dropRun(key);
    go(`/results/${attempt.id}`);
  }
  el.querySelector("#pauseBtn").onclick = () => run.view === "paused" ? (last = performance.now(), showQ()) : showPaused();
  el.querySelector("#reviewBtn").onclick = showReview;

  if (run.view === "r") showReview(); else if (run.view === "paused") showPaused(); else showQ();
  last = performance.now(); tick();
  timer = setInterval(tick, 1000);
  const onVis = () => { last = performance.now(); };
  document.addEventListener("visibilitychange", onVis);
  return () => { clearInterval(timer); document.removeEventListener("visibilitychange", onVis); if (store.getRun(key)) save(); };
}

// ---------- Practice this domain ----------
export async function renderQuiz(el, { exam: examId, domain }, query) {
  const exam = await data.exam(examId), dom = exam && data.domainOf(exam, domain);
  if (!dom) { el.innerHTML = `<div class="wrap pad"><h1>Domain not found</h1></div>`; return; }
  const task = query.get("task");
  const pool = (await data.questions(examId)).filter(q => q.domain === dom.id && (!task || q.task === task));
  const n = Math.min(10, pool.length);
  const order = layout(pool, Math.floor(Math.random() * 2147483646) + 1).slice(0, n);
  const byId = Object.fromEntries(pool.map(q => [q.id, q]));
  const answers = []; let i = 0;
  if (!n) { el.innerHTML = `<div class="wrap pad"><h1>${esc(dom.name)}</h1><p>No practice questions for this domain yet.</p></div>`; return; }
  const started = Date.now();

  function show(checked) {
    const o = order[i], q = byId[o.qid], a = answers[i];
    el.innerHTML = `<div class="wrap run">
      <p class="eyebrow">${esc(exam.short)} · Practice this domain</p>
      <h1 class="h2">${esc(dom.id)}. ${esc(dom.name)}${task ? `: ${esc(data.taskName(exam, task))}` : ""}</h1>
      <div class="qhead"><span>Question ${i + 1} of ${n} · ${esc(data.taskName(exam, q.task))}</span>${qTag(q)}</div>
      <form id="qform">${questionHTML(q, o.opts, a ? a.sel : [], "q", !!checked)}</form>
      ${checked ? `<div class="feedback ${isRight(q, a.sel) ? "ok" : "no"}" role="status"><strong>${isRight(q, a.sel) ? "Right." : "Not quite."}</strong> ${esc(q.why)}
        <p class="src">${qSource(q)}</p></div>` : ""}
      <div class="nav"><span class="sp"></span>${checked
        ? `<button type="button" class="main" id="next">${i < n - 1 ? "Next question" : "See my results"}</button>`
        : `<button type="button" class="main" id="check">Check answer</button>`}</div></div>`;
    const form = el.querySelector("#qform");
    if (!checked) {
      form.addEventListener("change", e => { if (q.correct.length > 1 && form.querySelectorAll("input:checked").length > q.correct.length) e.target.checked = false; });
      el.querySelector("#check").onclick = () => {
        const sel = readSel(form, q);
        if (!sel.length) { alert("Choose an answer first."); return; }
        answers[i] = { qid: o.qid, opts: o.opts, sel }; show(true);
        el.querySelector("#next").focus();
      };
    } else {
      el.querySelector("#next").onclick = () => {
        if (i < n - 1) { i++; show(false); window.scrollTo(0, 0); return; }
        const s = score(exam, pool, answers);
        const attempt = { id: store.newId(), exam: examId, setId: "domain-" + dom.id + (task ? "-" + task : ""), mode: "quiz",
          examVersion: exam.version, ...s, seconds: Math.round((Date.now() - started) / 1000), answers, finishedAt: Date.now() };
        store.addAttempt(attempt); go(`/results/${attempt.id}`);
      };
    }
  }
  show(false);
}
