// ドット絵（文字の並びで描いて、起動時に小さな canvas に焼く）
// 主人公：黒ジャージ・センター分けの大学生

const PALETTE: Record<string, string> = {
  h: '#2b1d16', // 髪
  H: '#4a3326', // 髪のハイライト
  s: '#f3c9a2', // 肌
  S: '#d9a47e', // 肌の影
  e: '#1a1418', // 目
  m: '#b5654f', // 口
  j: '#24242c', // ジャージ
  J: '#363641', // ジャージのハイライト
  w: '#eef0f6', // 白ライン（ダッシュ使用後は灰色に差し替え）
  z: '#c9ccd6', // ファスナー
  b: '#f2f2f2', // くつ
  B: '#c63b3b', // くつのライン
};

const HEAD = [
  '.....hhhhhh.....',
  '...hhhhhhhhhh...',
  '..hhhHhhhhHhhh..',
  '..hhhhhhshhhhhh.',
  '..hhhhhsssshhhh.',
  '..hhhhssssssshh.',
  '..hhhsssssssssh.',
  '..hhsssesssesh..',
  '..hhssssssssss..',
  '...hSsssssmsss..',
  '.....sssssss....',
];

const BODY = [
  '....jjjwzwjjj...',
  '...jjjJjzjjjjj..',
  '..jjjJjjzjjjjjj.',
  '..wjjjjjzjjjjjw.',
  '..wjjjjjzjjjjjw.',
  '..sjjjjjjjjjjjs.',
  '....jjjjjjjj....',
];

const LEGS_STAND = [
  '....jjjjjjjj....',
  '....wjj..jjw....',
  '....wjj..jjw....',
  '....bbb..bbb....',
  '...bBbb..bBbb...',
  '................',
];

const LEGS_RUN1 = [
  '...jjjjjjjjjj...',
  '..wjjj....jjjw..',
  '.wjj.......jjw..',
  '.bbb........bbb.',
  'bBbb........bBbb',
  '................',
];

const LEGS_RUN2 = [
  '....jjjjjjjj....',
  '.....wjjjjw.....',
  '.....wjjjjw.....',
  '.....bbbbbb.....',
  '....bBbbbBbb....',
  '................',
];

const LEGS_JUMP = [
  '....jjjjjjjj....',
  '...wjjj..jjw....',
  '..bbjj...jjw....',
  '..bBb....bbb....',
  '.........bBbb...',
  '................',
];

/** 壁につかまっているとき（腕を前に伸ばす） */
const BODY_CLIMB = [
  '....jjjwzwjjj...',
  '...jjjJjzjjjjjws',
  '..jjjJjjzjjjjjjs',
  '..wjjjjjzjjjjjw.',
  '..wjjjjjzjjjjjw.',
  '..sjjjjjjjjjjj..',
  '....jjjjjjjj....',
];

/** 過去問を持ち上げているとき（両腕を上げる） */
const HEAD_CARRY = HEAD.map((row, i) => {
  const arm = i <= 1 ? 's' : i % 3 === 0 ? 'w' : 'j';
  return row.slice(0, 1) + arm + row.slice(2, 14) + arm + row.slice(15);
});
const BODY_CARRY = [
  '.jjjjjjwzwjjjjj.',
  '..jjjJjzjjjjjj..',
  '..jjjJjjzjjjjjj.',
  '...jjjjjzjjjjj..',
  '...jjjjjzjjjjj..',
  '...jjjjjjjjjjj..',
  '....jjjjjjjj....',
];

export type PlayerPose = 'stand' | 'run1' | 'run2' | 'jump' | 'fall' | 'climb' | 'carry' | 'carryRun';

const POSES: Record<PlayerPose, string[]> = {
  stand: [...HEAD, ...BODY, ...LEGS_STAND],
  run1: [...HEAD, ...BODY, ...LEGS_RUN1],
  run2: [...HEAD, ...BODY, ...LEGS_RUN2],
  jump: [...HEAD, ...BODY, ...LEGS_JUMP],
  fall: [...HEAD, ...BODY, ...LEGS_RUN2],
  climb: [...HEAD, ...BODY_CLIMB, ...LEGS_JUMP],
  carry: [...HEAD_CARRY, ...BODY_CARRY, ...LEGS_STAND],
  carryRun: [...HEAD_CARRY, ...BODY_CARRY, ...LEGS_RUN1],
};

export const PLAYER_SPRITE_W = 16 + 2;
export const PLAYER_SPRITE_H = 24 + 2;

/** 文字の並びから、外側に 1px の縁取りを付けた canvas を作る */
export function bakeSprite(rows: string[], palette: Record<string, string>, outline = '#121018'): HTMLCanvasElement {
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
  ctx.fillStyle = outline;
  for (let y = -1; y <= h; y++)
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

export type PlayerSprites = Record<PlayerPose, { normal: HTMLCanvasElement; tired: HTMLCanvasElement }>;

export function bakePlayerSprites(): PlayerSprites {
  const tiredPalette = { ...PALETTE, w: '#7d8090' };
  const out = {} as PlayerSprites;
  for (const pose of Object.keys(POSES) as PlayerPose[]) {
    out[pose] = { normal: bakeSprite(POSES[pose], PALETTE), tired: bakeSprite(POSES[pose], tiredPalette) };
  }
  return out;
}

/** テストやデバッグ用：ドット絵の行の幅がそろっているか */
export function spriteRowsAreValid(): boolean {
  return Object.values(POSES).every((rows) => rows.length === 24 && rows.every((r) => r.length === 16));
}
