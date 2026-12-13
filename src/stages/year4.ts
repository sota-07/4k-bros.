// 4 年ステージ：右へ進んでは上へ、を 3 回くり返して、右上の「卒論提出」を目指す
// ・新しい敵は卒論モンスター（耐久 2、赤ペン添削を山なりに飛ばす）。ゼミ発表・睡魔・スマホ頭・二度寝ベッドと組み合わせる
// ・寝坊の足場の上にも敵がいる（足場が消えると一緒に落ちる）
// ・後ろから「締め切り」のラインが道筋に沿って迫ってくる（3 分でゴールに着く）。ラインに触れる・後ろ側に取り残されたら 4 年をやり直し
import { type Level, LevelBuilder, Tile } from '../level';

export function buildYear4(): Level {
  const W = 172;
  const H = 72;
  const G = 68; // いちばん下の地面の高さ（上面の行）
  const b = new LevelBuilder(W, H);
  /** 厚さ 2 マスの足場（上面が y） */
  const ledge = (x0: number, x1: number, y: number) => b.fill(x0, y, x1, y + 1);
  /** すり抜けられる机の足場 */
  const desk = (x0: number, x1: number, y: number) => b.fill(x0, y, x1, y, Tile.OneWay);

  // ── A. 地上を右へ：寝坊の足場の上の睡魔、二度寝ベッド、卒論モンスター ──
  b.ground(0, 10, G);
  b.add({ kind: 'start', x: 2, y: G - 1 });
  b.add({ kind: 'item', item: 'energy', x: 5, y: G - 1 });
  b.add({ kind: 'sake', x: 8, y: G - 1 });
  b.credits([[7, G - 3], [10, G - 3]]);
  b.add({ kind: 'alarm', x: 12, y: G - 2, w: 2 });
  b.add({ kind: 'alarm', x: 15, y: G, w: 3 });
  b.add({ kind: 'suima', x: 16, y: G - 1, minX: 15, maxX: 17 });
  b.credits([[13, G - 5], [16, G - 5]]);
  b.ground(18, 44, G);
  b.add({ kind: 'checkpoint', x: 19, y: G - 1 });
  // エビデンスは投げても無くならないので、拾い直して 2 回当てられる
  b.add({ kind: 'item', item: 'kakomon', x: 21, y: G - 1 });
  b.add({ kind: 'item', item: 'megavita', x: 23, y: G - 1 });
  b.add({ kind: 'bed', x: 30, y: G - 1 });
  b.credits([[22, G - 3], [24, G - 4], [27, G - 1], [31, G - 4]]);
  // 塔の下で卒論モンスターが待っている（2 回当てると倒せる）
  b.add({ kind: 'sotsuron', x: 38, y: G - 1, minX: 36, maxX: 40 });

  // ── B. 上へ 1：机の足場を交互に登る。てっぺんにゼミ発表 ──
  desk(32, 35, G - 3);
  desk(38, 41, G - 6);
  desk(32, 35, G - 9);
  desk(38, 41, G - 12);
  desk(32, 35, G - 15);
  desk(38, 41, G - 18);
  b.credits([[34, G - 5], [40, G - 8], [34, G - 11], [40, G - 14]]);
  b.fill(45, G - 19, 46, H - 1); // 塔の右の壁
  const B = G - 21; // 47
  b.add({ kind: 'required', x: 36, y: B - 1 });
  ledge(42, 56, B);
  b.add({ kind: 'checkpoint', x: 43, y: B - 1 }); // ゼミ発表の射程の外
  b.add({ kind: 'item', item: 'kakomon', x: 45, y: B - 1 });
  b.add({ kind: 'zemi', x: 55, y: B - 1, minX: 54, maxX: 56 });
  b.credits([[48, B - 2], [51, B - 2]]);

  // ── C. 高いところを右へ（下は底なし）。睡魔が寝坊の足場を行き来する ──
  b.add({ kind: 'alarm', x: 59, y: B - 1, w: 2 });
  b.add({ kind: 'alarm', x: 63, y: B - 2, w: 4 });
  b.add({ kind: 'suima', x: 65, y: B - 3, minX: 63, maxX: 66 });
  b.add({ kind: 'alarm', x: 69, y: B - 3, w: 2 });
  b.credits([[60, B - 4], [64, B - 5], [70, B - 6]]);
  ledge(73, 80, B - 5);
  b.add({ kind: 'checkpoint', x: 75, y: B - 6 });
  b.credits([[77, B - 7]]);
  b.fill(81, B - 12, 82, B - 4); // よじ登る壁（7 マス）
  b.credits([[80, B - 11]]);
  const C = B - 12; // 35
  ledge(83, 100, C);
  b.add({ kind: 'suima', x: 89, y: C - 1, minX: 87, maxX: 90 });
  b.credits([[85, C - 2], [91, C - 2]]);

  // ── D. 上へ 2：机のたて穴を登る。底には二度寝ベッド ──
  b.fill(93, 14, 94, C - 4); // たて穴の左の壁（下は 3 マスあいていて入れる）
  b.fill(99, 20, 100, C - 1); // たて穴の右の壁（上から右へ乗り越える）
  b.add({ kind: 'bed', x: 97, y: C - 1 });
  desk(95, 96, C - 3);
  desk(97, 98, C - 6);
  desk(95, 96, C - 9);
  desk(97, 98, C - 12);
  b.credits([[96, C - 7], [98, C - 10], [96, C - 13]]);

  // ── E. 右へ：睡魔と、寝坊の足場の上のゼミ発表 ──
  const D = 20;
  ledge(101, 112, D);
  b.add({ kind: 'checkpoint', x: 102, y: D - 1 });
  b.add({ kind: 'sake', x: 104, y: D - 1 });
  b.add({ kind: 'suima', x: 108, y: D - 1, minX: 106, maxX: 110 });
  b.credits([[108, D - 4], [112, D - 2]]);
  b.add({ kind: 'alarm', x: 115, y: D - 1, w: 2 });
  b.add({ kind: 'alarm', x: 118, y: D - 2, w: 5 });
  b.add({ kind: 'zemi', x: 121, y: D - 3, minX: 120, maxX: 122 });
  // 必修 2：ゼミ発表の真上（跳び越えながら取る）
  b.add({ kind: 'required', x: 122, y: D - 6 });
  b.credits([[116, D - 4], [119, D - 5]]);
  ledge(124, 130, D - 3);
  b.credits([[127, D - 5], [130, D - 5]]);

  // ── F. 上へ 3：小さい机を登って、最後の通路へ。卒論モンスターとスマホ頭 ──
  desk(132, 134, D - 6);
  desk(137, 139, D - 9);
  desk(132, 134, D - 12);
  b.add({ kind: 'required', x: 133, y: D - 16 });
  b.credits([[133, D - 8], [138, D - 11]]);
  ledge(138, W - 1, 6);
  b.add({ kind: 'checkpoint', x: 140, y: 5 }); // 卒論モンスターの射程の外
  b.add({ kind: 'item', item: 'kakomon', x: 142, y: 5 });
  b.add({ kind: 'sotsuron', x: 155, y: 5, minX: 153, maxX: 157 });
  b.add({ kind: 'smaho', x: 162, y: 5, minX: 161, maxX: 164 });
  b.credits([[146, 3], [150, 3], [159, 2], [166, 4]]);
  b.add({ kind: 'decor', decor: 'sakura', x: 166, y: 5 });
  b.add({ kind: 'goal', x: 169, y: 5 });

  return {
    theme: 'spring',
    name: '4年',
    subtitle: '',
    hint: '卒論モンスターを倒さないとゴールできないよ！ 締め切りにも追いつかれないように',
    targetTime: 150,
    width: W,
    height: H,
    tiles: b.tiles,
    entities: b.entities,
    kakomonLabel: 'エビデンス',
    // 卒論モンスターを全部倒すまでゴールできない
    goalLock: { kind: 'sotsuron', name: '卒論モンスター' },
    // 締め切りの道筋：スタートの後ろから、塔・壁・たて穴・机を登って、ゴールまで。
    // たて・よこだけで曲がるので、ラインは横に進むときは縦線、上に登るときは横線になる
    deadline: {
      time: 180,
      path: [
        [-8, G - 3], [38, G - 3], [38, B - 3], [80, B - 3], [80, C - 3],
        [96, C - 3], [96, D - 3], [135, D - 3], [135, 3], [169, 3],
      ],
    },
  };
}
