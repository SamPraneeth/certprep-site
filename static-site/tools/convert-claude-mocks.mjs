// Converts the question data from the "Claude Associate Mock Exams" source page
// (a JSON object of sets: easy, medium, hard, t1..t10) into the site's question format.
// Usage: node tools/convert-claude-mocks.mjs <raw.json> > data/questions/ccao-f.json
// Raw row format: [task, stem, [correct...], [wrong...], explanation, [roleTitle, roleText]?]
import { readFileSync } from "node:fs";

const raw = JSON.parse(readFileSync(process.argv[2], "utf8"));
const GUIDE = "https://cc.sj-cdn.net/instructor/6nizmqk8tpzpfjvt6qmmav7rh/public/1794946609/Claude_Certified_Associate_-_Foundations_Exam_Guide_Updated_Dec_7.pdf";
const questions = [];
for (const [set, rows] of Object.entries(raw)) {
  rows.forEach((r, i) => {
    const [task, stem, correct, wrong, why, role] = r;
    questions.push({
      id: `ccaof-${set}-${String(i + 1).padStart(2, "0")}`,
      exam: "ccao-f",
      examVersion: "1.1",
      set,
      domain: task.split(".")[0],
      task,
      stem,
      role: role ? { title: role[0], text: role[1] } : null,
      correct,
      wrong,
      why,
      // Content rule: every question must be checked against the official guide
      // and have its source linked before it goes public. "draft" = not yet checked.
      status: "draft",
      origin: "Draft written with Claude's help. Not yet checked against the official exam guide.",
      source: { label: `Official exam guide v1.1, task ${task}`, url: GUIDE },
      checkedBy: null,
      checkedOn: null
    });
  });
}
process.stdout.write(JSON.stringify({ exam: "ccao-f", examVersion: "1.1", questions }, null, 1));
