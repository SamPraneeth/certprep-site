import { Question, SetQuestions } from '../api/models';
import { answeredCount, clearRun, loadRun, saveRun, startRun, tick, toAttemptRequest } from './exam-run';

const q = (id: string, domainId = '1'): Question => ({
  id, examId: 'ccao-f', domainId, domainName: 'D' + domainId, stem: 'Stem ' + id, selectCount: 1,
  choices: [{ id: id + 'a', text: 'A' }, { id: id + 'b', text: 'B' }],
  label: { id: 'sourced', title: 'AI-generated · answer backed by the linked official page', description: '' },
});

const data: SetQuestions = {
  set: { id: 't1', kind: 'test', name: 'Test 1', minutes: 24, questionCount: 2 },
  questions: [q('q1'), q('q2', '2')],
};

class MemoryStorage implements Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  map = new Map<string, string>();
  getItem(k: string) { return this.map.get(k) ?? null; }
  setItem(k: string, v: string) { this.map.set(k, v); }
  removeItem(k: string) { this.map.delete(k); }
}

describe('exam run', () => {
  const t0 = 1_700_000_000_000;

  it('starts with the full time and nothing answered', () => {
    const run = startRun('ccao-f', data, 'guest:a', t0);
    expect(run.deadline).toBe(t0 + 24 * 60 * 1000);
    expect(run.remainingSeconds).toBe(24 * 60);
    expect(answeredCount(run)).toBe(0);
    expect(run.questions.map(x => x.id)).toEqual(['q1', 'q2']);
  });

  it('counts down to the deadline and stops at zero', () => {
    const run = startRun('ccao-f', data, 'guest:a', t0);
    expect(tick(run, t0 + 60_000).remainingSeconds).toBe(23 * 60);
    expect(tick(run, t0 + 99_999_000).remainingSeconds).toBe(0);
  });

  it('keeps counting while the page is closed', () => {
    const storage = new MemoryStorage();
    saveRun(storage, startRun('ccao-f', data, 'guest:a', t0));
    const back = loadRun(storage, 'guest:a', 'ccao-f', 't1', t0 + 5 * 60_000);
    expect(back?.remainingSeconds).toBe(19 * 60);
  });

  it('gives an exam saved before deadlines existed the time it had left', () => {
    const storage = new MemoryStorage();
    const { deadline, ...old } = startRun('ccao-f', data, 'guest:a', t0);
    storage.setItem('certprep.run.guest:a.ccao-f.t1', JSON.stringify({ ...old, remainingSeconds: 600 }));
    const back = loadRun(storage, 'guest:a', 'ccao-f', 't1', t0 + 3_600_000);
    expect(back?.deadline).toBe(t0 + 3_600_000 + 600_000);
    expect(back?.remainingSeconds).toBe(600);
  });

  it('sends every question, answered or not, with the time used', () => {
    const run = startRun('ccao-f', data, 'guest:a', t0);
    run.answers['q1'] = ['q1b'];
    run.flags['q2'] = true;
    const spent = tick(run, t0 + 125_400);
    const req = toAttemptRequest(spent, false);
    expect(req).toEqual({
      examId: 'ccao-f', mode: 'exam', setId: 't1', seconds: 125, timeUp: false,
      answers: [
        { questionId: 'q1', choiceIds: ['q1b'], flagged: false },
        { questionId: 'q2', choiceIds: [], flagged: true },
      ],
    });
  });

  it('is saved in the browser and can be picked up again', () => {
    const storage = new MemoryStorage();
    const run = startRun('ccao-f', data, 'guest:a', t0);
    run.answers['q2'] = ['q2a'];
    saveRun(storage, run);
    const back = loadRun(storage, 'guest:a', 'ccao-f', 't1', t0);
    expect(back?.answers).toEqual({ q2: ['q2a'] });
    clearRun(storage, run);
    expect(loadRun(storage, 'guest:a', 'ccao-f', 't1')).toBeNull();
  });

  it("keeps each owner's exam apart and never hands one to another owner", () => {
    const storage = new MemoryStorage();
    const mine = startRun('ccao-f', data, 'user:1', t0);
    mine.answers['q1'] = ['q1a'];
    expect(saveRun(storage, mine)).toBe(true);
    expect(storage.getItem('certprep.run.user:1.ccao-f.t1')).not.toBeNull();
    expect(loadRun(storage, 'guest:a', 'ccao-f', 't1', t0)).toBeNull();
    expect(loadRun(storage, 'user:1', 'ccao-f', 't1', t0)?.answers).toEqual({ q1: ['q1a'] });
    // Copied under another owner's key, it still isn't theirs.
    storage.setItem('certprep.run.guest:a.ccao-f.t1', storage.getItem('certprep.run.user:1.ccao-f.t1')!);
    expect(loadRun(storage, 'guest:a', 'ccao-f', 't1', t0)).toBeNull();
  });

  it('ignores saved data it cannot read', () => {
    const storage = new MemoryStorage();
    storage.setItem('certprep.run.guest:a.ccao-f.t1', '{not json');
    expect(loadRun(storage, 'guest:a', 'ccao-f', 't1')).toBeNull();
  });
});

describe('clearAllRuns', () => {
  it('removes every saved exam in progress and nothing else', async () => {
    const { clearAllRuns } = await import('./exam-run');
    const store = new Map<string, string>([
      ['certprep.run.ccao-f.t1', '{}'], ['certprep.run.clf-c02.sample', '{}'], ['other', 'keep'],
    ]);
    const storage = {
      get length() { return store.size; },
      key: (i: number) => [...store.keys()][i] ?? null,
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    clearAllRuns(storage);
    expect([...store.keys()]).toEqual(['other']);
  });
});
