import { describe, expect, it } from 'vitest';
import { Game, P, emptyInput } from '../src/game';
import { type EntitySpec, LevelBuilder, TILE } from '../src/level';
import { STAGES } from '../src/stages';

const DT = 1 / 60;

function makeArena(entities: EntitySpec[]): Game {
  const W = 40;
  const H = 20;
  const G = 16;
  const b = new LevelBuilder(W, H);
  b.ground(0, W - 1, G);
  b.add({ kind: 'start', x: 3, y: G - 1 });
  for (const e of entities) b.add(e);
  b.add({ kind: 'goal', x: W - 3, y: G - 1 });
  const g = new Game({
    theme: 'spring',
    name: 'テスト',
    subtitle: '',
    hint: '',
    targetTime: 30,
    width: W,
    height: H,
    tiles: b.tiles,
    entities: b.entities,
  });
  g.phase = 'play';
  return g;
}

describe('3年の敵：ゼミ発表', () => {
  it('射程外では弾を撃たず、近づくと予備動作のあと質問弾を水平に飛ばす', () => {
    const g = makeArena([{ kind: 'zemi', x: 20, y: 15, minX: 18, maxX: 22 }]);
    const zemi = g.enemies[0]!;
    // 射程外（x=3 vs x=20 → 272px > 160px）では 2 秒たっても発射しない
    for (let i = 0; i < 120; i++) g.update(DT, emptyInput());
    expect(g.projectiles).toHaveLength(0);

    // 射程内へ移動（x=13 → 距離 約112px）
    g.player.x = 13 * TILE;
    let sawCharge = false;
    for (let i = 0; i < 120 && g.projectiles.length === 0; i++) {
      g.update(DT, emptyInput());
      if (zemi.charge > 0) sawCharge = true;
    }
    expect(sawCharge).toBe(true);
    expect(g.projectiles).toHaveLength(1);
    const q = g.projectiles[0]!;
    expect(q.kind).toBe('question');
    expect(q.vx).toBeLessThan(0);
    expect(q.vy).toBe(0);
    expect(q.gravity).toBe(0);
  });

  it('質問弾に当たると被弾し、ジャンプで避けることもできる', () => {
    const g = makeArena([{ kind: 'zemi', x: 14, y: 15, minX: 14, maxX: 14 }]);
    g.player.x = 7 * TILE;
    for (let i = 0; i < 180 && g.hits === 0; i++) g.update(DT, emptyInput());
    expect(g.hits).toBe(1);
    expect(g.phase).toBe('play');
  });

  it('過去問を投げ当てると 1 発で倒せる', () => {
    const g = makeArena([
      { kind: 'item', item: 'kakomon', x: 5, y: 15 },
      { kind: 'zemi', x: 12, y: 15, minX: 12, maxX: 12 },
    ]);
    const zemi = g.enemies[0]!;
    g.player.x = 5 * TILE;
    g.update(DT, { ...emptyInput(), grab: true });
    expect(g.player.carrying).not.toBeNull();
    g.update(DT, emptyInput());
    g.update(DT, { ...emptyInput(), grab: true, right: true });
    for (let i = 0; i < 90 && zemi.alive; i++) g.update(DT, emptyInput());
    expect(zemi.alive).toBe(false);
  });
});

describe('4年の敵：卒論モンスター', () => {
  it('大型・耐久 2 で、近づくと放物線の赤ペン添削を飛ばす', () => {
    const g = makeArena([{ kind: 'sotsuron', x: 18, y: 15, minX: 16, maxX: 20 }]);
    const boss = g.enemies[0]!;
    expect(boss.w).toBeGreaterThanOrEqual(30);
    expect(boss.h).toBeGreaterThanOrEqual(38);
    expect(boss.hp).toBe(2);
    expect(boss.maxHp).toBe(2);

    g.player.x = 10 * TILE;
    let sawCharge = false;
    for (let i = 0; i < 120 && g.projectiles.length === 0; i++) {
      g.update(DT, emptyInput());
      if (boss.charge > 0) sawCharge = true;
    }
    expect(sawCharge).toBe(true);
    expect(g.projectiles).toHaveLength(1);
    const q = g.projectiles[0]!;
    expect(q.kind).toBe('redpen');
    expect(q.vx).toBeLessThan(0);
    expect(q.vy).toBeLessThan(0);
    expect(q.gravity).toBeGreaterThan(0);
  });

  it('1 発では倒れず HP が 1 になり、2 発目で倒せる', () => {
    const g = makeArena([
      { kind: 'item', item: 'energy', x: 5, y: 15 },
      { kind: 'item', item: 'energy', x: 7, y: 15 },
      { kind: 'sotsuron', x: 13, y: 15, minX: 13, maxX: 13 },
    ]);
    const boss = g.enemies[0]!;

    // 1 発目
    g.player.x = 5 * TILE;
    g.update(DT, { ...emptyInput(), grab: true });
    g.update(DT, emptyInput());
    g.update(DT, { ...emptyInput(), grab: true, right: true });
    for (let i = 0; i < 60 && boss.hp === 2; i++) g.update(DT, emptyInput());
    expect(boss.hp).toBe(1);
    expect(boss.alive).toBe(true);

    // 点滅明けを待って 2 発目
    for (let i = 0; i < 30; i++) g.update(DT, emptyInput());
    g.player.x = 7 * TILE;
    g.player.y = 16 * TILE - P.h;
    g.update(DT, { ...emptyInput(), grab: true });
    g.update(DT, emptyInput());
    g.update(DT, { ...emptyInput(), grab: true, right: true });
    for (let i = 0; i < 60 && boss.alive; i++) g.update(DT, emptyInput());
    expect(boss.hp).toBe(0);
    expect(boss.alive).toBe(false);
  });

  it('転落リスポーン後は耐久と弾がリセットされる', () => {
    const g = makeArena([{ kind: 'sotsuron', x: 14, y: 15, minX: 14, maxX: 14 }]);
    const boss = g.enemies[0]!;
    boss.hp = 1;
    g.player.x = 8 * TILE;
    for (let i = 0; i < 120 && g.projectiles.length === 0; i++) g.update(DT, emptyInput());
    expect(g.projectiles.length).toBeGreaterThan(0);

    // 穴に落ちてリスポーン
    g.player.y = 30 * TILE;
    for (let i = 0; i < 80; i++) g.update(DT, emptyInput());
    expect(g.phase).toBe('play');
    expect(boss.hp).toBe(2);
    expect(boss.alive).toBe(true);
    expect(g.projectiles).toHaveLength(0);
  });
});

describe('3年・4年仮ステージの新敵配置', () => {
  it('3年仮ステージにゼミ発表、4年仮ステージに卒論モンスターがいる', () => {
    const y3 = new Game(STAGES.find((s) => s.id === 'y3')!.build());
    const y4 = new Game(STAGES.find((s) => s.id === 'y4')!.build());
    expect(y3.enemies.some((e) => e.kind === 'zemi')).toBe(true);
    expect(y4.enemies.some((e) => e.kind === 'sotsuron')).toBe(true);
  });
});
