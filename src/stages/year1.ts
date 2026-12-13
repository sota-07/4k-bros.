// 1 年ステージ：春のキャンパス
// 新しい要素：寝坊の足場・睡魔とドリンク（エナジー / メガビタ）・スマホ頭（引き寄せ）
import { type Level, LevelBuilder, Tile } from '../level';

export function buildYear1(): Level {
  const W = 172;
  const H = 24;
  const G = 18; // ふつうの地面の高さ（上面の行）
  const b = new LevelBuilder(W, H);
  const row = (x0: number, x1: number, y: number, step = 1) => {
    const pts: [number, number][] = [];
    for (let x = x0; x <= x1; x += step) pts.push([x, y]);
    return pts;
  };

  // ── A. 正門：走る・跳ぶ ──
  b.ground(0, 26, G);
  b.add({ kind: 'start', x: 2, y: G - 1 });
  b.add({ kind: 'decor', decor: 'sakura', x: 5, y: G - 1 });
  b.add({ kind: 'decor', decor: 'bench', x: 9, y: G - 1 });
  b.fill(13, G - 2, 14, G - 1);
  b.fill(19, G - 3, 21, G - 1);
  b.add({ kind: 'decor', decor: 'lamp', x: 24, y: G - 1 });
  b.credits([[5, G - 1], [7, G - 1], [12, G - 3], [13, G - 4], [14, G - 4], [15, G - 3], ...row(19, 21, G - 5)]);

  // ── B. 寝坊の足場：乗ると数秒で消える ──
  b.ground(27, 40, 22).fill(27, 21, 40, 21, Tile.Spike);
  b.add({ kind: 'alarm', x: 29, y: G - 2, w: 3 });
  b.add({ kind: 'alarm', x: 34, y: G - 3, w: 3 });
  b.add({ kind: 'alarm', x: 38, y: G - 2, w: 2 });
  b.credits([[30, G - 4], [35, G - 5], [38, G - 4]]);

  // ── C. 睡魔の通路：エナジーを投げて起こす（上をよじ登る道もある） ──
  b.ground(41, 63, G);
  b.add({ kind: 'checkpoint', x: 43, y: G - 1 });
  b.add({ kind: 'item', item: 'energy', x: 46, y: G - 1 });
  b.fill(50, G - 5, 60, G - 4); // 天井のかたまり（通路の高さ 3 マス。上に乗れる）
  b.add({ kind: 'suima', x: 56, y: G - 1, minX: 51, maxX: 59 });
  b.add({ kind: 'required', x: 55, y: G - 6 });
  b.credits([[52, G - 2], [56, G - 2], [49, G - 3], [49, G - 5], [53, G - 6], [57, G - 6]]);
  b.add({ kind: 'decor', decor: 'board', x: 62, y: G - 1 });

  // ── D. 机づたいに谷を越える（あいだは寝坊の足場で手助け） ──
  b.ground(64, 67, G);
  b.add({ kind: 'checkpoint', x: 65, y: G - 1 });
  b.ground(68, 81, 22).fill(68, 21, 81, 21, Tile.Spike);
  b.fill(70, G - 3, 72, G - 3, Tile.OneWay);
  b.fill(76, G - 4, 78, G - 4, Tile.OneWay);
  b.add({ kind: 'alarm', x: 68, y: G - 2, w: 1 });
  b.add({ kind: 'alarm', x: 73, y: G - 2, w: 2 });
  b.add({ kind: 'alarm', x: 80, y: G - 2, w: 1 });
  b.add({ kind: 'required', x: 74, y: G - 3 });
  b.credits([[69, G - 4], [75, G - 5], [80, G - 4], [71, G - 5], [77, G - 6]]);
  b.ground(82, 90, G);
  b.add({ kind: 'decor', decor: 'bike', x: 86, y: G - 1 });

  // ── E. スマホ頭：近づくと引き寄せられる。メガビタは山なりに飛ぶ ──
  b.add({ kind: 'checkpoint', x: 89, y: G - 1 });
  b.ground(91, 103, G);
  b.add({ kind: 'item', item: 'megavita', x: 91, y: G - 1 });
  b.add({ kind: 'smaho', x: 100, y: G - 1, minX: 97, maxX: 103 });
  b.ground(104, 108, 22).fill(104, 21, 108, 21, Tile.Spike);
  b.ground(109, 124, G);
  b.add({ kind: 'smaho', x: 114, y: G - 1, minX: 111, maxX: 118 });
  b.credits([[94, G - 1], [98, G - 5], [105, G - 3], [106, G - 4], [107, G - 3]]);
  b.add({ kind: 'decor', decor: 'lamp', x: 110, y: G - 1 });

  // ── F. 寝坊の足場の連続：谷の上を渡りきる ──
  b.add({ kind: 'checkpoint', x: 121, y: G - 1 });
  b.add({ kind: 'item', item: 'energy', x: 123, y: G - 1 });
  b.ground(125, 145, 22).fill(125, 21, 145, 21, Tile.Spike);
  b.add({ kind: 'alarm', x: 127, y: G - 2, w: 2 });
  b.add({ kind: 'alarm', x: 131, y: G - 3, w: 2 });
  b.add({ kind: 'alarm', x: 135, y: G - 4, w: 2 });
  b.add({ kind: 'alarm', x: 139, y: G - 3, w: 2 });
  b.add({ kind: 'alarm', x: 143, y: G - 2, w: 2 });
  b.add({ kind: 'required', x: 136, y: G - 6 });
  b.credits([[128, G - 4], [132, G - 5], [140, G - 5], [144, G - 4]]);

  // ── G. 試験会場へ ──
  b.ground(146, W - 1, G);
  b.add({ kind: 'suima', x: 153, y: G - 1, minX: 149, maxX: 157 });
  b.add({ kind: 'decor', decor: 'sakura', x: 160, y: G - 1 });
  b.add({ kind: 'decor', decor: 'bench', x: 158, y: G - 1 });
  b.credits([...row(148, 156, G - 1, 4), [162, G - 1]]);
  b.add({ kind: 'goal', x: 166, y: G - 1 });

  return {
    theme: 'spring',
    name: '1年',
    subtitle: '',
    hint: '睡魔にはエナジーが効く',
    targetTime: 75,
    width: W,
    height: H,
    tiles: b.tiles,
    entities: b.entities,
  };
}
