// Loads the JSON content files and answers questions about them.
const cfg = window.SITE_CONFIG || {};
const cache = {};
async function load(path) {
  if (!cache[path]) cache[path] = fetch(path, { cache: "no-cache" }).then(r => {
    if (!r.ok) throw new Error(`Couldn't load ${path} (${r.status})`);
    return r.json();
  });
  return cache[path];
}

export const showDrafts = () => cfg.contentMode !== "public";
// A question or article is public-ready only once someone has checked it at its source.
export const isChecked = item => item.status === "checked";
// "reviewed" = AI-generated question whose answer was reviewed but no official page backs it yet. The site owner chose (2026-12-13) to show these publicly with a visible label.
export const isPublic = item => isChecked(item) || item.status === "reviewed";
const visible = item => showDrafts() || isPublic(item);

export async function catalog() { return load("data/catalog.json"); }
export async function exam(id) { return (await catalog()).exams.find(e => e.id === id) || null; }
export async function sets(examId) { return (await load("data/sets.json")).sets.filter(s => s.exam === examId); }
export async function set(examId, setId) { return (await sets(examId)).find(s => s.id === setId) || null; }

export async function questions(examId) {
  const d = await load(`data/questions/${examId}.json`);
  return d.questions.filter(visible);
}
export async function questionsForSet(examId, setDef) {
  const all = await questions(examId);
  return setDef.from.flatMap(src => all.filter(q => q.set === src));
}
export async function articles(examId) {
  return (await load("data/kb.json")).articles.filter(a => (!examId || a.exam === examId) && visible(a));
}
export async function article(id) { return (await load("data/kb.json")).articles.find(a => a.id === id && visible(a)) || null; }
export async function examples(examId) {
  return (await load("data/examples.json")).examples.filter(x => (!examId || x.exam === examId) && visible(x));
}
export async function examDay() { return load("data/examday.json"); }

export const domainOf = (examDef, id) => examDef.domains.find(d => d.id === String(id));
export const taskName = (examDef, taskId) => {
  for (const d of examDef.domains) for (const t of d.tasks) if (t.id === taskId) return t.name;
  return taskId;
};
