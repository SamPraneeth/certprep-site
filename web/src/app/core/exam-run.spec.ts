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
  it('starts with the full time and nothing answered', () => {
    const run = startRun('ccao-f', data);
    expect(run.remainingSeconds).toBe(24 * 60);
    expect(answeredCount(run)).toBe(0);
    expect(run.questions.map(x => x.id)).toEqual(['q1', 'q2']);
  });

  it('counts down and stops at zero', () => {
    const run = startRun('ccao-f', data);
    expect(tick(run, 60).remainingSeconds).toBe(23 * 60);
    expect(tick(run, 99999).remainingSeconds).toBe(0);
  });

  it('sends every question, answered or not, with the time used', () => {
    const run = startRun('ccao-f', data);
    run.answers['q1'] = ['q1b'];
    run.flags['q2'] = true;
    const spent = tick(run, 125.4);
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
    const run = startRun('ccao-f', data);
    run.answers['q2'] = ['q2a'];
    saveRun(storage, run);
    const back = loadRun(storage, 'ccao-f', 't1');
    expect(back?.answers).toEqual({ q2: ['q2a'] });
    clearRun(storage, 'ccao-f', 't1');
    expect(loadRun(storage, 'ccao-f', 't1')).toBeNull();
  });

  it('ignores saved data it cannot read', () => {
    const storage = new MemoryStorage();
    storage.setItem('certprep.run.ccao-f.t1', '{not json');
    expect(loadRun(storage, 'ccao-f', 't1')).toBeNull();
  });
});
