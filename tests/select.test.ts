import { describe, expect, it } from 'vitest';
import { Game, type InputState, emptyInput } from '../src/game';
import { StageSelect } from '../src/select';
import { type Progress, STAGES, isUnlocked, recordClear } from '../src/stages';

const stage = (id: string) => STAGES.find((s) => s.id === id)!;
const DT = 1 / 60;

describe('ステージ一覧と解放', () => {
  it('1〜4年と就活の 5 つ。最初は就活だけロック', () => {
    expect(STAGES.map((s) => s.name)).toEqual(['1年', '2年', '3年', '4年', '就活']);
    const p: Progress = {};
    expect(STAGES.filter((s) => !isUnlocked(s, p)).map((s) => s.id)).toEqual(['job']);
  });

  it('4年をクリアすると就活が解放される', () => {
    const p: Progress = {};
    expect(recordClear(p, 'y1', { grade: 'A', total: 85 })).toEqual([]);
    const unlocked = recordClear(p, 'y4', { grade: 'C', total: 61 });
    expect(unlocked.map((s) => s.id)).toEqual(['job']);
    expect(isUnlocked(stage('job'), p)).toBe(true);
    // 2 回目は「新しく解放」にならない
    expect(recordClear(p, 'y4', { grade: 'B', total: 75 })).toEqual([]);
  });

  it('成績はいちばん良いものだけ残す', () => {
    const p: Progress = {};
    recordClear(p, 'y1', { grade: 'B', total: 72 });
    recordClear(p, 'y1', { grade: 'F', total: 30 });
    expect(p.y1).toEqual({ grade: 'B', total: 72 });
    recordClear(p, 'y1', { grade: 'S', total: 95 });
    expect(p.y1).toEqual({ grade: 'S', total: 95 });
  });

  it('どのステージも作れて、ゴールまで歩ける（仮ステージ含む）', () => {
    for (const s of STAGES) {
      const g = new Game(s.build());
      expect(g.goal.w).toBeGreaterThan(0);
      if (s.ready) continue;
      g.phase = 'play';
      for (let f = 0; f < 60 * 10 && g.phase === 'play'; f++) g.update(DT, { ...emptyInput(), right: true });
      expect(g.phase).toBe('clear');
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
    const sel = new StageSelect({});
    sel.open();
    expect(press(sel, 'right')).toBe(null);
    expect(sel.cursor).toBe(1);
    expect(press(sel, 'left')).toBe(null);
    expect(press(sel, 'left')).toBe(null);
    expect(sel.cursor).toBe(STAGES.length - 1); // 端から反対側へ回る
    expect(press(sel, 'right')).toBe(null);
    expect(press(sel, 'jump')).toBe('y1');
  });

  it('開いた瞬間に押しっぱなしのボタンでは決定しない', () => {
    const sel = new StageSelect({});
    sel.open();
    expect(sel.update(DT, { ...emptyInput(), jump: true })).toBe(null);
  });

  it('ロック中の就活は選べず、お知らせが出る', () => {
    const sel = new StageSelect({});
    sel.open('job');
    expect(press(sel, 'jump')).toBe(null);
    expect(sel.notice?.text).toContain('4年');
    sel.progress.y4 = { grade: 'C', total: 60 };
    expect(press(sel, 'jump')).toBe('job');
  });
});
