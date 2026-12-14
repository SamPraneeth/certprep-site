import { Article, ArticleSummary, Attempt, CheckResult, Exam, ExamDay, Question, SetQuestions, WorkedExample } from '../api/models';

export const sourced = { id: 'sourced', title: 'AI-generated · answer backed by the linked official page', description: 'Written with AI. The answer is backed by the official page linked with it.' };
export const aiGenerated = { id: 'ai-generated', title: 'AI-generated to follow the official exam guide · not yet backed by an official source', description: 'Written with AI to follow the official exam guide. The answer was reviewed, but no official page backs it yet.' };

export const claude: Exam = {
  id: 'ccao-f', vendor: 'Anthropic', name: 'Claude Certified Associate: Foundations', shortName: 'Claude Associate',
  code: 'CCAO-F', version: '1.1', effectiveOn: '2026-12-07',
  retiresNote: 'No retirement date announced in the official guide (version 1.1).', minutes: 120,
  questionCountNote: 'Not stated on Anthropic\'s certification pages yet',
  eligibility: {
    text: 'Only people who work at organizations in the Claude Partner Network can take this exam. You register with your company email address; a personal address won\'t work.',
    url: 'https://anthropic-partners.skilljar.com/page/certification-eligibility', checkedOn: '2026-12-13',
    notEligibleText: 'Not at a partner organization? Anthropic\'s Claude Academy has free courses. Passing a course earns a certificate of completion (Academy calls it a completion badge), which is not a certification.',
    notEligibleLabel: 'Browse Claude Academy courses', notEligibleUrl: 'https://academy.claude.com/',
  },
};

export const aws: Exam = {
  id: 'clf-c02', vendor: 'AWS', name: 'AWS Certified Cloud Practitioner', shortName: 'AWS Cloud Practitioner',
  code: 'CLF-C02', version: 'CLF-C02 (exam guide version 1.0)', minutes: 90, questionCount: 65, scoredCount: 50,
  retiresNote: 'No retirement date announced for CLF-C02.',
};

export const claudeDetail: Exam = {
  ...claude,
  domains: [
    { id: '1', name: 'Task definition and prompting', weight: 15, tasks: [{ id: '1.1', name: 'Prompt construction' }] },
    { id: '2', name: 'Output evaluation and quality control', weight: 20, tasks: [] },
  ],
  sets: [
    { id: 'full1', kind: 'full', name: 'Full exam 1', minutes: 120, description: 'Tests 1 to 5 in one sitting.', questionCount: 70, ownerCheckedCount: 0 },
    { id: 't1', kind: 'test', name: 'Test 1', minutes: 24, description: '14 scenario questions.', questionCount: 14, ownerCheckedCount: 3 },
  ],
  sources: [
    { label: 'Anthropic certification FAQ', url: 'https://anthropic-partners.skilljar.com/page/faq-certifications', role: 'question-count', checkedOn: '2026-12-13' },
  ],
};

export function question(id: string, label = sourced, selectCount = 1): Question {
  return {
    id, examId: 'ccao-f', domainId: '1', domainName: 'Task definition and prompting', taskId: '1.1',
    taskName: 'Prompt construction', stem: `Stem of ${id}`, selectCount,
    choices: [{ id: `${id}-a`, text: 'First choice' }, { id: `${id}-b`, text: 'Second choice' }, { id: `${id}-c`, text: 'Third choice' }],
    label, ownerChecked: false,
  };
}

export const setQuestions: SetQuestions = {
  set: { id: 't1', kind: 'test', name: 'Test 1', minutes: 24, questionCount: 2, ownerCheckedCount: 0 },
  questions: [question('q1'), question('q2', aiGenerated)],
};

export const check = (correct: boolean, label = sourced): CheckResult => ({
  questionId: 'q1', correct, correctChoiceIds: ['q1-a'], explanation: 'Because the first choice names the audience.',
  label, source: { label: 'CCAO-F exam guide v1.1, Domain 1' },
  evidenceHeading: label.id === 'sourced' ? 'Supported by' : 'Background',
  evidence: [{ label: 'Prompting best practices', url: 'https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices' }],
});

export const attempt: Attempt = {
  id: 7, examId: 'ccao-f', examName: 'Claude Certified Associate: Foundations', examVersion: '1.1', mode: 'exam',
  setId: 't1', setName: 'Test 1', correct: 1, total: 2, percent: 50, seconds: 300, timeUp: false,
  finishedAt: '2026-12-14T14:00:00Z',
  domains: [{ domainId: '1', name: 'Task definition and prompting', correct: 1, total: 2, percent: 50 }],
  answers: [
    { questionId: 'q1', domainId: '1', domainName: 'Task definition and prompting', stem: 'Stem of q1',
      choices: [{ id: 'q1-a', text: 'First choice' }, { id: 'q1-b', text: 'Second choice' }],
      chosenChoiceIds: ['q1-a'], correctChoiceIds: ['q1-a'], correct: true, flagged: false, stillInBank: true,
      explanation: 'Right because it names the audience.', label: sourced,
      source: { label: 'CCAO-F exam guide v1.1, Domain 1' }, evidenceHeading: 'Supported by',
      evidence: [{ label: 'Prompting best practices', url: 'https://platform.claude.com/docs/x' }], ownerChecked: true },
    { questionId: 'q2', domainId: '1', domainName: 'Task definition and prompting', stem: 'Stem of q2',
      choices: [{ id: 'q2-a', text: 'Alpha' }, { id: 'q2-b', text: 'Beta' }],
      chosenChoiceIds: [], correctChoiceIds: ['q2-b'], correct: false, flagged: true, stillInBank: true,
      explanation: 'Beta is right.', label: aiGenerated, source: { label: 'CCAO-F exam guide v1.1, Domain 1' },
      evidenceHeading: 'Background', evidence: [{ label: 'Claude Help Center', url: 'https://support.claude.com/x' }], ownerChecked: false },
  ],
};

export const examDay: ExamDay = {
  checklist: [{ section: 'A week before', items: [
    { id: 1, text: 'Run the Pearson VUE System Test on the same computer.', checkedOn: '2026-12-13', exams: ['ccao-f', 'clf-c02'],
      sources: [{ label: 'Pearson VUE online testing requirements', url: 'https://www.pearsonvue.com/us/en/onvue/requirements.html' }] },
  ] }],
  endRules: [
    { id: 2, title: 'Leaving the webcam view or standing up', text: 'Stay in the camera\'s view.', checkedOn: '2026-12-13', exams: ['ccao-f'],
      sources: [{ label: 'AWS rules during testing', url: 'https://aws.amazon.com/certification/policies/during-testing' }] },
  ],
  ifItHappens: [],
};

export const articleSummaries: ArticleSummary[] = [
  { id: 'ccaof-d1-prompting', examId: 'ccao-f', domainId: '1', domainName: 'Task definition and prompting',
    tasks: [{ id: '1.1', name: 'Prompt construction' }], title: 'Writing prompts that give Claude what it can\'t know',
    minutes: 5, status: 'draft', summary: 'Strong prompts name the audience, the purpose, the format and the limits.' },
  { id: 'ccaof-d2-evaluation', examId: 'ccao-f', domainId: '2', domainName: 'Output evaluation and quality control',
    tasks: [], title: 'Checking what Claude gives you', minutes: 6, status: 'checked', reviewedOn: '2026-12-10',
    summary: 'Check claims against sources.' },
];

export const article: Article = {
  ...articleSummaries[0],
  sections: [
    { heading: 'What a strong prompt contains', paragraphs: ['Claude already knows general facts.'],
      bullets: ['The reader and what matters to them', 'The goal'] },
    { heading: 'Diagnosing a weak answer', paragraphs: [], bullets: ['Wrong format: the prompt never asked for one.'] },
  ],
  sources: [{ label: 'CCAO-F exam guide v1.1 (effective Dec 7, 2026), Anthropic, Domain 1' },
    { label: 'Prompting best practices', url: 'https://platform.claude.com/docs/x' }],
};

export const workedExamples: WorkedExample[] = [
  { id: 'ccaof-ex-rewrite', examId: 'ccao-f', domainId: '1', domainName: 'Task definition and prompting', taskId: '1.1',
    taskName: 'Prompt construction', status: 'draft', title: 'Rewriting a vague prompt',
    situation: 'A marketing coordinator gets a generic paragraph.', weak: 'Write something. Make it really good.',
    better: 'Write a 120-word email to clinic customers.', why: 'The rewrite names the reader and the goal.' },
];
