// Types for what the Spring Boot API sends and receives. Fields marked ? may be left out.

export interface Source {
  label: string;
  url?: string;
  site?: string;
  role?: string;
  checkedOn?: string;
}

export interface Eligibility {
  text: string;
  url?: string;
  checkedOn?: string;
  notEligibleText?: string;
  notEligibleLabel?: string;
  notEligibleUrl?: string;
}

export interface Task { id: string; name: string; }
export interface Domain { id: string; name: string; weight?: number; tasks: Task[]; }

export interface ExamSet {
  id: string;
  kind: string; // full, test or warmup
  name: string;
  minutes: number;
  description?: string;
  questionCount: number;
  /** How many of the set's questions the site owner has checked by hand. */
  ownerCheckedCount: number;
}

export interface Exam {
  id: string;
  vendor: string;
  name: string;
  shortName: string;
  code: string;
  version: string;
  effectiveOn?: string;
  retiresOn?: string;
  retiresNote?: string;
  /** True from the retirement day on: the API then serves no new mock or practice questions. */
  retired?: boolean;
  level?: string;
  minutes: number;
  questionCount?: number;
  scoredCount?: number;
  questionCountNote?: string;
  passing?: string;
  price?: string;
  delivery?: string;
  questionTypes?: string;
  factsCheckedOn?: string;
  eligibility?: Eligibility;
  domains?: Domain[];
  sets?: ExamSet[];
  sources?: Source[];
}

/** sourced: answer backed by a linked official page. ai-generated: not yet backed by an official source. */
export interface Label { id: string; title: string; description: string; }
export interface Choice { id: string; text: string; }
export interface Role { title: string; text: string; }

export interface Question {
  id: string;
  examId: string;
  domainId: string;
  domainName: string;
  taskId?: string;
  taskName?: string;
  stem: string;
  role?: Role;
  selectCount: number;
  choices: Choice[];
  label: Label;
  /** False until the site owner checks the question by hand. */
  ownerChecked: boolean;
}

export interface SetQuestions { set: ExamSet; questions: Question[]; }

export interface CheckResult {
  questionId: string;
  correct: boolean;
  correctChoiceIds: string[];
  explanation: string;
  label: Label;
  source?: Source;
  evidenceHeading: string;
  evidence: Source[];
}

export interface AnswerInput { questionId: string; choiceIds: string[]; flagged: boolean; }

export interface AttemptRequest {
  examId: string;
  mode: 'exam' | 'practice';
  setId?: string;
  domainId?: string;
  seconds: number;
  timeUp: boolean;
  answers: AnswerInput[];
}

export interface DomainResult { domainId: string; name: string; correct: number; total: number; percent: number; }

export interface AnswerReview {
  questionId: string;
  domainId: string;
  domainName: string;
  taskName?: string;
  stem: string;
  role?: Role;
  choices: Choice[];
  chosenChoiceIds: string[];
  correctChoiceIds: string[];
  correct: boolean;
  flagged: boolean;
  stillInBank: boolean;
  explanation: string;
  label: Label;
  source?: Source;
  evidenceHeading: string;
  evidence: Source[];
  /** Whether the site owner has checked this question by hand (as of now, not when the attempt was taken). */
  ownerChecked: boolean;
}

export interface Attempt {
  id: number;
  examId: string;
  examName: string;
  examVersion: string;
  mode: 'exam' | 'practice';
  setId?: string;
  setName?: string;
  domainId?: string;
  domainName?: string;
  correct: number;
  total: number;
  percent: number;
  seconds: number;
  timeUp: boolean;
  finishedAt: string;
  domains: DomainResult[];
  answers?: AnswerReview[];
}

export interface DayItem {
  id: number;
  title?: string;
  text: string;
  checkedOn?: string;
  exams: string[];
  sources: Source[];
}

export interface DaySection { section: string; items: DayItem[]; }
export interface ExamDay { checklist: DaySection[]; endRules: DayItem[]; ifItHappens: DayItem[]; }

/** status: draft, reviewed, placeholder, needs-review or checked (the content's own review state). */
export interface ArticleSummary {
  id: string;
  examId: string;
  domainId: string;
  domainName: string;
  tasks: Task[];
  title: string;
  minutes: number;
  status: string;
  reviewedOn?: string;
  summary: string;
}

export interface ArticleSection { heading: string; paragraphs: string[]; bullets: string[]; }

export interface Article extends ArticleSummary {
  sections: ArticleSection[];
  sources: Source[];
}

export interface WorkedExample {
  id: string;
  examId: string;
  domainId: string;
  domainName: string;
  taskId?: string;
  taskName?: string;
  status: string;
  title: string;
  situation: string;
  weak: string;
  better: string;
  why: string;
}
