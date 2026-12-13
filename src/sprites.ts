// ドット絵（文字の並びで描いて、起動時に小さな canvas に焼く）
// 主人公：上下黒ジャージ（横に白ライン）・センター分けの大学生。顔は描かない
// 1コマは 19x32（縁取りは bakeSprite が外側に 1px 付ける）

const PALETTE: Record<string, string> = {
  h: '#2a1c16', // 髪
  H: '#48312d', // 髪のハイライト（分け目）
  s: '#f7caa0', // 肌
  S: '#edaa88', // 肌の影
  j: '#2b2a38', // ジャージ
  J: '#4b4a58', // ファスナー
  w: '#f2f1f6', // 白ライン・くつ（ダッシュ使用後は灰色に差し替え）
};

export const PLAYER_COLS = 19;
export const PLAYER_ROWS = 32;

const HEAD = [
  '...................',
  '.......hhHhh.......',
  '......hhhhhhh......',
  '.....hhhSsShhh.....',
  '.....hhhssshhh.....',
  '.....hhSsssShh.....',
  '......Ssssss.......',
  '......ssssss.......',
  '.......sssss.......',
  '........ss.........',
];

const BODY_STAND = [
  '......wwjjjww......',
  '.....wjjwwwjjw.....',
  '.....wjjJjjjjw.....',
  '....wj.jJjjj.jw....',
  '....wj.jjjjj.jw....',
  '....wj.jjjjj.jw....',
  '....wj.jjjjj.jw....',
  '....wj.jjjjj.jw....',
  '....ss.jjjjj.ss....',
  '.......jjjjj.......',
  '......wjjjjjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '.....wwww.wwww.....',
  '...................',
];

const BODY_RUN1 = [
  '.......wjjjw.......',
  '......wjwwwjww.....',
  '.....wjjJjjjjjw....',
  '....wjjjJjjjjjws...',
  '...wjj.jjjjj.jws...',
  '...wj..jjjjj.......',
  '...ss..jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '......wjjjjjw......',
  '.....wjj...jjw.....',
  '....wjj.....jjw....',
  '...wjj.......jjw...',
  '...wj.........jw...',
  '...wj.........jw...',
  '..www.........www..',
  '...................',
  '...................',
  '...................',
  '...................',
];

const BODY_RUN2 = [
  '.......wjjjw.......',
  '......wjwwwjw......',
  '.....wjjJjjjjw.....',
  '....wj.jJjjj.jw....',
  '....wj.jjjjj.jw....',
  '....wj.jjjjj.jw....',
  '....wj.jjjjj.jw....',
  '....wj.jjjjj.jw....',
  '....ss.jjjjj.ss....',
  '.......jjjjj.......',
  '......wjjjjjw......',
  '.......wjjjw.......',
  '.......wjjjw.......',
  '.......wjjjw.......',
  '.......wjjjw.......',
  '.......wjjjw.......',
  '.......wjjjw.......',
  '.......wjjjw.......',
  '.......wjjjw.......',
  '.......wjjjw.......',
  '.......wwwwww......',
  '...................',
];

const BODY_RUN3 = [
  '.......wjjjw.......',
  '.....wwjwwwjw......',
  '....wjjjJjjjjw.....',
  '...swjjjJjjjjjw....',
  '...swj.jjjjj.jjw...',
  '.......jjjjj..jw...',
  '.......jjjjj..ss...',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '......wjjjjjw......',
  '.....wjj...jjw.....',
  '....wjj.....jjw....',
  '...wjj.......jjw...',
  '...wj.........jw...',
  '...wj.........jw...',
  '..www.........www..',
  '...................',
  '...................',
  '...................',
  '...................',
];

const BODY_JUMP = [
  '.......wjjjw.......',
  '......wjwwwjww.....',
  '.....wjjJjjjjjw....',
  '....wjjjJjjjjjws...',
  '...wjj.jjjjj.jws...',
  '...wj..jjjjj.......',
  '...ss..jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '......wjjjjjw......',
  '.....wjjj.jjw......',
  '....wjjj..jjw......',
  '...wjjj...jjw......',
  '...wjj....jjw......',
  '..www.....jjw......',
  '..........jjw......',
  '..........jjw......',
  '..........jjw......',
  '..........wwww.....',
  '...................',
  '...................',
];

const BODY_CLIMB = [
  '.......wjjjw.......',
  '......wjwwwjww.....',
  '......wjJjjjjjw....',
  '.......jJjjjwwwws..',
  '.......jjjjjjjjjs..',
  '.......jjjjj.......',
  '.......jjjjjwwwws..',
  '.......jjjjjjjjjs..',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '......wjjjjjw......',
  '.....wjjj.jjw......',
  '....wjjj..jjw......',
  '...wjjj...jjw......',
  '...wjj....jjw......',
  '..www.....jjw......',
  '..........jjw......',
  '..........jjw......',
  '..........jjw......',
  '..........wwww.....',
  '...................',
  '...................',
];

/** 落下中（両腕を上げてバタバタ）。腕が顔の横まで来るので頭ごと持つ */
const FALL = [
  '...................',
  '.......hhHhh.......',
  '......hhhhhhh......',
  '.....hhhSsShhh.....',
  '.....hhhssshhh.....',
  '.....hhSsssShh.....',
  '......Ssssss.......',
  '..ss..ssssss...ss..',
  '..wj...sssss...jw..',
  '...wj...ss....jw...',
  '....wj.wjjjw.jw....',
  '.....wwjwwwjww.....',
  '.......jJjjj.......',
  '.......jJjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '......wjjjjjw......',
  '......wjj.jjw......',
  '.....wjj...jjw.....',
  '.....wjj...jjw.....',
  '.....wjj...jjw.....',
  '....wjj.....jjw....',
  '....wjj.....jjw....',
  '....www.....www....',
  '...................',
  '...................',
  '...................',
  '...................',
];

/** 過去問を持ち上げているとき（両腕を頭の上へ）。上半身だけ */
const UPPER_CARRY = [
  '...................',
  '..ss...hhHhh...ss..',
  '..wj..hhhhhhh..jw..',
  '..wj.hhhSsShhh.jw..',
  '..wj.hhhssshhh.jw..',
  '..wj.hhSsssShh.jw..',
  '..wj..Ssssss...jw..',
  '..wj..ssssss...jw..',
  '..wj...sssss...jw..',
  '...wj...ss....jw...',
  '....wj.wjjjw.jw....',
  '.....wwjwwwjww.....',
  '.......jJjjj.......',
  '.......jJjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
  '.......jjjjj.......',
];

/** 酒で吐いているとき（下を向いて前かがみ） */
const VOMIT = [
  '...................',
  '...................',
  '...................',
  '...................',
  '.......hhhhh.......',
  '......hhhHhhh......',
  '.....hhhhHhhhh.....',
  '.....hhhhhhhhh.....',
  '.....hhhSsShhh.....',
  '......hSsssSh......',
  '.......sssss.......',
  '....wwwjjjjjwww....',
  '...wjjjjJjjjjjjw...',
  '...wj.jjJjjjj.jw...',
  '...wj.jjjjjjj.jw...',
  '...wj..jjjjj..jw...',
  '...wj..jjjjj..jw...',
  '...wj..jjjjj..jw...',
  '...wj.jjjjjjj.jw...',
  '...wj.wjjjjjw.jw...',
  '...ss.wjj.jjw.ss...',
  '.....wjj...jjw.....',
  '.....wjj...jjw.....',
  '.....wjj...jjw.....',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '.....wwww.wwww.....',
  '...................',
];

/** リザルト用横揺れダンス：中央で軽く沈んでリズムを取る */
const DANCE_MID_RAW = [
  '...................',
  '...................',
  '.......hhHhh.......',
  '......hhhhhhh......',
  '.....hhhSsShhh.....',
  '.....hhhssshhh.....',
  '.....hhSsssShh.....',
  '......Ssssss.......',
  '......ssssss.......',
  '.......sssss.......',
  '........ss.........',
  '......wwjjjww......',
  '.....wjjwwwjjw.....',
  '....wjjjJjjjjjw....',
  '...wjj.jJjjj.jjw...',
  '...wj..jjjjj..jw...',
  '...wjs.jjjjj.sjw...',
  '....ss.jjjjj.ss....',
  '.......jjjjj.......',
  '......wjjjjjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '.....wwww.wwww.....',
  '...................',
];

/** リザルト用横揺れダンス1（左足で一歩ステップし、右足を軽く浮かせて上半身・両腕を左へユラッと横揺れ） */
const DANCE1_RAW = [
  '...................',
  '......hhHhh........',
  '.....hhhhhhh.......',
  '....hhhSsShhh......',
  '....hhhssshhh......',
  '....hhSsssShh......',
  '.ss..Ssssss........',
  '.wj..ssssss........',
  '..wj..sssss........',
  '...wj..ss..........',
  '....wwjjjww........',
  '.....jjwwwjjw......',
  '.....jjJjjjjw......',
  '....wjjJjjjjw......',
  '...ssjjjjjjw.......',
  '......jjjjj........',
  '......jjjjj........',
  '......jjjjj........',
  '.....wjjjjjw.......',
  '.....wjj.jjw.......',
  '.....wjj..jjw......',
  '.....wjj..jjw......',
  '.....wjj...jjw.....',
  '.....wjj...jjw.....',
  '.....wjj....jjw....',
  '.....wjj....jjw....',
  '.....wjj....www....',
  '.....wjj...........',
  '.....wjj...........',
  '.....wjj...........',
  '....wwww...........',
  '...................',
];

/** キレのあるダンス：右腕を斜め上へ突き上げ、左腕は斜め下。左へ大きく踏み込んで腰を落とす */
const SHUFFLE_HIT = [
  '...................',
  '...................',
  '.................ss',
  '.......hhHhh....wj.',
  '......hhhhhhh...jj.',
  '.....hhhSsShhh.wj..',
  '.....hhhssshhh.jj..',
  '.....hhSsssShhwj...',
  '......Ssssss..jj...',
  '......ssssss.wj....',
  '.......sssss.jj....',
  '........ss..wj.....',
  '......wwjjjwwj.....',
  '.....wjjwwwjj......',
  '....jw.jJjjj.......',
  '...jw..jjjjj.......',
  '..jw...jjjjj.......',
  '.ss....jjjjj.......',
  '.......jjjjj.......',
  '......wjjjjjw......',
  '.....wjj..jjw......',
  '....wjj...jjw......',
  '...wjj.....jjw.....',
  '..wjj......jjw.....',
  '..wjj.......jjw....',
  '..wjj.......jjw....',
  '..wjj........jjw...',
  '..wjj........jjw...',
  '..wjj.........jjw..',
  '..wjj.........jjw..',
  '.wwww..........www.',
  '...................',
];

/** キレのあるダンス（間のコマ）：腰を落として、両腕を体の前で交差 */
const SHUFFLE_LOW = [
  '...................',
  '...................',
  '...................',
  '...................',
  '...................',
  '.......hhHhh.......',
  '......hhhhhhh......',
  '.....hhhSsShhh.....',
  '.....hhhssshhh.....',
  '.....hhSsssShh.....',
  '......Ssssss.......',
  '......ssssss.......',
  '.......sssss.......',
  '........ss.........',
  '......wwjjjww......',
  '.....wjjwwwjjw.....',
  '.....wjjJjjjjw.....',
  '......wjJjjjw......',
  '.......wjjjw.......',
  '.......ssjss.......',
  '.......jjjjj.......',
  '......wjjjjjw......',
  '.....wjj...jjw.....',
  '....wjj.....jjw....',
  '...wjj.......jjw...',
  '...wjj.......jjw...',
  '....wjj.....jjw....',
  '....wjj.....jjw....',
  '....wjj.....jjw....',
  '....wjj.....jjw....',
  '...wwww.....wwww...',
  '...................',
];

/** 横揺れダンス：片ひざを曲げて体重をのせ、もう片足を横へ伸ばす。片腕を斜め上・もう片腕を真横へ */
const WIDE_HIT = [
  '...................',
  '...................',
  '...................',
  '...................',
  '...................',
  '...................',
  'ss......hhHhh......',
  '.jw....hhhhhhh.....',
  '.wj...hhhSsShhh....',
  '..jw..hhhssshhh....',
  '..wj..hhSsssShh....',
  '...jw..Ssssss......',
  '....wj.ssssss......',
  '....jw..sssss......',
  '.....wj..ss........',
  '.......wwjjjwwjjjs.',
  '.......wjjwwjjwwws.',
  '........jJjjj......',
  '........jJjjj......',
  '......wjjjjjw......',
  '.....wjj...jjw.....',
  '....wjj.....jjw....',
  '....wjj......jjw...',
  '...wjj........jjw..',
  '...wjj........jjw..',
  '..wjj.........jjw..',
  '..wjj.........jjw..',
  '.wjj..........jjw..',
  '.wjj..........jjw..',
  'wjj...........jjw..',
  'www...........wwww.',
  '...................',
];

/** 横揺れダンス（間のコマ）：両足をそろえて跳び、両腕を横へ広げて真ん中に戻る */
const WIDE_MID = [
  '...................',
  '...................',
  '...................',
  '...................',
  '...................',
  '...................',
  '.......hhHhh.......',
  '......hhhhhhh......',
  '.....hhhSsShhh.....',
  '.....hhhssshhh.....',
  '.....hhSsssShh.....',
  '......Ssssss.......',
  '......ssssss.......',
  '.......sssss.......',
  '........ss.........',
  '.sjjjjwwjjjwwjjjjs.',
  '.swwwwwjjwwjjwwwws.',
  '.......jJjjj.......',
  '.......jJjjj.......',
  '......wjjjjjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '......wjj.jjw......',
  '.....wwww.wwww.....',
  '...................',
];

function mirrorRows(rows: string[]): string[] {
  return rows.map((r) => [...r].reverse().join(''));
}

export type PlayerPose =
  | 'stand' | 'idle2'
  | 'run1' | 'run2' | 'run3' | 'run4'
  | 'jump' | 'fall' | 'climb' | 'carry' | 'carryRun' | 'vomit'
  | 'danceMid' | 'dance1' | 'dance2'
  | 'shuffleHit' | 'shuffleHit2' | 'shuffleLow' | 'wideHit' | 'wideHit2' | 'wideMid';

/** 足のいちばん下を、立ちと同じ行（下から 2 行目）にそろえる。走りの脚を開いたコマは元の絵だと浮いているため */
function onGround(rows: string[]): string[] {
  let blank = 0;
  while (blank < rows.length && !/[^.]/.test(rows[rows.length - 1 - blank]!)) blank++;
  const shift = Math.max(0, blank - 1);
  return [...Array<string>(shift).fill('.'.repeat(PLAYER_COLS)), ...rows.slice(0, rows.length - shift)];
}

const STAND = [...HEAD, ...BODY_STAND];
const RUN1 = onGround([...HEAD, ...BODY_RUN1]);
const RUN2 = [...HEAD, ...BODY_RUN2];

/** 待機の呼吸：上半身ごと 1 ドット沈める（脚の行を 1 つ詰める） */
const IDLE2 = ['.'.repeat(PLAYER_COLS), ...STAND.slice(0, 25), ...STAND.slice(26)];

const DANCE_MID = onGround(DANCE_MID_RAW);
const DANCE1 = onGround(DANCE1_RAW);

const POSES: Record<PlayerPose, string[]> = {
  stand: STAND,
  idle2: IDLE2,
  run1: RUN1,
  run2: RUN2,
  run3: onGround([...HEAD, ...BODY_RUN3]),
  run4: RUN2,
  jump: [...HEAD, ...BODY_JUMP],
  fall: FALL,
  climb: [...HEAD, ...BODY_CLIMB],
  carry: [...UPPER_CARRY, ...STAND.slice(20)],
  carryRun: onGround([...UPPER_CARRY, ...BODY_RUN1.slice(10)]),
  vomit: VOMIT,
  danceMid: DANCE_MID,
  dance1: DANCE1,
  dance2: mirrorRows(DANCE1),
  shuffleHit: onGround(SHUFFLE_HIT),
  shuffleHit2: mirrorRows(onGround(SHUFFLE_HIT)),
  shuffleLow: onGround(SHUFFLE_LOW),
  wideHit: WIDE_HIT,
  wideHit2: mirrorRows(WIDE_HIT),
  wideMid: WIDE_MID,
};

/** 吐いているポーズで、口のあたりの位置（絵の左上からのドット。縁取りの 1px を含む） */
export const VOMIT_MOUTH = { x: 9 + 1, y: 10 + 1 };

export const PLAYER_SPRITE_W = PLAYER_COLS + 2;
export const PLAYER_SPRITE_H = PLAYER_ROWS + 2;

/** 文字の並びから、外側に 1px の縁取りを付けた canvas を作る（outline を null にすると縁取りなし。大きさは同じ） */
export function bakeSprite(rows: string[], palette: Record<string, string>, outline: string | null = '#121018'): HTMLCanvasElement {
  const h = rows.length;
  const w = Math.max(...rows.map((r) => r.length));
  const c = document.createElement('canvas');
  c.width = w + 2;
  c.height = h + 2;
  const ctx = c.getContext('2d')!;
  const filled = (x: number, y: number) => {
    const ch = rows[y]?.[x];
    return ch !== undefined && ch !== '.';
  };
  if (outline) ctx.fillStyle = outline;
  for (let y = -1; y <= h && outline; y++)
    for (let x = -1; x <= w; x++) {
      if (filled(x, y)) continue;
      if (filled(x - 1, y) || filled(x + 1, y) || filled(x, y - 1) || filled(x, y + 1)) ctx.fillRect(x + 1, y + 1, 1, 1);
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const ch = rows[y]![x]!;
      if (ch === '.') continue;
      ctx.fillStyle = palette[ch] ?? '#ff00ff';
      ctx.fillRect(x + 1, y + 1, 1, 1);
    }
  return c;
}

export interface PlayerSpriteSet {
  normal: HTMLCanvasElement;
  /** ダッシュ使用後（白ラインが灰色） */
  tired: HTMLCanvasElement;
  /** 縁取りなし（酒で光っているときは、縁を虹色にして下に敷く） */
  bareNormal: HTMLCanvasElement;
  bareTired: HTMLCanvasElement;
  /** 縁取りまで含めた形（白一色）。虹色の縁に使う */
  mask: HTMLCanvasElement;
}

export type PlayerSprites = Record<PlayerPose, PlayerSpriteSet>;

export function bakePlayerSprites(): PlayerSprites {
  const tiredPalette = { ...PALETTE, w: '#7d8090' };
  const white = Object.fromEntries(Object.keys(PALETTE).map((k) => [k, '#ffffff']));
  const out = {} as PlayerSprites;
  for (const pose of Object.keys(POSES) as PlayerPose[]) {
    const rows = POSES[pose];
    out[pose] = {
      normal: bakeSprite(rows, PALETTE),
      tired: bakeSprite(rows, tiredPalette),
      bareNormal: bakeSprite(rows, PALETTE, null),
      bareTired: bakeSprite(rows, tiredPalette, null),
      mask: bakeSprite(rows, white, '#ffffff'),
    };
  }
  return out;
}

/** テストやデバッグ用：ドット絵の行の幅がそろっているか */
export function spriteRowsAreValid(): boolean {
  return Object.values(POSES).every((rows) => rows.length === PLAYER_ROWS && rows.every((r) => r.length === PLAYER_COLS));
}

/** テスト用：そのポーズの絵で、何も描かれていない行を除いたいちばん下の行 */
export function lowestFilledRow(pose: PlayerPose): number {
  const rows = POSES[pose];
  for (let y = rows.length - 1; y >= 0; y--) if (/[^.]/.test(rows[y]!)) return y;
  return -1;
}
