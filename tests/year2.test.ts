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

  it('寝坊の足場だけで谷を渡りきれる', () => {
    const g = setup(77);
    run(g, 60 * 8, hopper([84, 89, 94, 98, 103], 74), (g) => g.player.x > 102 * TILE);
    expect(g.falls).toBe(0);
    expect(g.player.x).toBeGreaterThan(102 * TILE);
  });

  it('メガビタでスマホ頭を倒し、広い谷を越えて（谷の上の単位も取れる）、2 体目も越えられる', () => {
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
        const valleyCoin = g.coins.find((c) => c.x === 122 * TILE + TILE / 2)!;
        ok = g.player.x > 138 * TILE && g.hits === 0 && g.falls === 0 && valleyCoin.taken;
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

  it('最後の睡魔を越え、二度寝ベッドのあいだの必修（3 枚目）を取ってゴールできる', () => {
    let cleared = false;
    for (let d = 20; d <= 60 && !cleared; d += 5) {
      for (let near = 4; near <= 40 && !cleared; near += 4) {
        for (let hold0 = 6; hold0 <= 18 && !cleared; hold0 += 2) {
          const g = setup(173);
          const s = g.enemies.filter((e) => e.kind === 'suima').at(-1)!;
          const beds = g.enemies.filter((e) => e.kind === 'bed');
          let hold = 0;
          run(g, 60 * 14, (g) => {
            const p = g.player;
            if (p.onGround && hold <= 0) {
              if (s.alive && s.x > p.x && s.x - (p.x + p.w) < d) hold = 18;
              const bed = beds.find((b) => b.alive && b.x - b.w / 2 > p.x);
              if (bed && bed.x - bed.w / 2 - (p.x + p.w) < near) hold = hold0;
            }
            hold--;
            return { right: true, jump: hold > 0 };
          });
          cleared = g.phase === 'clear' && g.hits === 0 && g.requiredTaken === 1;
        }
      }
    }
    expect(cleared).toBe(true);
  });

  it('二度寝ベッドに触ると爆発して被弾し、「二度寝！」と出てベッドは消える', () => {
    const g = setup(184);
    const bed = g.enemies.find((e) => e.kind === 'bed')!;
    run(g, 60 * 3, () => ({ right: true }), (g) => g.hits > 0);
    expect(g.hits).toBe(1);
    expect(bed.alive).toBe(false);
    expect(g.particles.some((q) => q.text === '二度寝！')).toBe(true);
  });

  it('酒は 5 本で、1 本目はスタートのすぐ先にある', () => {
    const g = setupAt(buildYear2, 2, G, { keepSake: true });
    expect(g.sakes.length).toBe(5);
    expect(Math.min(...g.sakes.map((s) => s.x))).toBeLessThan(6 * TILE + TILE);
  });

  it('目標タイムは 1 年より長い', () => {
    expect(setup(2).level.targetTime).toBeGreaterThan(75);
  });
});
