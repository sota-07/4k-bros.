import { describe, expect, it } from 'vitest';
import { Game, type InputState, P, emptyInput } from '../src/game';
import { TILE, buildTestStage } from '../src/level';
import { lowestFilledRow, spriteRowsAreValid } from '../src/sprites';

const DT = 1 / 60;

/** プレイヤーを (タイル x, 足元のタイル y) に置いて、すぐ操作できる状態にする */
function setup(tx: number, groundTy: number): Game {
  const g = new Game(buildTestStage());
  g.phase = 'play';
  const p = g.player;
  p.x = tx * TILE + (TILE - P.w) / 2;
  p.y = groundTy * TILE - P.h;
  g.respawn = { x: p.x, y: p.y };
  return g;
}

function run(g: Game, frames: number, policy: (g: Game, f: number) => Partial<InputState>): void {
  for (let f = 0; f < frames; f++) {
    g.update(DT, { ...emptyInput(), ...policy(g, f) });
    if (g.phase !== 'play') return;
  }
}

describe('ドット絵', () => {
  it('主人公の全ポーズが 19x32 でそろっている', () => {
    expect(spriteRowsAreValid()).toBe(true);
  });

  it('地面に立つポーズは、どれも足元が同じ行にある（走っても浮かない）', () => {
    const feet = lowestFilledRow('stand');
    for (const pose of ['idle2', 'run1', 'run2', 'run3', 'run4', 'carry', 'carryRun'] as const) {
      expect(lowestFilledRow(pose), pose).toBe(feet);
    }
  });
});

describe('試験ステージ', () => {
  it('普通のジャンプは約 3.5 マス', () => {
    const g = setup(3, 20);
    const startY = g.player.y;
    let minY = startY;
    for (let i = 0; i < 60; i++) {
      g.update(DT, { ...emptyInput(), jump: true });
      minY = Math.min(minY, g.player.y);
    }
    const height = startY - minY;
    expect(height).toBeGreaterThan(TILE * 3);
    expect(height).toBeLessThan(TILE * 4.5);
  });

  it('壁ジャンプで縦穴を登れる', () => {
    const g = setup(36, 20);
    let hold: 'left' | 'right' = 'left';
    let jumpCooldown = 0;
    run(g, 60 * 8, (g, f) => {
      const p = g.player;
      jumpCooldown--;
      const top = 10 * TILE;
      if (p.y + p.h <= top - 2 && p.x > 36 * TILE) return { right: true, jump: true };
      if (f < 2) return { left: true, jump: true };
      const nearL = g.solidRect(p.x - 3, p.y + 2, 3, p.h - 4);
      const nearR = g.solidRect(p.x + p.w, p.y + 2, 3, p.h - 4);
      let jump = false;
      if (!p.onGround && jumpCooldown <= 0 && (nearL || nearR) && p.vy > -120) {
        jump = true;
        hold = nearL ? 'right' : 'left';
        jumpCooldown = 6;
      }
      if (p.onGround && f > 5) {
        jump = jumpCooldown <= 0;
        jumpCooldown = 6;
      }
      return { [hold]: true, jump: jump || jumpCooldown > 2 };
    });
    expect(g.player.y + g.player.h).toBeLessThanOrEqual(10 * TILE);
    expect(g.player.x).toBeGreaterThan(39 * TILE);
  });

  it('谷はジャンプだけでは越えられず、ダッシュを使えば越えられる', () => {
    const jumpAcross = (useDash: boolean) => {
      const g = setup(46, 10);
      let jumped = false;
      let dashed = false;
      run(g, 60 * 4, (g) => {
        const p = g.player;
        const atEdge = p.x + p.w >= 53 * TILE - 2;
        const inp: Partial<InputState> = { right: true };
        if (atEdge && !jumped) {
          jumped = true;
          inp.jump = true;
        } else if (jumped && p.vy < 0) inp.jump = true;
        if (useDash && jumped && !dashed && p.vy > -60 && !p.onGround) {
          dashed = true;
          inp.dash = true;
        }
        return inp;
      });
      return g;
    };
    const ng = jumpAcross(false);
    expect(ng.phase).toBe('fall');
    expect(ng.falls).toBe(1);
    const ok = jumpAcross(true);
    expect(ok.phase).toBe('play');
    expect(ok.hits).toBe(0);
    expect(ok.player.x).toBeGreaterThan(61 * TILE);
    expect(ok.player.onGround).toBe(true);
  });

  it('高い壁は、つかんで登れば上に乗れる（ジャンプとダッシュだけでは届かない）', () => {
    const climb = (useGrab: boolean) => {
      const g = setup(73, 10);
      let best = Infinity;
      run(g, 60 * 5, (g, f) => {
        const p = g.player;
        if (p.onGround) best = Math.min(best, p.y + p.h);
        const inp: Partial<InputState> = { right: p.x < 80 * TILE };
        if (f === 20 || f === 21) inp.jump = true;
        if (f > 20 && p.vy < 0 && !useGrab) inp.jump = true;
        if (!useGrab && f === 34) {
          inp.dash = true;
          inp.up = true;
        }
        if (useGrab && f > 22) {
          inp.grab = true;
          inp.up = true;
        }
        return inp;
      });
      return best;
    };
    const top = 2 * TILE;
    expect(climb(false)).toBeGreaterThan(top);
    expect(climb(true)).toBe(top);
  });

  it('過去問を投げると睡魔を倒せて、通路を抜けられる', () => {
    const g = setup(88, 14);
    const suima = g.enemies.find((e) => e.kind === 'suima')!;
    let phase = 0;
    run(g, 60 * 10, (g) => {
      const p = g.player;
      if (phase === 0) {
        // 過去問のところまで歩いてつかむ
        if (g.player.carrying) {
          phase = 1;
          return {};
        }
        return p.x < 90 * TILE ? { right: true } : { grab: true };
      }
      if (phase === 1) {
        if (suima.x - (p.x + p.w) < 90) {
          phase = 2;
          return { grab: true };
        }
        return { right: true };
      }
      if (phase === 2 && suima.alive) return {};
      phase = 3;
      return { right: p.x < 110 * TILE };
    });
    expect(suima.alive).toBe(false);
    expect(g.phase).toBe('play');
    expect(g.hits).toBe(0);
    expect(g.player.x).toBeGreaterThan(109 * TILE);
  });

  it('睡魔にぶつかると死なずに吹っ飛び、被弾回数が増える（無敵中は増えない）', () => {
    const g = setup(95, 14);
    let firstHitFrame = -1;
    run(g, 60 * 3, (g, f) => {
      if (g.hits > 0 && firstHitFrame < 0) firstHitFrame = f;
      return { right: true };
    });
    expect(g.phase).toBe('play');
    expect(firstHitFrame).toBeGreaterThan(0);
    // 3 秒押しっぱなしでも、無敵時間があるので 1 回ずつしか増えない
    expect(g.hits).toBeGreaterThanOrEqual(1);
    expect(g.hits).toBeLessThanOrEqual(2);
  });

  it('酒の足場を、酒が下がったすきに越えてゴールできる', () => {
    const g = setup(111, 14);
    let jumpHold = 0;
    run(g, 60 * 20, (g) => {
      const p = g.player;
      if (p.onGround && jumpHold <= 0) {
        // 前方の酒が高い位置にいるあいだは待つ
        const blocking = g.enemies.some((e) => e.kind === 'sake' && e.alive && e.x - p.x > -10 && e.x - p.x < 90 && e.y < e.baseY + 12);
        const edgeSoon = !g.isOnGround({ ...p, x: p.x + 18 });
        const ahead = g.solidRect(p.x + p.w + 4, p.y + p.h, 2, 1) || g.isOnGround({ ...p, x: p.x + 6 });
        if (edgeSoon && blocking) return { left: p.vx > 0 };
        if (!ahead) {
          if (blocking) return { left: p.vx > 0 };
          jumpHold = 18;
        }
      }
      jumpHold--;
      // 落下中、足場の端を越えそうならブレーキ
      if (!p.onGround && p.vy > 0 && g.enemies.some((e) => e.kind === 'sake' && e.x - p.x > 0 && e.x - p.x < 70)) {
        const landsHere = (dx: number) => {
          for (let k = 1; k < 48; k++) if (g.isOnGround({ ...p, x: p.x + dx, y: p.y + k })) return true;
          return false;
        };
        if (landsHere(0) && !landsHere(24)) return { left: true };
      }
      return { right: true, jump: jumpHold > 0 };
    });
    expect(g.phase).toBe('clear');
    expect(g.hits).toBe(0);
  });

  it('ゴールすると、被弾前と被弾後の成績が出る', () => {
    const g = setup(143, 14);
    g.penalties = ['hit', 'hit', 'fall'];
    run(g, 120, () => ({ right: true }));
    expect(g.phase).toBe('clear');
    const r = g.result!;
    expect(r.steps).toHaveLength(3);
    expect(r.after.credits).toBeLessThanOrEqual(r.before.credits);
    expect(r.after.gpa).toBeLessThan(r.before.gpa);
    expect(r.stats.requiredTotal).toBe(3);
  });

  it('リザルト演出は 1 回ずつ被弾を反映し、ボタンで最後まで飛ばせる', () => {
    const g = setup(143, 14);
    g.penalties = ['hit', 'hit', 'hit', 'hit'];
    run(g, 120, () => ({ right: true }));
    expect(g.resultView()!.applied).toBe(0);
    for (let i = 0; i < 60 * 2.5; i++) g.update(DT, emptyInput());
    const mid = g.resultView()!;
    expect(mid.applied).toBeGreaterThan(0);
    expect(mid.final).toBe(false);
    g.update(DT, { ...emptyInput(), jump: true });
    const end = g.resultView()!;
    expect(end.final).toBe(true);
    expect(end.applied).toBe(4);
    expect(g.phase).toBe('clear');
  });

  it('穴に落ちるとチェックポイントに戻され、転落 1 回として記録。集めた単位はその場では減らない', () => {
    const g = setup(3, 20);
    const coin = g.coins.find((c) => !c.required)!;
    coin.taken = true;
    g.player.y = 30 * TILE;
    g.update(DT, emptyInput());
    expect(g.phase).toBe('fall');
    expect(g.falls).toBe(1);
    for (let i = 0; i < 60; i++) g.update(DT, emptyInput());
    expect(g.phase).toBe('play');
    expect(coin.taken).toBe(true);
  });

  it('単位コインは 40 枚以上、必修は 3 枚', () => {
    const g = new Game(buildTestStage());
    expect(g.creditsTotal).toBeGreaterThanOrEqual(40);
    expect(g.requiredTotal).toBe(3);
  });
});
