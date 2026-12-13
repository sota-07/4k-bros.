import { describe, expect, it } from 'vitest';
import { DEADLINE, Game, emptyInput } from '../src/game';
import { TILE, Tile, isSolidTile } from '../src/level';
import { buildYear4 } from '../src/stages/year4';
import { hopper, run, setupAt, stepper } from './bot';

const G = 68;
const setup = (tx: number, groundTy = G) => setupAt(buildYear4, tx, groundTy);
/** 区間ごとに、ボットが抜けるのにかかった秒数（締め切りのペースを確かめる用） */
const sectionTimes: Record<string, number> = {};

describe('4年ステージ', () => {
  it('必修 3 枚、単位コイン 36 枚、酒 2 本。卒論モンスターと既存の敵を組み合わせ、ゴールの看板は「ゴール」', () => {
    const g = new Game(buildYear4());
    expect(g.requiredTotal).toBe(3);
    expect(g.creditsTotal).toBe(36);
    expect(g.sakes).toHaveLength(2);
    expect(g.enemies.filter((e) => e.kind === 'sotsuron')).toHaveLength(2);
    expect(new Set(g.enemies.map((e) => e.kind))).toEqual(new Set(['sotsuron', 'zemi', 'suima', 'smaho', 'bed']));
    expect(g.enemies.length).toBeGreaterThanOrEqual(10);
    expect(g.enemies.filter((e) => e.ride).length).toBeGreaterThanOrEqual(3);
    expect(g.level.goalLabel).toBeUndefined();
    expect(g.level.goalLock?.kind).toBe('sotsuron');
  });

  it('A：寝坊の足場を渡り、谷の睡魔を跳び越えられる', () => {
    const g = setup(8);
    run(g, 60 * 5, hopper([12.7, 20], 60), (g) => g.player.x > 19.5 * TILE && g.player.onGround);
    expect(g.falls).toBe(0);
    expect(g.hits).toBe(0);
    sectionTimes.A1 = g.time;
  });

  it('A：塔の下の卒論モンスターは、エビデンスとメガビタを 1 回ずつ当てれば倒せる', () => {
    let ok = false;
    for (let d = 80; d <= 180 && !ok; d += 20) {
      const g = setup(19);
      const boss = g.enemies.find((e) => e.kind === 'sotsuron' && e.baseX < 50 * TILE)!;
      const fetch = (g: Game, x: number) => {
        const dx = x * TILE - (g.player.x + g.player.w / 2);
        if (Math.abs(dx) > 3) return dx > 0 ? { right: true } : { left: true };
        return { grab: true };
      };
      let st = 0;
      run(g, 60 * 15, (g) => {
        const p = g.player;
        if (st === 0 || st === 2) {
          if (p.carrying) {
            st++;
            return {};
          }
          return fetch(g, st === 0 ? 21.5 : 23.5);
        }
        if (st === 1 || st === 3) {
          if (p.facing < 0) return { right: true };
          // ベッドを跳び越えながら近づいて、投げる
          if (boss.x - (p.x + p.w) < d) {
            st++;
            return { grab: true };
          }
          const bedAhead = p.x + p.w > 29 * TILE && p.x < 32.5 * TILE;
          return { right: true, jump: bedAhead && (p.onGround || p.vy < 0) };
        }
        return {};
      }, () => !boss.alive);
      ok = !boss.alive && g.hits === 0 && g.falls === 0;
      if (ok) sectionTimes.A2 = g.time;
    }
    expect(ok).toBe(true);
  });

  it('B：机の塔を登って必修 1 枚目を取り、てっぺんに上がれる', () => {
    const g = setup(33);
    for (const e of g.enemies) if (e.kind === 'sotsuron' && e.baseX < 50 * TILE) e.alive = false; // 倒したあと
    const climb = stepper([[33.5, 65], [39.5, 62], [33.5, 59], [39.5, 56], [33.5, 53], [39.5, 50]]);
    const top = stepper([[43.5, 47]]);
    let st = 0;
    run(g, 60 * 20, (g) => {
      const p = g.player;
      if (st === 0) {
        if (p.onGround && p.y + p.h === 50 * TILE && p.x > 38 * TILE) st = 1;
        else return climb(g);
      }
      if (st === 1) {
        // 必修：机の上から左上へ跳んで取り、机に戻る
        if (g.requiredTaken > 0 && p.onGround) st = 2;
        else {
          const dx = (g.requiredTaken > 0 ? 39.5 : 36.5) * TILE - (p.x + p.w / 2);
          return { right: dx > 3, left: dx < -3, jump: p.onGround ? g.requiredTaken === 0 : p.vy < 0 };
        }
      }
      return top(g);
    }, (g) => g.player.onGround && g.player.y + g.player.h === 47 * TILE && g.player.x > 43 * TILE);
    expect(g.requiredTaken).toBe(1);
    expect(g.hits).toBe(0);
    expect(g.falls).toBe(0);
    sectionTimes.B = g.time;
    expect(g.player.y + g.player.h).toBe(47 * TILE);
  });

  it('C：てっぺんのゼミ発表をエビデンスで論破し、寝坊の足場の睡魔をかわして渡れる', () => {
    let ok = false;
    for (let w = 0; w <= 220 && !ok; w += 20) {
      const g = setup(43, 47);
      const zemi = g.enemies.find((e) => e.kind === 'zemi' && e.baseX < 60 * TILE)!;
      const toAlarm1 = hopper([59.7], 60);
      const toAlarm2 = hopper([63.7], 200);
      const toAlarm3 = hopper([69.7], 200);
      const toLedge = hopper([74.5], 200);
      let st = 0;
      let t0 = 0;
      run(g, 60 * 15, (g, f) => {
        const p = g.player;
        const feet = p.y + p.h;
        if (st === 0) {
          if (p.carrying) {
            st = 1;
            return {};
          }
          const dx = 45.5 * TILE - (p.x + p.w / 2);
          if (Math.abs(dx) > 3) return dx > 0 ? { right: true } : { left: true };
          return { grab: true };
        }
        if (st === 1) {
          if (zemi.x - (p.x + p.w) < 120) {
            st = 2;
            t0 = f;
            return { grab: true };
          }
          return { right: true };
        }
        if (st === 2) {
          if (zemi.alive || f - t0 < 20 + w) return {};
          st = 3;
        }
        if (st === 3) {
          if (p.onGround && feet === 46 * TILE) st = 4;
          else return toAlarm1(g);
        }
        if (st === 4) {
          if (p.onGround && feet === 45 * TILE) st = 5;
          else return toAlarm2(g);
        }
        if (st === 5) {
          if (p.onGround && feet === 44 * TILE) st = 6;
          else return toAlarm3(g);
        }
        return toLedge(g);
      }, (g) => g.player.onGround && g.player.x > 74 * TILE);
      ok = !zemi.alive && g.hits === 0 && g.falls === 0 && g.player.x > 74 * TILE;
      if (ok) sectionTimes.C = g.time;
    }
    expect(ok).toBe(true);
  });

  it('C〜D：壁をよじ登り、睡魔を越えて、二度寝ベッドのあるたて穴を机づたいに登れる', () => {
    let ok = false;
    for (let w = 0; w <= 240 && !ok; w += 20) {
      for (let runUp = 60; runUp <= 150 && !ok; runUp += 30) {
        const g = setup(76, 42);
        const overSuima = hopper([92.7], runUp);
        const shaft = stepper([[95.5, 32], [97.5, 29], [95.5, 26], [97.5, 23], [100, 20], [102, 20]]);
        let st = 0;
        let t0 = 0;
        run(g, 60 * 20, (g, f) => {
          const p = g.player;
          const feet = p.y + p.h;
          if (st === 0) {
            if (p.onGround && feet === 35 * TILE) {
              st = 1;
              t0 = f;
              return {};
            }
            if (p.x + p.w < 81 * TILE - 1 && p.onGround) return { right: true };
            return { jump: p.onGround, grab: true, up: true, right: true };
          }
          if (st === 1) {
            if (f - t0 < w) return {};
            if (p.onGround && p.x > 91.5 * TILE) st = 2;
            else return overSuima(g);
          }
          return shaft(g);
        }, (g) => g.player.onGround && g.player.x > 101.5 * TILE && g.player.y + g.player.h === 20 * TILE);
        ok = g.hits === 0 && g.falls === 0 && g.player.x > 101.5 * TILE && g.player.y + g.player.h === 20 * TILE;
        if (ok) sectionTimes.CD = g.time;
      }
    }
    expect(ok).toBe(true);
  });

  it('E：睡魔を越え、寝坊の足場のゼミ発表を跳び越えながら必修 2 枚目を取って渡れる', () => {
    let ok = false;
    for (let w = 0; w <= 240 && !ok; w += 10) {
      for (let runUp = 40; runUp <= 120 && !ok; runUp += 40) {
        const g = setup(102, 20);
        const overSuima = hopper([113], runUp);
        const toZemiAlarm = hopper([115.7, 118.7], 40);
        const overZemi = hopper([125.5], 200);
        let st = 0;
        let t0 = 0;
        run(g, 60 * 14, (g, f) => {
          const p = g.player;
          const feet = p.y + p.h;
          if (st === 0) {
            if (p.onGround && p.x > 112 * TILE) {
              st = 1;
              t0 = f;
            } else return overSuima(g);
          }
          if (st === 1) {
            if (f - t0 < w) return {};
            if (p.onGround && feet === 18 * TILE) st = 2;
            else return toZemiAlarm(g);
          }
          return overZemi(g);
        }, (g) => g.player.onGround && g.player.x > 124.5 * TILE && g.player.y + g.player.h === 17 * TILE);
        ok = g.hits === 0 && g.falls === 0 && g.requiredTaken === 1 && g.player.y + g.player.h === 17 * TILE;
        if (ok) sectionTimes.E = g.time;
      }
    }
    expect(ok).toBe(true);
  });

  it('F：小さい机を登って必修 3 枚目を取り、最後の通路に上がれる', () => {
    const g = setup(128, 17);
    const climb = stepper([[133, 14], [138, 11], [133, 8]]);
    const top = stepper([[133, 8], [139.5, 6], [140.5, 6]]);
    let st = 0;
    run(g, 60 * 15, (g) => {
      const p = g.player;
      if (st === 0) {
        if (p.onGround && p.y + p.h === 8 * TILE) st = 1;
        else return climb(g);
      }
      if (st === 1) {
        if (g.requiredTaken > 0 && p.onGround) st = 2;
        else {
          const dx = 133.5 * TILE - (p.x + p.w / 2);
          return { right: dx > 2, left: dx < -2, jump: p.onGround ? g.requiredTaken === 0 && Math.abs(dx) < 3 : p.vy < 0 };
        }
      }
      return top(g);
    }, (g) => g.player.onGround && g.player.y + g.player.h === 6 * TILE && g.player.x > 140 * TILE);
    expect(g.requiredTaken).toBe(1);
    expect(g.hits).toBe(0);
    expect(g.falls).toBe(0);
    sectionTimes.F = g.time;
    expect(g.player.y + g.player.h).toBe(6 * TILE);
  });

  it('最後：エビデンスを拾い直して卒論モンスターに 2 回当て、スマホ頭を越えてゴールできる', () => {
    let ok = false;
    for (const runUp of [70, 100, 130]) {
      if (ok) break;
      const g = setup(140, 6);
      for (const e of g.enemies) if (e.kind === 'sotsuron' && e.baseX < 50 * TILE) e.alive = false; // 塔の下の 1 体は倒してある
      const boss = g.enemies.find((e) => e.kind === 'sotsuron' && e.baseX > 140 * TILE)!;
      const ev = g.items.find((it) => it.kind === 'kakomon' && it.spawnX > 140 * TILE)!;
      const go = hopper([164.5, 169], runUp);
      let st = 0;
      run(g, 60 * 20, (g) => {
        const p = g.player;
        if (st === 0) {
          // エビデンスを拾う（投げたあとは、落ちるのを待ってから拾い直す）
          if (p.carrying) {
            st = 1;
            return {};
          }
          if (ev.thrown || !p.onGround) return {};
          const dx = ev.x + ev.w / 2 - (p.x + p.w / 2);
          if (Math.abs(dx) > 4) return dx > 0 ? { right: true } : { left: true };
          return { grab: true };
        }
        if (st === 1) {
          if (p.facing < 0) return { right: true };
          if (boss.x - (p.x + p.w) < 130) {
            st = boss.hp > 1 ? 0 : 2;
            return { grab: true };
          }
          return { right: true };
        }
        return boss.alive ? {} : go(g);
      });
      ok = g.phase === 'clear' && !boss.alive && g.hits === 0 && g.falls === 0;
      if (ok) sectionTimes.last = g.time;
    }
    expect(ok).toBe(true);
  });

  it('卒論モンスターが 1 体でも残っていると、ゴールに入れず「倒さないとゴールできない」と出る', () => {
    const g = setup(168, 6);
    for (const e of g.enemies) if (e.kind === 'sotsuron' && e.baseX > 140 * TILE) e.alive = false; // 最後の 1 体だけ倒した
    expect(g.goalLockLeft()).toBe(1);
    run(g, 60 * 2, () => ({ right: true }));
    expect(g.phase).toBe('play');
    expect(g.goalBlocked).toBeGreaterThan(0);
    // もう 1 体も倒すと入れる
    for (const e of g.enemies) if (e.kind === 'sotsuron') e.alive = false;
    g.player.x = 165 * TILE;
    run(g, 60 * 2, () => ({ right: true }));
    expect(g.phase).toBe('clear');
  });

  it('倒した卒論モンスターは、落ちても生き返らない（ほかの敵は戻る）。やり直しでは戻る', () => {
    const g = setup(102, 20);
    const boss = g.enemies.find((e) => e.kind === 'sotsuron' && e.baseX < 50 * TILE)!;
    const zemi = g.enemies.find((e) => e.kind === 'zemi')!;
    boss.alive = false;
    zemi.alive = false;
    g.player.y = 72 * TILE; // 下へ落ちる
    for (let f = 0; f < 60 * 4 && g.falls === 0; f++) g.update(1 / 60, emptyInput());
    for (let f = 0; f < 60 * 3 && g.phase !== 'play'; f++) g.update(1 / 60, emptyInput());
    expect(g.falls).toBe(1);
    expect(g.phase).toBe('play');
    expect(boss.alive).toBe(false);
    expect(zemi.alive).toBe(true);
    g.reset();
    expect(g.enemies.filter((e) => e.kind === 'sotsuron').every((e) => e.alive)).toBe(true);
  });

  it('中間地点は、卒論モンスターの射程やスマホ頭の引き寄せの外にある（止まっていても被弾しない）', () => {
    for (const [tx, ty] of [[19, G], [43, 47], [75, 42], [102, 20], [140, 6]] as const) {
      const g = setup(tx, ty);
      run(g, 60 * 4, () => ({}));
      expect(g.hits, `x=${tx}`).toBe(0);
    }
  });
});

describe('4年の締め切り', () => {
  it('スタートの後ろから道筋に沿って進み、ちょうど 3 分でゴールに着く（速さは歩きよりずっと遅い）', () => {
    const g = new Game(buildYear4());
    const d = g.deadline!;
    expect(d.time).toBe(180);
    const start = g.deadlinePos()!;
    expect(start.x).toBeLessThan(g.player.x);
    expect(d.total / d.time).toBeLessThan(25); // px/秒（歩きは 140）
    g.time = 180;
    const end = g.deadlinePos()!;
    expect(Math.abs(end.x - (g.goal.x + g.goal.w / 2))).toBeLessThan(TILE);
    expect(Math.abs(end.y - (g.goal.y + g.goal.h / 2))).toBeLessThan(2 * TILE);
    g.time = 90;
    expect(g.deadlineLeft()).toBe(90);
  });

  it('締め切りに触れたら「締め切りオーバー」になり、少しして 4 年が最初からやり直しになる', () => {
    const g = setup(60, 46);
    g.coins[0]!.taken = true;
    g.time = 40;
    const pos = g.deadlinePos()!;
    g.player.x = pos.x - g.player.w / 2;
    g.player.y = pos.y - g.player.h / 2;
    g.update(1 / 60, emptyInput());
    expect(g.phase).toBe('overdue');
    for (let f = 0; f < 60 * (DEADLINE.overdueTime + 0.2); f++) g.update(1 / 60, emptyInput());
    expect(g.phase).toBe('intro');
    expect(g.time).toBe(0);
    expect(g.coins.every((c) => !c.taken)).toBe(true);
    const start = g.level.entities.find((e) => e.kind === 'start')!;
    expect(Math.floor((g.player.x + g.player.w / 2) / TILE)).toBe(start.x);
  });

  it('3 分を過ぎたら（締め切りがゴールに着いたら）、どこにいてもやり直しになる', () => {
    const g = setup(171, 6); // ゴールより右で、ラインより前
    g.time = 179.9;
    g.update(1 / 60, emptyInput());
    expect(g.phase).toBe('play');
    for (let f = 0; f < 12; f++) g.update(1 / 60, emptyInput());
    expect(g.phase).toBe('overdue');
  });

  it('締め切りはライン：すぐ前なら平気だが、後ろ側に入ったら高く跳んでいてもアウト（飛び越せない）', () => {
    const ahead = setup(20);
    ahead.time = 30; // ラインは地上を右へ進んでいる（たての線）
    const f = ahead.deadlineFront()!;
    expect(f.ux).toBe(1);
    ahead.player.x = f.x + 4;
    ahead.update(1 / 60, emptyInput());
    expect(ahead.phase).toBe('play');

    const jumped = setup(20);
    jumped.time = 30;
    jumped.player.x = f.x - 20;
    jumped.player.y = (G - 5) * TILE - jumped.player.h; // ジャンプの頂上より高い
    jumped.update(1 / 60, emptyInput());
    expect(jumped.phase).toBe('overdue');
  });

  it('登るところでは横向きのラインが下からせり上がる。上の机にいれば平気、塔の下に残るとアウト', () => {
    const t = 42; // ラインは塔の途中
    const up = setup(33, G - 15);
    up.time = t;
    const f = up.deadlineFront()!;
    expect(f.uy).toBe(-1);
    up.update(1 / 60, emptyInput());
    expect(up.phase).toBe('play');

    for (const x of [33, 39, 44]) {
      const low = setup(x);
      low.time = t;
      low.update(1 / 60, emptyInput());
      expect(low.phase, `x=${x}`).toBe('overdue');
    }
  });

  it('3 分の直前には、ゴールのまわり以外に隠れられる場所はない', () => {
    const g = new Game(buildYear4());
    const lv = g.level;
    const at = (x: number, y: number) => (y < 0 || y >= lv.height ? Tile.Empty : lv.tiles[y * lv.width + x]!);
    const solid = (t: Tile) => isSolidTile(t) || t === Tile.OneWay;
    g.time = 179;
    const missed: string[] = [];
    for (let y = 0; y < lv.height - 1; y++) {
      for (let x = 0; x < 165; x++) {
        if (solid(at(x, y)) || !solid(at(x, y + 1))) continue; // 立てる場所だけ
        if (!g.inDeadlineZone(x * TILE + TILE / 2, y * TILE + TILE / 2)) missed.push(`${x},${y}`);
      }
    }
    expect(missed).toEqual([]);
  });

  it('チェックポイントは、ボットが普通に進めば締め切りより十分前に通れる', () => {
    // 各チェックポイントがラインに飲みこまれる時刻
    const g = new Game(buildYear4());
    const caughtAt = (x: number, y: number) => {
      for (let t = 0; t < 180; t += 0.5) {
        g.time = t;
        if (g.inDeadlineZone(x * TILE + TILE / 2, y * TILE + TILE / 2)) return t;
      }
      return 180;
    };
    const cps = g.level.entities.filter((e) => e.kind === 'checkpoint').map((e) => caughtAt(e.x, e.y));
    // 前のチェックポイントほど早く飲みこまれる（道筋どおりに進んでいる）
    for (let i = 1; i < cps.length; i++) expect(cps[i]!).toBeGreaterThan(cps[i - 1]!);
    // 最初のチェックポイントでも 20 秒近くある（ボットは A を数秒で抜ける）
    expect(cps[0]!).toBeGreaterThan(18);
    expect(sectionTimes.A1!).toBeLessThan(cps[0]! / 2);
  });

  it('締め切りに追いつかれずに進める：区間ごとにかかった時間の合計が 3 分より十分短い', () => {
    const names = ['A1', 'A2', 'B', 'C', 'CD', 'E', 'F', 'last'];
    for (const n of names) expect(sectionTimes[n], n).toBeGreaterThan(0);
    const total = names.reduce((a, n) => a + sectionTimes[n]!, 0);
    expect(total).toBeLessThan(150);
  });
});
