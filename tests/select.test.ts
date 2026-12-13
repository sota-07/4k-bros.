import { describe, expect, it } from 'vitest';
import { Game, type InputState, emptyInput } from '../src/game';
import { StageSelect } from '../src/select';
import { PROMOTION } from '../src/grading';
import { STAGES, isUnlocked, newProgress, recordClear } from '../src/stages';

const stage = (id: string) => STAGES.find((s) => s.id === id)!;
const DT = 1 / 60;

describe('ステージ一覧と進級', () => {
  const ok = (credits: number, gpa = 2.5) => ({ credits, gpa, requiredOk: true });

  it('1〜4年の 4 つ（就活ステージはなく、4年のあとは面接シーン）。最初は 1年だけ遊べる', () => {
    expect(STAGES.map((s) => s.name)).toEqual(['1年', '2年', '3年', '4年']);
    const p = newProgress();
    expect(STAGES.filter((s) => isUnlocked(s, p)).map((s) => s.id)).toEqual(['y1']);
  });

  it('学年は順番に解放。必修が足りなかった学年からは進めない', () => {
    const p = newProgress();
    const n1 = recordClear(p, 'y1', { credits: 0, gpa: 2.0, requiredOk: false });
    expect(n1.unlocked).toEqual([]);
    expect(isUnlocked(stage('y2'), p)).toBe(false);
    const n2 = recordClear(p, 'y1', ok(30));
    expect(n2.unlocked).toEqual(['2年']);
    expect(isUnlocked(stage('y3'), p)).toBe(false);
  });

  it('成績は「修了 → 単位 → GPA」の順で良いものだけ残す', () => {
    const p = newProgress();
    recordClear(p, 'y1', ok(30, 2.0));
    recordClear(p, 'y1', { credits: 0, gpa: 3.5, requiredOk: false });
    expect(p.records.y1).toEqual(ok(30, 2.0));
    recordClear(p, 'y1', ok(30, 3.0));
    expect(p.records.y1).toEqual(ok(30, 3.0));
    recordClear(p, 'y1', ok(28, 4.0));
    expect(p.records.y1).toEqual(ok(30, 3.0));
  });

  it(`2年の終わりに 1・2年で ${PROMOTION.year2Credits} 単位ないと留年して、記録が消える`, () => {
    const p = newProgress();
    recordClear(p, 'y1', ok(20));
    const n = recordClear(p, 'y2', ok(27));
    expect(n.event).toBe('ryunen');
    expect(n.missing).toBe(PROMOTION.year2Credits - 47);
    expect(p.records).toEqual({});
    expect(isUnlocked(stage('y2'), p)).toBe(false);
  });

  it(`${PROMOTION.year2Credits} 単位あれば 3年へ進級`, () => {
    const p = newProgress();
    recordClear(p, 'y1', ok(20));
    const n = recordClear(p, 'y2', ok(28));
    expect(n.event).toBe(null);
    expect(n.unlocked).toEqual(['3年']);
    expect(n.totalCredits).toBe(48);
  });

  it(`4年を修了して合計 ${PROMOTION.graduateCredits} 単位あれば卒業。卒業してもしなくても、4年のあとは就活の面接へ`, () => {
    const p = newProgress();
    recordClear(p, 'y1', ok(34, 3.0));
    recordClear(p, 'y2', ok(30, 2.0));
    expect(recordClear(p, 'y3', ok(30, 2.5)).interview).toBe(false);
    const short = recordClear(p, 'y4', ok(20, 2.5));
    expect(short.event).toBe('notGraduated');
    expect(short.missing).toBe(PROMOTION.graduateCredits - 114);
    expect(short.interview).toBe(true);
    expect(p.graduated).toBe(false);
    const n = recordClear(p, 'y4', ok(30, 2.5));
    expect(n.event).toBe('graduated');
    expect(n.unlocked).toEqual([]);
    expect(n.cumulativeGpa).toBe(2.5);
    expect(n.interview).toBe(true);
    expect(p.graduated).toBe(true);
  });

  it('4年で必修が足りなくても、就活の面接へ進む', () => {
    const p = newProgress();
    const n = recordClear(p, 'y4', { credits: 0, gpa: 1.0, requiredOk: false });
    expect(n.interview).toBe(true);
  });

  it('どのステージも作れる。どの学年も 36 単位・必修 3 枚', () => {
    for (const s of STAGES) {
      const g = new Game(s.build());
      expect(g.goal.w).toBeGreaterThan(0);
      expect(s.ready).toBe(true);
      expect(g.creditsTotal).toBe(36);
      expect(g.requiredTotal).toBe(3);
    }
  });
});

describe('ステージ選択画面', () => {
  const press = (sel: StageSelect, k: keyof InputState) => {
    sel.update(DT, emptyInput());
    const r = sel.update(DT, { ...emptyInput(), [k]: true });
    sel.update(DT, emptyInput());
    return r;
  };

  it('左右でえらんで、ジャンプで決定', () => {
    const sel = new StageSelect(newProgress());
    sel.open();
    expect(press(sel, 'right')).toBe(null);
    expect(sel.cursor).toBe(1);
    expect(press(sel, 'left')).toBe(null);
    expect(press(sel, 'left')).toBe(null);
    expect(sel.cursor).toBe(STAGES.length - 1); // 端から反対側へ回る
    expect(press(sel, 'right')).toBe(null);
    expect(press(sel, 'jump')).toBe('y1');
  });

  it('まだの学年は選べず、何をすれば解放されるか出る', () => {
    const sel = new StageSelect(newProgress());
    sel.open('y2');
    expect(press(sel, 'jump')).toBe(null);
    expect(sel.notice?.text).toContain('1年を修了');
    sel.progress.records.y1 = { credits: 30, gpa: 2.5, requiredOk: true };
    expect(press(sel, 'jump')).toBe('y2');
  });

  it('開いた瞬間に押しっぱなしのボタンでは決定しない', () => {
    const sel = new StageSelect(newProgress());
    sel.open();
    expect(sel.update(DT, { ...emptyInput(), jump: true })).toBe(null);
  });
});
