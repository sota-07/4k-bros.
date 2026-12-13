// 2 年ステージ（仮）：1 年の仕掛けを組み合わせて、1.5 倍くらいむずかしくしたもの
// ・寝坊の足場の間が広い／寝坊の足場だけで渡る谷／睡魔が 2 体の長い通路
// ・スマホ頭のそばに広い谷／最後は睡魔と、二度寝ベッドのあいだの必修
// ・酒が 5 本（スタート直後と、速くなると得をする場所の手前）
import { type Level, LevelBuilder, Tile } from '../level';

export function buildYear2(): Level {
  const W = 210;
  const H = 24;
  const G = 18;
  const b = new LevelBuilder(W, H);

  // ── A. 構内 ──
  b.ground(0, 20, G);
  b.add({ kind: 'start', x: 2, y: G - 1 });
  b.add({ kind: 'sake', x: 5, y: G - 1 });
  b.add({ kind: 'decor', decor: 'lamp', x: 6, y: G - 1 });
  b.fill(11, G - 2, 12, G - 1);
  b.fill(16, G - 4, 17, G - 1);
  b.credits([[7, G - 1], [9, G - 1], [11, G - 4], [16, G - 6], [17, G - 6]]);
  b.add({ kind: 'sake', x: 19, y: G - 1 });

  // ── B. 寝坊の足場：間が 1 年より広く、高さもばらばら ──
  b.ground(21, 43, 22).fill(21, 21, 43, 21, Tile.Spike);
  b.add({ kind: 'alarm', x: 23, y: G - 3, w: 2 });
  b.add({ kind: 'alarm', x: 28, y: G - 5, w: 2 });
  b.add({ kind: 'alarm', x: 33, y: G - 3, w: 2 });
  b.add({ kind: 'alarm', x: 38, y: G - 4, w: 2 });
  b.add({ kind: 'required', x: 31, y: G - 9 });
  b.credits([[24, G - 5], [29, G - 7], [34, G - 5], [39, G - 6], [42, G - 3]]);

  // ── C. 睡魔が 2 体の長い通路（上をよじ登る道もある） ──
  b.ground(44, 75, G);
  b.add({ kind: 'checkpoint', x: 45, y: G - 1 });
  b.add({ kind: 'item', item: 'energy', x: 47, y: G - 1 });
  b.add({ kind: 'item', item: 'energy', x: 49, y: G - 1 });
  b.add({ kind: 'sake', x: 51, y: G - 1 });
  b.fill(53, 9, 69, G - 4);
  b.add({ kind: 'suima', x: 57, y: G - 1, minX: 54, maxX: 60 });
  b.add({ kind: 'suima', x: 65, y: G - 1, minX: 62, maxX: 68 });
  b.add({ kind: 'required', x: 66, y: 7 });
  b.credits([[56, G - 2], [60, G - 2], [64, G - 2], [52, 11], [52, 9], [58, 8]]);
  b.add({ kind: 'decor', decor: 'board', x: 73, y: G - 1 });

  // ── D. 寝坊の足場だけで渡る谷（低い足場を足して手助け） ──
  b.ground(76, 79, G);
  b.add({ kind: 'checkpoint', x: 77, y: G - 1 });
  b.ground(80, 100, 22).fill(80, 21, 100, 21, Tile.Spike);
  b.add({ kind: 'alarm', x: 81, y: G - 2, w: 1 });
  b.add({ kind: 'alarm', x: 83, y: G - 3, w: 2 });
  b.add({ kind: 'alarm', x: 86, y: G - 2, w: 1 });
  b.add({ kind: 'alarm', x: 88, y: G - 4, w: 2 });
  b.add({ kind: 'alarm', x: 91, y: G - 2, w: 1 });
  b.add({ kind: 'alarm', x: 93, y: G - 3, w: 2 });
  b.add({ kind: 'alarm', x: 95, y: G - 2, w: 1 });
  b.add({ kind: 'alarm', x: 97, y: G - 4, w: 2 });
  b.credits([[84, G - 5], [89, G - 6], [94, G - 5], [98, G - 6], [86, G - 4], [91, G - 4]]);
  b.ground(101, 104, G);

  // ── E. スマホ頭のそばに広い谷 ──
  b.add({ kind: 'checkpoint', x: 103, y: G - 1 });
  b.ground(105, 118, G);
  b.add({ kind: 'item', item: 'megavita', x: 105, y: G - 1 });
  b.add({ kind: 'sake', x: 108, y: G - 2 });
  b.add({ kind: 'smaho', x: 115, y: G - 1, minX: 112, maxX: 118 });
  b.ground(119, 124, 22).fill(119, 21, 124, 21, Tile.Spike);
  b.ground(125, 141, G);
  b.add({ kind: 'smaho', x: 131, y: G - 1, minX: 128, maxX: 135 });
  b.credits([[122, G - 5], [108, G - 1], [110, G - 1], [120, G - 3], [124, G - 3], [127, G - 1], [138, G - 1]]);

  // ── F. 寝坊の足場の連続（間が広い） ──
  b.add({ kind: 'checkpoint', x: 140, y: G - 1 });
  b.add({ kind: 'sake', x: 141, y: G - 1 });
  b.ground(142, 171, 22).fill(142, 21, 171, 21, Tile.Spike);
  b.add({ kind: 'alarm', x: 144, y: G - 2, w: 2 });
  b.add({ kind: 'alarm', x: 149, y: G - 4, w: 2 });
  b.add({ kind: 'alarm', x: 154, y: G - 3, w: 2 });
  b.add({ kind: 'alarm', x: 159, y: G - 5, w: 2 });
  b.add({ kind: 'alarm', x: 164, y: G - 3, w: 2 });
  b.add({ kind: 'alarm', x: 168, y: G - 2, w: 2 });
  b.credits([[145, G - 4], [150, G - 6], [155, G - 5], [160, G - 7], [165, G - 5]]);

  // ── G. 試験会場へ：睡魔と、二度寝ベッドのあいだの必修 ──
  b.ground(172, W - 1, G);
  b.add({ kind: 'suima', x: 180, y: G - 1, minX: 176, maxX: 184 });
  b.add({ kind: 'bed', x: 187, y: G - 1 });
  b.add({ kind: 'required', x: 190, y: G - 1 });
  b.add({ kind: 'bed', x: 192, y: G - 1 });
  b.credits([[175, G - 1], [195, G - 1]]);
  b.add({ kind: 'bed', x: 197, y: G - 1 });
  b.add({ kind: 'decor', decor: 'sakura', x: 200, y: G - 1 });
  b.add({ kind: 'goal', x: 203, y: G - 1 });

  return {
    theme: 'spring',
    name: '2年',
    subtitle: '',
    hint: '2年の終わりに48単位ないと留年',
    targetTime: 95,
    width: W,
    height: H,
    tiles: b.tiles,
    entities: b.entities,
  };
}
