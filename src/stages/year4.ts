// 4 年ステージ（骨組み）：右へ進んでは上へ、を 3 回くり返して、右上のゴールを目指す
// ・3 年より高く、足場も小さい。序盤に卒論モンスター（4年の敵）を置いている。コインはまだ
import { type Level, LevelBuilder, Tile } from '../level';

export function buildYear4(): Level {
  const W = 170;
  const H = 72;
  const G = 68; // いちばん下の地面の高さ（上面の行）
  const b = new LevelBuilder(W, H);
  const ledge = (x0: number, x1: number, y: number) => b.fill(x0, y, x1, y + 1);
  const desk = (x0: number, x1: number, y: number) => b.fill(x0, y, x1, y, Tile.OneWay);

  // ── A. 地上を右へ（寝坊の足場で谷を渡る） ──
  b.ground(0, 10, G);
  b.add({ kind: 'start', x: 2, y: G - 1 });
  // 投げて使う道具（卒論モンスターは 2 回当てると倒せる）
  b.add({ kind: 'item', item: 'kakomon', x: 4, y: G - 1 });
  b.add({ kind: 'item', item: 'megavita', x: 6, y: G - 1 });
  b.add({ kind: 'item', item: 'energy', x: 8, y: G - 1 });
  b.add({ kind: 'alarm', x: 12, y: G - 2, w: 2 });
  b.add({ kind: 'alarm', x: 15, y: G - 3, w: 1 });
  b.ground(18, 44, G);
  b.add({ kind: 'checkpoint', x: 20, y: G - 1 });
  // 卒論モンスター（耐久 2）：赤ペン添削を山なりに飛ばしてくる
  b.add({ kind: 'sotsuron', x: 26, y: G - 1, minX: 23, maxX: 29 });

  // ── B. 上へ 1：机の足場を交互に登る ──
  desk(32, 35, G - 3);
  desk(38, 41, G - 6);
  desk(32, 35, G - 9);
  desk(38, 41, G - 12);
  desk(32, 35, G - 15);
  desk(38, 41, G - 18);
  b.fill(45, G - 19, 46, H - 1); // 塔の右の壁
  const B = G - 21; // 47
  ledge(42, 52, B);
  b.add({ kind: 'checkpoint', x: 48, y: B - 1 });

  // ── C. 高いところを右へ（下は底なし） ──
  b.add({ kind: 'alarm', x: 55, y: B - 1, w: 2 });
  ledge(58, 62, B - 2);
  b.add({ kind: 'alarm', x: 65, y: B - 3, w: 2 });
  b.add({ kind: 'alarm', x: 69, y: B - 4, w: 2 });
  ledge(73, 80, B - 5);
  b.add({ kind: 'checkpoint', x: 75, y: B - 6 });
  b.fill(81, B - 12, 82, B - 4); // よじ登る壁（7 マス）
  const C = B - 12; // 35
  ledge(83, 100, C);

  // ── D. 上へ 2：壁ジャンプでたて穴を登る ──
  b.add({ kind: 'checkpoint', x: 90, y: C - 1 });
  b.fill(93, 14, 94, C - 4); // たて穴の左の壁（下は 3 マスあいていて入れる）
  b.fill(99, 20, 100, C - 1); // たて穴の右の壁（上から右へ乗り越える）
  desk(95, 96, C - 3);
  desk(97, 98, C - 6);
  desk(95, 96, C - 9);
  desk(97, 98, C - 12);
  const D = 20;
  ledge(101, 112, D);
  b.add({ kind: 'checkpoint', x: 104, y: D - 1 });

  // ── E. 右へ（寝坊の足場） ──
  b.add({ kind: 'alarm', x: 115, y: D - 1, w: 2 });
  b.add({ kind: 'alarm', x: 119, y: D - 2, w: 2 });
  ledge(123, 130, D - 3);
  b.add({ kind: 'checkpoint', x: 125, y: D - 4 });

  // ── F. 上へ 3：小さい足場を登って、右上のゴールへ ──
  desk(132, 134, D - 6);
  desk(137, 139, D - 9);
  desk(132, 134, D - 12);
  ledge(138, W - 1, 6);
  b.add({ kind: 'decor', decor: 'sakura', x: 150, y: 5 });
  b.add({ kind: 'goal', x: 164, y: 5 });

  return {
    theme: 'spring',
    name: '4年',
    subtitle: '準備中',
    hint: '卒論モンスターは耐久2！赤ペン添削をよけて2回当てよう',
    targetTime: 130,
    width: W,
    height: H,
    tiles: b.tiles,
    entities: b.entities,
  };
}
