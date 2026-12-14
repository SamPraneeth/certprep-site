import { clock, duration } from './format';

describe('clock', () => {
  it('shows minutes and seconds under an hour', () => {
    expect(clock(23 * 60 + 5)).toBe('23:05');
  });
  it('shows hours when the time is an hour or more', () => {
    expect(clock(2 * 3600 - 1)).toBe('1:59:59');
  });
  it('never shows a negative time', () => {
    expect(clock(-4)).toBe('0:00');
  });
});

describe('duration', () => {
  it('reads naturally', () => {
    expect(duration(20)).toBe('under a minute');
    expect(duration(60)).toBe('1 minute');
    expect(duration(600)).toBe('10 minutes');
  });
});
