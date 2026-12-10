import { describe, expect, it } from 'vitest';
import { GRADING, type StageStats, makeReport, timeGpa } from '../src/grading';

const base: StageStats = {
  credits: 30, creditsTotal: 36, required: 3, requiredTotal: 3, time: 75, targetTime: 75, penalties: [],
};

describe('成績の計算（単位と GPA）', () => {
  it('目標タイムちょうどで GPA 2.5、取った単位はそのまま', () => {
    const r = makeReport(base);
    expect(r.before).toEqual({ credits: 30, gpa: 2.5 });
    expect(r.requiredOk).toBe(true);
    expect(r.after).toEqual({ credits: 30, gpa: 2.5 });
  });

  it('タイムが 10% 速いごとに +0.3、遅いごとに -0.3。0.0〜4.0 におさまる', () => {
    expect(timeGpa(67.5, 75)).toBe(2.8);
    expect(timeGpa(60, 75)).toBe(3.1);
    expect(timeGpa(82.5, 75)).toBe(2.2);
    expect(timeGpa(10, 75)).toBe(GRADING.gpaMax);
    expect(timeGpa(500, 75)).toBe(GRADING.gpaMin);
  });

  it('被弾で -2 単位・GPA -0.1、転落で -4 単位・GPA -0.2 ずつぶっとぶ', () => {
    const r = makeReport({ ...base, penalties: ['hit', 'fall', 'hit'] });
    expect(r.steps).toEqual([
      { credits: 28, gpa: 2.4 },
      { credits: 24, gpa: 2.2 },
      { credits: 22, gpa: 2.1 },
    ]);
    expect(r.after).toEqual({ credits: 22, gpa: 2.1 });
  });

  it('単位も GPA も 0 より下にはならない', () => {
    const r = makeReport({ ...base, credits: 5, time: 140, penalties: ['fall', 'fall', 'fall'] });
    expect(r.after.credits).toBe(0);
    expect(r.after.gpa).toBe(0);
  });

  it('必修が 1 枚でも足りないと、その年の単位は全部ぶっとぶ（GPA はそのまま）', () => {
    const r = makeReport({ ...base, required: 2, penalties: ['hit'] });
    expect(r.requiredOk).toBe(false);
    expect(r.steps.at(-1)).toEqual({ credits: 28, gpa: 2.4 });
    expect(r.after).toEqual({ credits: 0, gpa: 2.4 });
  });
});
