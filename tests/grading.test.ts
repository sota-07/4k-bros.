import { describe, expect, it } from 'vitest';
import { GRADING, type StageStats, gradeOf, makeReport, timePoints } from '../src/grading';

const base: StageStats = {
  attendance: 50, attendanceTotal: 50, required: 3, requiredTotal: 3, time: 50, targetTime: 60, penalties: [],
};

describe('成績の計算', () => {
  it('全部そろって目標タイム以内なら 100 点で S', () => {
    const r = makeReport(base);
    expect(r.before.total).toBe(100);
    expect(r.after.grade).toBe('S');
    expect(r.after.gp).toBe(4);
    expect(r.after.credits).toBe(GRADING.creditsPerStage);
  });

  it('評価の境目', () => {
    expect(gradeOf(90).grade).toBe('S');
    expect(gradeOf(89).grade).toBe('A');
    expect(gradeOf(80).grade).toBe('A');
    expect(gradeOf(70).grade).toBe('B');
    expect(gradeOf(60).grade).toBe('C');
    expect(gradeOf(59).grade).toBe('F');
  });

  it('タイムは目標以内で満点、目標の 2 倍で 0 点', () => {
    expect(timePoints(60, 60)).toBe(GRADING.timePoints);
    expect(timePoints(90, 60)).toBe(Math.round(GRADING.timePoints / 2));
    expect(timePoints(120, 60)).toBe(0);
    expect(timePoints(300, 60)).toBe(0);
  });

  it('必修を 1 枚落とすと 10 点減って、評価がほぼ 1 段下がる', () => {
    const r = makeReport({ ...base, required: 2 });
    expect(r.before.requiredPoints).toBe(20);
    expect(r.before.grade).toBe('S');
    const r2 = makeReport({ ...base, required: 2, attendance: 45 });
    expect(r2.before.grade).toBe('A');
  });

  it('被弾で 2 枚、転落で 4 枚減り、0 より下にはならない', () => {
    const r = makeReport({ ...base, attendance: 9, penalties: ['hit', 'fall', 'hit', 'fall'] });
    expect(r.steps.map((s) => s.attendance)).toEqual([7, 3, 1, 0]);
    expect(r.after.attendance).toBe(0);
  });

  it('被弾しすぎると F で単位 0（単位がぶっとぶ）', () => {
    const r = makeReport({ ...base, required: 1, time: 70, penalties: ['fall', 'fall', 'fall', 'fall', 'fall', 'fall', 'fall', 'fall', 'fall', 'hit'] });
    expect(r.before.grade).not.toBe('F');
    expect(r.after.grade).toBe('F');
    expect(r.after.credits).toBe(0);
  });
});
