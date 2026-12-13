// ステージの地形と配置物。1マス = 16px。
export const TILE = 16;

export const enum Tile {
  Empty = 0,
  Solid = 1,
  /** 下からすり抜けて乗れる足場（机） */
  OneWay = 2,
  /** 赤点トゲ。触れるとアウト */
  Spike = 3,
}

/** 体がぶつかる（通り抜けられない）マスか */
export function isSolidTile(t: Tile): boolean {
  return t === Tile.Solid;
}

export type ItemKind = 'kakomon' | 'energy' | 'megavita';
export type DecorKind = 'bench' | 'lamp' | 'board' | 'bike' | 'sakura';

export type EntitySpec =
  | { kind: 'start'; x: number; y: number }
  | { kind: 'checkpoint'; x: number; y: number }
  | { kind: 'required'; x: number; y: number }
  | { kind: 'credit'; x: number; y: number }
  | { kind: 'item'; item: ItemKind; x: number; y: number }
  | { kind: 'suima'; x: number; y: number; minX: number; maxX: number }
  | { kind: 'smaho'; x: number; y: number; minX: number; maxX: number }
  /** 二度寝ベッド（x から 2 マス幅で地面に置く。触ると爆発して被弾） */
  | { kind: 'bed'; x: number; y: number }
  /** 酒（触れると取る。光る → 酔う → 吐くかの抽選） */
  | { kind: 'sake'; x: number; y: number }
  /** ゼミ発表（3年）：近づくと質問弾を飛ばしてくる */
  | { kind: 'zemi'; x: number; y: number; minX: number; maxX: number }
  /** 卒論モンスター（4年）：大型で赤ペン添削を山なりに飛ばしてくる（耐久 2） */
  | { kind: 'sotsuron'; x: number; y: number; minX: number; maxX: number }
  /** 寝坊の足場：乗ると目覚ましが鳴って、少しすると消える（w マス幅） */
  | { kind: 'alarm'; x: number; y: number; w: number }
  /** 見た目だけの飾り */
  | { kind: 'decor'; decor: DecorKind; x: number; y: number }
  | { kind: 'goal'; x: number; y: number };

export interface Level {
  /** 背景の雰囲気 */
  theme: 'test' | 'spring';
  name: string;
  subtitle: string;
  hint: string;
  /** S 評価の目標タイム（秒） */
  targetTime: number;
  width: number;
  height: number;
  tiles: Uint8Array;
  /** 座標はすべてマス単位 */
  entities: EntitySpec[];
  /** 過去問（つかんで投げる紙）に書く文字。省略すると「過去問」 */
  kakomonLabel?: string;
  /** ゴールの建物の看板。省略すると「ゴール」 */
  goalLabel?: string;
  /** この種類の敵を全部倒すまでゴールできない（kind は敵の種類、name は表示名） */
  goalLock?: { kind: string; name: string };
  /**
   * 締め切り：スタートの後ろから、道筋（マス単位の折れ線）に沿って迫ってくる。
   * time 秒でちょうど道筋の終わり（ゴール）に着く速さ。触れたらステージを最初からやり直し
   */
  deadline?: { path: [number, number][]; time: number };
}

export function tileAt(level: Level, tx: number, ty: number): Tile {
  // 左右と上は壁あつかい、下は穴（落ちるとアウト）
  if (tx < 0 || tx >= level.width || ty < 0) return Tile.Solid;
  if (ty >= level.height) return Tile.Empty;
  return level.tiles[ty * level.width + tx] as Tile;
}

export class LevelBuilder {
  readonly tiles: Uint8Array;
  readonly entities: EntitySpec[] = [];
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    this.tiles = new Uint8Array(width * height);
  }
  /** x0..x1, y0..y1（両端含む）を埋める */
  fill(x0: number, y0: number, x1: number, y1: number, t: Tile = Tile.Solid): this {
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++)
        if (x >= 0 && x < this.width && y >= 0 && y < this.height) this.tiles[y * this.width + x] = t;
    return this;
  }
  /** 地面: 上面が y、下端まで埋める */
  ground(x0: number, x1: number, y: number): this {
    return this.fill(x0, y, x1, this.height - 1);
  }
  add(e: EntitySpec): this {
    this.entities.push(e);
    return this;
  }
  credits(points: [number, number][]): this {
    for (const [x, y] of points) this.add({ kind: 'credit', x, y });
    return this;
  }
}

/** 操作テスト用の試験ステージ */
export function buildTestStage(): Level {
  const W = 152;
  const H = 24;
  const b = new LevelBuilder(W, H);

  // ── 1. スタート：走る・跳ぶ ──
  b.ground(0, 38, 20);
  b.fill(10, 18, 11, 19);
  b.fill(16, 17, 18, 19);
  b.fill(22, 16, 23, 16, Tile.OneWay).fill(26, 15, 28, 15, Tile.OneWay);
  b.add({ kind: 'start', x: 3, y: 19 });
  b.credits([
    [7, 18], [8, 17], [9, 16], [13, 16], [14, 15], [17, 15], [22, 14], [27, 13],
    [19, 19], [20, 19], [21, 19], [30, 19], [31, 19], [32, 19],
  ]);

  // ── 2. 壁ジャンプの縦穴 ──
  // 左の壁（下はくぐれる）と、右の高台のあいだを壁ジャンプで登る
  b.fill(33, 9, 34, 16);
  b.ground(39, 52, 10);
  b.add({ kind: 'required', x: 36, y: 8 });
  b.credits([[36, 17], [37, 14], [36, 12]]);
  b.add({ kind: 'checkpoint', x: 42, y: 9 });
  b.credits([[44, 9], [46, 9], [48, 9], [50, 9]]);

  // ── 3. ダッシュで越える谷 ──
  b.ground(53, 60, 15).fill(53, 14, 60, 14, Tile.Spike);
  b.ground(61, 77, 10);
  b.credits([[55, 7], [57, 6], [59, 7]]);
  b.add({ kind: 'checkpoint', x: 65, y: 9 });
  b.credits([[63, 9], [67, 9], [69, 9], [71, 9]]);

  // ── 4. つかんで登る高い壁 ──
  b.ground(78, 85, 2);
  b.add({ kind: 'required', x: 82, y: 1 });
  b.credits([[79, 1], [85, 1]]);
  b.credits([[77, 6], [77, 4]]);

  // ── 5. 過去問を投げて睡魔を倒す通路 ──
  b.ground(86, 115, 14);
  b.fill(96, 0, 108, 10); // 天井（通路の高さ 3 マス）
  b.add({ kind: 'checkpoint', x: 88, y: 13 });
  b.add({ kind: 'item', item: 'kakomon', x: 91, y: 13 });
  b.add({ kind: 'suima', x: 103, y: 13, minX: 98, maxX: 107 });
  b.credits([[93, 13], [95, 13], [99, 12], [101, 12], [105, 12], [107, 12], [109, 13], [113, 13], [114, 13]]);

  // ── 6. 机の足場 ──
  b.add({ kind: 'checkpoint', x: 111, y: 13 });
  b.ground(116, 135, 18).fill(116, 17, 135, 17, Tile.Spike);
  b.fill(119, 12, 121, 12, Tile.OneWay);
  b.fill(125, 10, 127, 10, Tile.OneWay);
  b.fill(131, 12, 133, 12, Tile.OneWay);
  b.add({ kind: 'required', x: 126, y: 7 });
  b.credits([[120, 10], [132, 10]]);

  // ── ゴール ──
  b.ground(136, W - 1, 14);
  b.add({ kind: 'goal', x: 146, y: 13 });
  b.credits([[138, 13], [140, 13], [142, 13]]);

  return {
    theme: 'test',
    name: '試験ステージ',
    subtitle: '操作チェック',
    hint: '敵に当たると、リザルトで出席がぶっとぶ',
    targetTime: 60,
    width: W,
    height: H,
    tiles: b.tiles,
    entities: b.entities,
  };
}
