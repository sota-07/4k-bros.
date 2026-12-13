import { describe, expect, it } from 'vitest';
import { Game, RESULT_DANCES, emptyInput } from '../src/game';
import { buildYear1 } from '../src/stages/year1';

describe('リザルトのダンス', () => {
  it('ゴールするたびに、3 つのダンスから同じ確率でランダムに 1 つ選ばれる', () => {
    expect(RESULT_DANCES).toBe(3);
    const seen = [0, 0, 0];
    for (let i = 0; i < 300; i++) {
      const g = new Game(buildYear1());
      g.phase = 'play';
      g.player.x = g.goal.x + 4;
      g.player.y = g.goal.y + g.goal.h - g.player.h;
      g.update(1 / 60, emptyInput());
      expect(g.phase).toBe('clear');
      seen[g.resultDance]!++;
    }
    // どれも 1/3 前後（300 回なら 100 回前後）
    for (const n of seen) expect(n).toBeGreaterThan(60);
  });
});
