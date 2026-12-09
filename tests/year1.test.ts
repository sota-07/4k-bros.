import { describe, expect, it } from 'vitest';
import { Game, type InputState, P, emptyInput } from '../src/game';
import { TILE } from '../src/level';
import { buildYear1 } from '../src/stages/year1';

const DT = 1 / 60;
const G = 18;

function setup(tx: number, groundTy = G): Game {
  const g = new Game(buildYear1());
  g.phase = 'play';
  const p = g.player;
  p.x = tx * TILE + (TILE - P.w) / 2;
  p.y = groundTy * TILE - P.h;
  g.respawn = { x: p.x, y: p.y };
  return g;
}

function run(g: Game, frames: number, policy: (g: Game, f: number) => Partial<InputState>, until?: (g: Game) => boolean): void {
  for (let f = 0; f < frames; f++) {
    g.update(DT, { ...emptyInput(), ...policy(g, f) });
    if (g.phase !== 'play') return;
    if (until?.(g)) return;
  }
}

/**
 * 着地点（タイルの x 座標）を順に跳び移るボット。
 * 地上では着地点まで runUp px 以内か足場の端に来たらジャンプし、空中では着地点の真上に寄せる。
 */
function hopper(targetsTile: number[], runUp = 48) {
  const targets = targetsTile.map((t) => t * TILE);
  let hold = 0;
  let i = 0;
  return (g: Game): Partial<InputState> => {
    const p = g.player;
    const cx = p.x + p.w / 2;
    while (i < targets.length && p.onGround && cx > targets[i]! - 20) i++;
    const t = targets[i];
    if (t === undefined) return { right: true };
    if (p.onGround) {
      const atEdge = !g.isOnGround({ ...p, x: p.x + 6 });
      if (hold <= 0 && (atEdge || t - cx < runUp)) hold = 20;
      if (hold <= 0) return { right: true };
    }
    hold--;
    const want = p.onGround ? 1 : cx < t - 3 ? 1 : cx > t + 3 ? -1 : 0;
    return { right: want > 0, left: want < 0, jump: hold > 0 || p.vy < 0 };
  };
}

describe('1年ステージ', () => {
  it('必修 3 枚、出席コイン 40 枚以上、ゴールがある', () => {
    const g = new Game(buildYear1());
    expect(g.requiredTotal).toBe(3);
    expect(g.attendanceTotal).toBeGreaterThanOrEqual(40);
    expect(g.goal.x).toBeGreaterThan(150 * TILE);
  });

  it('寝坊の足場：乗ると鳴って消え、しばらくすると戻る', () => {
    const g = setup(30, G - 2);
    g.respawn = { x: 25 * TILE, y: G * TILE - P.h }; // 落ちたら足場の外から再開
    const pl = g.platforms[0]!;
    g.update(DT, emptyInput());
    g.update(DT, emptyInput());
    expect(pl.state).toBe('ringing');
    run(g, 120, () => ({}));
    expect(pl.state).toBe('gone');
    expect(g.phase).toBe('fall');
    for (let i = 0; i < 60 * 4; i++) g.update(DT, emptyInput());
    expect(pl.state).toBe('idle');
  });

  it('寝坊の足場（最初の谷）を走ってジャンプで渡れる', () => {
    const g = setup(22);
    run(g, 60 * 8, hopper([30.5, 35.5, 39, 43]), (g) => g.player.x > 44 * TILE);
    expect(g.phase).toBe('play');
    expect(g.player.x).toBeGreaterThan(44 * TILE);
    expect(g.falls).toBe(0);
  });

  it('エナジーを投げると睡魔が起きて、通路を通れる', () => {
    const g = setup(44);
    const suima = g.enemies.find((e) => e.kind === 'suima')!;
    let phase = 0;
    run(g, 60 * 10, (g) => {
      const p = g.player;
      if (phase === 0) {
        if (p.carrying) phase = 1;
        return p.x < 45.5 * TILE ? { right: true } : { grab: !p.carrying };
      }
      if (phase === 1) {
        if (suima.x - (p.x + p.w) < 110) {
          phase = 2;
          return { grab: true };
        }
        return { right: true };
      }
      if (phase === 2 && suima.alive) return {};
      phase = 3;
      return { right: p.x < 63 * TILE };
    });
    expect(suima.alive).toBe(false);
    expect(g.items.find((i) => i.kind === 'energy')!.consumed).toBe(true);
    expect(g.hits).toBe(0);
    expect(g.player.x).toBeGreaterThan(62 * TILE);
  });

  it('睡魔の通路の天井には、左の壁をよじ登って上がれる（必修 1 枚目）', () => {
    const g = setup(48);
    const p = g.player;
    p.x = 50 * TILE - p.w; // 天井のかたまりの左の壁の真下
    let onTop = false;
    run(g, 60 * 7, (_g, f) => {
      if (p.onGround && p.y + p.h === 10 * TILE) onTop = true;
      return { jump: f < 20, grab: !onTop && f > 8, up: !onTop && f > 8, right: onTop || f > 8 };
    }, (g) => g.requiredTaken > 0);
    expect(g.requiredTaken).toBe(1);
    expect(g.hits).toBe(0);
  });

  it('二度寝ふとん：乗ったままだと一定時間ごとに被弾し、動きも遅い', () => {
    const g = setup(74);
    run(g, 60, () => ({}));
    expect(g.player.onFuton).toBe(true);
    expect(g.hits).toBe(0);
    run(g, 60, () => ({}));
    expect(g.hits).toBe(1);
    const g2 = setup(69);
    run(g2, 30, () => ({ right: true }));
    const slow = g2.player.vx;
    expect(slow).toBeLessThanOrEqual(P.run * P.futonSpeedMul + 1);
  });

  it('二度寝ふとんは、机づたいに越えれば被弾しない（必修 2 枚目も取れる）', () => {
    const g = setup(64);
    run(g, 60 * 6, hopper([71.5, 77.5, 84], 74), (g) => g.player.x > 84 * TILE);
    expect(g.player.x).toBeGreaterThan(84 * TILE);
    expect(g.hits).toBe(0);
    expect(g.requiredTaken).toBe(1);
  });

  it('スマホ頭：止まっていると引き寄せられて被弾する', () => {
    const g = setup(92);
    const sm = g.enemies.find((e) => e.kind === 'smaho')!;
    sm.x = 97 * TILE;
    sm.minX = sm.x - sm.w / 2; // その場から動かないように
    sm.maxX = sm.x + sm.w / 2;
    const startX = g.player.x;
    run(g, 60 * 3, () => ({}), (g) => g.hits > 0);
    expect(g.player.x).toBeGreaterThan(startX);
    expect(g.hits).toBe(1);
  });

  it('メガビタを山なりに投げてスマホ頭を倒し、谷と 2 体目を越えられる', () => {
    let ok = false;
    for (let throwDist = 100; throwDist <= 160 && !ok; throwDist += 10) {
      for (let hopDist = 30; hopDist <= 70 && !ok; hopDist += 8) {
        const g = setup(89);
        const [s1, s2] = g.enemies.filter((e) => e.kind === 'smaho');
        let phase = 0;
        let hold = 0;
        run(g, 60 * 12, (g) => {
          const p = g.player;
          if (phase === 0) {
            if (p.carrying) phase = 1;
            return p.x < 90.6 * TILE ? { right: true } : { grab: !p.carrying };
          }
          if (phase === 1) {
            // 近づいたら止まってから投げる
            if (s1!.x - (p.x + p.w) < throwDist) {
              if (Math.abs(p.vx) < 15) {
                phase = 2;
                return { grab: true };
              }
              return {}; // 左を押すと後ろを向いてしまうので、手を離して止まる
            }
            return { right: true };
          }
          if (phase === 2) {
            if (!s1!.alive) phase = 3;
            return { left: p.vx > 0 };
          }
          // 谷はふちでジャンプ、2 体目は近づいたらジャンプして飛び越える
          if (p.onGround && hold <= 0) {
            const atEdge = !g.isOnGround({ ...p, x: p.x + 8 });
            const near = s2!.alive && s2!.x - (p.x + p.w) < hopDist && s2!.x > p.x;
            if (atEdge || near) hold = 18;
          }
          hold--;
          return { right: true, jump: hold > 0 };
        }, (g) => g.player.x > 120 * TILE);
        ok = g.player.x > 120 * TILE && g.hits === 0 && g.falls === 0;
      }
    }
    expect(ok).toBe(true);
  });

  it('寝坊の足場の連続（谷の上）を渡りきれる', () => {
    const g = setup(122);
    run(g, 60 * 8, hopper([128, 132, 136, 140, 144, 148]), (g) => g.player.x > 146 * TILE);
    expect(g.falls).toBe(0);
    expect(g.player.x).toBeGreaterThan(146 * TILE);
  });

  it('最後の睡魔を飛び越えてゴールできる', () => {
    let cleared = false;
    for (let d = 20; d <= 60 && !cleared; d += 5) {
      const g = setup(146);
      const s = g.enemies.filter((e) => e.kind === 'suima').at(-1)!;
      let hold = 0;
      run(g, 60 * 8, (g) => {
        const p = g.player;
        if (p.onGround && hold <= 0 && s.x > p.x && s.x - (p.x + p.w) < d) hold = 18;
        hold--;
        return { right: true, jump: hold > 0 };
      });
      cleared = g.phase === 'clear' && g.hits === 0;
    }
    expect(cleared).toBe(true);
  });
});
