// 3 年ステージ（骨組み）：はじめは右へ、途中から上へも進んで、全体で右上のゴールを目指す
// ・序盤にゼミ発表（3年の敵）を置いて動きを確かめられるようにしている。コインはまだ
import { type Level, LevelBuilder, Tile } from '../level';

export function buildYear3(): Level {
  const W = 150;
  const H = 56;
  const G = 52; // いちばん下の地面の高さ（上面の行）
  const b = new LevelBuilder(W, H);
  /** 厚さ 2 マスの足場（上面が y） */
  const ledge = (x0: number, x1: number, y: number) => b.fill(x0, y, x1, y + 1);
  /** すり抜けられる机の足場 */
  const desk = (x0: number, x1: number, y: number) => b.fill(x0, y, x1, y, Tile.OneWay);

  // ── A. 地上を右へ（小さな谷をいくつか） ──
  b.ground(0, 12, G);
  b.add({ kind: 'start', x: 2, y: G - 1 });
  b.add({ kind: 'decor', decor: 'lamp', x: 10, y: G - 1 });
  // 投げて使う道具（ゼミ発表を論破する用）
  b.add({ kind: 'item', item: 'kakomon', x: 5, y: G - 1 });
  b.add({ kind: 'item', item: 'energy', x: 7, y: G - 1 });
  b.ground(16, 26, G);
  // ゼミ発表 1：質問弾は机に乗ってよける
  desk(17, 19, G - 3);
  b.add({ kind: 'zemi', x: 23, y: G - 1, minX: 21, maxX: 26 });
  b.ground(30, 58, G);
  b.add({ kind: 'checkpoint', x: 32, y: G - 1 });
  // ゼミ発表 2
  b.add({ kind: 'zemi', x: 39, y: G - 1, minX: 35, maxX: 42 });

  // ── B. 上へ 1：左右交互の足場を登る ──
  desk(44, 47, G - 3);
  ledge(50, 53, G - 6);
  desk(45, 48, G - 9);
  ledge(51, 54, G - 12);
  desk(45, 48, G - 15);
  ledge(51, 64, G - 18); // 登りきった先は、そのまま右へ続く
  b.fill(59, G - 16, 60, H - 1); // 塔の右の壁（下の地面から右へは行けない）
  b.add({ kind: 'checkpoint', x: 56, y: G - 19 });

  // ── C. 高いところを右へ（下は底なし） ──
  const C = G - 18; // 34
  ledge(68, 72, C - 1);
  b.add({ kind: 'alarm', x: 76, y: C - 1, w: 2 });
  b.add({ kind: 'alarm', x: 80, y: C - 2, w: 2 });
  ledge(84, 92, C - 3);
  b.add({ kind: 'checkpoint', x: 86, y: C - 4 });
  b.fill(93, C - 10, 94, C - 2); // よじ登る壁（7 マス）
  ledge(95, 104, C - 10);
  b.add({ kind: 'decor', decor: 'board', x: 98, y: C - 11 });

  // ── D. 上へ 2：壁ジャンプでたて穴を登る ──
  const D = C - 10; // 24
  ledge(105, 112, D);
  b.add({ kind: 'checkpoint', x: 103, y: D - 1 });
  b.fill(105, 6, 106, D - 4); // たて穴の左の壁（下は 3 マスあいていて入れる）
  b.fill(111, 12, 112, D - 1); // たて穴の右の壁（上から右へ乗り越える）
  desk(107, 108, D - 3);
  desk(109, 110, D - 6);
  desk(107, 108, D - 9);

  // ── E. いちばん上を右へ。ゴールは右上 ──
  ledge(113, 126, 12);
  b.add({ kind: 'checkpoint', x: 116, y: 11 });
  b.add({ kind: 'alarm', x: 128, y: 11, w: 2 });
  ledge(131, 136, 10);
  ledge(139, W - 1, 8);
  b.add({ kind: 'decor', decor: 'sakura', x: 141, y: 7 });
  b.add({ kind: 'goal', x: 145, y: 7 });

  return {
    theme: 'spring',
    name: '3年',
    subtitle: '準備中',
    hint: '右上を目指せ。ゼミ発表の質問弾をよけて、過去問やドリンクで論破しよう',
    targetTime: 110,
    width: W,
    height: H,
    tiles: b.tiles,
    entities: b.entities,
  };
}
