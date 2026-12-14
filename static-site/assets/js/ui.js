export const esc = s => String(s ?? "").replace(/[&<>"']/g, c => "&#" + c.charCodeAt(0) + ";");
export const go = path => { location.hash = "#" + path; };
export const pct = x => Math.round(x * 100) + "%";
export const fmtDate = iso => iso ? new Date(iso + (iso.length === 10 ? "T12:00:00" : "")).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }) : "";
// Label for content that hasn't been checked against its official source yet.
export function statusTag(item) {
  if (!item || item.status === "checked") return "";
  const label = item.status === "placeholder" ? "Placeholder" : item.status === "reviewed" ? "Reviewed, no direct source" : item.status === "needs-review" ? "Held for a decision" : "Draft: not yet checked";
  return `<span class="tag warn" title="${esc(item.origin || "Not yet checked against the official source")}">${label}</span>`;
}
// A source with no web address (such as the exam guide PDF) is named but not linked.
export const srcItem = s => s.url ? `<a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.label)}</a>` : esc(s.label);
// Every practice question was written with AI. Say so on each one, and say whether an official page backs its answer.
export function qTag(q) {
  if (q.status === "checked") return `<span class="tag" title="Written with AI. The answer is backed by the official page linked with it.">AI-generated · answer backed by the linked official page</span>`;
  if (q.status === "reviewed") return `<span class="tag warn" title="Written with AI to follow the official exam guide. The answer was reviewed, but no official page backs it yet.">AI-generated to follow the official exam guide · not yet backed by an official source</span>`;
  return statusTag(q);
}
export const srcLinks = list => (list || []).map(srcItem).join(" · ");
// A question's guide heading, plus the vendor pages that support its answer.
// Only a sourced question gets "Supported by"; for one not yet backed, the pages are only background reading.
export const qSource = q => `Source: ${srcItem(q.source)}${(q.evidence || []).length ? `. ${q.status === "checked" ? "Supported by" : "Background"}: ${srcLinks(q.evidence)}` : ""}`;
