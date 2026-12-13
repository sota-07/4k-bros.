// ゲームの中身（物理・当たり判定・状態）。描画や DOM には触らない。
import { type CareerNote, type Penalty, type Report, makeReport } from './grading';
import { type ItemKind, type Level, TILE, Tile, isSolidTile, tileAt } from './level';

export interface InputState {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  dash: boolean;
  grab: boolean;
}

export const emptyInput = (): InputState => ({
  left: false, right: false, up: false, down: false, jump: false, dash: false, grab: false,
});

// ── 手ざわりの数値（px / 秒） ──
export const P = {
  w: 10,
  h: 22,
  run: 140,
  groundAccel: 1300,
  airAccel: 900,
  overspeedDecel: 260,
  gravity: 950,
  apexGravityMul: 0.5,
  maxFall: 320,
  fastFall: 400,
  jump: 330,
  jumpCut: 120,
  wallSlideMax: 70,
  wallJumpX: 170,
  wallJumpY: 310,
  wallJumpLock: 0.15,
  wallJumpReach: 3,
  coyote: 0.09,
  jumpBuffer: 0.12,
  dashSpeed: 300,
  dashTime: 0.15,
  dashEndSpeed: 170,
  climbUp: 55,
  climbDown: 90,
  stamina: 110,
  staminaHang: 10,
  staminaClimb: 45,
  staminaClimbJump: 27,
  grabCooldown: 0.18,
  carryJumpMul: 0.92,
  /** 被弾したときの吹っ飛び */
  hurtKnockX: 170,
  hurtKnockY: 230,
  /** 被弾後、操作がきかない時間 */
  hurtTime: 0.35,
  /** 被弾後の無敵時間 */
  invulnTime: 1.5,
  /** スマホ頭の引き寄せ */
  pullRange: 110,
  /** 引き寄せの強さ（何もしないとこの速さでスマホ頭へ流される） */
  pullSpeed: 55,
  /** 寝坊の足場：鳴ってから消えるまで / 消えてから戻るまで */
  alarmRing: 0.7,
  alarmGone: 2.5,
  /** ゼミ発表（3年）：反応範囲・質問弾の速さ・発射間隔・予備動作 */
  zemiRangeX: 160,
  zemiRangeY: 72,
  zemiShotSpeed: 120,
  zemiCooldown: 2.0,
  zemiCharge: 0.45,
  /** 卒論モンスター（4年）：反応範囲・赤ペン弾の軌道・発射間隔・予備動作 */
  sotsuronRangeX: 200,
  sotsuronRangeY: 96,
  sotsuronShotMinVx: 75,
  sotsuronShotMaxVx: 155,
  sotsuronShotVy: -220,
  sotsuronShotGravity: 420,
  sotsuronCooldown: 2.3,
  sotsuronCharge: 0.55,
};

/**
 * 締め切り：道筋に直角な「ライン」が迫ってくる。ラインが通り過ぎた後ろ側はぜんぶアウト。
 * reach はラインの片側の長さ（px）。overdueTime は「締め切りオーバー」を見せてからやり直すまでの時間
 */
export const DEADLINE = { reach: 7 * TILE, overdueTime: 2.4 };

/** 締め切りのラインの先頭：位置 (x, y)、進む向き (ux, uy)、いまいる区間の番号（pts の終点側） */
export interface DeadlineFront {
  x: number;
  y: number;
  ux: number;
  uy: number;
  seg: number;
}

/** 締め切りが通る道（px の折れ線）と、各点までの道のり */
export interface DeadlineTrack {
  pts: { x: number; y: number }[];
  cum: number[];
  total: number;
  /** この秒数でゴールに着く */
  time: number;
}

/** 酒：取ると虹色に光って運動神経がよくなり、そのあと酔って、最後に吐くかの抽選 */
export const SAKE = {
  /** 光っている（運動神経がいい）時間 */
  buzzTime: 4,
  /** そのあと酔っている時間 */
  drunkTime: 2,
  /** 光っているあいだの足の速さ・ジャンプ初速の倍率（ジャンプの高さはおよそ 2 乗で効く） */
  speedMul: 1.3,
  jumpMul: 1.13,
  /** 酔っているあいだの足の速さの倍率 */
  drunkSpeedMul: 0.5,
  /** 酔っているあいだ、勝手に左右へふらつく強さ（px / 秒） */
  sway: 70,
  /** 酔いがさめたときに吐く確率。光っている・酔っているあいだに次の酒を取ると 2 倍になる */
  vomitChance: 2 / 3,
  /** 吐いているあいだ動けない時間 */
  vomitTime: 1.2,
  /** 取れる範囲（中心からの半径） */
  radius: 8,
};

/** 投げたときの飛び方（アイテムごと） */
const THROW: Record<ItemKind, { vx: number; vy: number; vyUp: number; gravity: number; w: number; h: number; name: string }> = {
  kakomon: { vx: 240, vy: -110, vyUp: -330, gravity: 1, w: 22, h: 14, name: 'つかんだ！' },
  energy: { vx: 290, vy: -60, vyUp: -300, gravity: 0.3, w: 8, h: 13, name: 'エナジー！' },
  megavita: { vx: 170, vy: -280, vyUp: -360, gravity: 1, w: 9, h: 15, name: 'メガビタ！' },
};

export interface Body {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  remX: number;
  remY: number;
}

export interface Player extends Body {
  facing: 1 | -1;
  onGround: boolean;
  coyote: number;
  jumpBuffer: number;
  /** ジャンプボタンを離したら上昇を弱める（ジャンプ由来の上昇中だけ） */
  varJump: boolean;
  canDash: boolean;
  dashTimer: number;
  dashDirX: number;
  dashDirY: number;
  wallLock: number;
  climbing: boolean;
  grabCooldown: number;
  stamina: number;
  wallSliding: boolean;
  carrying: Item | null;
  /** 被弾して操作がきかない残り時間 */
  hurt: number;
  /** 無敵の残り時間（点滅） */
  invuln: number;
  /** 引き寄せているスマホ頭（演出用） */
  pulledBy: Enemy | null;
  /** アニメーション用 */
  runTime: number;
  /** 酒：光っている残り時間 / 酔っている残り時間 / 酔いがさめたときに吐く確率 / 吐いている残り時間 */
  buzz: number;
  drunk: number;
  vomitChance: number;
  vomiting: number;
}

export interface Item extends Body {
  kind: ItemKind;
  /** ドリンクは敵に当たるとなくなる */
  consumed: boolean;
  spawnX: number;
  spawnY: number;
  thrown: boolean;
  carried: boolean;
}

export type EnemyKind = 'suima' | 'smaho' | 'bed' | 'zemi' | 'sotsuron';

export interface Enemy {
  kind: EnemyKind;
  x: number;
  y: number;
  w: number;
  h: number;
  baseX: number;
  baseY: number;
  minX: number;
  maxX: number;
  dir: 1 | -1;
  alive: boolean;
  hp: number;
  maxHp: number;
  /** 次の弾を撃つまでの残り時間 */
  fireCooldown: number;
  /** 発射直前の予備動作（> 0 の間は溜めている） */
  charge: number;
  /** ダメージを受けた直後の点滅時間 */
  hitFlash: number;
  /** 発射した回数（弾の文字を切り替える用） */
  shotCount: number;
  /** 乗っている寝坊の足場（足場が消えると一緒に落ちる） */
  ride: AlarmPlatform | null;
  /** 足場ごと落ちているときの落下速度 */
  fallVy: number;
  t: number;
}

/** 酒（触れると自動で取る） */
export interface Sake {
  x: number;
  y: number;
  taken: boolean;
}

export type ProjectileKind = 'question' | 'redpen';

/** 敵が飛ばす弾（質問弾・赤ペン添削） */
export interface Projectile {
  kind: ProjectileKind;
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  gravity: number;
  life: number;
  maxLife: number;
  label: string;
}

const ZEMI_LABELS = ['？', '根拠は？', 'なぜ？', '先行研究は？'] as const;
const REDPEN_LABELS = ['要修正', 'やり直し', '×', '再提出'] as const;
export interface Coin {
  required: boolean;
  x: number;
  y: number;
  taken: boolean;
}

/** 寝坊の足場 */
export interface AlarmPlatform {
  x: number;
  y: number;
  w: number;
  h: number;
  state: 'idle' | 'ringing' | 'gone';
  t: number;
}

export interface Checkpoint {
  x: number;
  y: number;
  active: boolean;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
  gravity: number;
  text?: string;
}

export type Phase = 'intro' | 'play' | 'fall' | 'overdue' | 'clear';

const INTRO_TIME = 1.8;
const FALL_TIME = 0.8;

// リザルト演出の時間配分（秒）
export const RESULT = {
  /** ぶっとぶ前の成績を見せる時間 */
  intro: 1.6,
  /** 被弾 1 回ぶんの演出 */
  perHit: 0.7,
  /** 必修チェックの演出（そろっているとき） */
  checkOk: 0.9,
  /** 必修チェックの演出（足りなくて単位が全部ぶっとぶとき） */
  checkNg: 1.8,
};

export interface ResultView {
  report: Report;
  /** 反映済みの被弾回数 */
  applied: number;
  /** 最後に反映してからの時間 */
  sinceApplied: number;
  /** 必修チェックの演出に入っているか */
  checking: boolean;
  /** 必修チェックに入ってからの時間 */
  sinceCheck: number;
  /** 最終結果を出しているか */
  final: boolean;
  /** 最終結果を出してからの時間 */
  sinceFinal: number;
}

export class Game {
  phase: Phase = 'intro';
  /** 締め切り（ないステージは null） */
  readonly deadline: DeadlineTrack | null;
  phaseTime = 0;
  time = 0;
  /** 被弾と転落の記録（起きた順） */
  penalties: Penalty[] = [];
  player!: Player;
  platforms: AlarmPlatform[] = [];
  items: Item[] = [];
  enemies: Enemy[] = [];
  projectiles: Projectile[] = [];
  coins: Coin[] = [];
  sakes: Sake[] = [];
  checkpoints: Checkpoint[] = [];
  goal = { x: 0, y: 0, w: 28, h: 40 };
  /** ゴールに入ろうとして止められてからの残り表示時間（秒） */
  goalBlocked = 0;
  particles: Particle[] = [];
  respawn = { x: 0, y: 0 };
  result: Report | null = null;
  /** リザルトを見終わって、ボタンが押された（ステージ選択へ戻る合図） */
  exitRequested = false;
  /** 通算の成績と進級のお知らせ（ステージ選択から遊んだときだけ、main が入れる） */
  career: CareerNote | null = null;
  /** 画面を揺らす残り時間 */
  shake = 0;
  private prev: InputState = emptyInput();

  /** 抽選に使う乱数（テストでは固定の値を入れる） */
  constructor(readonly level: Level, private readonly rng: () => number = Math.random) {
    this.deadline = level.deadline ? makeDeadlineTrack(level.deadline.path, level.deadline.time) : null;
    this.reset();
  }

  /** ステージを最初からやり直す */
  reset(): void {
    const L = this.level;
    this.items = [];
    this.enemies = [];
    this.projectiles = [];
    this.coins = [];
    this.sakes = [];
    this.checkpoints = [];
    this.particles = [];
    this.time = 0;
    this.penalties = [];
    this.platforms = [];
    this.result = null;
    this.exitRequested = false;
    this.career = null;
    for (const e of L.entities) {
      const px = e.x * TILE;
      const py = e.y * TILE;
      switch (e.kind) {
        case 'start':
          this.respawn = { x: px + (TILE - P.w) / 2, y: py + TILE - P.h };
          break;
        case 'checkpoint':
          this.checkpoints.push({ x: px + TILE / 2, y: py + TILE, active: false });
          break;
        case 'required':
        case 'credit':
          this.coins.push({ required: e.kind === 'required', x: px + TILE / 2, y: py + TILE / 2, taken: false });
          break;
        case 'item': {
          const spec = THROW[e.item];
          const x = px + TILE / 2 - Math.floor(spec.w / 2);
          const y = py + TILE - spec.h;
          this.items.push({ kind: e.item, consumed: false, x, y, w: spec.w, h: spec.h, vx: 0, vy: 0, remX: 0, remY: 0, spawnX: x, spawnY: y, thrown: false, carried: false });
          break;
        }
        case 'smaho':
          this.enemies.push(makeEnemy('smaho', px + TILE / 2, py + TILE, e.minX * TILE, (e.maxX + 1) * TILE));
          break;
        case 'alarm':
          this.platforms.push({ x: px, y: py, w: e.w * TILE, h: 6, state: 'idle', t: 0 });
          break;
        case 'decor':
          break;
        case 'suima':
          this.enemies.push(makeEnemy('suima', px + TILE / 2, py + TILE, e.minX * TILE, (e.maxX + 1) * TILE));
          break;
        case 'bed':
          // x は左端のマス。2 マス幅の真ん中に置く
          this.enemies.push(makeEnemy('bed', px + TILE, py + TILE, px, px + TILE * 2));
          break;
        case 'sake':
          this.sakes.push({ x: px + TILE / 2, y: py + TILE / 2, taken: false });
          break;
        case 'zemi':
          this.enemies.push(makeEnemy('zemi', px + TILE / 2, py + TILE, e.minX * TILE, (e.maxX + 1) * TILE));
          break;
        case 'sotsuron':
          this.enemies.push(makeEnemy('sotsuron', px + TILE / 2, py + TILE, e.minX * TILE, (e.maxX + 1) * TILE));
          break;
        case 'goal':
          this.goal = { x: px + TILE / 2 - 14, y: py + TILE - 40, w: 28, h: 40 };
          break;
      }
    }
    // 寝坊の足場の上に置いた敵は、その足場に乗せる
    for (const e of this.enemies) {
      e.ride = this.platforms.find((pl) => pl.y === e.baseY && e.baseX >= pl.x && e.baseX <= pl.x + pl.w) ?? null;
    }
    this.spawnPlayer();
    this.phase = 'intro';
    this.phaseTime = 0;
  }

  private spawnPlayer(): void {
    this.player = {
      x: Math.round(this.respawn.x), y: Math.round(this.respawn.y), w: P.w, h: P.h,
      vx: 0, vy: 0, remX: 0, remY: 0,
      facing: 1, onGround: false, coyote: 0, jumpBuffer: 0, varJump: false,
      canDash: true, dashTimer: 0, dashDirX: 0, dashDirY: 0, wallLock: 0,
      climbing: false, grabCooldown: 0, stamina: P.stamina, wallSliding: false,
      carrying: null, hurt: 0, invuln: 0, pulledBy: null, runTime: 0,
      buzz: 0, drunk: 0, vomitChance: SAKE.vomitChance, vomiting: 0,
    };
  }

  get requiredTotal(): number {
    return this.coins.filter((c) => c.required).length;
  }
  get requiredTaken(): number {
    return this.coins.filter((c) => c.required && c.taken).length;
  }
  get hits(): number {
    return this.penalties.filter((x) => x === 'hit').length;
  }
  get falls(): number {
    return this.penalties.filter((x) => x === 'fall').length;
  }
  get vomits(): number {
    return this.penalties.filter((x) => x === 'vomit').length;
  }
  get creditsTaken(): number {
    return this.coins.filter((c) => !c.required && c.taken).length;
  }
  get creditsTotal(): number {
    return this.coins.filter((c) => !c.required).length;
  }

  /** リザルト演出のいまの状態 */
  resultView(): ResultView | null {
    const report = this.result;
    if (!report) return null;
    const t = this.phaseTime;
    const hits = report.steps.length;
    const applied = Math.max(0, Math.min(hits, Math.floor((t - RESULT.intro) / RESULT.perHit) + 1));
    const finalAt = this.resultFinalAt();
    const checkAt = this.resultCheckAt();
    const sinceApplied = applied === 0 ? t : t - (RESULT.intro + (applied - 1) * RESULT.perHit);
    return { report, applied, sinceApplied, checking: t >= checkAt, sinceCheck: t - checkAt, final: t >= finalAt, sinceFinal: t - finalAt };
  }

  private resultCheckAt(): number {
    return RESULT.intro + (this.result?.steps.length ?? 0) * RESULT.perHit;
  }

  private resultFinalAt(): number {
    return this.resultCheckAt() + (this.result?.requiredOk === false ? RESULT.checkNg : RESULT.checkOk);
  }

  update(dt: number, input: InputState): void {
    const pressed = (k: keyof InputState) => input[k] && !this.prev[k];
    const anyPressed = pressed('jump') || pressed('dash') || pressed('grab');
    this.phaseTime += dt;
    this.shake = Math.max(0, this.shake - dt);
    this.goalBlocked = Math.max(0, this.goalBlocked - dt);

    switch (this.phase) {
      case 'intro':
        if (this.phaseTime > INTRO_TIME || (anyPressed && this.phaseTime > 0.15)) this.setPhase('play');
        break;
      case 'play': {
        this.time += dt;
        const p = this.player;
        p.invuln = Math.max(0, p.invuln - dt);
        p.hurt = Math.max(0, p.hurt - dt);
        this.updateSake(p, dt);
        // 吹っ飛んでいる・吐いているあいだは操作できない
        if (p.hurt > 0 || p.vomiting > 0) this.updatePlayer(dt, emptyInput(), () => false);
        else this.updatePlayer(dt, input, pressed);
        if (this.phase === 'play' && this.caughtByDeadline()) this.overdue();
        break;
      }
      case 'overdue':
        if (this.phaseTime > DEADLINE.overdueTime) this.reset();
        break;
      case 'fall':
        if (this.phaseTime > FALL_TIME) this.respawnAfterFall();
        break;
      case 'clear': {
        const finalAt = this.resultFinalAt();
        if (anyPressed) {
          // 演出中に押したら最終結果まで飛ばす。最終結果のあとに押したら終わり
          if (this.phaseTime < finalAt) this.phaseTime = finalAt;
          else if (this.phaseTime > finalAt + 0.8) this.exitRequested = true;
        }
        break;
      }
    }

    this.updateItems(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updatePlatforms(dt);
    this.updateParticles(dt);
    this.prev = { ...input };
  }

  private setPhase(p: Phase): void {
    this.phase = p;
    this.phaseTime = 0;
  }

  // ───────────── プレイヤー ─────────────

  private updatePlayer(dt: number, input: InputState, pressed: (k: keyof InputState) => boolean): void {
    const p = this.player;
    const mx = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    const my = (input.down ? 1 : 0) - (input.up ? 1 : 0);

    p.onGround = this.isOnGround(p);
    if (p.onGround) {
      p.coyote = P.coyote;
      p.stamina = P.stamina;
      if (p.dashTimer <= 0) p.canDash = true;
    } else {
      p.coyote = Math.max(0, p.coyote - dt);
    }
    p.jumpBuffer = pressed('jump') ? P.jumpBuffer : Math.max(0, p.jumpBuffer - dt);
    p.wallLock = Math.max(0, p.wallLock - dt);
    p.grabCooldown = Math.max(0, p.grabCooldown - dt);

    const wallL = this.solidRect(p.x - 1, p.y + 2, 1, p.h - 4);
    const wallR = this.solidRect(p.x + p.w, p.y + 2, 1, p.h - 4);
    const touchDir: 0 | 1 | -1 = wallR && (p.facing === 1 || !wallL) ? 1 : wallL ? -1 : 0;

    // ── 過去問をつかむ / 投げる ──
    if (pressed('grab')) {
      if (p.carrying) {
        this.throwItem(p, mx, my);
      } else {
        const it = this.items.find((i) => !i.carried && !i.consumed && overlap(expand(p, 6), i));
        if (it) {
          it.carried = true;
          it.thrown = false;
          it.vx = it.vy = 0;
          p.carrying = it;
          this.popText(p.x + p.w / 2, p.y - 6, THROW[it.kind].name, '#fff6c8');
        }
      }
    }

    // ── 壁につかまる ──
    const wantClimb = input.grab && !p.carrying && touchDir !== 0 && p.stamina > 0 && p.dashTimer <= 0 && p.grabCooldown <= 0;
    if (wantClimb && !p.climbing && p.vy < -60 && !p.onGround) {
      // 上昇中は勢いを殺さず、少し遅れて張り付く
    } else if (wantClimb) {
      p.climbing = true;
      p.facing = touchDir as 1 | -1;
    } else {
      p.climbing = false;
    }

    // ── ダッシュ ──
    if (pressed('dash') && p.canDash && p.dashTimer <= 0) {
      let dx = mx;
      let dy = my;
      if (dx === 0 && dy === 0) dx = p.facing;
      const len = Math.hypot(dx, dy);
      p.dashDirX = dx / len;
      p.dashDirY = dy / len;
      p.dashTimer = P.dashTime;
      p.canDash = false;
      p.climbing = false;
      p.vx = p.dashDirX * P.dashSpeed;
      p.vy = p.dashDirY * P.dashSpeed;
      if (dx !== 0) p.facing = dx > 0 ? 1 : -1;
      this.shake = 0.08;
      this.burst(p.x + p.w / 2, p.y + p.h / 2, 8, '#bfe6ff');
    }

    if (p.dashTimer > 0) {
      p.dashTimer -= dt;
      p.vx = p.dashDirX * P.dashSpeed;
      p.vy = p.dashDirY * P.dashSpeed;
      if (Math.random() < 0.7) this.particles.push({ x: p.x + p.w / 2, y: p.y + p.h / 2, vx: 0, vy: 0, life: 0.25, maxLife: 0.25, color: '#9fd3ff', size: 3, gravity: 0 });
      if (p.dashTimer <= 0) {
        p.vx = p.dashDirX * P.dashEndSpeed;
        p.vy = p.dashDirY * P.dashEndSpeed * (p.dashDirY < 0 ? 0.75 : 1);
      }
      // ダッシュ中もジャンプは受け付ける（ジャンプで勢いを残す）
      if (p.jumpBuffer > 0 && (p.onGround || p.coyote > 0)) {
        p.dashTimer = 0;
        this.doJump(p);
      }
    } else if (p.climbing) {
      this.updateClimb(p, dt, my, mx, touchDir);
    } else {
      // ── 横移動 ──
      const run = P.run * this.sakeSpeedMul(p);
      const target = mx * run + this.pullDrift(p) + this.drunkSway(p);
      let accel = p.onGround ? P.groundAccel : P.airAccel;
      if (p.wallLock > 0) accel *= 0.25;
      if (!p.onGround && Math.abs(p.vx) > run && Math.sign(p.vx) === mx) {
        p.vx = approach(p.vx, target, P.overspeedDecel * dt);
      } else {
        p.vx = approach(p.vx, target, accel * dt);
      }
      if (mx !== 0) p.facing = mx > 0 ? 1 : -1;

      // ── 重力 ──
      let g = P.gravity;
      if (input.jump && Math.abs(p.vy) < 40) g *= P.apexGravityMul;
      let maxFall = input.down ? P.fastFall : P.maxFall;
      p.wallSliding = false;
      if (!p.onGround && p.vy > 0 && touchDir !== 0 && mx === touchDir) {
        maxFall = P.wallSlideMax;
        p.wallSliding = true;
      }
      p.vy = Math.min(maxFall, p.vy + g * dt);
      if (p.vy > maxFall) p.vy = approach(p.vy, maxFall, 900 * dt);

      // 小ジャンプ（ボタンを早く離すと低く）
      if (p.vy >= 0) p.varJump = false;
      if (p.varJump && !input.jump && p.vy < -P.jumpCut) {
        p.vy = -P.jumpCut;
        p.varJump = false;
      }

      // ── ジャンプ ──
      if (p.jumpBuffer > 0) {
        if (p.onGround || p.coyote > 0) {
          this.doJump(p);
        } else {
          const nearL = this.solidRect(p.x - P.wallJumpReach, p.y + 2, P.wallJumpReach, p.h - 4);
          const nearR = this.solidRect(p.x + p.w, p.y + 2, P.wallJumpReach, p.h - 4);
          if (nearL || nearR) {
            const away = nearR && (!nearL || mx !== 1) ? -1 : 1;
            this.wallJump(p, away);
          }
        }
      }
    }

    // ── 移動と衝突 ──
    this.moveX(p, p.vx * dt, () => {
      if (p.dashTimer <= 0) p.vx = 0;
    });
    this.moveY(p, p.vy * dt, input.down && !p.climbing, () => {
      if (p.vy < 0 && p.dashTimer <= 0) {
        // 天井の角に頭が当たったら少しずらして通す
        if (!this.nudgeCorner(p)) p.vy = 0;
      } else {
        p.vy = 0;
      }
    });

    if (Math.abs(p.vx) > 5 && p.onGround) p.runTime += dt;
    else p.runTime = 0;

    if (p.carrying) {
      p.carrying.x = Math.round(p.x + p.w / 2 - p.carrying.w / 2);
      p.carrying.y = p.y - p.carrying.h + 1;
    }

    this.checkContacts(p);
  }

  private updateClimb(p: Player, dt: number, my: number, mx: number, touchDir: number): void {
    p.vx = 0;
    p.wallSliding = false;
    // ジャンプ：壁と反対に倒していれば壁ジャンプ、そうでなければ真上に登りジャンプ
    if (p.jumpBuffer > 0) {
      if (mx === -touchDir) {
        this.wallJump(p, -touchDir as 1 | -1);
      } else {
        p.jumpBuffer = 0;
        p.vy = -P.jump;
        p.varJump = true;
        p.stamina -= P.staminaClimbJump;
        p.climbing = false;
        p.grabCooldown = P.grabCooldown;
        this.burst(p.x + p.w / 2 + touchDir * 5, p.y + p.h, 4, '#e8dcc0');
      }
      return;
    }
    if (my < 0) {
      // 壁の上端まで来たら、よじ登って乗り越える
      const topSolid = this.solidRect(touchDir > 0 ? p.x + p.w : p.x - 1, p.y, 1, 6);
      if (!topSolid) {
        p.vy = -240;
        p.vx = touchDir * 60;
        p.climbing = false;
        p.grabCooldown = 0.25;
        return;
      }
      p.vy = -P.climbUp;
      p.stamina -= P.staminaClimb * dt;
    } else if (my > 0) {
      p.vy = P.climbDown;
      p.stamina -= P.staminaHang * dt;
    } else {
      p.vy = 0;
      p.stamina -= P.staminaHang * dt;
    }
    if (p.stamina <= 0) {
      p.stamina = 0;
      p.climbing = false;
    }
  }

  private doJump(p: Player): void {
    p.jumpBuffer = 0;
    p.coyote = 0;
    p.vy = -P.jump * (p.carrying ? P.carryJumpMul : 1) * (p.buzz > 0 ? SAKE.jumpMul : 1);
    p.varJump = true;
    p.onGround = false;
    p.grabCooldown = P.grabCooldown;
    this.burst(p.x + p.w / 2, p.y + p.h, 5, '#e8dcc0');
  }

  private wallJump(p: Player, away: 1 | -1): void {
    p.jumpBuffer = 0;
    p.vx = away * P.wallJumpX;
    p.vy = -P.wallJumpY;
    p.varJump = true;
    p.facing = away;
    p.wallLock = P.wallJumpLock;
    p.climbing = false;
    p.grabCooldown = P.grabCooldown;
    this.burst(away > 0 ? p.x : p.x + p.w, p.y + p.h / 2, 5, '#e8dcc0');
  }

  private throwItem(p: Player, mx: number, my: number): void {
    const it = p.carrying!;
    p.carrying = null;
    it.carried = false;
    if (my > 0 && p.onGround) {
      // 下を押しながら：足元にそっと置く
      it.x = Math.round(p.x + p.w / 2 - it.w / 2 + p.facing * 10);
      it.y = p.y + p.h - it.h;
      if (this.solidRect(it.x, it.y, it.w, it.h)) it.x = Math.round(p.x + p.w / 2 - it.w / 2);
      it.vx = 0;
      it.vy = 0;
      it.thrown = false;
      return;
    }
    const dir = mx !== 0 ? mx : p.facing;
    const spec = THROW[it.kind];
    it.vx = dir * spec.vx + p.vx * 0.3;
    it.vy = my < 0 ? spec.vyUp : spec.vy;
    it.thrown = true;
    it.remX = it.remY = 0;
  }

  private checkContacts(p: Player): void {
    // 赤点トゲ
    const tx0 = Math.floor(p.x / TILE);
    const tx1 = Math.floor((p.x + p.w - 1) / TILE);
    const ty0 = Math.floor(p.y / TILE);
    const ty1 = Math.floor((p.y + p.h - 1) / TILE);
    for (let ty = ty0; ty <= ty1; ty++)
      for (let tx = tx0; tx <= tx1; tx++)
        if (tileAt(this.level, tx, ty) === Tile.Spike && overlap(p, { x: tx * TILE + 2, y: ty * TILE + 8, w: TILE - 4, h: TILE - 8 })) {
          this.fall();
          return;
        }
    // 穴に落ちた
    if (p.y > this.level.height * TILE + 16) {
      this.fall();
      return;
    }
    // 敵
    if (p.invuln <= 0) {
      const box = shrink(p, 2);
      for (const e of this.enemies) {
        if (e.alive && overlap(box, enemyBox(e))) {
          this.takeHit(e);
          break;
        }
      }
    }
    // 単位
    for (const c of this.coins) {
      if (c.taken) continue;
      const r = c.required ? 9 : 6;
      if (overlap(p, { x: c.x - r, y: c.y - r, w: r * 2, h: r * 2 })) {
        c.taken = true;
        if (c.required) {
          this.popText(c.x, c.y - 10, '必修単位ゲット！', '#ffe066');
          this.burst(c.x, c.y, 14, '#ffe066');
          this.shake = 0.1;
        } else {
          this.popText(c.x, c.y - 6, '+1単位', '#fff3b0');
          this.burst(c.x, c.y, 4, '#fff3b0');
        }
      }
    }
    // 酒
    for (const sk of this.sakes) {
      if (sk.taken) continue;
      const r = SAKE.radius;
      if (overlap(p, { x: sk.x - r, y: sk.y - r, w: r * 2, h: r * 2 })) {
        sk.taken = true;
        this.drinkSake(p, sk);
      }
    }
    // チェックポイント
    for (const cp of this.checkpoints) {
      if (!cp.active && overlap(p, { x: cp.x - 8, y: cp.y - 32, w: 16, h: 32 })) {
        for (const other of this.checkpoints) other.active = false;
        cp.active = true;
        this.respawn = { x: cp.x - P.w / 2, y: cp.y - P.h };
        this.popText(cp.x, cp.y - 40, 'セーブ！', '#b8f5c8');
      }
    }
    // ゴール（倒さないといけない敵が残っていたら入れない）
    if (overlap(p, this.goal)) {
      if (this.goalLockLeft() > 0) this.goalBlocked = 2.5;
      else this.finish();
    }
  }

  /** 敵や弾に当たった：吹っ飛んで被弾回数 +1（死なない） */
  private takeHit(e: Enemy | null, fromX?: number): void {
    const p = this.player;
    this.penalties.push('hit');
    const srcX = fromX ?? (e ? e.x : null);
    const dir = srcX !== null ? (p.x + p.w / 2 < srcX ? -1 : 1) : -p.facing;
    p.vx = dir * P.hurtKnockX;
    p.vy = -P.hurtKnockY;
    p.remX = p.remY = 0;
    p.hurt = P.hurtTime;
    p.invuln = P.invulnTime;
    p.dashTimer = 0;
    p.climbing = false;
    p.facing = dir === 1 ? -1 : 1;
    this.dropCarried();
    this.shake = 0.25;
    this.scatterCredits(p.x + p.w / 2, p.y + p.h / 2, 5);
    if (e?.kind === 'bed') {
      // 二度寝ベッド：触ったら爆発して消える
      this.explodeBed(e);
      this.popText(e.x, e.y - e.h - 8, '二度寝！', '#ff8a8a');
    } else {
      this.popText(p.x + p.w / 2, p.y - 10, `被弾！ ×${this.hits}`, '#ff8a8a');
    }
  }

  /** 二度寝ベッドが爆発する（演出だけ。消えるのは e.alive） */
  private explodeBed(e: Enemy): void {
    e.alive = false;
    this.shake = Math.max(this.shake, 0.35);
    const cx = e.x;
    const cy = e.y - e.h / 2;
    this.burst(cx, cy, 22, '#ffb347');
    this.burst(cx, cy, 14, '#ff5a3a');
    this.burst(cx, cy, 10, '#fff3c4');
    for (let i = 0; i < 8; i++) {
      const a = Math.random() * Math.PI * 2;
      this.particles.push({ x: cx, y: cy, vx: Math.cos(a) * 40, vy: Math.sin(a) * 40 - 30, life: 0.9, maxLife: 0.9, color: 'rgba(90,90,100,0.8)', size: 5, gravity: -20 });
    }
  }

  // ───────────── 酒 ─────────────

  private drinkSake(p: Player, sk: Sake): void {
    const again = p.buzz > 0 || p.drunk > 0;
    // 光っている・酔っているあいだに飲むと、光り直すが吐く確率は 2 倍
    p.vomitChance = again ? Math.min(1, p.vomitChance * 2) : SAKE.vomitChance;
    p.buzz = SAKE.buzzTime;
    p.drunk = 0;
    this.burst(sk.x, sk.y, 16, '#ffe066');
    this.burst(sk.x, sk.y, 10, '#8fd8ff');
    this.popText(sk.x, sk.y - 12, again ? 'おかわり！' : '酒！ 体が軽い！', '#fff6c8');
  }

  /** 光る → 酔う → 吐くかの抽選、の時間を進める */
  private updateSake(p: Player, dt: number): void {
    if (p.vomiting > 0) p.vomiting = Math.max(0, p.vomiting - dt);
    if (p.buzz > 0) {
      p.buzz -= dt;
      if (p.buzz <= 0) {
        p.buzz = 0;
        p.drunk = SAKE.drunkTime;
        this.popText(p.x + p.w / 2, p.y - 14, 'ヒック…', '#ffd0e0');
      }
    } else if (p.drunk > 0) {
      p.drunk -= dt;
      if (p.drunk <= 0) {
        p.drunk = 0;
        if (this.rng() < p.vomitChance) this.vomit(p);
        else this.popText(p.x + p.w / 2, p.y - 14, 'セーフ…', '#b8f5c8');
        p.vomitChance = SAKE.vomitChance;
      }
    }
  }

  /** 酔いがさめたときの抽選に外れた：その場で吐く。転落と同じ重さでぶっとぶ */
  private vomit(p: Player): void {
    this.penalties.push('vomit');
    p.vomiting = SAKE.vomitTime;
    p.vx = 0;
    p.dashTimer = 0;
    p.climbing = false;
    p.invuln = Math.max(p.invuln, SAKE.vomitTime + 0.5);
    this.dropCarried();
    this.shake = 0.3;
    this.scatterCredits(p.x + p.w / 2, p.y, 8);
    this.popText(p.x + p.w / 2, p.y - 14, '吐いた…！', '#ff8a8a');
  }

  private sakeSpeedMul(p: Player): number {
    if (p.buzz > 0) return SAKE.speedMul;
    if (p.drunk > 0) return SAKE.drunkSpeedMul;
    return 1;
  }

  /** 酔っているあいだ、勝手に左右へふらつく（ゆっくりした波と速い波を重ねる） */
  private drunkSway(p: Player): number {
    if (p.drunk <= 0) return 0;
    const t = this.time;
    return SAKE.sway * (Math.sin(t * 1.9) + 0.7 * Math.sin(t * 4.7 + 1)) / 1.7;
  }

  // ───────────── 締め切り ─────────────

  /** 締め切りのラインの先頭（ラインの真ん中の点と、進む向き） */
  deadlineFront(): DeadlineFront | null {
    const d = this.deadline;
    if (!d) return null;
    return frontAt(d, d.total * Math.min(1, this.time / d.time));
  }

  /** 締め切りのラインの真ん中がいまいる場所（px） */
  deadlinePos(): { x: number; y: number } | null {
    const f = this.deadlineFront();
    return f ? { x: f.x, y: f.y } : null;
  }

  /** 締め切りがゴールに着くまでの残り秒数 */
  deadlineLeft(): number {
    return this.deadline ? Math.max(0, this.deadline.time - this.time) : Infinity;
  }

  /** 主人公（の中心）と締め切りのラインの距離（px）。後ろ側に入っていれば 0。締め切りがないステージは Infinity */
  deadlineDistance(): number {
    const f = this.deadlineFront();
    if (!f) return Infinity;
    const p = this.player;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    if (this.inDeadlineZone(cx, cy)) return 0;
    // ラインは向き (ux, uy) に直角で、長さ 2 * reach
    const along = (cx - f.x) * f.ux + (cy - f.y) * f.uy;
    const side = Math.abs(-(cx - f.x) * f.uy + (cy - f.y) * f.ux);
    return Math.hypot(along, Math.max(0, side - DEADLINE.reach));
  }

  /**
   * 点 (x, y) が締め切りの後ろ側（もう通り過ぎたところ）か。
   * 通り過ぎた道筋から reach 以内で、かつラインより後ろ。
   */
  inDeadlineZone(x: number, y: number): boolean {
    const d = this.deadline;
    const f = this.deadlineFront();
    if (!d || !f) return false;
    if ((x - f.x) * f.ux + (y - f.y) * f.uy > 0) return false; // ラインより前
    const R = DEADLINE.reach;
    for (let i = 1; i <= f.seg; i++) {
      const a = d.pts[i - 1]!;
      const b = i === f.seg ? f : d.pts[i]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len > 0) {
        const ux = (b.x - a.x) / len;
        const uy = (b.y - a.y) / len;
        const t = (x - a.x) * ux + (y - a.y) * uy;
        const q = -(x - a.x) * uy + (y - a.y) * ux;
        // 最初の区間は、スタートより手前もぜんぶ後ろ側
        if ((t >= 0 || i === 1) && t <= len && Math.abs(q) <= R) return true;
      }
      // 曲がり角
      if (i < f.seg && Math.hypot(x - d.pts[i]!.x, y - d.pts[i]!.y) <= R) return true;
    }
    return false;
  }

  /** 締め切りのラインに触れた（体のどこかが後ろ側に入った）、または時間切れ（締め切りがゴールに着いた） */
  private caughtByDeadline(): boolean {
    const d = this.deadline;
    if (!d) return false;
    if (this.time >= d.time) return true;
    const p = this.player;
    const pts: [number, number][] = [
      [p.x + p.w / 2, p.y + p.h / 2],
      [p.x, p.y],
      [p.x + p.w, p.y],
      [p.x, p.y + p.h],
      [p.x + p.w, p.y + p.h],
    ];
    return pts.some(([x, y]) => this.inDeadlineZone(x, y));
  }

  /** 締め切りに捕まった：少し見せてから、ステージを最初からやり直す */
  private overdue(): void {
    const p = this.player;
    this.dropCarried();
    this.shake = 0.4;
    this.burst(p.x + p.w / 2, p.y + p.h / 2, 26, '#ff5a6a');
    this.setPhase('overdue');
  }

  /** 穴・トゲ：チェックポイントに戻されて、被弾 2 回分 */
  private fall(): void {
    const p = this.player;
    this.penalties.push('fall');
    this.shake = 0.3;
    this.burst(p.x + p.w / 2, Math.min(p.y + p.h / 2, this.level.height * TILE), 20, '#ffffff');
    this.scatterCredits(p.x + p.w / 2, Math.min(p.y, this.level.height * TILE - 20), 8);
    this.dropCarried();
    this.setPhase('fall');
  }

  /** 単位コインが飛び散る演出（実際に減るのはリザルト） */
  private scatterCredits(x: number, y: number, n: number): void {
    for (let i = 0; i < n; i++) {
      this.particles.push({
        x, y,
        vx: (Math.random() - 0.5) * 280, vy: -160 - Math.random() * 170,
        life: 0.9, maxLife: 0.9, color: '#ffe680', size: 5, gravity: 600,
      });
    }
  }

  private dropCarried(): void {
    const p = this.player;
    if (!p.carrying) return;
    const it = p.carrying;
    p.carrying = null;
    it.carried = false;
    it.thrown = false;
    it.vx = -p.facing * 60;
    it.vy = -120;
  }

  private respawnAfterFall(): void {
    // 過去問と敵はステージ開始時の状態に戻す
    for (const it of this.items) {
      it.x = it.spawnX;
      it.y = it.spawnY;
      it.vx = it.vy = 0;
      it.carried = it.thrown = it.consumed = false;
    }
    for (const pl of this.platforms) {
      pl.state = 'idle';
      pl.t = 0;
    }
    this.projectiles = [];
    for (const e of this.enemies) {
      // ゴールのために倒した敵は、落ちても生き返らない（やり直しのときだけ戻る）
      if (!e.alive && e.kind === this.level.goalLock?.kind) continue;
      e.alive = true;
      e.hp = e.maxHp;
      e.x = e.baseX;
      e.y = e.baseY;
      e.dir = -1;
      e.fireCooldown = initialFireCooldown(e.kind);
      e.charge = 0;
      e.hitFlash = 0;
      e.shotCount = 0;
      e.fallVy = 0;
      e.t = 0;
    }
    this.spawnPlayer();
    this.player.invuln = 1.0;
    this.setPhase('play');
  }

  /** ゴールの前に倒さないといけない敵の残り数（なければ 0） */
  goalLockLeft(): number {
    const lock = this.level.goalLock;
    if (!lock) return 0;
    return this.enemies.filter((e) => e.kind === lock.kind && e.alive).length;
  }

  /** ゴールの前に倒さないといけない敵の数 */
  goalLockTotal(): number {
    const lock = this.level.goalLock;
    return lock ? this.enemies.filter((e) => e.kind === lock.kind).length : 0;
  }

  private finish(): void {
    const p = this.player;
    p.vx = 0;
    this.result = makeReport({
      credits: this.creditsTaken,
      creditsTotal: this.creditsTotal,
      required: this.requiredTaken,
      requiredTotal: this.requiredTotal,
      time: this.time,
      targetTime: this.level.targetTime,
      penalties: [...this.penalties],
    });
    this.burst(this.goal.x + 14, this.goal.y + 10, 30, '#ffe066');
    this.setPhase('clear');
  }

  // ───────────── 過去問・敵 ─────────────

  private updateItems(dt: number): void {
    for (const it of this.items) {
      if (it.carried || it.consumed) continue;
      it.vy = Math.min(P.maxFall, it.vy + P.gravity * (it.thrown ? THROW[it.kind].gravity : 1) * dt);
      const grounded = this.solidRect(it.x, it.y + it.h, it.w, 1) || this.oneWayBelow(it);
      if (grounded && it.vy >= 0) it.vx = approach(it.vx, 0, (it.thrown ? 500 : 900) * dt);
      this.moveX(it, it.vx * dt, () => {
        it.vx = -it.vx * 0.3;
      });
      this.moveY(it, it.vy * dt, false, () => {
        if (it.vy > 0 && Math.abs(it.vy) > 120) it.vy = -it.vy * 0.25;
        else it.vy = 0;
      });
      if (it.thrown && Math.abs(it.vx) < 20 && grounded) it.thrown = false;
      if (it.thrown) {
        for (const e of this.enemies) {
          if (e.alive && e.hitFlash <= 0 && overlap(it, enemyBox(e))) {
            if (e.kind === 'bed') {
              // ベッドは投げた物でも爆発する（被弾しない）
              this.explodeBed(e);
              it.vx = -it.vx * 0.4;
              it.vy = -140;
              it.thrown = false;
              this.popText(e.x, e.y - e.h - 8, 'ドカン！', '#ffffff');
              break;
            }
            e.hp -= 1;
            it.vx = -it.vx * 0.4;
            it.vy = -140;
            it.thrown = false;
            // ドリンクは当たったらなくなる（飲ませた）
            if (it.kind !== 'kakomon') {
              it.consumed = true;
              this.burst(it.x + it.w / 2, it.y + it.h / 2, 10, it.kind === 'energy' ? '#7dff9a' : '#ffb347');
            }
            if (e.hp > 0) {
              e.hitFlash = 0.28;
              this.shake = 0.12;
              this.burst(e.x, e.y - e.h / 2, 10, '#fff7e6');
              this.popText(e.x, e.y - e.h - 6, `修正中…！（あと${e.hp}）`, '#ffe6a3');
            } else {
              e.alive = false;
              this.shake = e.kind === 'sotsuron' ? 0.22 : 0.15;
              const defeat = DEFEAT_FX[e.kind];
              this.burst(e.x, e.y - e.h / 2, e.kind === 'sotsuron' ? 28 : 18, defeat.color);
              if (e.kind === 'sotsuron') this.burst(e.x, e.y - e.h / 2, 14, '#fff9eb');
              this.popText(e.x, e.y - e.h - 6, defeat.text, '#ffffff');
            }
            break;
          }
        }
      }
      if (it.y > this.level.height * TILE + 64) {
        it.x = it.spawnX;
        it.y = it.spawnY;
        it.vx = it.vy = 0;
        it.thrown = false;
      }
    }
  }

  private updateEnemies(dt: number): void {
    const p = this.player;
    for (const e of this.enemies) {
      e.t += dt;
      if (e.alive && this.updateRider(e, dt)) continue;
      if (!e.alive || e.kind === 'bed') continue;
      e.hitFlash = Math.max(0, e.hitFlash - dt);
      if (e.kind === 'suima' || e.kind === 'smaho') {
        this.patrolEnemy(e, e.kind === 'smaho' ? 26 : 22, dt);
      } else {
        const isZemi = e.kind === 'zemi';
        const rangeX = isZemi ? P.zemiRangeX : P.sotsuronRangeX;
        const rangeY = isZemi ? P.zemiRangeY : P.sotsuronRangeY;
        const dx = p.x + p.w / 2 - e.x;
        const dy = p.y + p.h / 2 - (e.y - e.h / 2);
        const inRange = this.phase === 'play' && Math.abs(dx) <= rangeX && Math.abs(dy) <= rangeY;
        if (e.charge > 0) {
          if (dx !== 0) e.dir = dx > 0 ? 1 : -1;
          e.charge -= dt;
          if (e.charge <= 0) {
            e.charge = 0;
            this.fireEnemyProjectile(e, dx);
            e.fireCooldown = isZemi ? P.zemiCooldown : P.sotsuronCooldown;
          }
        } else {
          e.fireCooldown = Math.max(0, e.fireCooldown - dt);
          if (inRange && e.fireCooldown <= 0) {
            if (dx !== 0) e.dir = dx > 0 ? 1 : -1;
            e.charge = isZemi ? P.zemiCharge : P.sotsuronCharge;
          } else {
            this.patrolEnemy(e, isZemi ? 18 : 14, dt);
          }
        }
      }
    }
  }

  /**
   * 寝坊の足場に乗っている敵：足場が消えたら一緒に落ち、足場が戻ったら元の場所に戻る。
   * 落ちている（戻れない）あいだは true を返す
   */
  private updateRider(e: Enemy, dt: number): boolean {
    const pl = e.ride;
    if (!pl) return false;
    const away = e.fallVy > 0;
    if (pl.state === 'gone') {
      if (e.y < (this.level.height + 4) * TILE) {
        e.fallVy = Math.min(e.fallVy + P.gravity * dt, P.maxFall) || 1;
        e.y += e.fallVy * dt;
      }
      e.charge = 0;
      return true;
    }
    if (!away) return false;
    // 足場が戻った：元の場所に戻す（主人公と重なるときは、離れるまで待つ）
    if (overlap(this.player, { x: e.baseX - e.w / 2, y: e.baseY - e.h, w: e.w, h: e.h })) return true;
    e.x = e.baseX;
    e.y = e.baseY;
    e.fallVy = 0;
    e.dir = -1;
    e.charge = 0;
    e.fireCooldown = initialFireCooldown(e.kind);
    this.burst(e.x, e.y - e.h / 2, 8, '#ffffff');
    return false;
  }

  private patrolEnemy(e: Enemy, speed: number, dt: number): void {
    if (e.maxX - e.minX <= e.w) return;
    e.x += e.dir * speed * dt;
    if (e.x + e.w / 2 > e.maxX) {
      e.x = e.maxX - e.w / 2;
      e.dir = -1;
    } else if (e.x - e.w / 2 < e.minX) {
      e.x = e.minX + e.w / 2;
      e.dir = 1;
    }
  }

  private fireEnemyProjectile(e: Enemy, dx: number): void {
    const dir: 1 | -1 = dx === 0 ? e.dir : dx > 0 ? 1 : -1;
    if (e.kind === 'zemi') {
      const label = ZEMI_LABELS[e.shotCount % ZEMI_LABELS.length]!;
      e.shotCount += 1;
      const w = 10;
      const h = 10;
      this.projectiles.push({
        kind: 'question',
        x: e.x + dir * (e.w / 2 + 2) - w / 2,
        y: e.y - e.h + 10,
        w,
        h,
        vx: dir * P.zemiShotSpeed,
        vy: 0,
        gravity: 0,
        life: 2.2,
        maxLife: 2.2,
        label,
      });
      this.burst(e.x + dir * (e.w / 2), e.y - e.h + 12, 4, '#c7b8ff');
    } else if (e.kind === 'sotsuron') {
      const label = REDPEN_LABELS[e.shotCount % REDPEN_LABELS.length]!;
      e.shotCount += 1;
      const w = 12;
      const h = 10;
      const flightTime = (-2 * P.sotsuronShotVy) / P.sotsuronShotGravity;
      const speed = Math.max(P.sotsuronShotMinVx, Math.min(P.sotsuronShotMaxVx, Math.abs(dx) / flightTime));
      this.projectiles.push({
        kind: 'redpen',
        x: e.x + dir * (e.w / 2 + 2) - w / 2,
        y: e.y - e.h + 12,
        w,
        h,
        vx: dir * speed,
        vy: P.sotsuronShotVy,
        gravity: P.sotsuronShotGravity,
        life: 2.6,
        maxLife: 2.6,
        label,
      });
      this.burst(e.x + dir * (e.w / 2), e.y - e.h + 12, 6, '#ff6b6b');
    }
  }

  private updateProjectiles(dt: number): void {
    const p = this.player;
    const playerBox = shrink(p, 2);
    const keep: Projectile[] = [];
    for (const q of this.projectiles) {
      q.life -= dt;
      if (q.life <= 0) continue;
      q.vy += q.gravity * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      if (this.solidRect(q.x, q.y, q.w, q.h)) {
        this.burst(q.x + q.w / 2, q.y + q.h / 2, 5, q.kind === 'redpen' ? '#ff6b6b' : '#b7a6ff');
        continue;
      }
      if (this.phase === 'play' && p.invuln <= 0 && overlap(playerBox, q)) {
        this.takeHit(null, q.x + q.w / 2);
        this.burst(q.x + q.w / 2, q.y + q.h / 2, 6, q.kind === 'redpen' ? '#ff6b6b' : '#b7a6ff');
        continue;
      }
      keep.push(q);
    }
    this.projectiles = keep;
  }

  private updateParticles(dt: number): void {
    for (const q of this.particles) {
      q.life -= dt;
      q.vy += q.gravity * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
    }
    this.particles = this.particles.filter((q) => q.life > 0);
  }

  private burst(x: number, y: number, n: number, color: string): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = 40 + Math.random() * 110;
      this.particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 30, life: 0.45, maxLife: 0.45, color, size: 2 + Math.random() * 2, gravity: 200 });
    }
  }

  private popText(x: number, y: number, text: string, color: string): void {
    this.particles.push({ x, y, vx: 0, vy: -28, life: 1.0, maxLife: 1.0, color, size: 0, gravity: 0, text });
  }

  // ───────────── 当たり判定 ─────────────

  /** スマホ頭の近くにいると、そっちへ引き寄せられる */
  private pullDrift(p: Player): number {
    p.pulledBy = null;
    let drift = 0;
    const cx = p.x + p.w / 2;
    const cy = p.y + p.h / 2;
    for (const e of this.enemies) {
      if (!e.alive || e.kind !== 'smaho' || e.fallVy > 0) continue;
      const dx = e.x - cx;
      const dy = e.y - e.h / 2 - cy;
      if (Math.abs(dx) > P.pullRange || Math.abs(dy) > 56) continue;
      const strength = 1 - (Math.abs(dx) / P.pullRange) * 0.5;
      drift += Math.sign(dx) * P.pullSpeed * strength;
      p.pulledBy = e;
    }
    return drift;
  }

  private updatePlatforms(dt: number): void {
    const p = this.player;
    for (const pl of this.platforms) {
      pl.t += dt;
      if (pl.state === 'idle') {
        const standing = this.phase === 'play' && p.onGround && p.y + p.h === pl.y && p.x < pl.x + pl.w && p.x + p.w > pl.x;
        if (standing) {
          pl.state = 'ringing';
          pl.t = 0;
        }
      } else if (pl.state === 'ringing') {
        if (pl.t >= P.alarmRing) {
          pl.state = 'gone';
          pl.t = 0;
        }
      } else if (pl.t >= P.alarmGone && !overlap(p, { x: pl.x, y: pl.y - 2, w: pl.w, h: pl.h + 4 })) {
        pl.state = 'idle';
        pl.t = 0;
      }
    }
  }

  solidRect(x: number, y: number, w: number, h: number): boolean {
    const tx0 = Math.floor(x / TILE);
    const tx1 = Math.floor((x + w - 1) / TILE);
    const ty0 = Math.floor(y / TILE);
    const ty1 = Math.floor((y + h - 1) / TILE);
    for (let ty = ty0; ty <= ty1; ty++)
      for (let tx = tx0; tx <= tx1; tx++) if (isSolidTile(tileAt(this.level, tx, ty))) return true;
    return false;
  }

  /** 足元（体の下 1px）が、すり抜け足場や置いた過去問の上面か */
  private oneWayBelow(b: Body, dropThrough = false): boolean {
    const bottom = b.y + b.h;
    if (!dropThrough && bottom % TILE === 0) {
      const ty = bottom / TILE;
      const tx0 = Math.floor(b.x / TILE);
      const tx1 = Math.floor((b.x + b.w - 1) / TILE);
      for (let tx = tx0; tx <= tx1; tx++) if (tileAt(this.level, tx, ty) === Tile.OneWay) return true;
    }
    for (const pl of this.platforms) {
      if (pl.state !== 'gone' && bottom === pl.y && b.x < pl.x + pl.w && b.x + b.w > pl.x) return true;
    }
    if (b === this.player) {
      for (const it of this.items) {
        if (it.carried || it.thrown || it.consumed) continue;
        if (bottom === it.y && b.x < it.x + it.w && b.x + b.w > it.x) return true;
      }
    }
    return false;
  }

  isOnGround(b: Body): boolean {
    return this.solidRect(b.x, b.y + b.h, b.w, 1) || this.oneWayBelow(b);
  }

  private moveX(b: Body, amount: number, onHit: () => void): void {
    b.remX += amount;
    let move = Math.round(b.remX);
    if (move === 0) return;
    b.remX -= move;
    const sign = Math.sign(move);
    while (move !== 0) {
      if (this.solidRect(b.x + sign, b.y, b.w, b.h)) {
        b.remX = 0;
        onHit();
        return;
      }
      b.x += sign;
      move -= sign;
    }
  }

  private moveY(b: Body, amount: number, dropThrough: boolean, onHit: () => void): void {
    b.remY += amount;
    let move = Math.round(b.remY);
    if (move === 0) return;
    b.remY -= move;
    const sign = Math.sign(move);
    while (move !== 0) {
      const blocked = this.solidRect(b.x, b.y + sign, b.w, b.h) || (sign > 0 && this.oneWayBelow(b, dropThrough));
      if (blocked) {
        b.remY = 0;
        onHit();
        return;
      }
      b.y += sign;
      move -= sign;
    }
  }

  /** ジャンプで天井の角にかすったとき、左右に数 px ずらして抜けさせる */
  private nudgeCorner(p: Player): boolean {
    for (let d = 1; d <= 4; d++) {
      for (const s of [1, -1]) {
        if (!this.solidRect(p.x + s * d, p.y - 1, p.w, p.h)) {
          p.x += s * d;
          return true;
        }
      }
    }
    return false;
  }
}

const DEFEAT_FX: Record<EnemyKind, { color: string; text: string }> = {
  suima: { color: '#b9a6ff', text: '目が覚めた！' },
  smaho: { color: '#9fe0ff', text: '画面オフ！' },
  bed: { color: '#ffb347', text: 'ドカン！' },
  zemi: { color: '#8be8ff', text: '論破！' },
  sotsuron: { color: '#ff8a8a', text: '提出完了！' },
};

function initialFireCooldown(kind: EnemyKind): number {
  if (kind === 'zemi') return 0.5;
  if (kind === 'sotsuron') return 0.6;
  return 0;
}

function makeEnemy(kind: EnemyKind, cx: number, bottom: number, minX: number, maxX: number): Enemy {
  const size: Record<EnemyKind, { w: number; h: number; hp: number }> = {
    suima: { w: 24, h: 28, hp: 1 },
    smaho: { w: 14, h: 30, hp: 1 },
    bed: { w: 34, h: 15, hp: 1 },
    zemi: { w: 18, h: 30, hp: 1 },
    sotsuron: { w: 32, h: 40, hp: 2 },
  };
  const s = size[kind];
  return {
    kind,
    x: cx,
    y: bottom,
    w: s.w,
    h: s.h,
    baseX: cx,
    baseY: bottom,
    minX,
    maxX,
    dir: -1,
    alive: true,
    hp: s.hp,
    maxHp: s.hp,
    fireCooldown: initialFireCooldown(kind),
    charge: 0,
    hitFlash: 0,
    shotCount: 0,
    ride: null,
    fallVy: 0,
    t: 0,
  };
}

function makeDeadlineTrack(path: [number, number][], time: number): DeadlineTrack {
  const pts = path.map(([tx, ty]) => ({ x: tx * TILE + TILE / 2, y: ty * TILE + TILE / 2 }));
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y));
  return { pts, cum, total: cum[cum.length - 1]!, time };
}

/** 道のり s の地点と、そこでの進む向き */
function frontAt(d: DeadlineTrack, s: number): DeadlineFront {
  for (let i = 1; i < d.pts.length; i++) {
    if (s <= d.cum[i]! || i === d.pts.length - 1) {
      const a = d.pts[i - 1]!;
      const b = d.pts[i]!;
      const len = d.cum[i]! - d.cum[i - 1]!;
      const t = len > 0 ? clamp((s - d.cum[i - 1]!) / len, 0, 1) : 0;
      const ux = len > 0 ? (b.x - a.x) / len : 1;
      const uy = len > 0 ? (b.y - a.y) / len : 0;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, ux, uy, seg: i };
    }
  }
  return { ...d.pts[0]!, ux: 1, uy: 0, seg: 1 };
}

/** 敵の当たり判定（x は中心、y は足元） */
export function enemyBox(e: Enemy): Rect {
  return { x: e.x - e.w / 2, y: e.y - e.h, w: e.w, h: e.h };
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export function overlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function expand(r: Rect, n: number): Rect {
  return { x: r.x - n, y: r.y - n, w: r.w + n * 2, h: r.h + n * 2 };
}

function shrink(r: Rect, n: number): Rect {
  return expand(r, -n);
}

function approach(v: number, target: number, step: number): number {
  return v < target ? Math.min(v + step, target) : Math.max(v - step, target);
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}
