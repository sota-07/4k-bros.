import { describe, expect, it } from 'vitest';
import { Game, emptyInput } from '../src/game';
import { TILE } from '../src/level';
import { buildYear3 } from '../src/stages/year3';
import { hopper, run, setupAt, stepper, withDodge } from './bot';

const G = 52;
const setup = (tx: number, groundTy = G) => setupAt(buildYear3, tx, groundTy);
/** ゼミ発表が撃とうとしている／質問弾が飛んでいるあいだは待つ */
const zemiBusy = (g: Game) => g.projectiles.length > 0 || g.enemies.some((e) => e.kind === 'zemi' && e.alive && e.charge > 0);

describe('3年ステージ', () => {
  it('必修 3 枚、単位コイン 36 枚、酒 2 本。新しい敵はゼミ発表だけで、既存の敵と組み合わせる', () => {
    const g = new Game(buildYear3());
    expect(g.requiredTotal).toBe(3);
    expect(g.creditsTotal).toBe(36);
    expect(g.sakes).toHaveLength(2);
    const kinds = new Set(g.enemies.map((e) => e.kind));
    expect(kinds).toEqual(new Set(['zemi', 'suima', 'smaho', 'bed']));
    // 寝坊の足場の上にも敵がいる
    expect(g.enemies.filter((e) => e.ride).length).toBeGreaterThanOrEqual(3);
    expect(g.level.kakomonLabel).toBe('エビデンス');
  });

  it('A：谷の寝坊の足場にいる睡魔は、走って跳べば越えられる', () => {
    const g = setup(7);
    run(g, 60 * 4, hopper([19], 70), (g) => g.player.x > 19 * TILE && g.player.onGround);
    expect(g.falls).toBe(0);
    expect(g.hits).toBe(0);
  });

  it('寝坊の足場の上の敵は、足場が消えると一緒に落ち、足場が戻ると元の場所に戻る', () => {
    const g = setup(12);
    const suima = g.enemies.find((e) => e.ride)!;
    const pl = suima.ride!;
    pl.state = 'gone';
    pl.t = 0;
    for (let f = 0; f < 60; f++) g.update(1 / 60, emptyInput());
    expect(suima.y).toBeGreaterThan(suima.baseY + 3 * TILE);
    for (let f = 0; f < 60 * 3; f++) g.update(1 / 60, emptyInput());
    expect(pl.state).toBe('idle');
    expect(suima.y).toBe(suima.baseY);
    expect(suima.alive).toBe(true);
  });

  it('A：ゼミ発表 1 はエナジーを投げれば論破でき、谷を越えて中間地点へ行ける', () => {
    const g = setup(18);
    const zemi = g.enemies.find((e) => e.kind === 'zemi')!;
    let step = 0;
    const go = hopper([31, 35.5], 50);
    run(g, 60 * 10, (g) => {
      const p = g.player;
      if (step === 0) {
        // エナジーを拾う
        if (p.carrying) {
          step = 1;
          return {};
        }
        const dx = 19.5 * TILE - (p.x + p.w / 2);
        if (Math.abs(dx) > 3) return dx > 0 ? { right: true } : { left: true };
        return { grab: true };
      }
      if (step === 1) {
        // 右を向いて投げる
        if (p.facing < 0) return { right: true };
        step = 2;
        return { grab: true };
      }
      return zemi.alive ? {} : go(g);
    }, (g) => g.player.x > 35 * TILE && g.player.onGround);
    expect(zemi.alive).toBe(false);
    expect(g.falls).toBe(0);
    expect(g.hits).toBe(0);
    expect(g.player.x).toBeGreaterThan(35 * TILE);
  });

  it('B：睡魔を跳び越えて塔を登り、必修 1 枚目を取って、ゼミ発表をやり過ごしててっぺんに上がれる', () => {
    let ok = false;
    for (let runUp = 40; runUp <= 90 && !ok; runUp += 10) {
      const g = setup(35);
      const jumpOver = hopper([43.5], runUp);
      const climb = stepper([[45.5, 49], [51.5, 46], [46.5, 43], [52.5, 40], [46.5, 37]]);
      const top = stepper([[47, 37], [53, 34]], zemiBusy);
      let stage = 0;
      run(g, 60 * 25, (g) => {
        const p = g.player;
        if (stage === 0) {
          if (p.onGround && p.x > 43 * TILE) stage = 1;
          else return jumpOver(g);
        }
        if (stage === 1) {
          if (p.onGround && p.y + p.h === 37 * TILE && p.x < 49 * TILE) stage = 2;
          else return climb(g);
        }
        if (stage === 2) {
          // 必修：机の上から真上へ跳んで取る（質問弾が来ていないときに）
          if (g.requiredTaken > 0) stage = 3;
          else if (zemiBusy(g) && p.onGround) return {};
          else {
            const dx = 47.5 * TILE - (p.x + p.w / 2);
            return { right: dx > 3, left: dx < -3, jump: p.onGround ? Math.abs(dx) < 4 : p.vy < 0 };
          }
        }
        return top(g);
      }, (g) => g.player.onGround && g.player.y + g.player.h === 34 * TILE && g.player.x > 52 * TILE);
      ok = g.hits === 0 && g.falls === 0 && g.requiredTaken === 1 && g.player.y + g.player.h === 34 * TILE;
    }
    expect(ok).toBe(true);
  });

  it('C：てっぺんのゼミ発表はエビデンスを投げて論破でき、寝坊の足場の睡魔をかわして渡れる（必修 2 枚目も取れる）', () => {
    let ok = false;
    for (let w = 0; w <= 220 && !ok; w += 20) {
      const g = setup(51, 34);
      const zemi = g.enemies.find((e) => e.kind === 'zemi' && e.baseX > 60 * TILE && e.baseX < 66 * TILE)!;
      const toLedge1 = hopper([69.5], 60);
      const toAlarm = hopper([75.5, 79.5], 40);
      const toLedge2 = hopper([86.5], 200);
      let st = 0;
      let t0 = 0;
      run(g, 60 * 15, (g, f) => {
        const p = g.player;
        const feet = p.y + p.h;
        if (st === 0) {
          // エビデンスを拾う
          if (p.carrying) {
            st = 1;
            return {};
          }
          const dx = 53.5 * TILE - (p.x + p.w / 2);
          if (Math.abs(dx) > 3) return dx > 0 ? { right: true } : { left: true };
          return { grab: true };
        }
        if (st === 1) {
          // 近づいて投げる
          if (zemi.x - (p.x + p.w) < 120) {
            st = 2;
            return { grab: true };
          }
          return { right: true };
        }
        if (st === 2) {
          if (zemi.alive) return {};
          if (p.onGround && feet === 33 * TILE) {
            st = 3;
            t0 = f;
          } else return toLedge1(g);
        }
        if (st === 3) {
          // 睡魔の位置を見て、寝坊の足場へ跳ぶタイミングを待つ
          if (f - t0 < w) return {};
          if (p.onGround && feet === 31 * TILE) st = 4;
          else return toAlarm(g);
        }
        return toLedge2(g);
      }, (g) => g.player.onGround && g.player.x > 86 * TILE);
      ok = !zemi.alive && g.hits === 0 && g.falls === 0 && g.requiredTaken === 1 && g.player.x > 86 * TILE;
    }
    expect(ok).toBe(true);
  });

  it('C〜D：壁をよじ登り、睡魔を越えて、二度寝ベッドのあるたて穴を机づたいに登れる', () => {
    let ok = false;
    for (let w = 0; w <= 240 && !ok; w += 20) {
      for (let runUp = 40; runUp <= 80 && !ok; runUp += 20) {
        const g = setup(88, 31);
        const overSuima = hopper([104.5], runUp);
        const shaft = stepper([[107.5, 21], [109.5, 18], [107.5, 15], [112, 12], [114, 12]]);
        let st = 0;
        let t0 = 0;
        run(g, 60 * 20, (g, f) => {
          const p = g.player;
          const feet = p.y + p.h;
          if (st === 0) {
            // 壁へ歩いて、跳んでつかまり、よじ登る
            const onTop = p.onGround && feet === 24 * TILE;
            if (onTop) {
              st = 1;
              t0 = f;
              return {};
            }
            if (p.x + p.w < 93 * TILE - 1 && p.onGround) return { right: true };
            return { jump: p.onGround, grab: true, up: true, right: true };
          }
          if (st === 1) {
            if (f - t0 < w) return {};
            if (p.onGround && p.x > 104 * TILE) st = 2;
            else return overSuima(g);
          }
          return shaft(g);
        }, (g) => g.player.onGround && g.player.x > 113.5 * TILE && g.player.y + g.player.h === 12 * TILE);
        ok = g.hits === 0 && g.falls === 0 && g.player.x > 113.5 * TILE && g.player.y + g.player.h === 12 * TILE;
      }
    }
    expect(ok).toBe(true);
  });

  it('E：質問弾をよけながら近づき、メガビタでゼミ発表を論破できる', () => {
    let ok = false;
    for (let d = 100; d <= 160 && !ok; d += 20) {
      const g = setup(113, 12);
      const zemi = g.enemies.find((e) => e.kind === 'zemi' && e.baseX > 120 * TILE && e.baseX < 130 * TILE)!;
      let st = 0;
      run(g, 60 * 10, withDodge((g) => {
        const p = g.player;
        if (st === 0) {
          if (p.carrying) {
            st = 1;
            return {};
          }
          const dx = 115.5 * TILE - (p.x + p.w / 2);
          if (Math.abs(dx) > 3) return dx > 0 ? { right: true } : { left: true };
          return { grab: true };
        }
        if (st === 1) {
          if (zemi.x - (p.x + p.w) < d) {
            st = 2;
            return { grab: true };
          }
          return { right: true };
        }
        return { right: !zemi.alive };
      }), (g) => g.player.x > 129 * TILE);
      ok = !zemi.alive && g.hits === 0 && g.falls === 0 && g.player.x > 129 * TILE;
    }
    expect(ok).toBe(true);
  });

  it('E：寝坊の足場のゼミ発表を跳び越えながら必修 3 枚目を取り、睡魔もかわして渡れる', () => {
    let ok = false;
    for (let w = 0; w <= 240 && !ok; w += 10) {
      const g = setup(129, 12);
      for (const e of g.enemies) if (e.kind === 'zemi' && e.baseX < 130 * TILE) e.alive = false; // 手前のゼミ発表は論破ずみ
      const toZemiAlarm = hopper([133, 136.7], 40);
      const overZemi = hopper([142.7], 200);
      const toSuimaAlarm = hopper([146.7], 200);
      const toLedge = hopper([153.5], 200);
      let st = 0;
      run(g, 60 * 12, (g, f) => {
        const p = g.player;
        const feet = p.y + p.h;
        if (f < w) return {};
        if (st === 0) {
          if (p.onGround && feet === 10 * TILE && p.x > 135 * TILE) st = 1;
          else return toZemiAlarm(g);
        }
        if (st === 1) {
          if (p.onGround && feet === 10 * TILE && p.x > 141.5 * TILE) st = 2;
          else return overZemi(g);
        }
        if (st === 2) {
          if (p.onGround && feet === 9 * TILE) st = 3;
          else return toSuimaAlarm(g);
        }
        return toLedge(g);
      }, (g) => g.player.onGround && g.player.x > 152.5 * TILE);
      ok = g.hits === 0 && g.falls === 0 && g.requiredTaken === 1 && g.player.x > 152.5 * TILE;
    }
    expect(ok).toBe(true);
  });

  it('最後：スマホ頭と二度寝ベッドを跳び越えてゴールできる（中間地点ではスマホ頭に引き寄せられない）', () => {
    const still = setup(153, 8);
    run(still, 60 * 4, () => ({}));
    expect(still.hits).toBe(0);
    let ok = false;
    for (let w = 0; w <= 180 && !ok; w += 15) {
      for (let runUp = 80; runUp <= 120 && !ok; runUp += 20) {
        const g = setup(153, 8);
        const go = hopper([163.5, 170, 173], runUp);
        run(g, 60 * 10, (g, f) => (f < w ? {} : go(g)));
        ok = g.phase === 'clear' && g.hits === 0 && g.falls === 0;
      }
    }
    expect(ok).toBe(true);
  });

  it('二度寝ベッドは 2 つ（たて穴の底とゴール前）、スマホ頭はゴール前に 1 体', () => {
    const g = new Game(buildYear3());
    expect(g.enemies.filter((e) => e.kind === 'bed')).toHaveLength(2);
    expect(g.enemies.filter((e) => e.kind === 'smaho')).toHaveLength(1);
    expect(g.enemies.filter((e) => e.kind === 'zemi')).toHaveLength(4);
  });
});
