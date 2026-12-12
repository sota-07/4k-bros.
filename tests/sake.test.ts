import { describe, expect, it } from 'vitest';
import { type Game, P, SAKE } from '../src/game';
import { GRADING, makeReport } from '../src/grading';
import { type Level, LevelBuilder, TILE } from '../src/level';
import { DT, run, setupAt } from './bot';

const G = 18;

/** 平らな長い床。x=4 に酒が 2 本（縦に並べて、1 本目を取ったあとでも 2 本目が取れるように） */
function flat(): Level {
  const W = 400;
  const b = new LevelBuilder(W, 24);
  b.ground(0, W - 1, G);
  b.add({ kind: 'start', x: 2, y: G - 1 });
  b.add({ kind: 'sake', x: 4, y: G - 1 });
  b.add({ kind: 'sake', x: 4, y: G - 6 });
  b.add({ kind: 'goal', x: W - 2, y: G - 1 });
  return { theme: 'spring', name: 'test', subtitle: '', hint: '', targetTime: 100, width: W, height: 24, tiles: b.tiles, entities: b.entities };
}

const setup = (rng = () => 0.5) => setupAt(flat, 2, G, { keepSake: true, rng });

/** 1 本だけ取る（2 本目は片づける） */
function drinkOne(g: Game): void {
  g.sakes[1]!.taken = true;
  run(g, 60, () => ({ right: true }), (g) => g.player.buzz > 0);
}

function topSpeed(g: Game, frames = 60): number {
  let max = 0;
  run(g, frames, () => ({ right: true }), (g) => {
    max = Math.max(max, g.player.vx);
    return false;
  });
  return max;
}

function jumpHeight(g: Game): number {
  // 止まってから、真上にジャンプ
  run(g, 30, () => ({}));
  const y0 = g.player.y;
  let top = y0;
  run(g, 90, (_g, f) => ({ jump: f < 40 }), (g) => {
    top = Math.min(top, g.player.y);
    return false;
  });
  return y0 - top;
}

describe('酒', () => {
  it('触れると自動で取って、しばらく光る', () => {
    const g = setup();
    drinkOne(g);
    expect(g.sakes[0]!.taken).toBe(true);
    expect(g.player.buzz).toBeGreaterThan(SAKE.buzzTime - 0.1);
  });

  it('光っているあいだは足が速く（1.3 倍）、ジャンプも高い', () => {
    const normal = setup();
    normal.sakes.forEach((s) => (s.taken = true));
    const v0 = topSpeed(normal);
    const h0 = jumpHeight(normal);

    const g = setup();
    drinkOne(g);
    const v1 = topSpeed(g);
    const h1 = jumpHeight(g);
    expect(v0).toBeCloseTo(P.run, 0);
    expect(v1).toBeCloseTo(P.run * SAKE.speedMul, 0);
    expect(h1 / h0).toBeGreaterThan(1.2);
    expect(h1 / TILE).toBeGreaterThan(4.2);
  });

  it('光り終わると酔って、足が遅くなり、何もしなくても勝手にふらつく', () => {
    const g = setup();
    drinkOne(g);
    run(g, Math.ceil(SAKE.buzzTime * 60) + 5, () => ({}));
    expect(g.player.buzz).toBe(0);
    expect(g.player.drunk).toBeGreaterThan(SAKE.drunkTime - 0.2);
    // 何も押さなくても動く
    const x0 = g.player.x;
    let moved = 0;
    run(g, 50, () => ({}), (g) => {
      moved = Math.max(moved, Math.abs(g.player.x - x0));
      return false;
    });
    expect(moved).toBeGreaterThan(4);
    // 右に走っても遅い（酔いが残っている 1 秒の平均の速さ）
    expect(g.player.drunk).toBeGreaterThan(1);
    const x1 = g.player.x;
    run(g, 60, () => ({ right: true }));
    expect(g.player.x - x1).toBeLessThan(P.run * 0.75);
  });

  it('酔いがさめたときの抽選に外れると、その場で吐いて動けなくなり、転落と同じだけぶっとぶ', () => {
    const g = setup(() => 0.1); // 0.1 < 2/3 なので外れ
    drinkOne(g);
    run(g, Math.ceil((SAKE.buzzTime + SAKE.drunkTime) * 60) + 5, () => ({}), (g) => g.vomits > 0);
    expect(g.vomits).toBe(1);
    expect(g.hits).toBe(0);
    expect(g.player.vomiting).toBeGreaterThan(0);
    // 吐いているあいだは右を押しても進まない
    const x0 = g.player.x;
    run(g, 30, () => ({ right: true }));
    expect(Math.abs(g.player.x - x0)).toBeLessThan(2);
    expect(GRADING.creditsLostPerVomit).toBe(GRADING.creditsLostPerFall);
    expect(GRADING.gpaLostPerVomit).toBe(GRADING.gpaLostPerFall);
  });

  it('抽選に当たれば（1/3）吐かずにおわる', () => {
    const g = setup(() => 0.9);
    drinkOne(g);
    run(g, Math.ceil((SAKE.buzzTime + SAKE.drunkTime + 2) * 60), () => ({}));
    expect(g.vomits).toBe(0);
    expect(g.player.drunk).toBe(0);
  });

  it('光っているあいだにもう 1 本飲むと、光り直すが吐く確率は 2 倍になる', () => {
    const g = setup(() => 0.8); // 1 本なら吐かない値
    run(g, 60, () => ({ right: true }), (g) => g.player.buzz > 0);
    // 2 秒後に上の 2 本目を取る
    run(g, 120, () => ({}));
    expect(g.player.buzz).toBeLessThan(SAKE.buzzTime - 1.5);
    const p = g.player;
    p.x = g.sakes[1]!.x - p.w / 2;
    p.y = g.sakes[1]!.y - p.h / 2;
    g.update(DT, { left: false, right: false, up: false, down: false, jump: false, dash: false, grab: false });
    expect(g.sakes[1]!.taken).toBe(true);
    expect(g.player.buzz).toBeGreaterThan(SAKE.buzzTime - 0.1);
    expect(g.player.vomitChance).toBeCloseTo(Math.min(1, SAKE.vomitChance * 2), 5);
    run(g, Math.ceil((SAKE.buzzTime + SAKE.drunkTime + 2) * 60), () => ({}), (g) => g.vomits > 0);
    expect(g.vomits).toBe(1);
  });

  it('穴に落ちてやり直すと、酒の効果は消える', () => {
    const g = setup();
    drinkOne(g);
    g.player.y = 30 * TILE;
    for (let f = 0; f < 120; f++) g.update(DT, { left: false, right: false, up: false, down: false, jump: false, dash: false, grab: false });
    expect(g.phase).toBe('play');
    expect(g.falls).toBe(1);
    expect(g.player.buzz).toBe(0);
    expect(g.player.drunk).toBe(0);
  });

  it('リザルトでは、吐いた分も単位と GPA がぶっとぶ', () => {
    const r = makeReport({ credits: 30, creditsTotal: 36, required: 3, requiredTotal: 3, time: 100, targetTime: 100, penalties: ['vomit'] });
    expect(r.after.credits).toBe(30 - GRADING.creditsLostPerVomit);
    expect(r.after.gpa).toBeCloseTo(2.5 - GRADING.gpaLostPerVomit, 5);
  });
});
