// ステージを自動で動かすテスト用のボット
import { Game, type InputState, P, emptyInput } from '../src/game';
import { type Level, TILE } from '../src/level';

export const DT = 1 / 60;
export const G = 18;

/**
 * タイル (tx, 地面の行) に主人公を置いて、すぐ遊べる状態にする。
 * 地形を確かめるテストでは、酒は取らないように最初から片づけておく（keepSake で残す）
 */
export function setupAt(build: () => Level, tx: number, groundTy = G, opts: { keepSake?: boolean; rng?: () => number } = {}): Game {
  const g = new Game(build(), opts.rng);
  if (!opts.keepSake) for (const s of g.sakes) s.taken = true;
  g.phase = 'play';
  const p = g.player;
  p.x = tx * TILE + (TILE - P.w) / 2;
  p.y = groundTy * TILE - P.h;
  g.respawn = { x: p.x, y: p.y };
  return g;
}

export function run(g: Game, frames: number, policy: (g: Game, f: number) => Partial<InputState>, until?: (g: Game) => boolean): void {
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
export function hopper(targetsTile: number[], runUp = 48) {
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
