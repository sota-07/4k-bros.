// まだ中身を作っていないステージ用の仮ステージ：平らな道を歩くとゴール
// 3年・4年の仮ステージには、先行実装した新敵を置いて動作確認できるようにしている
import { type Level, LevelBuilder, Tile } from '../level';

export function buildPlaceholder(name: string, preview?: 'y3' | 'y4'): Level {
  const W = preview ? 46 : 40;
  const H = 24;
  const G = 18;
  const b = new LevelBuilder(W, H);
  b.ground(0, W - 1, G);
  b.add({ kind: 'start', x: 3, y: G - 1 });
  b.add({ kind: 'decor', decor: 'board', x: 6, y: G - 1 });

  let subtitle = '準備中';
  let hint = 'このステージはまだ準備中です';

  if (preview === 'y3') {
    subtitle = '準備中（新敵テスト）';
    hint = 'ゼミ発表の質問弾をよけて、過去問やドリンクで論破しよう';
    b.add({ kind: 'item', item: 'kakomon', x: 8, y: G - 1 });
    b.add({ kind: 'item', item: 'energy', x: 10, y: G - 1 });
    b.fill(12, G - 3, 14, G - 3, Tile.OneWay);
    b.add({ kind: 'zemi', x: 16, y: G - 1, minX: 14, maxX: 20 });
    b.fill(24, G - 3, 26, G - 3, Tile.OneWay);
    b.add({ kind: 'zemi', x: 29, y: G - 1, minX: 26, maxX: 33 });
    b.add({ kind: 'decor', decor: 'lamp', x: 22, y: G - 1 });
    b.add({ kind: 'goal', x: 38, y: G - 1 });
  } else if (preview === 'y4') {
    subtitle = '準備中（新敵テスト）';
    hint = '卒論モンスターは耐久2！赤ペン添削をよけて2回当てよう';
    b.add({ kind: 'item', item: 'kakomon', x: 8, y: G - 1 });
    b.add({ kind: 'item', item: 'megavita', x: 10, y: G - 1 });
    b.add({ kind: 'item', item: 'energy', x: 12, y: G - 1 });
    b.fill(22, G - 4, 24, G - 4, Tile.OneWay);
    b.add({ kind: 'sotsuron', x: 17, y: G - 1, minX: 15, maxX: 22 });
    b.add({ kind: 'sotsuron', x: 30, y: G - 1, minX: 27, maxX: 33 });
    b.add({ kind: 'decor', decor: 'sakura', x: 35, y: G - 1 });
    b.add({ kind: 'goal', x: 38, y: G - 1 });
  } else {
    b.add({ kind: 'goal', x: 30, y: G - 1 });
  }

  return {
    theme: 'spring',
    name,
    subtitle,
    hint,
    targetTime: preview ? 15 : 10,
    width: W,
    height: H,
    tiles: b.tiles,
    entities: b.entities,
  };
}
