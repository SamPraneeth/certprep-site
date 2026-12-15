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
  /** True while signed in: the API then refuses to file it as a guest's if the session has ended. */
  forAccount?: boolean;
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

/** Who is using the site: a signed-in account, or a guest (with how many results this browser saved). */
export interface Me {
  signedIn: boolean;
  email?: string;
  guestResults: number;
  /** After sign-up: how many guest results moved into the new account. */
  moved?: number;
  /** Whose exams in progress this browser may resume: "user:<id>" or "guest:<start of the guest key>". */
  owner?: string;
}
