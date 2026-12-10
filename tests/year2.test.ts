import { describe, expect, it } from 'vitest';
import type { InputState } from '../src/game';
import { TILE } from '../src/level';
import { buildYear2 } from '../src/stages/year2';
import { G, hopper, run, setupAt } from './bot';

const setup = (tx: number, groundTy = G) => setupAt(buildYear2, tx, groundTy);

describe('2年ステージ（仮）', () => {
  it('寝坊の足場（間が広い）を渡れて、必修 1 枚目も取れる', () => {
    const g = setup(17, G - 4);
    run(g, 60 * 8, hopper([23.5, 28.5, 33.5, 38.5, 45]), (g) => g.player.x > 45 * TILE);
    expect(g.falls).toBe(0);
    expect(g.player.x).toBeGreaterThan(45 * TILE);
    expect(g.requiredTaken).toBe(1);
  });

  it('長い通路の上には、左の壁をよじ登って上がれる（必修 2 枚目）', () => {
    const g = setup(50);
    const p = g.player;
    p.x = 53 * TILE - p.w;
    let onTop = false;
    run(g, 60 * 8, (_g, f) => {
      if (p.onGround && p.y + p.h === 9 * TILE) onTop = true;
      return { jump: f < 20, grab: !onTop && f > 8, up: !onTop && f > 8, right: onTop || f > 8 };
    }, (g) => g.requiredTaken > 0);
    expect(g.requiredTaken).toBe(1);
    expect(g.hits).toBe(0);
  });

  it('通路の睡魔 2 体は、エナジーを 1 本ずつ投げれば起こせる', () => {
    const g = setup(46);
    const [s1, s2] = g.enemies.filter((e) => e.kind === 'suima');
    let phase = 0;
    run(g, 60 * 20, (g) => {
      const p = g.player;
      const target = phase < 3 ? s1! : s2!;
      const fetchX = phase < 3 ? 47.5 : 49.5;
      if (phase === 0 || phase === 3) {
        // ドリンクのところへ戻って拾う
        if (p.carrying) {
          phase++;
          return {};
        }
        const dx = fetchX * TILE - (p.x + p.w / 2);
        if (Math.abs(dx) > 4) return dx > 0 ? { right: true } : { left: true };
        return { grab: true };
      }
      if (phase === 1 || phase === 4) {
        if (target.x - (p.x + p.w) < 100) {
          phase++;
          return { grab: true };
        }
        return { right: true };
      }
      if (target.alive) return {};
      if (phase === 2) {
        phase = 3;
        return {};
      }
      return { right: p.x < 74 * TILE };
    }, (g) => g.player.x > 73 * TILE);
    expect(s1!.alive).toBe(false);
    expect(s2!.alive).toBe(false);
    expect(g.hits).toBe(0);
    expect(g.player.x).toBeGreaterThan(73 * TILE);
  });

  it('ふとんの上の寝坊の足場を渡りきれる（被弾なし）', () => {
    const g = setup(77);
    run(g, 60 * 8, hopper([84, 89, 94, 98, 103], 74), (g) => g.player.x > 102 * TILE);
    expect(g.hits).toBe(0);
    expect(g.player.x).toBeGreaterThan(102 * TILE);
  });

  it('メガビタでスマホ頭を倒し、広い谷を越えて（必修 3 枚目）、2 体目も越えられる', () => {
    let ok = false;
    for (let throwDist = 100; throwDist <= 170 && !ok; throwDist += 10) {
      for (let hopDist = 30; hopDist <= 70 && !ok; hopDist += 8) {
        const g = setup(103);
        const [s1, s2] = g.enemies.filter((e) => e.kind === 'smaho');
        let phase = 0;
        let hold = 0;
        run(g, 60 * 12, (g): Partial<InputState> => {
          const p = g.player;
          if (phase === 0) {
            if (p.carrying) phase = 1;
            return p.x < 104.6 * TILE ? { right: true } : { grab: !p.carrying };
          }
          if (phase === 1) {
            if (s1!.x - (p.x + p.w) < throwDist) {
              if (Math.abs(p.vx) < 15) {
                phase = 2;
                return { grab: true };
              }
              return {};
            }
            return { right: true };
          }
          if (phase === 2) {
            if (!s1!.alive) phase = 3;
            return { left: p.vx > 0 };
          }
          if (p.onGround && hold <= 0) {
            const atEdge = !g.isOnGround({ ...p, x: p.x + 8 });
            const near = s2!.alive && s2!.x - (p.x + p.w) < hopDist && s2!.x > p.x;
            if (atEdge || near) hold = 18;
          }
          hold--;
          return { right: true, jump: hold > 0 };
        }, (g) => g.player.x > 138 * TILE);
        ok = g.player.x > 138 * TILE && g.hits === 0 && g.falls === 0 && g.requiredTaken === 1;
      }
    }
    expect(ok).toBe(true);
  });

  it('寝坊の足場の連続（間が広い）を渡りきれる', () => {
    const g = setup(140);
    run(g, 60 * 10, hopper([145, 150, 155, 160, 165, 169, 174]), (g) => g.player.x > 173 * TILE);
    expect(g.falls).toBe(0);
    expect(g.player.x).toBeGreaterThan(173 * TILE);
  });

  it('最後の睡魔と酒をかわしてゴールできる', () => {
    let cleared = false;
    for (let d = 20; d <= 60 && !cleared; d += 5) {
      for (let wait = 0; wait <= 3 && !cleared; wait += 0.25) {
        const g = setup(173);
        const s = g.enemies.filter((e) => e.kind === 'suima').at(-1)!;
        let hold = 0;
        let f0 = 0;
        run(g, 60 * 12, (g, f) => {
          const p = g.player;
          // 酒の手前で、タイミングを待つ
          if (p.x > 186 * TILE && p.x < 187 * TILE && f0 === 0) f0 = f;
          if (f0 > 0 && f - f0 < wait * 60) return {};
          if (p.onGround && hold <= 0 && s.alive && s.x > p.x && s.x - (p.x + p.w) < d) hold = 18;
          hold--;
          return { right: true, jump: hold > 0 };
        });
        cleared = g.phase === 'clear' && g.hits === 0;
      }
    }
    expect(cleared).toBe(true);
  });

  it('酒は、地上を走り抜けるだけだと当たることがある（タイミングが要る）', () => {
    let hitSomeTime = false;
    for (let delay = 0; delay < 3 && !hitSomeTime; delay += 0.2) {
      const g = setup(186);
      run(g, 60 * 6, (_g, f) => ({ right: f > delay * 60 }), (g) => g.hits > 0);
      hitSomeTime = g.hits > 0;
    }
    expect(hitSomeTime).toBe(true);
  });

  it('目標タイムは 1 年より長い', () => {
    expect(setup(2).level.targetTime).toBeGreaterThan(75);
  });
});
