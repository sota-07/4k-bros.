// 3 年ステージ：はじめは右へ、途中から上へも進んで、全体で右上のゴールを目指す
// ・新しい敵はゼミ発表（近づくと質問弾を撃つ）だけ。睡魔・スマホ頭・二度寝ベッドと組み合わせる
// ・寝坊の足場の上にも敵がいる（足場が消えると敵も一緒に落ちる）
// ・過去問のかわりに「エビデンス」を投げて論破する。酒は 2 本
import { type Level, LevelBuilder, Tile } from '../level';

export function buildYear3(): Level {
  const W = 176;
  const H = 56;
  const G = 52; // いちばん下の地面の高さ（上面の行）
  const b = new LevelBuilder(W, H);
  /** 厚さ 2 マスの足場（上面が y） */
  const ledge = (x0: number, x1: number, y: number) => b.fill(x0, y, x1, y + 1);
  /** すり抜けられる机の足場 */
  const desk = (x0: number, x1: number, y: number) => b.fill(x0, y, x1, y, Tile.OneWay);

  // ── A. 地上を右へ：寝坊の足場の上の睡魔と、ゼミ発表 ──
  b.ground(0, 12, G);
  b.add({ kind: 'start', x: 2, y: G - 1 });
  b.add({ kind: 'item', item: 'kakomon', x: 5, y: G - 1 });
  b.add({ kind: 'sake', x: 9, y: G - 1 });
  b.add({ kind: 'decor', decor: 'lamp', x: 11, y: G - 1 });
  b.credits([[7, G - 1], [11, G - 3]]);
  // 谷に渡した寝坊の足場に睡魔（走って跳べば上を越えられる）
  b.add({ kind: 'alarm', x: 14, y: G, w: 3 });
  b.add({ kind: 'suima', x: 15, y: G - 1, minX: 14, maxX: 16 });
  b.credits([[15, G - 5], [17, G - 3]]);
  // ゼミ発表 1：質問弾は机に乗るか、跳んでよける
  b.ground(18, 28, G);
  b.add({ kind: 'item', item: 'energy', x: 19, y: G - 1 });
  desk(20, 22, G - 3);
  b.add({ kind: 'zemi', x: 26, y: G - 1, minX: 23, maxX: 28 });
  b.credits([[21, G - 5], [24, G - 4], [27, G - 4]]);
  // 谷（寝坊の足場で手助け）
  b.add({ kind: 'alarm', x: 30, y: G - 3, w: 2 });
  b.credits([[31, G - 6]]);

  // ── B. 上へ 1：左右交互の足場を登る。てっぺんにゼミ発表 ──
  b.ground(34, 58, G);
  b.add({ kind: 'checkpoint', x: 35, y: G - 1 });
  b.add({ kind: 'suima', x: 40, y: G - 1, minX: 37, maxX: 42 });
  b.credits([[38, G - 4], [41, G - 4], [45, G - 5]]);
  desk(44, 47, G - 3);
  ledge(50, 53, G - 6);
  desk(45, 48, G - 9);
  ledge(51, 54, G - 12);
  desk(45, 48, G - 15);
  ledge(51, 64, G - 18); // 登りきった先は、そのまま右へ続く
  b.fill(59, G - 16, 60, H - 1); // 塔の右の壁（下の地面から右へは行けない）
  b.credits([[52, G - 8], [46, G - 11], [52, G - 14]]);
  // 必修 1：塔のてっぺん近く。ゼミ発表の質問弾が横切る
  b.add({ kind: 'required', x: 47, y: G - 19 });
  b.add({ kind: 'checkpoint', x: 51, y: G - 19 }); // ゼミ発表の射程の外
  b.add({ kind: 'item', item: 'kakomon', x: 53, y: G - 19 }); // エビデンスを投げて論破する
  b.add({ kind: 'zemi', x: 63, y: G - 19, minX: 62, maxX: 64 });

  // ── C. 高いところを右へ（下は底なし）。睡魔が寝坊の足場を行き来する ──
  const C = G - 18; // 34
  ledge(68, 72, C - 1);
  b.add({ kind: 'item', item: 'energy', x: 69, y: C - 2 });
  b.credits([[66, C - 3], [71, C - 3]]);
  b.add({ kind: 'alarm', x: 75, y: C - 2, w: 2 });
  b.add({ kind: 'alarm', x: 79, y: C - 3, w: 4 });
  b.add({ kind: 'suima', x: 81, y: C - 4, minX: 79, maxX: 82 });
  b.credits([[76, C - 5], [84, C - 6]]);
  // 必修 2：睡魔のいる足場の真上
  b.add({ kind: 'required', x: 80, y: C - 7 });
  ledge(85, 92, C - 3);
  b.add({ kind: 'checkpoint', x: 87, y: C - 4 });
  b.credits([[90, C - 4]]);
  b.fill(93, C - 10, 94, C - 2); // よじ登る壁（7 マス）
  b.credits([[92, C - 9]]);
  // 壁の上では睡魔が行き来している
  ledge(95, 104, C - 10);
  b.add({ kind: 'suima', x: 100, y: C - 11, minX: 99, maxX: 102 });
  b.credits([[97, C - 12], [101, C - 14]]);

  // ── D. 上へ 2：机のたて穴を登る。底には二度寝ベッド ──
  const D = C - 10; // 24
  ledge(105, 112, D);
  b.fill(105, 6, 106, D - 5); // たて穴の左の壁（下は 4 マスあいていて入れる）
  b.fill(111, 12, 112, D - 1); // たて穴の右の壁（上から右へ乗り越える）
  b.add({ kind: 'bed', x: 109, y: D - 1 });
  desk(107, 108, D - 3);
  desk(109, 110, D - 6);
  desk(107, 108, D - 9);
  b.credits([[110, D - 8], [108, D - 11], [111, D - 14], [112, D - 14]]);

  // ── E. いちばん上を右へ：ゼミ発表、寝坊の足場にもゼミ発表と睡魔。最後にスマホ頭と二度寝ベッド ──
  ledge(113, 130, 12);
  b.add({ kind: 'checkpoint', x: 113, y: 11 }); // ゼミ発表の射程の外
  b.add({ kind: 'item', item: 'megavita', x: 115, y: 11 });
  b.add({ kind: 'sake', x: 118, y: 11 });
  b.add({ kind: 'zemi', x: 126, y: 11, minX: 124, maxX: 127 });
  b.credits([[117, 9], [121, 9], [126, 8]]);
  b.add({ kind: 'alarm', x: 132, y: 11, w: 2 });
  // 寝坊の足場の上のゼミ発表。必修 3 はその真上（跳び越えながら取る）
  b.add({ kind: 'alarm', x: 136, y: 10, w: 5 });
  b.add({ kind: 'zemi', x: 139, y: 9, minX: 138, maxX: 140 });
  b.add({ kind: 'required', x: 140, y: 6 });
  b.add({ kind: 'alarm', x: 142, y: 10, w: 2 });
  b.add({ kind: 'alarm', x: 146, y: 9, w: 4 });
  b.add({ kind: 'suima', x: 148, y: 8, minX: 146, maxX: 149 });
  b.credits([[133, 8], [136, 7], [151, 6]]);
  ledge(152, W - 1, 8);
  b.add({ kind: 'checkpoint', x: 153, y: 7 }); // スマホ頭に引き寄せられない位置
  b.add({ kind: 'smaho', x: 161, y: 7, minX: 160, maxX: 163 });
  b.add({ kind: 'bed', x: 166, y: 7 });
  b.credits([[156, 7], [161, 4], [164, 5], [169, 7]]);
  b.add({ kind: 'decor', decor: 'sakura', x: 170, y: 7 });
  b.add({ kind: 'goal', x: 173, y: 7 });

  return {
    theme: 'spring',
    name: '3年',
    subtitle: '',
    hint: 'ゼミ発表の質問には、エビデンスを投げて論破しよう',
    targetTime: 130,
    width: W,
    height: H,
    tiles: b.tiles,
    entities: b.entities,
    kakomonLabel: 'エビデンス',
  };
}
