import { describe, expect, it } from 'vitest';
import { emptyInput } from '../src/game';
import { Interview, TYPE_SPEED, holdTime, interviewScript } from '../src/interview';

const DT = 1 / 60;
const texts = (s: ReturnType<typeof interviewScript>) => s.lines.map((l) => l.text).join('\n');

describe('就活の面接シーン', () => {
  it('あいさつのあとに、まず GPA、それから念のため取得単位数を聞かれる', () => {
    const s = interviewScript({ credits: 130, gpa: 3.0, requiredOk: true });
    const all = texts(s);
    const hello = all.indexOf('よろしくお願いします');
    const gpa = all.indexOf('3.00です');
    const ask = all.indexOf('念のため、取得単位数');
    const credits = all.indexOf('130単位です');
    expect(hello).toBeGreaterThan(0);
    expect(gpa).toBeGreaterThan(hello);
    expect(ask).toBeGreaterThan(gpa);
    expect(credits).toBeGreaterThan(ask);
    expect(s.lines[0]!.who).toBe('narration');
  });

  it('GPA 0.4 だと「GPAが0.40！！！？？」とおどろかれ、ドン引きされてお祈り', () => {
    const s = interviewScript({ credits: 40, gpa: 0.4, requiredOk: false });
    const shock = s.lines.find((l) => l.text === 'GPAが0.40！！！？？')!;
    expect(shock.who).toBe('boss');
    expect(shock.mood).toBe('shock');
    expect(shock.shake).toBe(true);
    expect(s.lines.filter((l) => l.who === 'boss' && l.mood === 'hiku').length).toBeGreaterThanOrEqual(3);
    expect(texts(s)).toContain('必修');
    expect(s.verdict).toBe('oinori');
  });

  it('卒業できて GPA が高ければ内定。卒業できなければ GPA が高くてもお祈り', () => {
    expect(interviewScript({ credits: 124, gpa: 3.6, requiredOk: true }).verdict).toBe('naitei');
    expect(interviewScript({ credits: 124, gpa: 2.0, requiredOk: true }).verdict).toBe('oinori');
    expect(interviewScript({ credits: 110, gpa: 3.6, requiredOk: true }).verdict).toBe('oinori');
    expect(interviewScript({ credits: 130, gpa: 3.6, requiredOk: false }).verdict).toBe('oinori');
  });

  it('成績が低いほど、驚かれたり引かれたりするセリフが多い', () => {
    const hiku = (c: number, g: number) => interviewScript({ credits: c, gpa: g, requiredOk: true }).lines.filter((l) => l.mood === 'hiku' || l.mood === 'shock').length;
    expect(hiku(130, 3.6)).toBe(0);
    expect(hiku(90, 1.0)).toBeGreaterThan(hiku(118, 2.0));
    expect(hiku(30, 0.3)).toBeGreaterThan(hiku(90, 1.0));
  });

  it('面接官は怒らない（「！」で責めるセリフがない）', () => {
    for (const [c, g, r] of [[30, 0.3, false], [90, 1.0, true], [118, 2.0, true]] as const) {
      const s = interviewScript({ credits: c, gpa: g, requiredOk: r });
      for (const l of s.lines.filter((l) => l.who === 'boss' && l.mood !== 'shock' && l.mood !== 'happy')) {
        expect(l.text, l.text).not.toMatch(/[！!]$/);
      }
    }
  });

  it('何もしなくても自動で進んで、最後に結果の札が出る。押すとステージ選択へもどる', () => {
    const iv = new Interview({ credits: 60, gpa: 1.2, requiredOk: true });
    const total = iv.lines.reduce((a, l) => a + l.text.length / TYPE_SPEED + holdTime(l), 0);
    for (let f = 0; f < 60 * (total + 2) && !iv.ending; f++) iv.update(DT, emptyInput());
    expect(iv.ending).toBe(true);
    expect(iv.done).toBe(false);
    for (let f = 0; f < 90; f++) iv.update(DT, emptyInput());
    iv.update(DT, { ...emptyInput(), jump: true });
    expect(iv.done).toBe(true);
  });

  it('タップすると、まず文字を出し切り、もう一度で次の行へ', () => {
    const iv = new Interview({ credits: 130, gpa: 3.0, requiredOk: true });
    iv.update(DT, emptyInput());
    expect(iv.typing).toBe(true);
    iv.tap();
    expect(iv.typing).toBe(false);
    expect(iv.visibleText()).toBe(iv.lines[0]!.text);
    iv.tap();
    expect(iv.index).toBe(1);
    expect(iv.visibleText()).toBe('');
  });
});
