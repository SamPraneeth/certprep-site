import { AttemptRequest, Question, SetQuestions } from '../api/models';

/** A timed exam in progress. Kept in the browser so a page refresh doesn't lose it. */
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
}

type SimpleStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export const runKey = (examId: string, setId: string) => `certprep.run.${examId}.${setId}`;

export function startRun(examId: string, data: SetQuestions): ExamRun {
  const total = Math.round(data.set.minutes * 60);
  return {
    examId, setId: data.set.id, setName: data.set.name, questions: data.questions,
    answers: {}, flags: {}, pos: 0, totalSeconds: total, remainingSeconds: total,
  };
}

export function answeredCount(run: ExamRun): number {
  return run.questions.filter(q => (run.answers[q.id] ?? []).length > 0).length;
}

export function tick(run: ExamRun, elapsedSeconds: number): ExamRun {
  return { ...run, remainingSeconds: Math.max(0, run.remainingSeconds - elapsedSeconds) };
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

export function saveRun(storage: SimpleStorage, run: ExamRun): void {
  try {
    storage.setItem(runKey(run.examId, run.setId), JSON.stringify(run));
  } catch {
    // Storage full or blocked: the exam still works, it just can't survive a refresh.
  }
}

export function loadRun(storage: SimpleStorage, examId: string, setId: string): ExamRun | null {
  try {
    const raw = storage.getItem(runKey(examId, setId));
    const run = raw ? (JSON.parse(raw) as ExamRun) : null;
    return run && Array.isArray(run.questions) && run.questions.length ? run : null;
  } catch {
    return null;
  }
}

export function clearRun(storage: SimpleStorage, examId: string, setId: string): void {
  storage.removeItem(runKey(examId, setId));
}
