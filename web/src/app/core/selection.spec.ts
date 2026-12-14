import { toggleChoice } from './selection';

describe('toggleChoice', () => {
  it('replaces the pick when one answer is allowed', () => {
    expect(toggleChoice(['a'], 'b', 1)).toEqual(['b']);
  });
  it('adds and removes picks when several are allowed', () => {
    expect(toggleChoice(['a'], 'b', 2)).toEqual(['a', 'b']);
    expect(toggleChoice(['a', 'b'], 'a', 2)).toEqual(['b']);
  });
  it('ignores a pick beyond the number allowed', () => {
    expect(toggleChoice(['a', 'b'], 'c', 2)).toEqual(['a', 'b']);
  });
});
