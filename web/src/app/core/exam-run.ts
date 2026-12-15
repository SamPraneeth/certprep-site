import { AttemptRequest, Question, SetQuestions } from '../api/models';

/**
 * A timed exam in progress. Kept in the browser so a page refresh doesn't lose it.
 * The clock runs to a fixed deadline, so closing or reloading the page doesn't pause it.
 */
export interface ExamRun {
  examId: string;
  setId: string;
  setName: string;
  questions: Question[];
  answers: Record<string, string[]>;
  flags: Record<string, boolean>;
  pos: number;
  totalSeconds: number;
  remainingSeconds: number;
  /** When time runs out, in milliseconds since 1970 (Date.now()). */
  deadline: number;
  /** Who started it (Me.owner). Only that owner can resume it, so a shared browser can't hand it on. */
  owner: string;
}

type SimpleStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const runKey = (owner: string, examId: string, setId: string) => `certprep.run.${owner}.${examId}.${setId}`;

export function startRun(examId: string, data: SetQuestions, owner: string, now = Date.now()): ExamRun {
  const total = Math.round(data.set.minutes * 60);
  return {
    examId, setId: data.set.id, setName: data.set.name, questions: data.questions,
    answers: {}, flags: {}, pos: 0, totalSeconds: total, remainingSeconds: total, deadline: now + total * 1000, owner,
  };
}

export function answeredCount(run: ExamRun): number {
  return run.questions.filter(q => (run.answers[q.id] ?? []).length > 0).length;
}

/** Time left at `now`, from the deadline. */
export function tick(run: ExamRun, now = Date.now()): ExamRun {
  return { ...run, remainingSeconds: Math.max(0, (run.deadline - now) / 1000) };
}

export function toAttemptRequest(run: ExamRun, timeUp: boolean): AttemptRequest {
  return {
    examId: run.examId,
    mode: 'exam',
    setId: run.setId,
    seconds: Math.round(run.totalSeconds - run.remainingSeconds),
    timeUp,
    answers: run.questions.map(q => ({
      questionId: q.id,
      choiceIds: run.answers[q.id] ?? [],
      flagged: !!run.flags[q.id],
    })),
  };
}

/** False if the browser wouldn't store it (full or blocked): the exam still works, it just can't survive a refresh. */
export function saveRun(storage: SimpleStorage, run: ExamRun): boolean {
  try {
    storage.setItem(runKey(run.owner, run.examId, run.setId), JSON.stringify(run));
    return true;
  } catch {
    return false;
  }
}

export function hasRun(storage: SimpleStorage, run: ExamRun): boolean {
  return storage.getItem(runKey(run.owner, run.examId, run.setId)) !== null;
}

/** Only an exam this owner started; one left by anyone else in this browser stays where it is. */
export function loadRun(storage: SimpleStorage, owner: string, examId: string, setId: string, now = Date.now()): ExamRun | null {
  try {
    const raw = storage.getItem(runKey(owner, examId, setId));
    const run = raw ? (JSON.parse(raw) as ExamRun) : null;
    if (!run || !Array.isArray(run.questions) || !run.questions.length || run.owner !== owner) return null;
    // Saved before deadlines existed: give it the time it had left, from now.
    const deadline = typeof run.deadline === 'number' ? run.deadline : now + (run.remainingSeconds ?? 0) * 1000;
    return tick({ ...run, deadline }, now);
  } catch {
    return null;
  }
}

export function clearRun(storage: SimpleStorage, run: Pick<ExamRun, 'owner' | 'examId' | 'setId'>): void {
  storage.removeItem(runKey(run.owner, run.examId, run.setId));
}

/** Forgets every exam in progress in this browser (on sign-out, so the next person can't pick one up). */
export function clearAllRuns(storage: Pick<Storage, 'length' | 'key' | 'removeItem'>): void {
  const keys: string[] = [];
  for (let i = 0; i < storage.length; i++) {
    const k = storage.key(i);
    if (k?.startsWith('certprep.run.')) keys.push(k);
  }
  keys.forEach(k => storage.removeItem(k));
}
