// 描画まわり。ゲームの状態（Game）を読むだけで、書き換えない。
import { type AlarmPlatform, DEADLINE, type Enemy, type Game, type Item, type Player, P, SAKE } from './game';
import { GRADING, PROMOTION, formatGpa, round2 } from './grading';
import { type ButtonId, BUTTON_LABEL, type Input } from './input';
import { type DecorKind, TILE, Tile, isSolidTile, tileAt } from './level';
import type { Interview } from './interview';
import { type ShareRect, drawInterviewScene, drawShareButton } from './renderInterview';
import { ACTIONS, getBinds, keyName, keysText } from './keybind';
import type { StageSelect } from './select';
import { PLAYER_ROWS, PLAYER_SPRITE_W, type PlayerPose, type PlayerSprites, VOMIT_MOUTH, bakePlayerSprites } from './sprites';
import { STAGES, cumulativeGpa, isUnlocked, totalCredits, unlockHint } from './stages';

/** 画面の縦に映る範囲（ワールド px） */
export const VIEW_H = 216;

/** 走りは 4 コマでループ */
const RUN_CYCLE: PlayerPose[] = ['run1', 'run2', 'run3', 'run4'];
/** 持ち上げた物を描くときに上へずらす量（主人公の絵の手の高さに合わせる） */
const CARRY_LIFT = 11;

const FONT = '"Hiragino Kaku Gothic ProN","Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif';

export class Renderer {
  private sprites: PlayerSprites;
  /** 虹色の縁取りを作るための作業用 canvas */
  private tintCanvas = document.createElement('canvas');
  private tileCache = new Map<string, HTMLCanvasElement>();
  private cam = { x: 0, y: 0, ready: false };
  /** 背景の縦位置のずらし量。高さ 24 マスより高いステージでも、いちばん下では同じ見え方にする */
  private bgOffsetY = 0;
  /** 過去問の紙に書く文字（ステージごとに変えられる） */
  private kakomonLabel = '過去問';
  private t = 0;
  /** CSS px あたりのデバイス px */
  dpr = 1;
  /** ワールド px あたりのデバイス px */
  scale = 1;
  viewW = 480;
  /** HUD のボタン（CSS px） */
  hudButtons: { id: HudButtonId; x: number; y: number; r: number }[] = [];
  /** 「結果をシェア」ボタンの場所（出ていないときは null） */
  shareButton: ShareRect | null = null;
  /** 体験モードではシェアボタンを出さない */
  hideShare = false;
  /** 体験モードの確認の「はい／いいえ」 */
  kioskButtons: { yes: ShareRect | null; no: ShareRect | null } = { yes: null, no: null };
  /** ステージ選択の「あそびかた」ボタンと、体験モードの「データリセット」ボタン */
  menuButtons: { howto: ShareRect | null; reset: ShareRect | null; keys: ShareRect | null } = { howto: null, reset: null, keys: null };
  /** キー設定の画面で押せる場所 */
  keybindHits: { slots: { row: number; col: number; r: ShareRect }[]; reset: ShareRect | null; close: ShareRect | null } = { slots: [], reset: null, close: null };
  /** ステージ選択のカード（CSS px） */
  selectCards: { index: number; x: number; y: number; w: number; h: number }[] = [];
  canFullscreen = false;
  /** ノッチなどのセーフエリア（CSS px） */
  safe = { left: 0, right: 0, bottom: 0 };

  constructor(private ctx: CanvasRenderingContext2D) {
    this.sprites = bakePlayerSprites();
  }

  resize(cssW: number, cssH: number, dpr: number): void {
    this.dpr = dpr;
    this.scale = (cssH * dpr) / VIEW_H;
    this.viewW = (cssW * dpr) / this.scale;
  }

  draw(game: Game, input: Input, dt: number): void {
    this.t += dt;
    this.shareButton = null;
    const ctx = this.ctx;
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    ctx.imageSmoothingEnabled = false;
    this.updateCamera(game, dt);
    this.bgOffsetY = Math.max(0, game.level.height - 24) * TILE;
    this.kakomonLabel = game.level.kakomonLabel ?? '過去問';

    if (game.level.theme === 'spring') this.drawCampusSpring(cw, ch);
    else this.drawBackground(cw, ch);

    // ── ワールド ──
    ctx.save();
    const s = this.scale;
    let sx = 0;
    let sy = 0;
    if (game.shake > 0) {
      sx = (Math.random() - 0.5) * 4 * game.shake * 10;
      sy = (Math.random() - 0.5) * 4 * game.shake * 10;
    }
    ctx.setTransform(s, 0, 0, s, Math.round((-this.cam.x + sx) * s), Math.round((-this.cam.y + sy) * s));
    this.drawDecor(game, 'back');
    this.drawTiles(game);
    for (const pl of game.platforms) this.drawAlarm(pl);
    this.drawDecor(game, 'front');
    this.drawCheckpoints(game);
    this.drawGoal(game);
    this.drawCoins(game);
    this.drawSakes(game);
    for (const e of game.enemies) this.drawEnemy(e);
    this.drawProjectiles(game);
    if (game.phase === 'play' && game.player.pulledBy) this.drawPull(game.player, game.player.pulledBy);
    if (game.phase !== 'fall') this.drawPlayer(game.player);
    this.drawDeadline(game);
    for (const it of game.items) {
      if (it.consumed) continue;
      // 持ち上げている物は、絵の手の上に乗るよう少し上に描く（位置の計算は変えない）
      const lifted = game.player.carrying === it;
      if (lifted) {
        ctx.save();
        ctx.translate(0, -CARRY_LIFT);
      }
      if (it.kind === 'kakomon') this.drawKakomon(it);
      else this.drawDrink(it);
      if (lifted) ctx.restore();
    }
    if (game.level.theme === 'spring') this.drawPetals();
    this.drawParticles(game);
    ctx.restore();

    // ── 画面に固定するもの（CSS px で描く） ──
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const w = cw / this.dpr;
    const h = ch / this.dpr;
    this.drawSakeScreen(game, w, h);
    this.drawDeadlineWarning(game, w, h);
    this.drawHud(game, w);
    if (input.touchMode) this.drawPad(input);
    else this.drawKeyHelp(w, h);
    this.drawOverlay(game, w, h);
    ctx.restore();
  }

  /** 酒の画面効果：光っているあいだは画面の端が虹色に光り、酔っているあいだは端がぐにゃぐにゃ */
  private drawSakeScreen(game: Game, w: number, h: number): void {
    const p = game.player;
    if (game.phase !== 'play') return;
    const ctx = this.ctx;
    const th = Math.min(w, h) * 0.1;
    if (p.buzz > 0) {
      // 残り 1 秒は点滅して、もうすぐ切れると知らせる
      const a = p.buzz < 1 ? (Math.sin(this.t * 16) > 0 ? 0.9 : 0.3) : 0.75 + 0.15 * Math.sin(this.t * 5);
      const per = 2 * (w + h);
      const segLen = 24;
      // 周りを一周する位置 u ごとに色を変えて、色が流れるように
      const color = (u: number, al: number) => `hsla(${(((u / per) * 720 - this.t * 240) % 360 + 360) % 360}, 100%, 60%, ${al})`;
      const strip = (u: number, x: number, y: number, rw: number, rh: number, x0: number, y0: number, x1: number, y1: number) => {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, color(u, a));
        g.addColorStop(1, color(u, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x, y, rw, rh);
      };
      for (let x = 0; x < w; x += segLen) {
        strip(x, x, 0, segLen + 1, th, 0, 0, 0, th); // 上
        strip(2 * w + h - x, x, h - th, segLen + 1, th, 0, h, 0, h - th); // 下
      }
      for (let y = 0; y < h; y += segLen) {
        strip(w + y, w - th, y, th, segLen + 1, w, 0, w - th, 0); // 右
        strip(per - y, 0, y, th, segLen + 1, 0, 0, th, 0); // 左
      }
    } else if (p.drunk > 0) {
      // 酔い：端からにじむ、波打つ色のふち（2 枚を重ねて、ずれながら動かす）
      const layers: [string, number, number][] = [
        ['rgba(120, 60, 170, 0.38)', 1.0, 0],
        ['rgba(90, 170, 100, 0.26)', 1.6, 2.1],
      ];
      for (const [color, speed, phase] of layers) {
        ctx.fillStyle = color;
        const wave = (u: number) => th * (0.7 + 0.35 * Math.sin(u * 0.045 + this.t * 2.3 * speed + phase) + 0.2 * Math.sin(u * 0.11 - this.t * 3.7 * speed));
        ctx.beginPath();
        // 外周（時計回り）
        ctx.moveTo(0, 0);
        ctx.lineTo(w, 0);
        ctx.lineTo(w, h);
        ctx.lineTo(0, h);
        ctx.closePath();
        // 内側の波線（反時計回り）
        const step = 8;
        ctx.moveTo(wave(0), wave(0));
        for (let y = 0; y <= h; y += step) ctx.lineTo(wave(y + 1000), y);
        for (let x = 0; x <= w; x += step) ctx.lineTo(x, h - wave(x + 2000));
        for (let y = h; y >= 0; y -= step) ctx.lineTo(w - wave(y + 3000), y);
        for (let x = w; x >= 0; x -= step) ctx.lineTo(x, wave(x));
        ctx.closePath();
        ctx.fill('evenodd');
      }
    }
  }

  private updateCamera(game: Game, dt: number): void {
    const p = game.player;
    const L = game.level;
    const vw = this.viewW;
    const maxX = Math.max(0, L.width * TILE - vw);
    const maxY = Math.max(0, L.height * TILE - VIEW_H);
    const tx = clamp(p.x + p.w / 2 - vw / 2 + p.facing * 24, 0, maxX);
    const ty = clamp(p.y + p.h / 2 - VIEW_H * 0.55, 0, maxY);
    if (!this.cam.ready || game.phase === 'intro') {
      this.cam = { x: tx, y: ty, ready: true };
      return;
    }
    const k = 1 - Math.exp(-dt * 7);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * (1 - Math.exp(-dt * 5));
  }

  // ───────────── 背景 ─────────────

  private drawBackground(cw: number, ch: number): void {
    const ctx = this.ctx;
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, '#7ec3f0');
    g.addColorStop(0.65, '#cdeaf7');
    g.addColorStop(1, '#f4e7c8');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);

    const s = this.scale;
    // 雲
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 6; i++) {
      const base = i * 170 + 40;
      const x = mod(base - this.cam.x * 0.1 + this.t * 4, this.viewW + 200) - 100;
      const y = 30 + ((i * 37) % 60);
      this.pixelCloud(x * s, y * s, s);
    }
    // 遠くのキャンパス（時計台つきの校舎）
    const horizon = (VIEW_H - 60 - (this.cam.y - this.bgOffsetY) * 0.15) * s;
    ctx.fillStyle = '#a9c3d6';
    const off = -this.cam.x * 0.25;
    for (let i = -1; i < 8; i++) {
      const bx = (mod(off, 300) + i * 300) * s;
      this.campusBuilding(bx, horizon, s, '#a9c3d6', i);
    }
    const horizon2 = (VIEW_H - 30 - (this.cam.y - this.bgOffsetY) * 0.3) * s;
    const off2 = -this.cam.x * 0.45;
    for (let i = -1; i < 10; i++) {
      const tx = (mod(off2, 120) + i * 120) * s;
      ctx.fillStyle = '#86b38f';
      ctx.beginPath();
      ctx.arc(tx + 30 * s, horizon2, 26 * s, Math.PI, 0);
      ctx.arc(tx + 70 * s, horizon2, 20 * s, Math.PI, 0);
      ctx.fill();
    }
    ctx.fillStyle = '#86b38f';
    ctx.fillRect(0, horizon2 - 1, this.viewW * s, ch);
  }

  private pixelCloud(x: number, y: number, s: number): void {
    const ctx = this.ctx;
    const u = 4 * s;
    ctx.fillRect(x + u, y, u * 5, u);
    ctx.fillRect(x, y + u, u * 9, u);
    ctx.fillRect(x + u * 2, y - u, u * 2, u);
  }

  private campusBuilding(x: number, base: number, s: number, color: string, i: number): void {
    const ctx = this.ctx;
    ctx.fillStyle = color;
    const wide = 150 * s;
    const hgt = (50 + (i & 1) * 14) * s;
    ctx.fillRect(x, base - hgt, wide, hgt + 400 * s);
    if (i % 2 === 0) {
      // 時計台
      const tw = 26 * s;
      const tx = x + wide / 2 - tw / 2;
      ctx.fillRect(tx, base - hgt - 46 * s, tw, 46 * s);
      ctx.beginPath();
      ctx.moveTo(tx - 3 * s, base - hgt - 46 * s);
      ctx.lineTo(tx + tw / 2, base - hgt - 66 * s);
      ctx.lineTo(tx + tw + 3 * s, base - hgt - 46 * s);
      ctx.fill();
      ctx.fillStyle = '#dfe9f0';
      ctx.beginPath();
      ctx.arc(tx + tw / 2, base - hgt - 30 * s, 7 * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#c3d6e4';
    for (let r = 0; r < 3; r++)
      for (let c = 0; c < 9; c++) ctx.fillRect(x + (8 + c * 16) * s, base - hgt + (8 + r * 14) * s, 7 * s, 8 * s);
  }

  // ───────────── 地形 ─────────────

  private drawTiles(game: Game): void {
    const ctx = this.ctx;
    const L = game.level;
    const x0 = Math.max(0, Math.floor(this.cam.x / TILE) - 1);
    const x1 = Math.min(L.width - 1, Math.ceil((this.cam.x + this.viewW) / TILE) + 1);
    const y0 = Math.max(0, Math.floor(this.cam.y / TILE) - 1);
    const y1 = Math.min(L.height - 1, Math.ceil((this.cam.y + VIEW_H) / TILE) + 1);
    for (let ty = y0; ty <= y1; ty++)
      for (let tx = x0; tx <= x1; tx++) {
        const t = tileAt(L, tx, ty);
        if (t === Tile.Empty) continue;
        let key: string;
        if (t === Tile.Solid) {
          const top = ty > 0 && !isSolidTile(tileAt(L, tx, ty - 1));
          const under = ty < L.height - 1 && !isSolidTile(tileAt(L, tx, ty + 1)) && ty + 1 < L.height;
          const deep = !top && ty > 1 && isSolidTile(tileAt(L, tx, ty - 2));
          key = top ? 'grass' : under ? 'ceil' : (deep ? 'deep' : 'brick') + ((tx + ty) & 1);
        } else if (t === Tile.OneWay) {
          const l = tileAt(L, tx - 1, ty) === Tile.OneWay;
          const r = tileAt(L, tx + 1, ty) === Tile.OneWay;
          key = 'desk' + (l ? '' : 'L') + (r ? '' : 'R');
        } else {
          key = 'spike';
        }
        ctx.drawImage(this.tile(key), tx * TILE, ty * TILE);
      }
  }

  private tile(key: string): HTMLCanvasElement {
    let c = this.tileCache.get(key);
    if (c) return c;
    c = document.createElement('canvas');
    c.width = TILE;
    c.height = TILE;
    const g = c.getContext('2d')!;
    const px = (x: number, y: number, w: number, h: number, col: string) => {
      g.fillStyle = col;
      g.fillRect(x, y, w, h);
    };
    if (key.startsWith('deep')) {
      // 地中：落ち着いた色で模様を控えめに
      px(0, 0, 16, 16, '#7c4a36');
      const o = key === 'deep1' ? 8 : 0;
      px(0, 7, 16, 1, '#6c3f2e');
      px(0, 15, 16, 1, '#6c3f2e');
      px((3 + o) % 16, 0, 1, 7, '#6c3f2e');
      px((11 + o) % 16, 8, 1, 7, '#6c3f2e');
    } else if (key.startsWith('brick') || key === 'grass' || key === 'ceil') {
      // キャンパスのレンガ
      px(0, 0, 16, 16, '#c9a383');
      const shift = key === 'brick1' ? 4 : 0;
      for (let r = 0; r < 4; r++) {
        const o = (r % 2 === 0 ? 0 : 4) + shift;
        for (let k = -1; k < 3; k++) {
          const bx = o + k * 8;
          px(bx + 1, r * 4 + 1, 7, 3, (r + k) % 3 === 0 ? '#9c5a3c' : '#a96446');
          px(bx + 1, r * 4 + 1, 7, 1, '#b8744f');
        }
      }
      if (key === 'grass') {
        px(0, 0, 16, 5, '#5db04f');
        px(0, 0, 16, 2, '#7fd06a');
        for (let i = 0; i < 16; i += 3) px(i, 5, 2, 1 + (i % 2), '#4a9440');
      }
      if (key === 'ceil') px(0, 14, 16, 2, '#7a4630');
    } else if (key.startsWith('desk')) {
      // 机（すり抜け足場）
      px(0, 0, 16, 5, '#b98149');
      px(0, 0, 16, 1, '#e0ad6e');
      px(0, 4, 16, 1, '#7d5128');
      if (key.includes('L')) px(1, 5, 2, 11, '#6d6f7a');
      if (key.includes('R')) px(13, 5, 2, 11, '#6d6f7a');
    } else if (key === 'spike') {
      // 赤点（赤ペンのトゲ）
      for (let i = 0; i < 2; i++) {
        const bx = i * 8;
        for (let y = 0; y < 8; y++) {
          const half = Math.floor((y + 1) / 2);
          px(bx + 4 - half, 8 + y, half * 2, 1, y < 2 ? '#ff8a8a' : '#e23b3b');
        }
        px(bx + 3, 8, 1, 3, '#ffffff');
      }
    }
    this.tileCache.set(key, c);
    return c;
  }

  // ───────────── 物 ─────────────

  private drawCheckpoints(game: Game): void {
    const ctx = this.ctx;
    for (const cp of game.checkpoints) {
      ctx.fillStyle = '#5b5d66';
      ctx.fillRect(cp.x - 1, cp.y - 30, 2, 30);
      ctx.fillStyle = '#3d3f47';
      ctx.fillRect(cp.x - 4, cp.y - 2, 8, 2);
      const wave = cp.active ? Math.sin(this.t * 6) * 1.5 : 0;
      ctx.fillStyle = cp.active ? '#45c06a' : '#b9bcc6';
      ctx.beginPath();
      ctx.moveTo(cp.x + 1, cp.y - 30);
      ctx.lineTo(cp.x + 15, cp.y - 25 + wave);
      ctx.lineTo(cp.x + 1, cp.y - 20);
      ctx.fill();
    }
  }

  /**
   * 締め切り：道筋に直角な赤いライン（警告テープ）。ラインが通り過ぎた後ろ側は赤黒く塗りつぶす。
   * ラインの真ん中に、針が速く回る時計と「締切」の札
   */
  private drawDeadline(game: Game): void {
    const d = game.deadline;
    const f = game.deadlineFront();
    if (!d || !f) return;
    const ctx = this.ctx;
    const t = this.t;
    const R = DEADLINE.reach;
    const nx = -f.uy; // ラインの向き（進む向きに直角）
    const ny = f.ux;
    const BIG = 4000;

    // ── 後ろ側（通り過ぎた道筋のまわり）──
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(f.x + nx * BIG, f.y + ny * BIG);
    ctx.lineTo(f.x - nx * BIG, f.y - ny * BIG);
    ctx.lineTo(f.x - nx * BIG - f.ux * BIG, f.y - ny * BIG - f.uy * BIG);
    ctx.lineTo(f.x + nx * BIG - f.ux * BIG, f.y + ny * BIG - f.uy * BIG);
    ctx.closePath();
    ctx.clip();
    ctx.beginPath();
    const first = d.pts[0]!;
    // 最初の区間は手前にも伸ばしておく（画面の左端より外まで塗る）
    const p1 = d.pts[1]!;
    const l1 = Math.hypot(p1.x - first.x, p1.y - first.y) || 1;
    ctx.moveTo(first.x - ((p1.x - first.x) / l1) * BIG, first.y - ((p1.y - first.y) / l1) * BIG);
    for (let i = 0; i < f.seg; i++) ctx.lineTo(d.pts[i]!.x, d.pts[i]!.y);
    ctx.lineTo(f.x, f.y);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'butt';
    ctx.lineWidth = R * 2;
    ctx.strokeStyle = 'rgba(58,6,20,0.62)';
    ctx.stroke();
    // ラインのすぐ後ろは赤くにじむ
    const glow = ctx.createLinearGradient(f.x, f.y, f.x - f.ux * 70, f.y - f.uy * 70);
    glow.addColorStop(0, 'rgba(230,30,50,0.55)');
    glow.addColorStop(1, 'rgba(230,30,50,0)');
    ctx.strokeStyle = glow;
    ctx.stroke();
    ctx.restore();

    // ── ライン（警告テープ）──
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.rotate(Math.atan2(ny, nx)); // x 軸をラインの向きに
    // 前側の光
    ctx.fillStyle = 'rgba(255,60,70,0.25)';
    const dir = f.ux * -ny + f.uy * nx; // 回したあとの「進む向き」が +y か -y か
    ctx.fillRect(-R, dir > 0 ? 3 : -9, R * 2, 6);
    ctx.fillStyle = '#d42f2f';
    ctx.fillRect(-R, -4, R * 2, 8);
    // 斜めのしま（流れる）
    ctx.beginPath();
    ctx.rect(-R, -4, R * 2, 8);
    ctx.clip();
    ctx.fillStyle = '#1f0a10';
    const off = (t * 30) % 16;
    for (let x = -R - 16 + off; x < R + 16; x += 16) {
      ctx.beginPath();
      ctx.moveTo(x, -4);
      ctx.lineTo(x + 7, -4);
      ctx.lineTo(x + 3, 4);
      ctx.lineTo(x - 4, 4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // ── 真ん中の時計と札 ──
    const cx = f.x;
    const cy = f.y;
    ctx.fillStyle = '#7a0f22';
    ctx.beginPath();
    ctx.arc(cx, cy, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fbf3e8';
    ctx.beginPath();
    ctx.arc(cx, cy, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2a0a12';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#2a0a12';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.fillRect(cx + Math.cos(a) * 9 - 0.5, cy + Math.sin(a) * 9 - 0.5, 1.5, 1.5);
    }
    const hand = (a: number, len: number, wdt: number, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = wdt;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      ctx.stroke();
    };
    hand(t * 0.8 - Math.PI / 2, 5, 2, '#2a0a12');
    hand(t * 6 - Math.PI / 2, 8, 1.5, '#d42f2f');
    // 「締切」の札（時計の上）
    ctx.fillStyle = '#d42f2f';
    ctx.fillRect(cx - 13, cy - 30, 26, 12);
    ctx.strokeStyle = '#fbf3e8';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 12.5, cy - 29.5, 25, 11);
    ctx.fillStyle = '#fff';
    ctx.font = `bold 9px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('締切', cx, cy - 24);
  }

  /** 締め切りが近いと、画面の端が赤く脈打つ */
  private drawDeadlineWarning(game: Game, w: number, h: number): void {
    if (game.phase !== 'play') return;
    const d = game.deadlineDistance();
    if (d > 150) return;
    const k = (1 - d / 150) * (0.55 + 0.45 * Math.sin(this.t * 8));
    const ctx = this.ctx;
    const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.7);
    g.addColorStop(0, 'rgba(210,20,40,0)');
    g.addColorStop(1, `rgba(210,20,40,${0.55 * k})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  }

  private drawGoal(game: Game): void {
    const ctx = this.ctx;
    const g = game.goal;
    // ゴールの入口
    ctx.fillStyle = '#e9e1d2';
    ctx.fillRect(g.x - 10, g.y - 6, g.w + 20, g.h + 6);
    ctx.fillStyle = '#8b7a66';
    ctx.fillRect(g.x - 12, g.y - 8, g.w + 24, 4);
    ctx.fillStyle = '#5b3c26';
    ctx.fillRect(g.x + 2, g.y + 8, g.w - 4, g.h - 8);
    ctx.fillStyle = '#7a5537';
    ctx.fillRect(g.x + 4, g.y + 10, g.w / 2 - 5, g.h - 10);
    ctx.fillRect(g.x + g.w / 2 + 1, g.y + 10, g.w / 2 - 5, g.h - 10);
    ctx.fillStyle = '#ffd34d';
    ctx.fillRect(g.x + g.w / 2 - 3, g.y + 26, 2, 3);
    ctx.fillRect(g.x + g.w / 2 + 1, g.y + 26, 2, 3);
    // 看板
    const bob = Math.sin(this.t * 3) * 1;
    ctx.fillStyle = '#2f5d8a';
    ctx.fillRect(g.x - 8, g.y - 24 + bob, g.w + 16, 14);
    ctx.fillStyle = '#fff';
    ctx.font = `bold 9px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(game.level.goalLabel ?? 'ゴール', g.x + g.w / 2, g.y - 17 + bob);
    // 倒さないといけない敵が残っている：扉に鎖とカギ
    if (game.goalLockLeft() > 0) {
      ctx.strokeStyle = '#8a8f9c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(g.x + 1, g.y + 11);
      ctx.lineTo(g.x + g.w - 1, g.y + g.h - 3);
      ctx.moveTo(g.x + g.w - 1, g.y + 11);
      ctx.lineTo(g.x + 1, g.y + g.h - 3);
      ctx.stroke();
      const lx = g.x + g.w / 2;
      const ly = g.y + 24;
      ctx.strokeStyle = '#e8c547';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(lx, ly - 3, 3, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = '#e8c547';
      ctx.fillRect(lx - 4.5, ly - 3, 9, 7);
      ctx.fillStyle = '#6a4a10';
      ctx.fillRect(lx - 0.5, ly - 1, 1, 3);
    }
  }

  private drawCoins(game: Game): void {
    const ctx = this.ctx;
    for (const c of game.coins) {
      if (c.taken) continue;
      const bob = Math.sin(this.t * 3 + c.x * 0.05) * 1.5;
      if (c.required) {
        const y = c.y + bob;
        ctx.fillStyle = '#7a5310';
        ctx.beginPath();
        ctx.arc(c.x, y, 10, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffcf33';
        ctx.beginPath();
        ctx.arc(c.x, y, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffe98a';
        ctx.beginPath();
        ctx.arc(c.x, y, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8a5a00';
        ctx.font = `bold 9px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('必', c.x, y + 0.5);
        // きらめき
        if (Math.sin(this.t * 4 + c.x) > 0.7) {
          ctx.fillStyle = '#fff';
          ctx.fillRect(c.x + 5, y - 9, 2, 2);
        }
      } else {
        const sq = Math.abs(Math.sin(this.t * 3 + c.x * 0.1));
        const w = Math.max(1, 4 * sq);
        ctx.fillStyle = '#9a7417';
        ctx.fillRect(c.x - w - 1, c.y + bob - 5, w * 2 + 2, 10);
        ctx.fillStyle = '#ffe680';
        ctx.fillRect(c.x - w, c.y + bob - 4, w * 2, 8);
      }
    }
  }

  private drawDrink(it: Item): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(Math.round(it.x + it.w / 2), Math.round(it.y + it.h / 2));
    if (it.thrown) ctx.rotate(this.t * 14);
    const w = it.w;
    const h = it.h;
    if (it.kind === 'energy') {
      // エナジー：黒い缶に緑の線
      ctx.fillStyle = '#121216';
      ctx.fillRect(-w / 2 - 1, -h / 2 - 1, w + 2, h + 2);
      ctx.fillStyle = '#2b2b33';
      ctx.fillRect(-w / 2, -h / 2, w, h);
      ctx.fillStyle = '#b9bcc6';
      ctx.fillRect(-w / 2, -h / 2, w, 2);
      ctx.fillStyle = '#5cff7a';
      ctx.fillRect(-w / 2 + 1, -2, w - 2, 1);
      ctx.fillRect(-1, -h / 2 + 3, 2, h - 5);
    } else {
      // メガビタ：茶色い瓶に黄色いラベル
      ctx.fillStyle = '#2a1608';
      ctx.fillRect(-w / 2 - 1, -h / 2 + 3, w + 2, h - 2);
      ctx.fillRect(-2, -h / 2 - 1, 4, 5);
      ctx.fillStyle = '#7a3e12';
      ctx.fillRect(-w / 2, -h / 2 + 4, w, h - 4);
      ctx.fillStyle = '#e0a23c';
      ctx.fillRect(-1, -h / 2, 2, 4);
      ctx.fillStyle = '#ffd34d';
      ctx.fillRect(-w / 2, -1, w, 5);
      ctx.fillStyle = '#d42f2f';
      ctx.fillRect(-w / 2 + 2, 0, w - 4, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.fillRect(-w / 2 + 1, -h / 2 + 5, 1, 4);
    }
    ctx.restore();
    if (!it.carried && !it.thrown) {
      const a = 0.5 + 0.5 * Math.sin(this.t * 5);
      ctx.fillStyle = `rgba(255,255,255,${0.6 * a})`;
      ctx.fillRect(Math.round(it.x + it.w / 2) - 1, Math.round(it.y) - 7 - a * 2, 2, 3);
      ctx.fillStyle = '#fff';
      ctx.font = `bold 6px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#1a1626';
      const label = it.kind === 'energy' ? 'エナジー' : 'メガビタ';
      ctx.strokeText(label, it.x + it.w / 2, it.y - 14);
      ctx.fillText(label, it.x + it.w / 2, it.y - 14);
    }
  }

  /** 寝坊の足場（目覚まし時計つきの板） */
  private drawAlarm(pl: AlarmPlatform): void {
    const ctx = this.ctx;
    if (pl.state === 'gone') {
      // 消えている間は点線で場所だけ見せる。戻る直前は点滅
      const back = P.alarmGone - pl.t;
      ctx.globalAlpha = back < 0.6 && Math.floor(this.t * 10) % 2 === 0 ? 0.6 : 0.25;
      ctx.fillStyle = '#ffffff';
      for (let x = pl.x; x < pl.x + pl.w; x += 4) ctx.fillRect(x, pl.y, 2, 1);
      ctx.globalAlpha = 1;
      return;
    }
    const ringing = pl.state === 'ringing';
    const shake = ringing ? Math.sin(this.t * 80) * 1.2 : 0;
    const x = Math.round(pl.x + shake);
    const y = pl.y;
    ctx.fillStyle = '#5b3a22';
    ctx.fillRect(x, y, pl.w, pl.h);
    ctx.fillStyle = '#d9a35f';
    ctx.fillRect(x, y, pl.w, 2);
    ctx.fillStyle = ringing && pl.t > P.alarmRing * 0.5 ? '#ff6b6b' : '#a8743f';
    ctx.fillRect(x + 1, y + 2, pl.w - 2, 2);
    // 目覚まし時計
    const cx = x + pl.w / 2;
    const cy = y - 6;
    ctx.fillStyle = '#1a1626';
    ctx.beginPath();
    ctx.arc(cx, cy, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = ringing ? '#ff4d4d' : '#e23b3b';
    ctx.beginPath();
    ctx.arc(cx, cy, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(cx, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1626';
    ctx.fillRect(cx - 0.5, cy - 2.5, 1, 2.5);
    ctx.fillRect(cx - 0.5, cy - 0.5, 2, 1);
    ctx.fillStyle = '#e23b3b';
    ctx.fillRect(cx - 6, cy - 6, 3, 2);
    ctx.fillRect(cx + 3, cy - 6, 3, 2);
    if (ringing) {
      ctx.fillStyle = '#fff';
      ctx.font = `bold 7px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#1a1626';
      ctx.strokeText('ジリリ', cx, cy - 11);
      ctx.fillText('ジリリ', cx, cy - 11);
    }
  }

  /** スマホ頭に引き寄せられているときの線 */
  private drawPull(p: Player, e: Enemy): void {
    const ctx = this.ctx;
    const sx = e.x;
    const sy = e.y - e.h + 9;
    const tx = p.x + p.w / 2;
    const ty = p.y + 6;
    for (let i = 0; i < 4; i++) {
      const k = (this.t * 1.6 + i / 4) % 1;
      const x = tx + (sx - tx) * k;
      const y = ty + (sy - ty) * k + Math.sin(k * Math.PI) * -6;
      ctx.fillStyle = `rgba(120,230,255,${0.8 * (1 - k)})`;
      ctx.fillRect(Math.round(x) - 1, Math.round(y) - 1, 3, 3);
    }
  }

  // ───────────── 春のキャンパス ─────────────

  private drawCampusSpring(cw: number, ch: number): void {
    const ctx = this.ctx;
    const s = this.scale;
    const g = ctx.createLinearGradient(0, 0, 0, ch);
    g.addColorStop(0, '#8fd0f5');
    g.addColorStop(0.6, '#d8eef8');
    g.addColorStop(1, '#fbe3ea');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, cw, ch);
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 5; i++) {
      const x = mod(i * 190 + 60 - this.cam.x * 0.08 + this.t * 3, this.viewW + 200) - 100;
      this.pixelCloud(x * s, (24 + ((i * 41) % 50)) * s, s);
    }
    const camY = this.cam.y - this.bgOffsetY;
    // 遠景：時計台のある本館
    const base1 = (VIEW_H - 40 - camY * 0.12) * s;
    const off1 = mod(-this.cam.x * 0.12, 520);
    for (let i = -1; i < 4; i++) this.mainHall((off1 + i * 520) * s, base1, s);
    // 中景：レンガの講義棟（号館）
    const base2 = (VIEW_H - 18 - camY * 0.25) * s;
    const off2 = mod(-this.cam.x * 0.3, 300);
    for (let i = -1; i < 6; i++) {
      const n = mod(Math.floor((this.cam.x * 0.3 - off2) / 300) + i, 9) + 1;
      this.lectureHall((off2 + i * 300) * s, base2, s, n);
    }
    // 近景：桜並木と柵
    const base3 = (VIEW_H + 6 - camY * 0.45) * s;
    const off3 = mod(-this.cam.x * 0.5, 90);
    ctx.fillStyle = '#9cc68a';
    ctx.fillRect(0, base3 - 10 * s, cw, ch);
    for (let i = -1; i < Math.ceil(this.viewW / 90) + 2; i++) this.sakuraTree((off3 + i * 90) * s, base3 - 8 * s, s * 0.9, 0.75);
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    for (let x = mod(-this.cam.x * 0.5, 10); x < this.viewW; x += 10) ctx.fillRect(x * s, base3 - 18 * s, 1.5 * s, 10 * s);
    ctx.fillRect(0, base3 - 16 * s, cw, 1.5 * s);
  }

  private mainHall(x: number, base: number, s: number): void {
    const ctx = this.ctx;
    const col = '#c9d6e6';
    ctx.fillStyle = col;
    ctx.fillRect(x, base - 70 * s, 240 * s, 400 * s);
    // 時計台
    const tx = x + 102 * s;
    ctx.fillRect(tx, base - 130 * s, 36 * s, 60 * s);
    ctx.beginPath();
    ctx.moveTo(tx - 4 * s, base - 130 * s);
    ctx.lineTo(tx + 18 * s, base - 156 * s);
    ctx.lineTo(tx + 40 * s, base - 130 * s);
    ctx.fill();
    ctx.fillStyle = '#eef3f8';
    ctx.beginPath();
    ctx.arc(tx + 18 * s, base - 110 * s, 10 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a3b4c8';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(tx + 18 * s, base - 110 * s);
    ctx.lineTo(tx + 18 * s, base - 117 * s);
    ctx.moveTo(tx + 18 * s, base - 110 * s);
    ctx.lineTo(tx + 23 * s, base - 110 * s);
    ctx.stroke();
    // 列柱と窓
    ctx.fillStyle = '#e3ebf4';
    for (let i = 0; i < 12; i++) ctx.fillRect(x + (8 + i * 19.5) * s, base - 60 * s, 6 * s, 50 * s);
    ctx.fillStyle = '#b3c3d6';
    ctx.fillRect(x, base - 72 * s, 240 * s, 4 * s);
  }

  private lectureHall(x: number, base: number, s: number, n: number): void {
    const ctx = this.ctx;
    const w = 190 * s;
    const h = (64 + (n % 3) * 12) * s;
    ctx.fillStyle = '#c98f78';
    ctx.fillRect(x, base - h, w, h + 400 * s);
    ctx.fillStyle = '#b57c66';
    ctx.fillRect(x, base - h, w, 4 * s);
    ctx.fillStyle = '#eaf4fb';
    const rows = Math.floor((h / s - 16) / 15);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < 10; c++) ctx.fillRect(x + (10 + c * 18) * s, base - h + (12 + r * 15) * s, 10 * s, 9 * s);
    // 号館の看板
    ctx.fillStyle = '#3b5b7a';
    ctx.fillRect(x + w / 2 - 22 * s, base - h - 13 * s, 44 * s, 12 * s);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.round(9 * s)}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${n}号館`, x + w / 2, base - h - 7 * s);
  }

  private sakuraTree(x: number, base: number, s: number, alpha: number): void {
    const ctx = this.ctx;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#7a5a48';
    ctx.fillRect(x + 28 * s, base - 30 * s, 6 * s, 30 * s);
    ctx.fillStyle = '#f6b8cc';
    for (const [dx, dy, r] of [[31, -44, 20], [16, -36, 14], [46, -36, 14], [24, -54, 13], [40, -54, 12]] as const) {
      ctx.beginPath();
      ctx.arc(x + dx * s, base + dy * s, r * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#fbd3df';
    ctx.beginPath();
    ctx.arc(x + 26 * s, base - 50 * s, 8 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
  }

  /** 舞い散る桜の花びら（ワールド座標で描く） */
  private drawPetals(): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#ffc4d6';
    for (let i = 0; i < 26; i++) {
      const sp = 14 + (i % 5) * 4;
      const x = this.cam.x + mod(i * 53.7 - this.t * sp * 0.8 + Math.sin(this.t + i) * 10, this.viewW + 20) - 10;
      const y = this.cam.y + mod(i * 37.3 + this.t * sp, VIEW_H + 20) - 10;
      const flip = Math.sin(this.t * 3 + i) > 0;
      ctx.fillRect(Math.round(x), Math.round(y), flip ? 3 : 2, flip ? 2 : 3);
    }
  }

  /** 置き物（ベンチ・街灯・掲示板・自転車・桜の木） */
  private drawDecor(game: Game, layer: 'back' | 'front'): void {
    for (const e of game.level.entities) {
      if (e.kind !== 'decor') continue;
      const isBack = e.decor === 'sakura' || e.decor === 'lamp';
      if ((layer === 'back') !== isBack) continue;
      const x = e.x * TILE;
      const base = (e.y + 1) * TILE;
      if (x + 80 < this.cam.x || x - 80 > this.cam.x + this.viewW) continue;
      this.decor(e.decor, x, base);
    }
  }

  private decor(kind: DecorKind, x: number, base: number): void {
    const ctx = this.ctx;
    const r = (px: number, py: number, w: number, h: number, c: string) => {
      ctx.fillStyle = c;
      ctx.fillRect(x + px, base + py, w, h);
    };
    switch (kind) {
      case 'sakura':
        this.sakuraTree(x - 23, base, 1.15, 1);
        break;
      case 'lamp':
        r(7, -46, 2, 46, '#3d4250');
        r(3, -50, 10, 5, '#3d4250');
        r(4, -46, 8, 2, '#fff3b0');
        break;
      case 'bench':
        r(0, -9, 24, 3, '#9b6a3c');
        r(0, -15, 24, 3, '#9b6a3c');
        r(2, -6, 2, 6, '#3d4250');
        r(20, -6, 2, 6, '#3d4250');
        r(2, -15, 2, 9, '#3d4250');
        r(20, -15, 2, 9, '#3d4250');
        break;
      case 'board': {
        r(1, -30, 2, 30, '#5b5d66');
        r(25, -30, 2, 30, '#5b5d66');
        r(0, -32, 28, 18, '#6b8a5a');
        r(2, -30, 24, 14, '#e9dcbc');
        r(4, -29, 9, 6, '#ffffff');
        r(15, -28, 9, 5, '#ffd0d0');
        r(5, -22, 7, 5, '#d0e4ff');
        r(14, -22, 10, 5, '#ffffff');
        ctx.fillStyle = '#d42f2f';
        ctx.font = `bold 5px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('履修', x + 8.5, base - 26);
        break;
      }
      case 'bike':
        ctx.strokeStyle = '#2f3240';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x + 5, base - 5, 4.5, 0, Math.PI * 2);
        ctx.moveTo(x + 27.5, base - 5);
        ctx.arc(x + 23, base - 5, 4.5, 0, Math.PI * 2);
        ctx.moveTo(x + 5, base - 5);
        ctx.lineTo(x + 12, base - 12);
        ctx.lineTo(x + 20, base - 12);
        ctx.lineTo(x + 23, base - 5);
        ctx.moveTo(x + 12, base - 12);
        ctx.lineTo(x + 14, base - 5);
        ctx.lineTo(x + 20, base - 12);
        ctx.stroke();
        r(10, -15, 5, 2, '#2f3240');
        r(19, -16, 2, 5, '#2f3240');
        r(16, -16, 6, 2, '#2f3240');
        break;
    }
  }

  private drawKakomon(it: Item): void {
    const ctx = this.ctx;
    const x = Math.round(it.x);
    const y = Math.round(it.y);
    const tilt = it.thrown ? Math.sin(this.t * 20) * 0.3 : 0;
    ctx.save();
    ctx.translate(x + it.w / 2, y + it.h / 2);
    ctx.rotate(tilt);
    ctx.translate(-it.w / 2, -it.h / 2);
    ctx.fillStyle = '#2a2a33';
    ctx.fillRect(-1, -1, it.w + 2, it.h + 2);
    ctx.fillStyle = '#fbf8ee';
    ctx.fillRect(0, 0, it.w, it.h);
    ctx.fillStyle = '#d8d2bd';
    ctx.fillRect(it.w - 4, 0, 4, 4);
    ctx.fillStyle = '#c7d4e8';
    ctx.fillRect(2, it.h - 4, it.w - 4, 1);
    ctx.fillRect(2, it.h - 2, it.w - 8, 1);
    ctx.fillStyle = '#d42f2f';
    ctx.font = `bold 7px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    // 長い文字（エビデンスなど）は紙の幅に収める
    ctx.fillText(this.kakomonLabel, it.w / 2, 5, it.w - 2);
    ctx.restore();
    if (!it.carried && !it.thrown) {
      // 「つかめる」目印
      const a = 0.5 + 0.5 * Math.sin(this.t * 5);
      ctx.fillStyle = `rgba(255,255,255,${0.5 * a})`;
      ctx.fillRect(x + it.w / 2 - 1, y - 7 - a * 2, 2, 3);
    }
  }

  private drawEnemy(e: Enemy): void {
    if (!e.alive) return;
    const ctx = this.ctx;
    const x = Math.round(e.x);
    const y = Math.round(e.y);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (e.kind === 'suima') {
      // 睡魔：ふわふわの夜色のかたまり
      const bob = Math.sin(e.t * 2) * 1.5;
      const top = y - e.h + bob;
      ctx.fillStyle = '#1d1838';
      roundRect(ctx, x - 13, top - 1, 26, e.h + 1 - bob, 9);
      ctx.fillStyle = '#4b3f8c';
      roundRect(ctx, x - 12, top, 24, e.h - 1 - bob, 8);
      ctx.fillStyle = '#6a5bbf';
      roundRect(ctx, x - 10, top + 1, 14, 5, 3);
      // すそのギザギザ
      ctx.fillStyle = '#4b3f8c';
      for (let i = 0; i < 4; i++) ctx.fillRect(x - 12 + i * 6, y - 2, 4, 2);
      // 閉じた目
      ctx.fillStyle = '#e8e0ff';
      ctx.fillRect(x - 8 + e.dir * 1, top + 8, 5, 1);
      ctx.fillRect(x + 3 + e.dir * 1, top + 8, 5, 1);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 9px ${FONT}`;
      ctx.fillText('睡魔', x, top + 17);
      // Zzz
      const z = (e.t * 0.8) % 1;
      ctx.fillStyle = `rgba(230,225,255,${1 - z})`;
      ctx.font = `bold ${6 + z * 4}px ${FONT}`;
      ctx.fillText('Z', x + 12 + z * 6, top - 2 - z * 12);
    } else if (e.kind === 'smaho') {
      this.drawSmaho(e, x, y);
    } else if (e.kind === 'zemi') {
      this.drawZemi(e, x, y);
    } else if (e.kind === 'sotsuron') {
      this.drawSotsuron(e, x, y);
    } else {
      this.drawBed(e, x, y);
    }
  }

  /** 二度寝ベッド：木のわく、白い枕、赤い掛けぶとん。中でだれかが寝息を立てている */
  private drawBed(e: Enemy, x: number, y: number): void {
    const ctx = this.ctx;
    // 32x18 の絵を 1.25 倍で描く（足元を中心に拡大）
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(1.25, 1.25);
    ctx.translate(-x, -y);
    const l = x - 16;
    const r = (rx: number, ry: number, w: number, h: number, c: string) => {
      ctx.fillStyle = c;
      ctx.fillRect(l + rx, y - ry - h, w, h);
    };
    const breathe = Math.sin(e.t * 2.2) > 0.3 ? 1 : 0; // 寝息でふとんが少しふくらむ
    // 脚
    r(1, 0, 2, 3, '#4a2c16');
    r(29, 0, 2, 3, '#4a2c16');
    // 頭板（左・高い）と足板（右・低い）
    r(0, 2, 4, 16, '#1e1410');
    r(1, 3, 2, 14, '#8a5a34');
    r(1, 15, 2, 1, '#b07a4a');
    r(28, 2, 4, 10, '#1e1410');
    r(29, 3, 2, 8, '#8a5a34');
    r(29, 9, 2, 1, '#b07a4a');
    // わく
    r(3, 3, 26, 3, '#1e1410');
    r(4, 3, 24, 2, '#6e4426');
    // マットレス（白いシーツ）
    r(4, 5, 24, 2, '#e9e4d8');
    // 枕
    r(4, 7, 8, 4 + breathe, '#1e1410');
    r(5, 7, 6, 3 + breathe, '#fbf8ef');
    r(5, 9 + breathe, 6, 1, '#ffffff');
    // 掛けぶとん（赤）。枕側は白い折り返し
    r(11, 5, 17, 6 + breathe, '#1e1410');
    r(12, 5, 16, 5 + breathe, '#c8413a');
    r(12, 9 + breathe, 16, 1, '#e26a5c');
    r(12, 5, 2, 5 + breathe, '#f1ece0');
    r(16, 5, 12, 1, '#9e2f2a');
    ctx.restore();
    // Zzz
    const z = (e.t * 0.7) % 1;
    ctx.fillStyle = `rgba(255,240,240,${1 - z})`;
    ctx.font = `bold ${6 + z * 4}px ${FONT}`;
    ctx.fillText('Z', x - 10 + z * 5, y - 26 - z * 12);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 6px ${FONT}`;
    ctx.strokeStyle = '#1a1626';
    ctx.lineWidth = 2;
    ctx.strokeText('二度寝', x + 4, y - 25);
    ctx.fillText('二度寝', x + 4, y - 25);
  }

  /** 酒：ふわふわ浮かぶ徳利。まわりに虹色のきらきら */
  private drawSakes(game: Game): void {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const sk of game.sakes) {
      if (sk.taken) continue;
      const x = Math.round(sk.x);
      const y = Math.round(sk.y - 3 + Math.sin(this.t * 2.5 + sk.x * 0.1) * 2);
      // きらきら
      for (let i = 0; i < 3; i++) {
        const a = this.t * 2 + (i * Math.PI * 2) / 3;
        ctx.fillStyle = `hsl(${(this.t * 200 + i * 120) % 360}, 100%, 70%)`;
        ctx.fillRect(Math.round(x + Math.cos(a) * 11) - 1, Math.round(y + Math.sin(a) * 9) - 1, 2, 2);
      }
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(Math.sin(this.t * 2.6 + sk.x) * 0.15);
      ctx.scale(0.75, 0.75);
      ctx.fillStyle = '#2a2230';
      roundRect(ctx, -9, -8, 18, 21, 7);
      ctx.fillRect(-4, -14, 8, 7);
      ctx.fillStyle = '#f4efe3';
      roundRect(ctx, -8, -7, 16, 19, 6);
      ctx.fillRect(-3, -13, 6, 7);
      ctx.fillStyle = '#3a63b8';
      ctx.fillRect(-8, -3, 16, 2);
      ctx.fillStyle = '#c23a3a';
      ctx.font = `bold 10px ${FONT}`;
      ctx.fillText('酒', 0, 5);
      ctx.restore();
    }
  }

  /** スマホ頭：パーカーの体に、縦長スマホの頭。画面ではショート動画が流れ続ける */
  private drawSmaho(e: Enemy, x: number, y: number): void {
    const ctx = this.ctx;
    const step = Math.floor(e.t * 6) % 2;
    // 脚
    ctx.fillStyle = '#1a1626';
    ctx.fillRect(x - 5, y - 9, 4, 9 - step);
    ctx.fillRect(x + 1, y - 9, 4, 8 + step);
    ctx.fillStyle = '#3a4a6a';
    ctx.fillRect(x - 4, y - 9, 2, 7 - step);
    ctx.fillRect(x + 2, y - 9, 2, 6 + step);
    ctx.fillStyle = '#f2f2f2';
    ctx.fillRect(x - 5, y - 2 + (step ? -1 : 0), 4, 2);
    ctx.fillRect(x + 1, y - 2, 4, 2);
    // 体（パーカー）
    ctx.fillStyle = '#1a1626';
    ctx.fillRect(x - 7, y - 19, 14, 11);
    ctx.fillStyle = '#e8734a';
    ctx.fillRect(x - 6, y - 18, 12, 9);
    ctx.fillStyle = '#c95a34';
    ctx.fillRect(x - 3, y - 13, 6, 3);
    // 腕（スマホを持ち上げて見ている）
    ctx.fillStyle = '#e8734a';
    ctx.fillRect(x + e.dir * 6, y - 19, 2, 5);
    // 頭＝スマホ
    const hx = x - 7;
    const hy = y - e.h - 1;
    ctx.fillStyle = '#1a1626';
    ctx.fillRect(hx, hy, 14, 20);
    ctx.fillStyle = '#2b2b36';
    ctx.fillRect(hx + 1, hy + 1, 12, 18);
    // 画面：縦型動画がスワイプで流れていく
    const sx = hx + 2;
    const sy = hy + 3;
    const sw = 10;
    const sh = 14;
    ctx.save();
    ctx.beginPath();
    ctx.rect(sx, sy, sw, sh);
    ctx.clip();
    const colors = ['#ff5c8a', '#5ce1ff', '#ffd84d', '#9b7bff', '#5cff9d'];
    const scroll = (e.t * 9) % sh;
    const idx = Math.floor((e.t * 9) / sh);
    for (let k = 0; k < 2; k++) {
      const c = colors[(idx + k) % colors.length]!;
      const top = sy + k * sh - scroll;
      ctx.fillStyle = c;
      ctx.fillRect(sx, top, sw, sh);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(sx + sw / 2, top + 6, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(sx + 2, top + 10, sw - 4, 1);
      ctx.fillRect(sx + 2, top + 12, sw - 6, 1);
    }
    // ハートやコメントのアイコン
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(sx + sw - 2, sy + 4, 1, 1);
    ctx.fillRect(sx + sw - 2, sy + 7, 1, 1);
    ctx.restore();
    ctx.fillStyle = '#5b5d66';
    ctx.fillRect(hx + 5, hy + 1, 4, 1);
    // 名前
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 7px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#1a1626';
    ctx.strokeText('ショート動画', x, hy - 6);
    ctx.fillText('ショート動画', x, hy - 6);
  }

  /** 白一色の形（縁取り込み）を虹色に塗って描く。いまの座標変換のまま描く */
  private drawRainbowEdge(mask: HTMLCanvasElement, x: number, y: number): void {
    const c = this.tintCanvas;
    if (c.width !== mask.width || c.height !== mask.height) {
      c.width = mask.width;
      c.height = mask.height;
    }
    const t = c.getContext('2d')!;
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, c.width, c.height);
    t.drawImage(mask, 0, 0);
    t.globalCompositeOperation = 'source-in';
    const g = t.createLinearGradient(0, 0, 0, c.height);
    const h0 = (this.t * 360) % 360;
    for (let i = 0; i <= 6; i++) g.addColorStop(i / 6, `hsl(${(h0 + i * 60) % 360}, 100%, 62%)`);
    t.fillStyle = g;
    t.fillRect(0, 0, c.width, c.height);
    const ctx = this.ctx;
    ctx.save();
    ctx.shadowColor = `hsl(${(h0 + 180) % 360}, 100%, 65%)`;
    ctx.shadowBlur = 4 * this.scale;
    ctx.drawImage(c, x, y);
    ctx.restore();
  }

  /** 吐いている：口から足元へ虹色のものが流れ落ちて、足元にたまる */
  private drawVomit(p: Player, dx: number, dy: number): void {
    const ctx = this.ctx;
    const k = 1 - p.vomiting / SAKE.vomitTime;
    const mx = dx + p.facing * (VOMIT_MOUTH.x - Math.floor(PLAYER_SPRITE_W / 2));
    const my = dy + VOMIT_MOUTH.y;
    const floor = Math.round(p.y + p.h);
    // 口から前へ飛び出して、体の前を落ちていく
    const reach = 10;
    const n = Math.max(0, Math.floor((floor - my) / 2));
    let lastX = mx;
    for (let i = 0; i < n; i++) {
      const yy = my + i * 2;
      const xx = mx + p.facing * Math.min(reach, i * 1.6) + Math.sin(this.t * 22 + i * 0.9) * 0.7;
      lastX = xx;
      ctx.fillStyle = `hsl(${((i * 28 - this.t * 700) % 360) + 360}, 100%, 62%)`;
      ctx.fillRect(Math.round(xx) - 1, yy, 3, 2);
    }
    // 足元の水たまり（だんだん広がる）
    const pw = Math.round(6 + k * 14);
    const px = Math.round(lastX - pw / 2);
    const cols = ['#ff5a5a', '#ffb347', '#ffe066', '#7dff9a', '#6ec8ff', '#b58cff'];
    for (let i = 0; i < cols.length; i++) {
      ctx.fillStyle = cols[(i + Math.floor(this.t * 10)) % cols.length]!;
      ctx.fillRect(px + Math.round((i * pw) / cols.length), floor - 2, Math.ceil(pw / cols.length), 2);
    }
  }

  /** ゼミ発表（3年）：スライド画面の頭とスーツの体。溜めてから質問弾を飛ばす */
  private drawZemi(e: Enemy, x: number, y: number): void {
    const ctx = this.ctx;
    const charging = e.charge > 0;
    const jitter = charging ? Math.sin(this.t * 60) * 1.2 : 0;
    const cx = Math.round(x + jitter);
    const step = charging ? 0 : Math.floor(e.t * 5) % 2;
    // 脚
    ctx.fillStyle = '#1a1626';
    ctx.fillRect(cx - 5, y - 9, 4, 9 - step);
    ctx.fillRect(cx + 1, y - 9, 4, 8 + step);
    ctx.fillStyle = '#2c354f';
    ctx.fillRect(cx - 4, y - 9, 2, 7 - step);
    ctx.fillRect(cx + 2, y - 9, 2, 6 + step);
    ctx.fillStyle = '#1d1d24';
    ctx.fillRect(cx - 5, y - 2 + (step ? -1 : 0), 4, 2);
    ctx.fillRect(cx + 1, y - 2, 4, 2);
    // 体（スーツ＋ネクタイ）
    ctx.fillStyle = '#1a1626';
    ctx.fillRect(cx - 8, y - 19, 16, 11);
    ctx.fillStyle = '#33466b';
    ctx.fillRect(cx - 7, y - 18, 14, 9);
    // 白シャツと赤いネクタイ
    ctx.fillStyle = '#f4f6fa';
    ctx.fillRect(cx - 2, y - 18, 4, 6);
    ctx.fillStyle = '#d93848';
    ctx.fillRect(cx - 1, y - 17, 2, 6);
    // 指示棒 / マイクを持つ腕
    const armX = cx + e.dir * 7;
    ctx.fillStyle = '#33466b';
    ctx.fillRect(armX - 1, y - 17, 3, 5);
    ctx.fillStyle = charging ? '#ff5e7a' : '#d8dde8';
    ctx.fillRect(armX + e.dir * 2, y - 17, e.dir * (charging ? 6 : 4), 1);
    // 頭＝発表スライド画面
    const hw = 18;
    const hh = 14;
    const hx = cx - hw / 2;
    const hy = y - e.h - 2;
    ctx.fillStyle = '#1a1626';
    ctx.fillRect(hx - 1, hy - 1, hw + 2, hh + 2);
    ctx.fillStyle = charging ? '#fff0f4' : '#f7f9fc';
    ctx.fillRect(hx, hy, hw, hh);
    // スライドのヘッダー帯
    ctx.fillStyle = charging ? '#c9325c' : '#2f5d8a';
    ctx.fillRect(hx, hy, hw, 3);
    // スライドの中の棒グラフ（時間とともに伸び縮み）
    const pulse = Math.sin(e.t * 4);
    ctx.fillStyle = '#5c9ce6';
    ctx.fillRect(hx + 2, hy + 9, 3, 4);
    ctx.fillStyle = '#73c98d';
    ctx.fillRect(hx + 6, hy + 7 + (pulse > 0 ? 0 : 1), 3, 6 - (pulse > 0 ? 0 : 1));
    ctx.fillStyle = '#f28b50';
    ctx.fillRect(hx + 10, hy + 5, 3, 8);
    // 右側の赤いレーザーポインター
    ctx.fillStyle = '#ff385c';
    ctx.fillRect(hx + 14, hy + 6 + Math.round(Math.sin(e.t * 7) * 2), 2, 2);
    // 予備動作のプレッシャー記号
    if (charging) {
      ctx.fillStyle = '#ffdf5c';
      ctx.font = `bold 9px ${FONT}`;
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = '#1a1626';
      ctx.strokeText('！？', cx, hy - 13);
      ctx.fillText('！？', cx, hy - 13);
    }
    // 名前
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 7px ${FONT}`;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#1a1626';
    ctx.strokeText('ゼミ発表', cx, hy - 6);
    ctx.fillText('ゼミ発表', cx, hy - 6);
  }

  /** 卒論モンスター（4年）：分厚い卒論の巨大な塊＋赤ペン。耐久 2 */
  private drawSotsuron(e: Enemy, x: number, y: number): void {
    const ctx = this.ctx;
    const charging = e.charge > 0;
    const hurt = e.hitFlash > 0;
    const wobble = hurt ? Math.sin(this.t * 80) * 2 : charging ? Math.sin(this.t * 50) * 1 : 0;
    const stomp = charging ? 0 : Math.abs(Math.sin(e.t * 4)) * 1.5;
    const cx = Math.round(x + wobble);
    const step = charging ? 0 : Math.floor(e.t * 4) % 2;
    // 脚（ドシドシ）
    ctx.fillStyle = '#1a1626';
    ctx.fillRect(cx - 11, y - 8, 7, 8 - step);
    ctx.fillRect(cx + 4, y - 8, 7, 7 + step);
    ctx.fillStyle = '#3a3240';
    ctx.fillRect(cx - 10, y - 7, 5, 5 - step);
    ctx.fillRect(cx + 5, y - 7, 5, 4 + step);
    // 本体＝分厚い卒論の束
    const bw = e.w;
    const bh = e.h - 7;
    const bx = cx - bw / 2;
    const by = Math.round(y - e.h - stomp);
    // 外枠
    ctx.fillStyle = '#1a1626';
    roundRect(ctx, bx - 1, by - 1, bw + 2, bh + 2, 3);
    // 白い原稿用紙（ダメージ直後は白フラッシュ）
    const flash = hurt && Math.floor(this.t * 30) % 2 === 0;
    ctx.fillStyle = flash ? '#ffffff' : '#f7f3e8';
    roundRect(ctx, bx, by, bw, bh, 2);
    // 紙の重なり（右側の厚みと下端の層）
    ctx.fillStyle = '#d9d1be';
    ctx.fillRect(bx + 5, by + bh - 3, bw - 6, 2);
    ctx.fillRect(bx + bw - 3, by + 2, 2, bh - 4);
    ctx.fillStyle = '#c4baa3';
    for (let py = by + 5; py < by + bh - 4; py += 5) {
      ctx.fillRect(bx + bw - 3, py, 2, 1);
    }
    // 左端の黒い製本テープ（背表紙）
    ctx.fillStyle = '#252330';
    ctx.fillRect(bx, by, 6, bh);
    ctx.fillStyle = '#474359';
    ctx.fillRect(bx + 1, by + 2, 1, bh - 4);
    // 睨む目（HP が減るとより赤く怒る）
    const eyeY = by + 7;
    const eyeShift = e.dir * 2;
    ctx.fillStyle = '#1a1626';
    ctx.fillRect(cx - 6 + eyeShift, eyeY, 5, 4);
    ctx.fillRect(cx + 3 + eyeShift, eyeY, 5, 4);
    ctx.fillStyle = e.hp < e.maxHp || charging ? '#ff334b' : '#d92638';
    ctx.fillRect(cx - 5 + eyeShift, eyeY + 1, 3, 2);
    ctx.fillRect(cx + 4 + eyeShift, eyeY + 1, 3, 2);
    // 眉（怒り）
    ctx.fillStyle = '#1a1626';
    ctx.fillRect(cx - 6 + eyeShift, eyeY - 1, 4, 1);
    ctx.fillRect(cx + 4 + eyeShift, eyeY - 1, 4, 1);
    // タイトル「卒論」
    ctx.fillStyle = '#2b2433';
    ctx.font = `bold 10px ${FONT}`;
    ctx.fillText('卒論', cx + 2, by + 20);
    // ダメージが入っているときは赤ペンの修正線が入る
    if (e.hp < e.maxHp) {
      ctx.strokeStyle = '#e62e42';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(bx + 8, by + 25);
      ctx.lineTo(bx + bw - 4, by + 14);
      ctx.moveTo(bx + 10, by + 14);
      ctx.lineTo(bx + bw - 6, by + 27);
      ctx.stroke();
    }
    // 手に持つ巨大な赤ペン（溜め中は振りかぶる）
    ctx.save();
    const penX = cx + e.dir * (bw / 2 + 1);
    const penY = by + 16;
    ctx.translate(penX, penY);
    const angle = charging ? e.dir * -1.05 : e.dir * 0.35 + Math.sin(e.t * 4) * 0.08;
    ctx.rotate(angle);
    ctx.fillStyle = '#1a1626';
    ctx.fillRect(-3, -13, 6, 20);
    ctx.fillStyle = charging ? '#ff4757' : '#d92b3a';
    ctx.fillRect(-2, -12, 4, 14);
    ctx.fillStyle = '#fff3f3';
    ctx.fillRect(-2, -8, 4, 2);
    // ペン先
    ctx.fillStyle = '#ff6b7a';
    ctx.fillRect(-1, 2, 2, 4);
    ctx.restore();
    // 頭上の HP ドット（耐久 2 が一目でわかる）
    for (let i = 0; i < e.maxHp; i++) {
      const dx = cx - ((e.maxHp - 1) * 7) / 2 + i * 7;
      ctx.fillStyle = '#1a1626';
      ctx.fillRect(dx - 3, by - 14, 6, 4);
      ctx.fillStyle = i < e.hp ? '#ff4d5a' : '#555466';
      ctx.fillRect(dx - 2, by - 13, 4, 2);
    }
    // 名前
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 7px ${FONT}`;
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = '#1a1626';
    ctx.strokeText(charging ? '要修正！' : '卒論モンスター', cx, by - 6);
    ctx.fillText(charging ? '要修正！' : '卒論モンスター', cx, by - 6);
  }

  /** 敵が飛ばす弾（質問弾・赤ペン添削） */
  private drawProjectiles(game: Game): void {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const q of game.projectiles) {
      const cx = Math.round(q.x + q.w / 2);
      const cy = Math.round(q.y + q.h / 2);
      if (q.kind === 'question') {
        // 質問弾：プレッシャーを帯びた吹き出し
        const pad = q.label.length > 2 ? 12 : 7;
        const bw = pad * 2;
        const bh = 12;
        const glow = 0.25 + 0.15 * Math.sin(this.t * 14);
        ctx.fillStyle = `rgba(148,118,255,${glow})`;
        roundRect(ctx, cx - bw / 2 - 2, cy - bh / 2 - 2, bw + 4, bh + 4, 5);
        ctx.fillStyle = '#251a4a';
        roundRect(ctx, cx - bw / 2 - 1, cy - bh / 2 - 1, bw + 2, bh + 2, 4);
        ctx.fillStyle = '#fff9ff';
        roundRect(ctx, cx - bw / 2, cy - bh / 2, bw, bh, 3);
        // 吹き出しのしっぽ（進行方向の後ろ側）
        const tailDir = q.vx >= 0 ? -1 : 1;
        ctx.fillStyle = '#fff9ff';
        ctx.fillRect(cx + tailDir * (bw / 2), cy, 2, 2);
        ctx.fillStyle = '#5a2ca0';
        ctx.font = `bold 6px ${FONT}`;
        ctx.fillText(q.label, cx, cy + 0.5);
      } else {
        // 赤ペン添削弾：回転しながら降ってくる赤い添削札
        const spin = Math.sin(this.t * 10 + q.x * 0.05) * 0.22;
        // 赤インクの残像
        ctx.fillStyle = 'rgba(255,68,85,0.45)';
        ctx.fillRect(Math.round(cx - q.vx * 0.03) - 2, Math.round(cy - q.vy * 0.03) - 2, 4, 4);
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(spin);
        const bw = q.label.length > 1 ? 26 : 14;
        const bh = 12;
        ctx.fillStyle = '#4a0d16';
        roundRect(ctx, -bw / 2 - 1, -bh / 2 - 1, bw + 2, bh + 2, 3);
        ctx.fillStyle = '#ff3b4f';
        roundRect(ctx, -bw / 2, -bh / 2, bw, bh, 2);
        ctx.fillStyle = '#fff5f5';
        ctx.fillRect(-bw / 2 + 1, -bh / 2 + 1, bw - 2, bh - 2);
        ctx.strokeStyle = '#e02438';
        ctx.lineWidth = 1;
        ctx.strokeRect(-bw / 2 + 1.5, -bh / 2 + 1.5, bw - 3, bh - 3);
        ctx.fillStyle = '#d61c30';
        ctx.font = `bold 6px ${FONT}`;
        ctx.fillText(q.label, 0, 0.5);
        ctx.restore();
      }
    }
  }

  private drawPlayer(p: Player): void {
    const ctx = this.ctx;
    let pose: PlayerPose;
    if (p.vomiting > 0) pose = 'vomit';
    else if (p.climbing) pose = 'climb';
    else if (p.carrying) pose = p.onGround && p.runTime > 0 && Math.floor(p.runTime * 10) % 2 === 0 ? 'carryRun' : 'carry';
    else if (!p.onGround) pose = p.vy < 0 ? 'jump' : 'fall';
    else if (p.runTime > 0) pose = RUN_CYCLE[Math.floor(p.runTime * 12) % RUN_CYCLE.length]!;
    else pose = Math.floor(this.t * 2) % 2 === 0 ? 'stand' : 'idle2';
    const set = this.sprites[pose];
    const img = p.canDash ? set.normal : set.tired;
    // スタミナが少ないと点滅
    if (p.climbing && p.stamina < P.stamina * 0.3 && Math.floor(this.t * 12) % 2 === 0) ctx.globalAlpha = 0.55;
    // 被弾後の無敵中は点滅（吐いているあいだは点滅させない）
    if (p.invuln > 0 && p.vomiting <= 0 && Math.floor(this.t * 16) % 2 === 0) ctx.globalAlpha = 0.3;
    const dx = Math.round(p.x + p.w / 2);
    // 絵の足元（いちばん下の行）を当たり判定の足元にそろえる
    const dy = Math.round(p.y + p.h - PLAYER_ROWS);
    ctx.save();
    ctx.translate(dx, dy);
    if (p.drunk > 0 && p.vomiting <= 0) {
      // 酔っている：足元を中心に、左右にゆらゆら傾く
      ctx.translate(0, PLAYER_ROWS);
      ctx.rotate(Math.sin(this.t * 3.1) * 0.12);
      ctx.translate(0, -PLAYER_ROWS);
    }
    if (p.facing < 0) ctx.scale(-1, 1);
    const ox = -Math.floor(PLAYER_SPRITE_W / 2);
    if (p.buzz > 0) {
      // 酒で光っている：縁取りを虹色にして、まわりもぼんやり光らせる
      this.drawRainbowEdge(set.mask, ox, 0);
      ctx.drawImage(p.canDash ? set.bareNormal : set.bareTired, ox, 0);
    } else {
      ctx.drawImage(img, ox, 0);
    }
    ctx.restore();
    ctx.globalAlpha = 1;
    if (p.vomiting > 0) this.drawVomit(p, dx, dy);
    if (p.drunk > 0 && p.vomiting <= 0) {
      // ときどき「ヒック」
      const ph = this.t % 1.7;
      if (ph < 0.7) {
        ctx.globalAlpha = 1 - ph / 0.7;
        ctx.fillStyle = '#ffd0e0';
        ctx.strokeStyle = '#1a1626';
        ctx.lineWidth = 2;
        ctx.font = `bold 7px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeText('ヒック', dx + 9, dy - ph * 8);
        ctx.fillText('ヒック', dx + 9, dy - ph * 8);
        ctx.globalAlpha = 1;
      }
    }
  }

  private drawParticles(game: Game): void {
    const ctx = this.ctx;
    for (const q of game.particles) {
      const a = Math.max(0, Math.min(1, q.life / q.maxLife * 1.5));
      if (q.text) {
        ctx.globalAlpha = a;
        ctx.font = `bold 9px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 3;
        ctx.strokeStyle = '#1a1626';
        ctx.strokeText(q.text, q.x, q.y);
        ctx.fillStyle = q.color;
        ctx.fillText(q.text, q.x, q.y);
      } else {
        ctx.globalAlpha = a;
        ctx.fillStyle = q.color;
        ctx.fillRect(Math.round(q.x - q.size / 2), Math.round(q.y - q.size / 2), q.size, q.size);
      }
    }
    ctx.globalAlpha = 1;
  }

  // ───────────── HUD ─────────────

  // ───────────── 就活の面接 ─────────────

  drawInterview(iv: Interview, touch: boolean, dt: number): void {
    this.t += dt;
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const w = ctx.canvas.width / this.dpr;
    const h = ctx.canvas.height / this.dpr;
    const share = drawInterviewScene(ctx, iv, { w, h, t: this.t, touch, share: !this.hideShare, hero: this.sprites.stand.normal });
    this.shareButton = this.hideShare ? null : share;
    ctx.restore();
  }

  // ───────────── 展示用の体験モード ─────────────

  private overlayBegin(): { w: number; h: number } {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sw = ctx.canvas.width / this.dpr;
    const sh = ctx.canvas.height / this.dpr;
    const k = clamp(Math.min(sw / 560, sh / 330), 1, 1.8);
    ctx.scale(k, k);
    ctx.textBaseline = 'middle';
    return { w: sw / k, h: sh / k };
  }

  /** ステージ選択の左上に「体験モード」と「データリセット」ボタン */
  drawKioskBadge(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.textBaseline = 'middle';
    const x = 8 + this.safe.left;
    ctx.fillStyle = 'rgba(0,120,170,0.85)';
    roundRect(ctx, x, 8, 96, 22, 11);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillText('体験モード', x + 48, 19.5);
    // データリセット（1 ボタンで成績を消して最初から）
    const r = { x, y: 36, w: 96, h: 26 };
    ctx.fillStyle = 'rgba(200,50,60,0.92)';
    roundRect(ctx, r.x, r.y, r.w, r.h, 13);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('データリセット', r.x + r.w / 2, r.y + r.h / 2 + 1);
    ctx.restore();
    this.menuButtons.reset = r;
  }

  /** 体験モードにする／解除するかの確認 */
  drawKioskAsk(mode: 'on' | 'off', touch: boolean): void {
    const ctx = this.ctx;
    const sw = ctx.canvas.width / this.dpr;
    const { w, h } = this.overlayBegin();
    const k = sw / w;
    ctx.fillStyle = 'rgba(10,8,20,0.7)';
    ctx.fillRect(0, 0, w, h);
    const cw = Math.min(400, w - 40);
    const chh = 190;
    const x = w / 2 - cw / 2;
    const y = h / 2 - chh / 2;
    ctx.fillStyle = '#fbf7ec';
    roundRect(ctx, x, y, cw, chh, 14);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#2c3a5a';
    ctx.font = `bold 19px ${FONT}`;
    ctx.fillText(mode === 'on' ? '体験モードにしますか？' : '体験モードを解除しますか？', w / 2, y + 36);
    ctx.fillStyle = '#5a5668';
    ctx.font = `12px ${FONT}`;
    const note =
      mode === 'on'
        ? ['展示用のモードです。50 秒操作がないと、', '成績を消してステージ選択に戻ります']
        : ['無操作で戻る機能を止めて、', 'ふだんの遊び方に戻します'];
    note.forEach((l, i) => ctx.fillText(l, w / 2, y + 68 + i * 18));
    const bw = 130;
    const bh = 38;
    const by = y + chh - bh - 18;
    const yes = { x: w / 2 - bw - 8, y: by, w: bw, h: bh };
    const no = { x: w / 2 + 8, y: by, w: bw, h: bh };
    ctx.fillStyle = '#e07a1f';
    roundRect(ctx, yes.x, yes.y, bw, bh, bh / 2);
    ctx.fillStyle = '#d8d4e0';
    roundRect(ctx, no.x, no.y, bw, bh, bh / 2);
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText(touch ? 'はい' : 'はい (Enter)', yes.x + bw / 2, by + bh / 2 + 1);
    ctx.fillStyle = '#3a3646';
    ctx.fillText(touch ? 'いいえ' : 'いいえ (Esc)', no.x + bw / 2, by + bh / 2 + 1);
    ctx.restore();
    const toScreen = (r: ShareRect) => ({ x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k });
    this.kioskButtons = { yes: toScreen(yes), no: toScreen(no) };
  }

  /** 「まだプレイしていますか？」（残り秒数つき） */
  drawIdleWarning(left: number, touch: boolean): void {
    const ctx = this.ctx;
    const { w, h } = this.overlayBegin();
    ctx.fillStyle = 'rgba(10,8,20,0.55)';
    ctx.fillRect(0, 0, w, h);
    const cw = Math.min(420, w - 40);
    const chh = 150;
    const x = w / 2 - cw / 2;
    const y = h / 2 - chh / 2;
    ctx.fillStyle = '#fff6d6';
    roundRect(ctx, x, y, cw, chh, 14);
    ctx.strokeStyle = '#e0a01f';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(x, y, cw, chh, 14);
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7a4a00';
    ctx.font = `bold 21px ${FONT}`;
    ctx.fillText('⚠ まだプレイしていますか？', w / 2, y + 38);
    ctx.fillStyle = '#3a3646';
    ctx.font = `14px ${FONT}`;
    ctx.fillText(`操作がないと、あと ${left} 秒でタイトルに戻ります`, w / 2, y + 76);
    ctx.fillStyle = '#7a7686';
    ctx.font = `12px ${FONT}`;
    ctx.fillText(touch ? '画面をタッチすると続けられます' : 'どれかキーを押すと続けられます', w / 2, y + 108);
    ctx.restore();
  }

  // ───────────── キー設定 ─────────────

  /** row: 0..6 が操作、7 が下のボタン。col: 0・1（キー 1・キー 2 / 初期設定・閉じる） */
  drawKeybind(ui: { row: number; col: number; waiting: boolean; message: string }): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sw = ctx.canvas.width / this.dpr;
    const sh = ctx.canvas.height / this.dpr;
    ctx.fillStyle = 'rgba(10,8,20,0.78)';
    ctx.fillRect(0, 0, sw, sh);
    const k = clamp(Math.min(sw / 560, sh / 380), 0.7, 1.8);
    ctx.scale(k, k);
    const w = sw / k;
    const h = sh / k;
    const cw = Math.min(470, w - 30);
    const ch = Math.min(360, h - 20);
    const x = w / 2 - cw / 2;
    const y = h / 2 - ch / 2;
    ctx.fillStyle = '#fbf7ec';
    roundRect(ctx, x, y, cw, ch, 14);
    ctx.fillStyle = '#2c3a5a';
    ctx.beginPath();
    ctx.roundRect(x, y, cw, 36, [14, 14, 0, 0]);
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffcf33';
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('⌨ キー設定', x + 16, y + 19);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#c8d0e0';
    ctx.font = `11px ${FONT}`;
    ctx.fillText('クリックしてからキーを押すと変更', x + cw - 16, y + 19);

    const hits: typeof this.keybindHits = { slots: [], reset: null, close: null };
    const toScreen = (r: ShareRect): ShareRect => ({ x: r.x * k, y: r.y * k, w: r.w * k, h: r.h * k });
    const binds = getBinds();
    const top = y + 46;
    const rowH = Math.min(32, (ch - 46 - 84) / ACTIONS.length);
    const labelW = cw * 0.34;
    const slotW = (cw - 32 - labelW - 12) / 2;
    // 見出し
    ctx.fillStyle = '#8a8698';
    ctx.font = `11px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('キー 1', x + 16 + labelW + slotW / 2, top - 2);
    ctx.fillText('キー 2', x + 16 + labelW + 12 + slotW * 1.5, top - 2);
    ACTIONS.forEach((a, i) => {
      const ry = top + 8 + i * rowH;
      ctx.textAlign = 'left';
      ctx.fillStyle = '#2a2a33';
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText(a.label, x + 18, ry + rowH / 2 - 1);
      for (const col of [0, 1] as const) {
        const r = { x: x + 16 + labelW + col * (slotW + 12), y: ry + 2, w: slotW, h: rowH - 6 };
        const sel = ui.row === i && ui.col === col;
        const wait = sel && ui.waiting;
        ctx.fillStyle = wait ? '#ffcf33' : sel ? '#2c3a5a' : '#e6e2ee';
        roundRect(ctx, r.x, r.y, r.w, r.h, 7);
        ctx.fillStyle = wait ? '#2a2a33' : sel ? '#ffffff' : '#2a2a33';
        ctx.textAlign = 'center';
        ctx.font = `bold 13px ${FONT}`;
        ctx.fillText(wait ? 'キーを押してね…' : keyName(binds[a.id][col]), r.x + r.w / 2, r.y + r.h / 2 + 1);
        hits.slots.push({ row: i, col, r: toScreen(r) });
      }
    });
    // メッセージ
    const by = y + ch - 44;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#b8641e';
    ctx.font = `12px ${FONT}`;
    ctx.fillText(
      ui.message || (ui.waiting ? 'Esc で取り消し・Backspace で空にする' : '↑↓←→ でえらんで Enter で変更・Esc で閉じる'),
      w / 2,
      by - 14,
    );
    // 下のボタン
    const bw = 150;
    const bh = 32;
    const reset = { x: w / 2 - bw - 8, y: by, w: bw, h: bh };
    const close = { x: w / 2 + 8, y: by, w: bw, h: bh };
    const selReset = ui.row === ACTIONS.length && ui.col === 0;
    const selClose = ui.row === ACTIONS.length && ui.col === 1;
    ctx.fillStyle = selReset ? '#2c3a5a' : '#d8d4e0';
    roundRect(ctx, reset.x, reset.y, bw, bh, bh / 2);
    ctx.fillStyle = selClose ? '#c25e0c' : '#e07a1f';
    roundRect(ctx, close.x, close.y, bw, bh, bh / 2);
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillStyle = selReset ? '#ffffff' : '#3a3646';
    ctx.fillText('初期設定に戻す', reset.x + bw / 2, by + bh / 2 + 1);
    ctx.fillStyle = '#ffffff';
    ctx.fillText('閉じる', close.x + bw / 2, by + bh / 2 + 1);
    if (selClose || selReset) {
      ctx.strokeStyle = '#2c3a5a';
      ctx.lineWidth = 2;
      ctx.beginPath();
      const r = selReset ? reset : close;
      ctx.roundRect(r.x - 3, r.y - 3, r.w + 6, r.h + 6, (bh + 6) / 2);
      ctx.stroke();
    }
    hits.reset = toScreen(reset);
    hits.close = toScreen(close);
    this.keybindHits = hits;
    ctx.restore();
  }

  // ───────────── 遊び方（はじめて 1 年を遊ぶときの 2 ページ） ─────────────

  drawHowto(page: number, touch: boolean): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sw = ctx.canvas.width / this.dpr;
    const sh = ctx.canvas.height / this.dpr;
    ctx.fillStyle = 'rgba(16,14,30,0.72)';
    ctx.fillRect(0, 0, sw, sh);
    // 大きい画面（PC）では、画面に合わせて大きく見せる
    const k = clamp(Math.min(sw / 560, sh / 330), 1, 1.8);
    ctx.scale(k, k);
    const w = sw / k;
    const h = sh / k;
    const cw = Math.min(440, w - 40);
    const tip = page === 0 ? 26 : 0;
    const chh = Math.min(260 + tip, h - 36);
    const x = w / 2 - cw / 2;
    const y = h / 2 - chh / 2;
    ctx.fillStyle = '#fbf7ec';
    roundRect(ctx, x, y, cw, chh, 14);
    ctx.fillStyle = '#2c3a5a';
    ctx.beginPath();
    ctx.roundRect(x, y, cw, 38, [14, 14, 0, 0]);
    ctx.fill();
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffcf33';
    ctx.font = `bold 17px ${FONT}`;
    ctx.fillText(page === 0 ? 'あそびかた　操作' : 'あそびかた　ルール', x + 18, y + 20);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText(`${page + 1} / 2`, x + cw - 18, y + 20);

    const rows: [string, string][] =
      page === 0
        ? touch
          ? [['左の十字キー', '移動'], ['A', 'ジャンプ'], ['B', 'ダッシュ'], ['X', 'つかむ・投げる']]
          : [
              [`${keyName(getBinds().left[0] ?? getBinds().left[1])} / ${keyName(getBinds().right[0] ?? getBinds().right[1])}`, '移動'],
              [keysText('jump'), 'ジャンプ'],
              [keysText('dash'), 'ダッシュ'],
              [keysText('grab'), 'つかむ・投げる'],
            ]
        : [['コイン', '単位。「必」のコインは必修'], ['敵・転落', '単位と GPA がダウン'], ['ゴール', '必修をそろえてゴールで進級'], ['目標', '4年間で124単位、そして卒業！']];
    const rowH = Math.min(36, (chh - 38 - 62 - tip) / rows.length);
    const keyW = page === 0 ? 118 : 92;
    rows.forEach(([k, v], i) => {
      const ry = y + 50 + i * rowH;
      ctx.fillStyle = page === 0 ? '#2c3a5a' : '#127a84';
      roundRect(ctx, x + 20, ry, keyW, rowH - 7, 7);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText(k, x + 20 + keyW / 2, ry + (rowH - 7) / 2 + 1);
      ctx.fillStyle = '#2a2a33';
      ctx.textAlign = 'left';
      ctx.font = `15px ${FONT}`;
      ctx.fillText(v, x + 32 + keyW, ry + (rowH - 7) / 2 + 1);
    });

    // 次へ（最後のページは「はじめる」）
    const bw = 150;
    const bh = 34;
    const bx = x + cw / 2 - bw / 2;
    const by = y + chh - bh - 14;
    if (tip) {
      ctx.fillStyle = '#b8641e';
      ctx.textAlign = 'center';
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText('💡 エビデンス・エナジー・メガビタは、つかんで敵に投げられる！', x + cw / 2, by - 16);
    }
    ctx.fillStyle = '#e07a1f';
    roundRect(ctx, bx, by, bw, bh, bh / 2);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText(page === 0 ? '次へ ▶' : 'はじめる ▶', bx + bw / 2, by + bh / 2 + 1);
    if (!touch) {
      ctx.fillStyle = '#8a8698';
      ctx.font = `11px ${FONT}`;
      ctx.textAlign = 'right';
      ctx.fillText('Space・Enter', x + cw - 16, by + bh / 2 + 1);
    }
    ctx.restore();
  }

  // ───────────── ステージ選択 ─────────────

  /** 次に描くとき、カメラを主人公の位置へ一気に合わせる */
  resetCamera(): void {
    this.cam.ready = false;
  }

  drawSelect(sel: StageSelect, touch: boolean, dt: number): void {
    this.t += dt;
    this.shareButton = null;
    this.menuButtons = { howto: null, reset: null, keys: null };
    const ctx = this.ctx;
    const cw = ctx.canvas.width;
    const ch = ctx.canvas.height;
    ctx.imageSmoothingEnabled = false;
    // 背景はキャンパスをゆっくり流す
    this.cam.x += dt * 14;
    this.cam.y = 168;
    this.bgOffsetY = 0;
    this.drawCampusSpring(cw, ch);
    ctx.save();
    ctx.setTransform(this.scale, 0, 0, this.scale, -this.cam.x * this.scale, -this.cam.y * this.scale);
    this.drawPetals();
    ctx.restore();

    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const w = cw / this.dpr;
    const h = ch / this.dpr;
    ctx.fillStyle = 'rgba(22,20,42,0.45)';
    ctx.fillRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    // タイトル
    const compact = h < 440;
    const titleY = Math.max(24, h * 0.1);
    ctx.font = `bold ${compact ? 22 : 26}px ${FONT}`;
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#16142a';
    ctx.strokeText('GPA V', w / 2, titleY);
    ctx.fillStyle = '#ffcf33';
    ctx.fillText('GPA V', w / 2, titleY);
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillStyle = '#ffffff';
    ctx.fillText('ステージをえらぶ', w / 2, titleY + (compact ? 20 : 24));

    // 通算 GPA・合計単位パネル（未履修でも常時表示）
    const panelW = Math.min(390, w - 32);
    const panelH = compact ? 38 : 46;
    const panelX = w / 2 - panelW / 2;
    const panelY = titleY + (compact ? 32 : 38);
    this.drawSelectGpaPanel(sel, panelX, panelY, panelW, panelH);

    // カード
    const left = this.safe.left + 16;
    const right = w - this.safe.right - 16;
    const n = STAGES.length;
    const gap = 10;
    // 1 年のカードの左に「あそびかた」ボタンを置く（左右対称に場所をあける）
    const helpW = 58;
    const cardW = Math.min(124, (right - left - 2 * (helpW + gap) - gap * (n - 1)) / n);
    const heroSpace = compact ? 68 : 78;
    const maxCardH = Math.max(106, h - (panelY + panelH + heroSpace) - 38);
    const cardH = Math.min(150, h * 0.44, maxCardH);
    const totalW = cardW * n + gap * (n - 1);
    const x0 = (left + right) / 2 - totalW / 2;
    const y0 = Math.max(panelY + panelH + heroSpace, h * 0.55 - cardH / 2 + 6);
    this.selectCards = [];
    STAGES.forEach((stage, i) => {
      const selected = i === sel.cursor;
      const unlocked = isUnlocked(stage, sel.progress);
      const rec = sel.progress.records[stage.id];
      let x = x0 + i * (cardW + gap);
      const lift = selected ? 6 + Math.sin(this.t * 4) * 2 : 0;
      if (selected && sel.shake > 0) x += Math.sin(sel.shake * 60) * 4;
      const y = y0 - lift;
      this.selectCards.push({ index: i, x, y, w: cardW, h: cardH });

      // 札
      ctx.fillStyle = selected ? '#ffcf33' : 'rgba(22,20,42,0.6)';
      roundRect(ctx, x - 3, y - 3, cardW + 6, cardH + 6, 12);
      ctx.fillStyle = !unlocked ? '#5d5a6e' : '#fbf8ec';
      roundRect(ctx, x, y, cardW, cardH, 10);
      // 上の帯
      ctx.fillStyle = !unlocked ? '#46435a' : '#2c5f8a';
      ctx.beginPath();
      ctx.roundRect(x, y, cardW, 34, [10, 10, 0, 0]);
      ctx.fill();
      ctx.fillStyle = unlocked ? '#ffffff' : '#a9a6b8';
      ctx.font = `bold 20px ${FONT}`;
      ctx.fillText(stage.name, x + cardW / 2, y + 18);

      const cx = x + cardW / 2;
      const cy = y + 34 + (cardH - 34) / 2;
      if (!unlocked) {
        this.drawLock(cx, cy - 12);
        ctx.fillStyle = '#d8d5e6';
        ctx.font = `bold 10px ${FONT}`;
        const hint = unlockHint(stage).replace(/で解放$/, '');
        ctx.fillText(hint, cx, cy + 22);
        ctx.fillText('で解放', cx, cy + 36);
      } else if (rec) {
        // いちばん良い成績：GPA と単位
        ctx.fillStyle = '#8a8598';
        ctx.font = `bold 10px ${FONT}`;
        ctx.fillText('GPA', cx, cy - 26);
        ctx.fillStyle = rec.gpa >= 3 ? '#c0392b' : '#2a2a33';
        ctx.font = `bold 26px ${FONT}`;
        ctx.fillText(formatGpa(rec.gpa), cx, cy - 6);
        ctx.font = `bold 12px ${FONT}`;
        if (rec.requiredOk) {
          ctx.fillStyle = '#2f5d8a';
          ctx.fillText(`${rec.credits}単位`, cx, cy + 22);
        } else {
          ctx.fillStyle = '#d42f2f';
          ctx.fillText('必修不足', cx, cy + 22);
        }
      } else {
        ctx.fillStyle = '#8a8598';
        ctx.font = `bold 13px ${FONT}`;
        ctx.fillText('未履修', cx, cy - 6);
      }
      if (unlocked && !stage.ready) {
        ctx.fillStyle = 'rgba(210,58,58,0.9)';
        roundRect(ctx, cx - 26, y + 40, 52, 16, 8);
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold 10px ${FONT}`;
        ctx.fillText('準備中', cx, y + 48);
      }
      // 選んでいるカードの上に主人公
      if (selected) {
        const img = this.sprites[(Math.floor(this.t * 2) % 2 === 0) ? 'stand' : 'jump'].normal;
        const k = 2;
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(img, cx - (img.width * k) / 2, y - img.height * k - 6, img.width * k, img.height * k);
      }
    });

    // あそびかた（操作説明）ボタンと、キー設定ボタン（キーボードで遊んでいるとき）
    {
      const colH = Math.min(cardH, 140);
      const colY = y0 + cardH / 2 - colH / 2;
      const bx = x0 - gap - helpW;
      const oneH = touch ? Math.min(92, cardH * 0.7) : (colH - 8) / 2;
      const r = { x: bx, y: touch ? y0 + cardH / 2 - oneH / 2 : colY, w: helpW, h: oneH };
      const iconY = touch ? r.y + r.h * 0.34 : r.y + r.h * 0.36;
      ctx.fillStyle = 'rgba(18,122,132,0.92)';
      roundRect(ctx, r.x, r.y, r.w, r.h, 12);
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(r.x + r.w / 2, iconY, touch ? 13 : 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#127a84';
      ctx.font = `bold ${touch ? 17 : 13}px ${FONT}`;
      ctx.fillText('?', r.x + r.w / 2, iconY + 1);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 11px ${FONT}`;
      if (touch) {
        ctx.fillText('あそび', r.x + r.w / 2, r.y + r.h * 0.66);
        ctx.fillText('かた', r.x + r.w / 2, r.y + r.h * 0.66 + 14);
      } else ctx.fillText('あそびかた', r.x + r.w / 2, r.y + r.h * 0.76);
      this.menuButtons.howto = r;
      if (!touch) {
        const k = { x: bx, y: colY + oneH + 8, w: helpW, h: oneH };
        ctx.fillStyle = 'rgba(60,70,110,0.92)';
        roundRect(ctx, k.x, k.y, k.w, k.h, 12);
        ctx.fillStyle = '#ffffff';
        ctx.font = `bold 18px ${FONT}`;
        ctx.fillText('⌨', k.x + k.w / 2, k.y + k.h * 0.38);
        ctx.font = `bold 11px ${FONT}`;
        ctx.fillText('キー設定', k.x + k.w / 2, k.y + k.h * 0.76);
        this.menuButtons.keys = k;
      }
    }

    // お知らせ
    if (sel.notice) {
      const a = Math.min(1, (3 - sel.notice.t) / 0.4);
      ctx.globalAlpha = Math.max(0, a);
      ctx.font = `bold 14px ${FONT}`;
      const tw = ctx.measureText(sel.notice.text).width + 28;
      const ny = y0 + cardH + 24;
      ctx.fillStyle = 'rgba(22,20,42,0.85)';
      roundRect(ctx, w / 2 - tw / 2, ny - 14, tw, 28, 14);
      ctx.fillStyle = sel.notice.color;
      ctx.fillText(sel.notice.text, w / 2, ny);
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.font = `12px ${FONT}`;
      ctx.fillText(touch ? 'カードをタップしてスタート' : '← → でえらぶ ／ Space・A で決定', w / 2, Math.min(h - 18, y0 + cardH + 24));
    }
    ctx.restore();
  }

  /** ステージ選択画面の通算GPA・合計単位パネル */
  private drawSelectGpaPanel(sel: StageSelect, x: number, y: number, w: number, h: number): void {
    const ctx = this.ctx;
    const cg = cumulativeGpa(sel.progress);
    const credits = totalCredits(sel.progress);

    // 外枠＋成績表風の紙
    ctx.fillStyle = 'rgba(22,20,42,0.85)';
    roundRect(ctx, x - 3, y - 3, w + 6, h + 6, 12);
    ctx.fillStyle = '#fbf8ee';
    roundRect(ctx, x, y, w, h, 9);
    // 左端の紺帯
    ctx.fillStyle = '#2c5f8a';
    ctx.beginPath();
    ctx.roundRect(x, y, 8, h, [9, 0, 0, 9]);
    ctx.fill();

    const divX = x + Math.round(w * 0.62);

    // 左：通算GPA（数値＋4.0ゲージ）
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#6b6b78';
    ctx.font = `bold 10px ${FONT}`;
    ctx.fillText('通算 GPA', x + 18, y + h * 0.28);

    const gpaText = cg === null ? '--' : formatGpa(cg);
    ctx.fillStyle = cg === null ? '#8a8598' : cg >= 3 ? '#c0392b' : cg >= 2 ? '#2a2a33' : '#6b6b78';
    ctx.font = `bold ${h < 42 ? 18 : 22}px ${FONT}`;
    ctx.fillText(gpaText, x + 18, y + h * 0.68);

    // 4.00 メーター
    const barX = x + 84;
    const barW = Math.max(48, divX - barX - 14);
    const barH = 8;
    const barY = y + h * 0.68 - barH / 2;
    ctx.fillStyle = '#e4dfd0';
    roundRect(ctx, barX, barY, barW, barH, 4);
    if (cg !== null && cg > 0) {
      const ratio = clamp(cg / GRADING.gpaMax, 0, 1);
      ctx.fillStyle = cg >= 3 ? '#d9483b' : cg >= 2 ? '#2c7bb6' : '#8a8598';
      roundRect(ctx, barX, barY, Math.max(barH, barW * ratio), barH, 4);
    }
    ctx.fillStyle = '#8a8598';
    ctx.font = `bold 10px ${FONT}`;
    ctx.fillText(`/ ${formatGpa(GRADING.gpaMax)}`, barX, y + h * 0.28);

    // 区切り線
    ctx.fillStyle = '#ddd7c5';
    ctx.fillRect(divX, y + 7, 1.5, h - 14);

    // 右：合計単位
    const rx = divX + 14;
    ctx.fillStyle = '#6b6b78';
    ctx.font = `bold 10px ${FONT}`;
    ctx.fillText(sel.progress.graduated ? '合計単位（卒業）' : '合計単位', rx, y + h * 0.28);
    ctx.fillStyle = credits > 0 ? '#2f5d8a' : '#8a8598';
    ctx.font = `bold ${h < 42 ? 16 : 19}px ${FONT}`;
    ctx.fillText(`${credits}`, rx, y + h * 0.68);
    const numW = ctx.measureText(`${credits}`).width;
    ctx.fillStyle = '#6b6b78';
    ctx.font = `bold 11px ${FONT}`;
    ctx.fillText(` / ${PROMOTION.graduateCredits}`, rx + numW, y + h * 0.7);

    ctx.textAlign = 'center';
  }

  private drawLock(cx: number, cy: number): void {
    const ctx = this.ctx;
    ctx.strokeStyle = '#d8d5e6';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(cx, cy - 6, 8, Math.PI, 0);
    ctx.lineTo(cx + 8, cy);
    ctx.moveTo(cx - 8, cy);
    ctx.lineTo(cx - 8, cy - 6);
    ctx.stroke();
    ctx.fillStyle = '#d8d5e6';
    roundRect(ctx, cx - 12, cy, 24, 18, 3);
    ctx.fillStyle = '#5d5a6e';
    ctx.fillRect(cx - 1.5, cy + 6, 3, 6);
  }

  private drawHud(game: Game, w: number): void {
    const ctx = this.ctx;
    const safeL = this.safe.left;
    const safeR = this.safe.right;
    const x = 10 + safeL;
    ctx.fillStyle = 'rgba(20,18,32,0.55)';
    roundRect(ctx, x, 8, 316, 30, 8);
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    // 必修
    ctx.fillStyle = '#ffcf33';
    ctx.beginPath();
    ctx.arc(x + 18, 23, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#8a5a00';
    ctx.font = `bold 10px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.fillText('必', x + 18, 23.5);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff';
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText(`${game.requiredTaken}/${game.requiredTotal}`, x + 30, 23);
    // 単位（取った数 / ステージの全部）
    ctx.fillStyle = '#ffe680';
    ctx.fillRect(x + 70, 18, 7, 10);
    ctx.fillStyle = '#fff';
    ctx.fillText(`${game.creditsTaken}/${game.creditsTotal}`, x + 82, 23);
    // 被弾
    ctx.fillStyle = game.hits > 0 ? '#ff8a8a' : 'rgba(255,255,255,0.5)';
    ctx.font = `bold 12px ${FONT}`;
    ctx.fillText('被弾', x + 132, 23);
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText(`×${game.hits}`, x + 160, 23);
    const extra = [game.falls > 0 ? `転落×${game.falls}` : '', game.vomits > 0 ? `吐×${game.vomits}` : ''].filter(Boolean).join(' ');
    if (extra) {
      ctx.fillStyle = '#ff8a8a';
      ctx.font = `bold ${game.falls > 0 && game.vomits > 0 ? 9 : 12}px ${FONT}`;
      ctx.fillText(extra, x + 186, 23);
    }
    // タイム
    ctx.fillStyle = '#fff';
    ctx.fillText(formatTime(game.time), x + 252, 23);
    // 締め切りまでの残り時間
    if (game.deadline) {
      const left = game.deadlineLeft();
      const blink = left < 30 && Math.floor(this.t * 4) % 2 === 0;
      ctx.fillStyle = 'rgba(90,10,24,0.7)';
      roundRect(ctx, x, 42, 112, 22, 6);
      ctx.fillStyle = blink ? '#ffffff' : '#ff8a8a';
      ctx.font = `bold 11px ${FONT}`;
      ctx.fillText('締切まで', x + 8, 53);
      ctx.font = `bold 13px ${FONT}`;
      ctx.fillText(formatTime(Math.ceil(left * 10) / 10), x + 58, 53);
    }
    // ゴールの前に倒す敵の数
    const lock = game.level.goalLock;
    if (lock) {
      const total = game.goalLockTotal();
      const done = total - game.goalLockLeft();
      const lx = x + (game.deadline ? 118 : 0);
      ctx.fillStyle = done >= total ? 'rgba(20,90,50,0.75)' : 'rgba(20,18,32,0.7)';
      roundRect(ctx, lx, 42, 112, 22, 6);
      ctx.fillStyle = done >= total ? '#b8f5c8' : '#ffffff';
      ctx.font = `bold 11px ${FONT}`;
      ctx.fillText(done >= total ? `${lock.name} 撃破！` : `${lock.name} ${done}/${total}`, lx + 8, 53);
    }
    // ゴールに入れなかった：まん中にお知らせ
    if (lock && game.goalBlocked > 0 && game.phase === 'play') {
      const a = Math.min(1, game.goalBlocked / 0.4);
      ctx.globalAlpha = a;
      const msg = `${lock.name}を倒さないとゴールできないよ！`;
      ctx.font = `bold 15px ${FONT}`;
      const tw = ctx.measureText(msg).width + 30;
      ctx.fillStyle = 'rgba(90,10,24,0.88)';
      roundRect(ctx, w / 2 - tw / 2, 78, tw, 32, 10);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.fillText(msg, w / 2, 94);
      ctx.textAlign = 'left';
      ctx.globalAlpha = 1;
    }

    // 右上のボタン
    this.hudButtons = [];
    const r = 17;
    let bx = w - safeR - 12 - r;
    const buttons: HudButtonId[] = this.canFullscreen ? ['full', 'retry', 'menu'] : ['retry', 'menu'];
    for (const id of buttons) {
      this.hudButtons.push({ id, x: bx, y: 8 + r, r });
      ctx.fillStyle = 'rgba(20,18,32,0.55)';
      ctx.beginPath();
      ctx.arc(bx, 8 + r, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.fillStyle = '#fff';
      ctx.lineWidth = 2;
      if (id === 'menu') {
        // ステージ選択へ（3 本線）
        for (let i = -1; i <= 1; i++) ctx.fillRect(bx - 7, 8 + r + i * 5 - 1, 14, 2);
      } else if (id === 'retry') {
        ctx.beginPath();
        ctx.arc(bx, 8 + r, 7, -Math.PI * 0.3, Math.PI * 1.4);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(bx + 7, 8 + r - 9);
        ctx.lineTo(bx + 8, 8 + r - 2);
        ctx.lineTo(bx + 1, 8 + r - 4);
        ctx.fill();
      } else {
        const c = 8 + r;
        for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
          ctx.beginPath();
          ctx.moveTo(bx + sx * 7, c + sy * 3);
          ctx.lineTo(bx + sx * 7, c + sy * 7);
          ctx.lineTo(bx + sx * 3, c + sy * 7);
          ctx.stroke();
        }
      }
      bx -= r * 2 + 10;
    }
  }

  private drawPad(input: Input): void {
    const ctx = this.ctx;
    const { dpad, buttons } = input.layout;
    // 十字キー
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dpad.x, dpad.y, dpad.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    const arm = dpad.r * 0.36;
    const len = dpad.r * 0.82;
    const v = input.padVector;
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.fillRect(dpad.x - arm, dpad.y - len, arm * 2, len * 2);
    ctx.fillRect(dpad.x - len, dpad.y - arm, len * 2, arm * 2);
    // 押している方向を明るく
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    const lim = 0.38;
    if (v.x > lim * Math.hypot(v.x, v.y)) ctx.fillRect(dpad.x + arm, dpad.y - arm, len - arm, arm * 2);
    if (v.x < -lim * Math.hypot(v.x, v.y)) ctx.fillRect(dpad.x - len, dpad.y - arm, len - arm, arm * 2);
    if (v.y > lim * Math.hypot(v.x, v.y)) ctx.fillRect(dpad.x - arm, dpad.y + arm, arm * 2, len - arm);
    if (v.y < -lim * Math.hypot(v.x, v.y)) ctx.fillRect(dpad.x - arm, dpad.y - len, arm * 2, len - arm);
    // 矢印
    ctx.fillStyle = 'rgba(30,30,40,0.45)';
    for (const [ax, ay] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
      const cx = dpad.x + ax * len * 0.68;
      const cy = dpad.y + ay * len * 0.68;
      const sz = arm * 0.5;
      ctx.beginPath();
      ctx.moveTo(cx + ax * sz, cy + ay * sz);
      ctx.lineTo(cx - ay * sz - ax * sz * 0.4, cy + ax * sz - ay * sz * 0.4);
      ctx.lineTo(cx + ay * sz - ax * sz * 0.4, cy - ax * sz - ay * sz * 0.4);
      ctx.fill();
    }
    // 指の位置
    if (v.x !== 0 || v.y !== 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.35)';
      ctx.beginPath();
      ctx.arc(dpad.x + v.x * dpad.r * 0.6, dpad.y + v.y * dpad.r * 0.6, arm * 0.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // ABXY
    for (const id of Object.keys(buttons) as ButtonId[]) {
      const b = buttons[id];
      const on = input.pressedButtons.has(id);
      const unused = BUTTON_LABEL[id] === '';
      ctx.fillStyle = on ? 'rgba(255,255,255,0.5)' : unused ? 'rgba(255,255,255,0.07)' : 'rgba(255,255,255,0.18)';
      ctx.strokeStyle = unused ? 'rgba(255,255,255,0.2)' : 'rgba(255,255,255,0.45)';
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = unused ? 'rgba(255,255,255,0.3)' : 'rgba(255,255,255,0.9)';
      ctx.font = `bold ${Math.round(b.r * 0.75)}px ${FONT}`;
      ctx.fillText(id, b.x, b.y - (unused ? 0 : b.r * 0.18));
      if (!unused) {
        ctx.font = `bold ${Math.round(b.r * 0.36)}px ${FONT}`;
        ctx.fillText(BUTTON_LABEL[id], b.x, b.y + b.r * 0.45);
      }
    }
  }

  private drawKeyHelp(w: number, h: number): void {
    const ctx = this.ctx;
    const b = getBinds();
    const lr = `${keyName(b.left[0] ?? b.left[1])}/${keyName(b.right[0] ?? b.right[1])}`;
    const text = `${lr} 移動　${keysText('jump')} ジャンプ　${keysText('dash')} ダッシュ　${keysText('grab')} つかむ/投げる　（ダッシュとつかむは方向キーで向きを指定）`;
    ctx.font = `12px ${FONT}`;
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(20,18,32,0.5)';
    roundRect(ctx, w / 2 - tw / 2 - 10, h - 30, tw + 20, 22, 6);
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, w / 2, h - 19);
  }

  private drawOverlay(game: Game, w: number, h: number): void {
    const ctx = this.ctx;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (game.phase === 'intro') {
      const fade = game.phaseTime > 1.5 ? 1 - (game.phaseTime - 1.5) / 0.3 : 1;
      ctx.globalAlpha = Math.max(0, fade);
      ctx.fillStyle = '#16142a';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#ffcf33';
      ctx.font = `bold 15px ${FONT}`;
      if (game.level.subtitle) ctx.fillText(game.level.subtitle, w / 2, h / 2 - 34);
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 34px ${FONT}`;
      ctx.fillText(game.level.name, w / 2, h / 2);
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      ctx.fillRect(w / 2 - 90, h / 2 + 26, 180, 1);
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = `13px ${FONT}`;
      ctx.fillText(`ヒント：${game.level.hint}`, w / 2, h - 32);
      ctx.globalAlpha = 1;
    } else if (game.phase === 'fall') {
      const k = Math.min(1, game.phaseTime / 0.15);
      ctx.fillStyle = `rgba(120,20,30,${0.28 * k})`;
      ctx.fillRect(0, 0, w, h);
      ctx.font = `bold ${Math.round(26 + 6 * (1 - k))}px ${FONT}`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#1a1626';
      ctx.strokeText('転落！', w / 2, h / 2 - 34);
      ctx.fillStyle = '#ffffff';
      ctx.fillText('転落！', w / 2, h / 2 - 34);
      ctx.font = `bold 18px ${FONT}`;
      ctx.lineWidth = 5;
      ctx.strokeText(`リザルトで −${GRADING.creditsLostPerFall}単位`, w / 2, h / 2 + 4);
      ctx.fillStyle = '#ff9a9a';
      ctx.fillText(`リザルトで −${GRADING.creditsLostPerFall}単位`, w / 2, h / 2 + 4);
    } else if (game.phase === 'overdue') {
      const k = Math.min(1, game.phaseTime / 0.2);
      ctx.fillStyle = `rgba(60,0,12,${0.6 * k})`;
      ctx.fillRect(0, 0, w, h);
      ctx.font = `bold ${Math.round(28 + 8 * (1 - k))}px ${FONT}`;
      ctx.lineWidth = 6;
      ctx.strokeStyle = '#1a1626';
      ctx.strokeText('締め切りオーバー！', w / 2, h / 2 - 30);
      ctx.fillStyle = '#ff6a7a';
      ctx.fillText('締め切りオーバー！', w / 2, h / 2 - 30);
      ctx.font = `bold 16px ${FONT}`;
      ctx.lineWidth = 5;
      ctx.strokeText(`${game.level.name}をはじめからやり直し`, w / 2, h / 2 + 8);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(`${game.level.name}をはじめからやり直し`, w / 2, h / 2 + 8);
    } else if (game.phase === 'clear') {
      this.drawResult(game, w, h);
    }
  }

  // ───────────── リザルト ─────────────

  private drawResult(game: Game, w: number, h: number): void {
    const view = game.resultView();
    if (!view) return;
    const ctx = this.ctx;
    const { report, applied, sinceApplied, checking, sinceCheck, final, sinceFinal } = view;
    const cur = applied === 0 ? report.before : report.steps[applied - 1]!;
    const prev = applied <= 1 ? report.before : report.steps[applied - 2]!;
    const s = report.stats;
    const t = game.phaseTime;
    const hits = report.steps.length;
    const fresh = applied > 0 && !checking ? sinceApplied : 99;
    const lastPen = applied > 0 ? s.penalties[applied - 1] : null;
    const bigHit = lastPen === 'fall' || lastPen === 'vomit';
    // 必修が足りないと、チェックの途中で単位が全部ぶっとぶ
    const ngBlown = checking && !report.requiredOk && sinceCheck > 0.5;
    const ryunenBlown = final && game.career?.event === 'ryunen';
    const megaAge = ngBlown ? sinceCheck - 0.5 : ryunenBlown ? sinceFinal : 99;
    const okWin = checking && report.requiredOk && !ryunenBlown;
    const winAge = okWin ? sinceCheck : 99;
    const perfect = hits === 0 && report.requiredOk;
    const credits = ngBlown ? 0 : cur.credits;

    // 衝撃シェイク＆傾き（被弾ごと・大爆発時）／ 祝福時のポップバウンス
    const hitShake = fresh < 0.42 ? Math.pow(1 - fresh / 0.42, 2) * (bigHit ? 14 : 8) : 0;
    const preShake = checking && !report.requiredOk && sinceCheck <= 0.5 ? (sinceCheck / 0.5) * 4.5 : 0;
    const megaShake = megaAge < 0.8 ? Math.pow(1 - megaAge / 0.8, 1.7) * 22 : 0;
    const shakeAmp = Math.max(hitShake, preShake, megaShake);
    const shakeX = shakeAmp > 0 ? Math.sin(t * 95) * shakeAmp : 0;
    const shakeY = shakeAmp > 0 ? Math.cos(t * 117) * shakeAmp * 0.75 : 0;
    const winPop = winAge < 0.36 ? 1 + Math.sin((winAge / 0.36) * Math.PI) * (perfect ? 0.065 : 0.04) : 1;
    const cardTilt =
      megaAge < 0.55
        ? Math.sin(megaAge * 36) * (1 - megaAge / 0.55) * 0.045
        : fresh < 0.35
          ? Math.sin(fresh * 42) * (1 - fresh / 0.35) * (bigHit ? 0.032 : 0.016)
          : 0;

    const k = Math.min(1, t / 0.3);
    ctx.fillStyle = `rgba(16,14,30,${0.64 * k})`;
    ctx.fillRect(0, 0, w, h);

    // 画面サイズに合わせてリザルトを大きくスケール（PC でも画面いっぱいに見やすく）
    const pw = 560;
    const ph = 330;
    const uiScale = Math.max(0.65, Math.min((w - 36) / pw, (h - 32) / ph, 1.9));
    const px = w / 2 - pw / 2;
    const py = h / 2 - ph / 2 + (1 - k) * 30;
    const rowH = Math.min(36, (ph - 90) / 4.6);
    const lx = px + 18;
    const vx = px + 104;
    const colR = px + pw * 0.6;
    const credY = py + 32 + rowH * 0.85;
    const blastX = vx + 24;
    const blastY = credY;
    const blastScreenX = w / 2 + (blastX - w / 2) * uiScale;
    const blastScreenY = h / 2 + (blastY - h / 2) * uiScale;

    if (megaAge < 0.65) {
      this.drawSpeedLines(blastScreenX, blastScreenY, w, h, 1 - megaAge / 0.65, '#ffe066', 28);
    } else if (fresh < 0.28) {
      this.drawSpeedLines(blastScreenX, blastScreenY, w, h, (1 - fresh / 0.28) * (bigHit ? 0.85 : 0.45), bigHit ? '#ff6b6b' : '#ffe680', bigHit ? 20 : 12);
    } else if (okWin) {
      // 単位を死守した祝福の回転サンバースト（後光）
      const rayIn = Math.min(1, winAge / 0.3);
      this.drawSunburst(w / 2, h / 2, w, h, rayIn * (perfect ? 0.26 : 0.16), perfect ? '#ffe066' : '#8ef0b8', t * 0.35);
      if (winAge < 0.42) {
        this.drawSpeedLines(w / 2, h / 2, w, h, (1 - winAge / 0.42) * (perfect ? 0.9 : 0.6), perfect ? '#ffe066' : '#7ef5b5', 24);
      }
    }

    // 画面全体に合わせて大きく表示
    ctx.save();
    ctx.translate(w / 2, h / 2);
    ctx.scale(uiScale, uiScale);
    ctx.translate(-w / 2, -h / 2);

    // 成績表の紙（衝撃でガツンと揺れて傾く／死守時はハッピーに弾む）
    ctx.save();
    ctx.translate(w / 2 + shakeX, h / 2 + shakeY);
    ctx.rotate(cardTilt);
    ctx.scale(winPop, winPop);
    ctx.translate(-w / 2, -h / 2);

    ctx.fillStyle = okWin && perfect ? '#d99a16' : '#2a2a33';
    roundRect(ctx, px - 3, py - 3, pw + 6, ph + 6, 6);
    ctx.fillStyle = '#fbf8ee';
    roundRect(ctx, px, py, pw, ph, 4);
    ctx.fillStyle = megaAge < 0.35 ? '#c92a2a' : okWin ? (perfect ? '#c98e14' : '#257a52') : '#2f5d8a';
    ctx.fillRect(px, py, pw, 32);
    ctx.fillStyle = '#fff';
    ctx.font = `bold 16px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`成績表 ― ${game.level.name}`, w / 2, py + 16);

    let ly = credY;
    const label = (text: string, y: number) => {
      ctx.textAlign = 'left';
      ctx.fillStyle = '#6b6b78';
      ctx.font = `13px ${FONT}`;
      ctx.fillText(text, lx, y);
    };

    // 単位：ぶっとんだ瞬間に赤く跳ねる／死守した瞬間に金色・緑で誇らしく跳ねる
    const flash = fresh < 0.42 || (ngBlown && sinceCheck < 1.1);
    const winFlash = okWin && winAge < 0.55;
    const numPop =
      megaAge < 0.35
        ? 1 + (1 - megaAge / 0.35) * 0.65
        : fresh < 0.28
          ? 1 + (1 - fresh / 0.28) * (bigHit ? 0.55 : 0.38)
          : winAge < 0.34
            ? 1 + (1 - winAge / 0.34) * (perfect ? 0.55 : 0.4)
            : 1;
    label('単位', credY);
    ctx.save();
    ctx.translate(vx, credY);
    ctx.scale(numPop, numPop);
    ctx.textAlign = 'left';
    ctx.fillStyle = flash ? '#e02424' : winFlash ? (perfect ? '#c98400' : '#1f8a52') : '#2a2a33';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText(`${credits}`, 0, 0);
    ctx.restore();
    ctx.font = `bold 22px ${FONT}`;
    const cw = ctx.measureText(`${credits}`).width;
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillStyle = '#6b6b78';
    ctx.textAlign = 'left';
    ctx.fillText(` / ${s.creditsTotal} 単位`, vx + cw + 2, credY + 2);
    if (fresh < 0.65) {
      const lost = prev.credits - cur.credits;
      const pop = fresh < 0.12 ? 0.8 + (fresh / 0.12) * 0.5 : 1.3 - ((fresh - 0.12) / 0.53) * 0.3;
      const alpha = Math.min(1, (1 - fresh / 0.65) * 1.4);
      ctx.save();
      ctx.translate(vx + 114, credY - 4 - fresh * 34);
      ctx.scale(pop, pop);
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'left';
      ctx.font = `bold ${bigHit ? 18 : 15}px ${FONT}`;
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ffffff';
      const lossText = `−${lost}単位!!`;
      ctx.strokeText(lossText, 0, 0);
      ctx.fillStyle = bigHit ? '#b8142c' : '#e02424';
      ctx.fillText(lossText, 0, 0);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
    ly += rowH;

    label('タイム', ly);
    ctx.fillStyle = '#2a2a33';
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText(`${formatTime(s.time)}（目標 ${formatTime(s.targetTime)}）`, vx, ly);
    ly += rowH;

    // 被弾のマーク（いま反映されたアイコンがドン！と弾ける）
    const hitsY = ly;
    label('被弾・転落', hitsY);
    const pens = s.penalties;
    if (hits === 0) {
      ctx.fillStyle = '#2f8a4f';
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText('なし！', vx, hitsY);
    } else {
      const maxIcons = Math.max(4, Math.floor((colR - vx - 10) / 18));
      const shown = Math.min(hits, maxIcons);
      for (let i = 0; i < shown; i++) {
        const done = i < applied;
        const justHit = i === applied - 1 && fresh < 0.35;
        const cx = vx + 7 + i * 18;
        const kind = pens[i];
        const big = kind !== 'hit';
        const iconPop = justHit ? 1 + (1 - fresh / 0.35) * 0.85 : 1;
        ctx.save();
        ctx.translate(cx, hitsY);
        ctx.scale(iconPop, iconPop);
        ctx.globalAlpha = justHit ? 1 : done ? 0.25 : 1;
        if (kind === 'vomit') {
          const g = ctx.createLinearGradient(-8, -8, 8, 8);
          ['#ff5a5a', '#ffb347', '#e0c020', '#3fbf6a', '#3a9be0', '#9a6ae0'].forEach((c, idx) => g.addColorStop(idx / 5, c));
          ctx.fillStyle = g;
        } else {
          ctx.fillStyle = kind === 'fall' ? '#5a2a8a' : '#d42f2f';
        }
        ctx.beginPath();
        ctx.arc(0, 0, big ? 8 : 7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${big ? 9 : 10}px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.fillText(kind === 'fall' ? '落' : kind === 'vomit' ? '吐' : '×', 0, 0.5);
        ctx.restore();
        if (justHit) {
          ctx.strokeStyle = `rgba(224,36,36,${1 - fresh / 0.35})`;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(cx, hitsY, 8 + fresh * 58, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
      if (hits > shown) {
        ctx.textAlign = 'left';
        ctx.fillStyle = '#d42f2f';
        ctx.font = `bold 13px ${FONT}`;
        ctx.fillText(`… 計${hits}回`, vx + shown * 18 + 4, hitsY);
      }
    }
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9a9aa8';
    ctx.font = `10px ${FONT}`;
    ctx.fillText(
      GRADING.creditsLostPerVomit === GRADING.creditsLostPerFall && GRADING.gpaLostPerVomit === GRADING.gpaLostPerFall
        ? `× −${GRADING.creditsLostPerHit}単位・GPA−${GRADING.gpaLostPerHit}　落・吐 −${GRADING.creditsLostPerFall}単位・GPA−${GRADING.gpaLostPerFall}`
        : `× −${GRADING.creditsLostPerHit}・GPA−${GRADING.gpaLostPerHit}　落 −${GRADING.creditsLostPerFall}・GPA−${GRADING.gpaLostPerFall}　吐 −${GRADING.creditsLostPerVomit}・GPA−${GRADING.gpaLostPerVomit}`,
      vx, hitsY + 15,
    );
    ly += rowH * 1.25;

    // 必修チェック
    const reqY = ly;
    label('必修', reqY);
    const reqShort = s.required < s.requiredTotal;
    ctx.fillStyle = reqShort ? '#b8641e' : '#2a2a33';
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText(`${s.required} / ${s.requiredTotal}`, vx, reqY);
    if (checking) {
      const a = Math.min(1, sinceCheck / 0.2);
      const sc = 1 + 1.1 * Math.pow(1 - a, 2);
      ctx.save();
      ctx.translate(vx + 64, reqY);
      ctx.scale(sc, sc);
      ctx.globalAlpha = a;
      ctx.textAlign = 'left';
      ctx.font = `bold 16px ${FONT}`;
      ctx.fillStyle = report.requiredOk ? '#2f8a4f' : '#d42f2f';
      ctx.fillText(report.requiredOk ? '✓ そろった！' : '✗ 足りない！', 0, 0);
      ctx.restore();
      ctx.globalAlpha = 1;
    } else {
      ctx.fillStyle = '#9a9aa8';
      ctx.font = `12px ${FONT}`;
      ctx.fillText('チェック前…', vx + 64, reqY);
    }

    // 右側：GPA
    const gx = px + pw * 0.8;
    const gy = py + 32 + (ph - 32) * 0.3;
    const gpaIn = Math.min(1, Math.max(0, (t - 0.4) / 0.2));
    const gpaChanged = fresh < 0.3;
    ctx.globalAlpha = gpaIn;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#6b6b78';
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText(`${game.level.name}の GPA`, gx, gy - 34);
    ctx.save();
    ctx.translate(gx, gy);
    const sc = gpaIn < 1 ? 1.8 - 0.8 * gpaIn : gpaChanged ? 1 + (1 - fresh / 0.3) * (bigHit ? 0.5 : 0.35) : 1;
    ctx.scale(sc, sc);
    ctx.fillStyle = gpaChanged ? '#e02424' : cur.gpa >= 3 ? '#c0392b' : cur.gpa >= 2 ? '#2a2a33' : '#6b6b78';
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText(formatGpa(cur.gpa), 0, 2);
    ctx.restore();
    if (gpaChanged) {
      ctx.fillStyle = `rgba(224,36,36,${1 - fresh / 0.35})`;
      ctx.font = `bold 14px ${FONT}`;
      ctx.fillText(`−${formatGpa(round2(prev.gpa - cur.gpa))}`, gx + 58, gy - 18 - fresh * 24);
    }
    ctx.globalAlpha = 1;
    if (hits > 0 && applied > 0) {
      ctx.fillStyle = '#9a9aa8';
      ctx.font = `11px ${FONT}`;
      ctx.fillText(`ぶっとぶ前 ${formatGpa(report.before.gpa)}・${report.before.credits}単位`, gx, gy + 30);
    }

    if (final) {
      const fy = gy + 54;
      ctx.fillStyle = report.after.credits > 0 ? '#2f5d8a' : '#6b6b78';
      ctx.font = `bold 15px ${FONT}`;
      ctx.fillText(report.requiredOk ? `${report.after.credits}単位 取得！` : '必修不足…再履修', gx, fy);
      const c = game.career;
      if (c) {
        ctx.fillStyle = '#4a4658';
        ctx.font = `12px ${FONT}`;
        ctx.fillText(`合計 ${c.totalCredits}単位　通算GPA ${c.cumulativeGpa === null ? '-' : formatGpa(c.cumulativeGpa)}`, gx, fy + 22);
        let msg = '';
        let col = '#2f8a4f';
        if (c.event === 'ryunen') {
          msg = `留年…（あと${c.missing}単位）`;
          col = '#d42f2f';
        } else if (c.event === 'graduated') {
          msg = '卒業！ → 就活へ';
          col = '#c0392b';
        } else if (c.event === 'notGraduated') {
          msg = `卒業まであと${c.missing}単位… → 就活へ`;
          col = '#b8641e';
        } else if (c.unlocked.length > 0) {
          msg = `${c.unlocked.join('・')}へ進級！`;
        } else if (c.interview) {
          msg = '→ 就活へ';
          col = '#b8641e';
        }
        if (msg) {
          ctx.fillStyle = col;
          ctx.font = `bold 15px ${FONT}`;
          ctx.fillText(msg, gx, fy + 46);
        }
      }
    } else if (checking) {
      ctx.fillStyle = '#6b6b78';
      ctx.font = `12px ${FONT}`;
      ctx.fillText('必修チェック中…', gx, gy + 54);
    } else {
      ctx.fillStyle = '#6b6b78';
      ctx.font = `12px ${FONT}`;
      ctx.fillText(applied === 0 ? (hits > 0 ? '被弾チェック前' : '') : '被弾チェック中…', gx, gy + 54);
    }

    // リザルト画面でドット絵のまま躍る主人公
    const danceMode: 'wait' | 'win' | 'perfect' | 'blown' =
      ngBlown || ryunenBlown ? 'blown' : okWin ? (perfect ? 'perfect' : 'win') : 'wait';
    this.drawResultHero(px + 58, py + ph - 26, danceMode, t, fresh < 0.25);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#6b6b78';
    ctx.font = `12px ${FONT}`;
    if (!final) ctx.fillText('A / Space でスキップ', w / 2, py + ph - 12);
    else if (sinceFinal > 0.8) ctx.fillText('A / Space でステージ選択へ', w / 2, py + ph - 12);

    // 死守した瞬間、成績表の上をキラッと光沢帯が駆け抜ける
    if (okWin && winAge < 0.65) {
      const kSheen = winAge / 0.65;
      const sx = px - 100 + (pw + 220) * kSheen;
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(px, py, pw, ph, 4);
      ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.beginPath();
      ctx.moveTo(sx, py);
      ctx.lineTo(sx + 54, py);
      ctx.lineTo(sx - 26, py + ph);
      ctx.lineTo(sx - 80, py + ph);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    ctx.restore(); // カードのシェイク・傾きを解除（コインとフラッシュは画面全体へ豪快に飛ぶ）

    // ── 被弾ごとのぶっとび演出（衝撃波＋四方へ飛び散る単位コイン） ──
    if (applied > 0 && fresh < 0.95) {
      const lost = Math.max(1, prev.credits - cur.credits);
      const count = Math.min(18, lost * 3 + (bigHit ? 4 : 2));
      this.drawImpactBurst(blastX, blastY, fresh, bigHit ? 1.35 : 0.95, applied * 31);
      this.drawImpactBurst(gx, gy, fresh, bigHit ? 0.75 : 0.5, applied * 53 + 7);
      this.drawFlyingCoins(blastX, blastY, count, fresh, applied * 97, bigHit);
    }

    // ── 必修不足・留年：大爆発！単位コインが画面手前＆全方向へぶっとぶ ──
    if (megaAge < 1.9) {
      const burstCount = Math.min(42, Math.max(22, cur.credits + 16));
      this.drawImpactBurst(blastX, blastY, megaAge, 2.2, 777);
      this.drawFlyingCoins(blastX, blastY, burstCount, megaAge, 999, true, true);
    }

    // ── 単位がぶっとばなかった（必修クリア＆留年なし）の爽快お祝い演出！ ──
    if (okWin) {
      if (winAge < 0.55) {
        this.drawVictoryBurst(blastX, blastY, winAge, perfect ? 1.55 : 1.15, perfect);
        this.drawVictoryBurst(gx, gy, winAge, perfect ? 1.25 : 0.9, perfect);
      }
      if (winAge < 1.7) {
        this.drawVictoryCoins(blastX, blastY, perfect ? 20 : 12, winAge, perfect);
      }
      if (winAge < 2.6) {
        this.drawConfettiCannons(px, py, pw, ph, winAge, perfect ? 56 : 36);
      }
      // 勝利スタンプ（「完全単位死守！」／「単位死守！」）
      const stampAt = winAge - 0.14;
      if (stampAt > 0) {
        const land = Math.min(1, stampAt / 0.18);
        const pop =
          land < 1
            ? 2.6 - 1.6 * Math.pow(land, 0.55)
            : 1 + Math.sin((stampAt - 0.18) * 26) * Math.max(0, 1 - (stampAt - 0.18) * 3.5) * 0.11;
        const sx = px + pw * 0.44;
        const sy = py + ph * 0.78;
        if (stampAt < 0.45) {
          this.drawVictoryBurst(sx, sy, stampAt, perfect ? 1.45 : 1.15, perfect);
        }
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(-0.05);
        ctx.scale(pop, pop);
        ctx.globalAlpha = Math.min(1, stampAt / 0.08);
        const text = perfect ? '完全単位死守！' : '単位死守！';
        ctx.font = `bold ${perfect ? 34 : 36}px ${FONT}`;
        ctx.lineWidth = 9;
        ctx.strokeStyle = '#162030';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.strokeText(text, 0, 0);
        ctx.fillStyle = perfect ? '#fff7b8' : '#d6ffea';
        ctx.fillText(text, 0, -2);
        ctx.fillStyle = perfect ? '#ffbe24' : '#2ecc71';
        ctx.fillText(text, 0, 0);
        ctx.restore();
        ctx.globalAlpha = 1;
      }
    }

    // 単位がぶっとんだ！！（叩きつけスタンプ演出）
    const blownAt = !report.requiredOk ? sinceCheck - 0.58 : ryunenBlown ? sinceFinal - 0.12 : -1;
    if (blownAt > 0 && (checking || final)) {
      const land = Math.min(1, blownAt / 0.18);
      // 大きく迫ってからドン！と着地して少しバウンス
      const big = land < 1 ? 2.8 - 1.8 * Math.pow(land, 0.55) : 1 + Math.sin((blownAt - 0.18) * 28) * Math.max(0, 1 - (blownAt - 0.18) * 3.5) * 0.12;
      const sx = px + pw * 0.49;
      const sy = py + ph * 0.77;
      if (blownAt < 0.45) {
        this.drawImpactBurst(sx, sy, blownAt, 1.4, 333);
      }
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(-0.07);
      ctx.scale(big, big);
      ctx.globalAlpha = Math.min(1, blownAt / 0.08);
      ctx.font = `bold 38px ${FONT}`;
      ctx.lineWidth = 9;
      ctx.strokeStyle = '#1a1626';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.strokeText('単位がぶっとんだ！', 0, 0);
      ctx.fillStyle = '#ffe066';
      ctx.fillText('単位がぶっとんだ！', 0, -2);
      ctx.fillStyle = '#ff4757';
      ctx.fillText('単位がぶっとんだ！', 0, 0);
      ctx.restore();
      ctx.globalAlpha = 1;
    }

    ctx.restore(); // uiScale を解除

    // 最終結果が出たら「結果をシェア」ボタン（成績表の右下）
    if (final && sinceFinal > 0.8 && !this.hideShare) {
      const s = uiScale;
      const bw = 132 * s;
      const bh = 28 * s;
      const r = { x: w / 2 + (pw / 2 - 14) * s - bw, y: h / 2 + (ph / 2 - 12) * s - bh, w: bw, h: bh };
      drawShareButton(ctx, r, 12.5 * s);
      this.shareButton = r;
    }

    // 画面全体のインパクト／祝福フラッシュ
    if (applied > 0 && bigHit && fresh < 0.16) {
      ctx.fillStyle = `rgba(255,70,70,${0.26 * (1 - fresh / 0.16)})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (megaAge < 0.22) {
      const fa = 1 - megaAge / 0.22;
      ctx.fillStyle = megaAge < 0.08 ? `rgba(255,255,255,${0.7 * fa})` : `rgba(255,60,60,${0.38 * fa})`;
      ctx.fillRect(0, 0, w, h);
    }
    if (okWin && winAge < 0.2) {
      const fa = 1 - winAge / 0.2;
      ctx.fillStyle = winAge < 0.07 ? `rgba(255,255,245,${0.55 * fa})` : perfect ? `rgba(255,224,102,${0.28 * fa})` : `rgba(110,245,175,${0.24 * fa})`;
      ctx.fillRect(0, 0, w, h);
    }
  }

  /** リザルト画面でドット絵のまま横揺れダンスを躍る主人公 */
  private drawResultHero(
    cx: number,
    footY: number,
    mode: 'wait' | 'win' | 'perfect' | 'blown',
    t: number,
    flinch: boolean,
  ): void {
    const ctx = this.ctx;
    // 4拍子の横揺れステップ：左へ一歩ステップ → 中央着地 → 右へ一歩ステップ → 中央着地
    const bpm = mode === 'blown' ? 6.2 : mode === 'perfect' ? 4.4 : mode === 'win' ? 3.8 : 2.8;
    const phase = t * bpm;
    const beat = Math.floor(phase) % 4;
    const frac = phase - Math.floor(phase);
    const stepAmp = mode === 'blown' ? 9 : mode === 'perfect' ? 8 : 7;

    let pose: PlayerPose;
    let dx = 0;
    let hop = 0;
    let swayDir: -1 | 0 | 1 = 0;
    if (flinch) {
      pose = 'jump';
      dx = -4;
      hop = 7;
    } else if (beat === 0) {
      // 左へポンッと一歩ステップ（右足がふわっと浮く）
      pose = 'dance1';
      swayDir = -1;
      dx = -Math.sin(frac * Math.PI * 0.5) * stepAmp;
      hop = Math.sin(frac * Math.PI) * (mode === 'wait' ? 3 : 5);
    } else if (beat === 1) {
      // 中央へ戻って両足トンッと着地
      pose = frac < 0.35 ? 'dance1' : 'danceMid';
      dx = -stepAmp * (1 - frac);
      hop = Math.sin(frac * Math.PI) * 2.5;
    } else if (beat === 2) {
      // 右へポンッと一歩ステップ（左足がふわっと浮く）
      pose = 'dance2';
      swayDir = 1;
      dx = Math.sin(frac * Math.PI * 0.5) * stepAmp;
      hop = Math.sin(frac * Math.PI) * (mode === 'wait' ? 3 : 5);
    } else {
      // 中央へ戻って両足トンッと着地
      pose = frac < 0.35 ? 'dance2' : 'danceMid';
      dx = stepAmp * (1 - frac);
      hop = Math.sin(frac * Math.PI) * 2.5;
    }
    const sway = dx / stepAmp;

    // 足元の影
    const shadowScale = Math.max(0.7, 1 - hop / 24);
    ctx.fillStyle = 'rgba(22,20,42,0.18)';
    ctx.beginPath();
    ctx.ellipse(cx + dx, footY - 1, 15 * shadowScale, 4 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // ドット絵本体（2倍の整数拡大＋補間オフでくっきり）
    const k = 2;
    const set = this.sprites[pose];
    const img = mode === 'blown' ? set.tired : set.normal;
    const sw = img.width * k;
    const sh = img.height * k;
    const drawX = Math.round(cx + dx - sw / 2);
    const drawY = Math.round(footY - sh - hop + 2);

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (mode === 'perfect') {
      // ノーミス達成時は虹色の縁取りでキラキラ横揺れ
      ctx.save();
      ctx.translate(drawX, drawY);
      ctx.scale(k, k);
      this.drawRainbowEdge(set.mask, 0, 0);
      ctx.drawImage(set.bareNormal, 0, 0);
      ctx.restore();
    } else {
      ctx.drawImage(img, drawX, drawY, sw, sh);
    }
    ctx.restore();

    // 横揺れステップのリズム線（左右に踏み出した瞬間に外側にふわっと出る）
    if (swayDir !== 0 && frac > 0.25 && frac < 0.9) {
      const a = Math.sin(((frac - 0.25) / 0.65) * Math.PI);
      const rx = cx + dx + swayDir * 24;
      const ry = footY - 40 - hop;
      ctx.strokeStyle = mode === 'perfect' ? `rgba(255,190,36,${a * 0.9})` : `rgba(47,93,138,${a * 0.6})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(rx - swayDir * 6, ry, 8, swayDir > 0 ? -0.65 : Math.PI - 0.65, swayDir > 0 ? 0.65 : Math.PI + 0.65);
      ctx.stroke();
    }

    // 周囲のエフェクト（お祝い時は音符♪、ぶっとび時は汗粒）
    if (mode === 'blown') {
      ctx.fillStyle = '#5eb8ff';
      for (let i = 0; i < 2; i++) {
        const u = (t * 2.4 + i * 0.5) % 1;
        const side = i === 0 ? -1 : 1;
        const sx = cx + side * (18 + u * 12);
        const sy = footY - 52 - Math.sin(u * Math.PI) * 10 + u * 14;
        ctx.globalAlpha = 1 - u;
        ctx.fillRect(Math.round(sx), Math.round(sy), 3, 4);
      }
      ctx.globalAlpha = 1;
    } else {
      const noteCount = mode === 'perfect' ? 3 : mode === 'win' ? 2 : 1;
      const noteColors = mode === 'perfect' ? ['#e69d00', '#ff5e8a', '#2ecc71'] : ['#2f8a4f', '#2c7bb6', '#e69d00'];
      ctx.font = `bold 12px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (let i = 0; i < noteCount; i++) {
        const u = (t * 0.9 + i / noteCount) % 1;
        const nx = cx + (i % 2 === 0 ? -1 : 1) * 18 + sway * 6;
        const ny = footY - 54 - u * 24;
        ctx.globalAlpha = Math.sin(u * Math.PI);
        ctx.fillStyle = noteColors[i % noteColors.length]!;
        ctx.fillText(i % 2 === 0 ? '♪' : '♫', nx, ny);
      }
      ctx.globalAlpha = 1;
    }
  }

  /** 祝福の回転サンバースト（後光） */
  private drawSunburst(cx: number, cy: number, w: number, h: number, alpha: number, color: string, rot: number): void {
    const ctx = this.ctx;
    if (alpha <= 0) return;
    const outer = Math.hypot(w, h);
    const rays = 16;
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = alpha;
    for (let i = 0; i < rays; i++) {
      const a0 = rot + (i / rays) * Math.PI * 2;
      const a1 = a0 + Math.PI / rays;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a0) * outer, cy + Math.sin(a0) * outer);
      ctx.lineTo(cx + Math.cos(a1) * outer, cy + Math.sin(a1) * outer);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** 祝福のリング＆キラキラ星バースト */
  private drawVictoryBurst(cx: number, cy: number, age: number, power: number, gold: boolean): void {
    const ctx = this.ctx;
    if (age < 0 || age > 0.55) return;
    const k = age / 0.55;
    const alpha = Math.pow(1 - k, 1.4);
    ctx.strokeStyle = gold ? `rgba(255,216,77,${alpha})` : `rgba(60,220,145,${alpha})`;
    ctx.lineWidth = Math.max(1, (1 - k) * 6 * power);
    ctx.beginPath();
    ctx.arc(cx, cy, (14 + k * 90) * power, 0, Math.PI * 2);
    ctx.stroke();
    if (age < 0.34) {
      const k2 = age / 0.34;
      ctx.strokeStyle = `rgba(255,255,255,${(1 - k2) * 0.9})`;
      ctx.lineWidth = Math.max(1, (1 - k2) * 4 * power);
      ctx.beginPath();
      ctx.arc(cx, cy, (8 + k2 * 56) * power, 0, Math.PI * 2);
      ctx.stroke();
    }
    const stars = Math.round(10 * power);
    for (let i = 0; i < stars; i++) {
      const a = (i / stars) * Math.PI * 2 + 0.25;
      const dist = (16 + k * 84 * (0.75 + hash01(i * 19 + 5) * 0.45)) * power;
      const sx = cx + Math.cos(a) * dist;
      const sy = cy + Math.sin(a) * dist;
      const r = (5 + (1 - k) * 5) * power * 0.65;
      ctx.fillStyle = i % 2 === 0 ? `rgba(255,232,102,${alpha})` : gold ? `rgba(255,255,255,${alpha})` : `rgba(115,245,180,${alpha})`;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r * 0.32, sy - r * 0.32);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx + r * 0.32, sy + r * 0.32);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r * 0.32, sy + r * 0.32);
      ctx.lineTo(sx - r, sy);
      ctx.lineTo(sx - r * 0.32, sy - r * 0.32);
      ctx.closePath();
      ctx.fill();
    }
  }

  /** お祝いの単位コイン＆キラ星ファウンテン */
  private drawVictoryCoins(cx: number, cy: number, n: number, age: number, perfect: boolean): void {
    const ctx = this.ctx;
    const maxT = 1.65;
    if (age < 0 || age > maxT) return;
    for (let i = 0; i < n; i++) {
      const h1 = hash01(501 + i * 17);
      const h2 = hash01(709 + i * 31);
      const delay = h2 * 0.16;
      const tt = age - delay;
      if (tt <= 0) continue;
      const vx = (h1 - 0.42) * 320;
      const vy = -(210 + h2 * 220);
      const x = cx + vx * tt;
      const y = cy + vy * tt + 240 * tt * tt;
      const fade = Math.max(0, 1 - Math.pow(tt / maxT, 2));
      const spinX = Math.max(0.25, Math.abs(Math.cos(tt * 10 + i)));
      const isStar = i % 3 === 0;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(x, y);
      if (isStar) {
        ctx.rotate(tt * 5 + i);
        const r = perfect ? 7.5 : 6;
        ctx.fillStyle = i % 6 === 0 ? '#ffffff' : '#ffe066';
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(r * 0.32, -r * 0.32);
        ctx.lineTo(r, 0);
        ctx.lineTo(r * 0.32, r * 0.32);
        ctx.lineTo(0, r);
        ctx.lineTo(-r * 0.32, r * 0.32);
        ctx.lineTo(-r, 0);
        ctx.lineTo(-r * 0.32, -r * 0.32);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.scale(spinX, 1);
        const r = perfect && i % 5 === 1 ? 9.5 : 7.5;
        ctx.fillStyle = '#8a6210';
        ctx.beginPath();
        ctx.arc(0, 0, r + 1.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffd84d';
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff5b8';
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.68, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8a5a00';
        ctx.font = `bold 8px ${FONT}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(perfect && i % 5 === 1 ? '必' : '単', 0, 0.5);
      }
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** 左右下から打ち上がる紙吹雪クラッカー */
  private drawConfettiCannons(px: number, py: number, pw: number, ph: number, age: number, n: number): void {
    const ctx = this.ctx;
    const maxT = 2.55;
    if (age < 0 || age > maxT) return;
    const colors = ['#ffcf33', '#3ee08f', '#5cc8ff', '#ff7aa8', '#ffffff', '#ffb347'];
    for (let i = 0; i < n; i++) {
      const leftSide = i % 2 === 0;
      const h1 = hash01(1103 + i * 23);
      const h2 = hash01(1307 + i * 41);
      const h3 = hash01(1511 + i * 59);
      const delay = h3 * 0.14;
      const tt = age - delay;
      if (tt <= 0) continue;
      const ox = leftSide ? px - 6 : px + pw + 6;
      const oy = py + ph - 12;
      const dir = leftSide ? 1 : -1;
      const vx = dir * (95 + h1 * 265);
      const vy = -(290 + h2 * 250);
      // 空気抵抗でふわっと減速しながらヒラヒラ落ちる
      const drag = 1 - Math.exp(-tt * 2.1);
      const x = ox + (vx / 2.1) * drag + Math.sin(tt * (6 + h1 * 4) + i) * 14 * tt;
      const y = oy + (vy / 2.1) * drag + 160 * tt * tt;
      const fade = Math.max(0, 1 - Math.pow(tt / maxT, 2.5));
      const cw = 6 + h1 * 5;
      const ch = (3 + h2 * 3) * (0.25 + 0.75 * Math.abs(Math.cos(tt * (8 + h3 * 6) + i)));
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(x, y);
      ctx.rotate(tt * (leftSide ? 6 : -6) + i);
      ctx.fillStyle = colors[i % colors.length]!;
      ctx.fillRect(-cw / 2, -ch / 2, cw, ch);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  /** 衝撃波リングと放射スパーク */
  private drawImpactBurst(cx: number, cy: number, age: number, power: number, seed: number): void {
    const ctx = this.ctx;
    if (age < 0 || age > 0.5) return;
    const k = age / 0.5;
    const alpha = Math.pow(1 - k, 1.5);
    // 外側リング（黄金）
    ctx.strokeStyle = `rgba(255,224,90,${alpha * 0.9})`;
    ctx.lineWidth = Math.max(1, (1 - k) * 6 * power);
    ctx.beginPath();
    ctx.arc(cx, cy, (14 + k * 95) * power, 0, Math.PI * 2);
    ctx.stroke();
    // 内側リング（赤）
    if (age < 0.32) {
      const k2 = age / 0.32;
      ctx.strokeStyle = `rgba(255,75,90,${(1 - k2) * 0.95})`;
      ctx.lineWidth = Math.max(1, (1 - k2) * 5 * power);
      ctx.beginPath();
      ctx.arc(cx, cy, (8 + k2 * 64) * power, 0, Math.PI * 2);
      ctx.stroke();
    }
    // 放射状の火花線
    const lines = Math.round(10 * power);
    for (let i = 0; i < lines; i++) {
      const a = (i / lines) * Math.PI * 2 + hash01(seed + i) * 0.45;
      const r0 = (12 + k * 75 * (0.7 + hash01(seed + i * 7) * 0.6)) * power;
      const len = (18 + (1 - k) * 26) * power;
      ctx.strokeStyle = i % 2 === 0 ? `rgba(255,236,130,${alpha})` : `rgba(255,100,100,${alpha})`;
      ctx.lineWidth = Math.max(1, 3 * (1 - k));
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0);
      ctx.lineTo(cx + Math.cos(a) * (r0 + len), cy + Math.sin(a) * (r0 + len));
      ctx.stroke();
    }
  }

  /** 画面全体へ集中線を描く */
  private drawSpeedLines(cx: number, cy: number, w: number, h: number, intensity: number, color: string, count: number): void {
    const ctx = this.ctx;
    if (intensity <= 0) return;
    const outer = Math.hypot(w, h);
    const inner = Math.min(w, h) * 0.24;
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = intensity * 0.32;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + (i % 3) * 0.04;
      const spread = 0.014 + (i % 2) * 0.01;
      const rIn = inner * (0.85 + (i % 3) * 0.14);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(a) * rIn, cy + Math.sin(a) * rIn);
      ctx.lineTo(cx + Math.cos(a - spread) * outer, cy + Math.sin(a - spread) * outer);
      ctx.lineTo(cx + Math.cos(a + spread) * outer, cy + Math.sin(a + spread) * outer);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  /** 単位コインが勢いよく四方＆手前へぶっ飛ぶ演出 */
  private drawFlyingCoins(cx: number, cy: number, n: number, age: number, seed: number, big: boolean, mega = false): void {
    const ctx = this.ctx;
    if (age < 0) return;
    const maxT = mega ? 1.85 : 0.92;
    if (age > maxT) return;
    for (let i = 0; i < n; i++) {
      const h1 = hash01(seed + i * 13 + 1);
      const h2 = hash01(seed + i * 29 + 3);
      const h3 = hash01(seed + i * 47 + 7);
      // 少しだけ発射タイミングをずらすと弾幕感が出る
      const delay = mega ? h3 * 0.12 : h3 * 0.04;
      const tt = age - delay;
      if (tt <= 0) continue;

      // 射出角度：通常は右上〜全方向寄り、大爆発は360度全方位！
      const ang = mega
        ? h1 * Math.PI * 2
        : -Math.PI * 0.85 + h1 * Math.PI * 1.15;
      const spd = (mega ? 320 : big ? 280 : 230) + h2 * (mega ? 460 : 300);
      const vx = Math.cos(ang) * spd;
      const vy = Math.sin(ang) * spd - (mega ? 120 : 170);
      const grav = mega ? 520 : 620;
      const x = cx + vx * tt;
      const y = cy + vy * tt + 0.5 * grav * tt * tt;

      // 4枚に1枚は手前（カメラ方向）へズームしながら飛んでくる！
      const towardCam = i % 4 === 0;
      const zoom = towardCam ? 1 + tt * (mega ? 3.2 : 2.2) : 0.85 + h3 * 0.5;
      const fade = Math.max(0, 1 - Math.pow(tt / maxT, 2.2));
      const isRequiredMedal = mega && i % 9 === 0;

      // 黄金の残像軌跡
      ctx.globalAlpha = fade * 0.45;
      for (let tr = 1; tr <= 2; tr++) {
        const pt = Math.max(0, tt - tr * 0.028);
        const tx = cx + vx * pt;
        const ty = cy + vy * pt + 0.5 * grav * pt * pt;
        ctx.fillStyle = isRequiredMedal ? '#ff8a5c' : '#ffe680';
        const r = (isRequiredMedal ? 6 : 4) * zoom * (1 - tr * 0.25);
        ctx.beginPath();
        ctx.arc(tx, ty, Math.max(1.5, r), 0, Math.PI * 2);
        ctx.fill();
      }

      // コイン本体（3D スピン＋回転）
      const spinX = Math.max(0.22, Math.abs(Math.cos(tt * (11 + h2 * 8) + i)));
      const rot = tt * (h1 > 0.5 ? 10 : -10) + i;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.scale(zoom * spinX, zoom);
      const r = isRequiredMedal ? 11 : 8;
      ctx.fillStyle = isRequiredMedal ? '#7a2c10' : '#8a6210';
      ctx.beginPath();
      ctx.arc(0, 0, r + 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isRequiredMedal ? '#ff9f2e' : '#ffd84d';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = isRequiredMedal ? '#ffd580' : '#fff3a8';
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
      ctx.fill();
      // キラッと光るハイライト＆文字
      ctx.fillStyle = isRequiredMedal ? '#8a2800' : '#8a5a00';
      ctx.font = `bold ${isRequiredMedal ? 10 : 8}px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isRequiredMedal ? '必' : '単', 0, 0.5);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

}

export function formatTime(t: number): string {
  // 先に 0.1 秒単位へ丸める（59.96 秒が「0:60.0」にならないように）
  const tenths = Math.round(t * 10);
  const m = Math.floor(tenths / 600);
  const s = (tenths - m * 600) / 10;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

export type HudButtonId = 'retry' | 'full' | 'menu';

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

function clamp(v: number, a: number, b: number): number {
  return Math.max(a, Math.min(b, v));
}

function mod(a: number, n: number): number {
  return ((a % n) + n) % n;
}

/** 0..1 の決定的ハッシュ（リザルト演出の飛び散り用） */
function hash01(seed: number): number {
  const x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function cssVar(name: string): number {
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
}
