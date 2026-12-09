// まだ中身を作っていないステージ用の仮ステージ：平らな道を歩くとゴール
import { type Level, LevelBuilder } from '../level';

export function buildPlaceholder(name: string): Level {
  const W = 40;
  const H = 24;
  const G = 18;
  const b = new LevelBuilder(W, H);
  b.ground(0, W - 1, G);
  b.add({ kind: 'start', x: 3, y: G - 1 });
  b.add({ kind: 'decor', decor: 'board', x: 10, y: G - 1 });
  b.add({ kind: 'goal', x: 30, y: G - 1 });
  return {
    theme: 'spring',
    name,
    subtitle: '準備中',
    hint: 'このステージはまだ準備中です',
    targetTime: 10,
    width: W,
    height: H,
    tiles: b.tiles,
    entities: b.entities,
  };
}
