// 就活の面接シーンの描画（Interview を読むだけで、書き換えない）
// 回想シーンふうに、上下に黒帯・少しセピア。右に面接官 3 人、左にイスに座った主人公。セリフは吹き出し
import type { Interview, Line, Mood } from './interview';

const FONT = '"Hiragino Kaku Gothic ProN","Hiragino Sans","Noto Sans JP","Yu Gothic",sans-serif';
/** シーンの縦の大きさ（論理 px）。これが画面の高さいっぱいになる */
const SCENE_H = 160;
const FLOOR_Y = 122;
const DESK_Y = 100;

export interface InterviewDrawOpts {
  w: number;
  h: number;
  /** 経過時間（秒） */
  t: number;
  touch: boolean;
  /** シェアボタンを出すか（体験モードでは出さない） */
  share?: boolean;
  /** 主人公の立ち絵（縁取り付き） */
  hero: HTMLCanvasElement;
}

export type ShareRect = { x: number; y: number; w: number; h: number };

/** おしまいの画面ではシェアボタンの場所を返す */
export function drawInterviewScene(ctx: CanvasRenderingContext2D, iv: Interview, o: InterviewDrawOpts): ShareRect | null {
  const { w, h } = o;
  const line = iv.line;
  const lt = iv.ending ? 99 : iv.t;
  const k = h / SCENE_H;
  const SW = w / k; // シーンの横幅（論理 px）
  // ゆれ
  let sx = 0;
  let sy = 0;
  if (!iv.ending && line.shake && lt < 0.6) {
    const a = (1 - lt / 0.6) * 4;
    sx = Math.sin(lt * 70) * a;
    sy = Math.cos(lt * 53) * a * 0.6;
  }
  const bossX = Math.round(SW * 0.7);
  const heroX = Math.round(SW * 0.27);
  const mood: Mood = line.who === 'boss' ? line.mood ?? 'normal' : lastBossMood(iv);
  const talking = !iv.ending && iv.typing;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.scale(k, k);
  ctx.translate(sx, sy);
  drawRoom(ctx, SW, o.t);
  if (mood === 'shock' && line.who === 'boss' && !iv.ending) drawFocusLines(ctx, bossX, 64, SW, lt);
  if (mood === 'hiku' && !iv.ending) drawDrawback(ctx, bossX, SW, o.t);
  drawSideInterviewer(ctx, bossX - 46, 'woman', mood, o.t);
  drawSideInterviewer(ctx, bossX + 46, 'man', mood, o.t);
  drawBoss(ctx, bossX, mood, talking && line.who === 'boss', o.t, lt);
  drawDesk(ctx, bossX, SW);
  drawSeatedHero(ctx, heroX, o.hero, line.who === 'hero' && talking, o.t, mood);
  ctx.restore();

  // 回想ふう：セピアと周りの暗がり
  ctx.fillStyle = 'rgba(255,214,150,0.10)';
  ctx.fillRect(0, 0, w, h);
  const vg = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.72);
  vg.addColorStop(0, 'rgba(40,24,10,0)');
  vg.addColorStop(1, 'rgba(40,24,10,0.45)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, w, h);
  const bar = Math.round(h * 0.06);
  ctx.fillStyle = '#0d0b10';
  ctx.fillRect(0, 0, w, bar);
  ctx.fillRect(0, h - bar, w, bar);

  if (iv.ending) return drawEnding(ctx, iv, o);

  // セリフ
  const text = iv.visibleText();
  if (line.who === 'narration') {
    drawNarration(ctx, w, h, text, lt);
  } else {
    const anchorX = (line.who === 'boss' ? bossX : heroX) * k + sx * k;
    const anchorY = (line.who === 'boss' ? 52 : 74) * k + sy * k;
    drawBubble(ctx, line, text, anchorX, anchorY, w, h, bar, !iv.typing && Math.floor(o.t * 3) % 2 === 0);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.font = `11px ${FONT}`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText(o.touch ? 'タップで次へ' : 'Space・A で次へ', w - 14, h - bar / 2);
  return null;
}

/** いまの行より前で、面接官がした最後の顔 */
function lastBossMood(iv: Interview): Mood {
  for (let i = iv.index; i >= 0; i--) {
    const l = iv.lines[i]!;
    if (l.who === 'boss') return l.mood ?? 'normal';
  }
  return 'normal';
}

// ───────────── 部屋 ─────────────

function drawRoom(ctx: CanvasRenderingContext2D, SW: number, t: number): void {
  // かべ
  const wall = ctx.createLinearGradient(0, 0, 0, FLOOR_Y);
  wall.addColorStop(0, '#efe6d2');
  wall.addColorStop(1, '#dccfb4');
  ctx.fillStyle = wall;
  ctx.fillRect(-20, -20, SW + 40, FLOOR_Y + 20);
  // 腰板
  ctx.fillStyle = '#b89b78';
  ctx.fillRect(-20, FLOOR_Y - 22, SW + 40, 22);
  ctx.fillStyle = '#a88b68';
  ctx.fillRect(-20, FLOOR_Y - 22, SW + 40, 2);
  // 窓（ブラインド）
  const wx = Math.round(SW * 0.06);
  ctx.fillStyle = '#7a6a58';
  ctx.fillRect(wx - 2, 14, 70, 62);
  const sky = ctx.createLinearGradient(0, 16, 0, 74);
  sky.addColorStop(0, '#a9d4ef');
  sky.addColorStop(1, '#e4f1f8');
  ctx.fillStyle = sky;
  ctx.fillRect(wx, 16, 66, 58);
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(wx + 8 + ((t * 3) % 60), 26, 14, 4);
  ctx.fillStyle = '#e9e2d4';
  for (let y = 16; y < 50; y += 4) ctx.fillRect(wx, y, 66, 2);
  ctx.fillStyle = '#7a6a58';
  ctx.fillRect(wx + 32, 16, 2, 58);
  // 時計
  const cx = Math.round(SW * 0.48);
  ctx.fillStyle = '#5a4a3a';
  ctx.beginPath();
  ctx.arc(cx, 26, 9, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#fbf6ea';
  ctx.beginPath();
  ctx.arc(cx, 26, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#2a2018';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, 26);
  ctx.lineTo(cx, 21);
  ctx.moveTo(cx, 26);
  ctx.lineTo(cx + Math.cos(t * 0.5) * 5, 26 + Math.sin(t * 0.5) * 5);
  ctx.stroke();
  // 会社の額
  const fx = Math.round(SW * 0.7) - 18;
  ctx.fillStyle = '#6a5438';
  ctx.fillRect(fx, 10, 36, 20);
  ctx.fillStyle = '#f6efdc';
  ctx.fillRect(fx + 2, 12, 32, 16);
  ctx.fillStyle = '#2c5f8a';
  ctx.font = `bold 7px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('誠心誠意', fx + 18, 20.5);
  // 観葉植物
  const px = Math.round(SW * 0.95);
  ctx.fillStyle = '#7c5a3c';
  ctx.fillRect(px - 7, FLOOR_Y - 14, 14, 14);
  ctx.fillStyle = '#4f8a4a';
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + (i - 2.5) * 0.45;
    ctx.beginPath();
    ctx.ellipse(px + Math.cos(a) * 9, FLOOR_Y - 20 + Math.sin(a) * 10, 4, 9, a + Math.PI / 2, 0, Math.PI * 2);
    ctx.fill();
  }
  // ゆか
  ctx.fillStyle = '#8a6a4a';
  ctx.fillRect(-20, FLOOR_Y, SW + 40, SCENE_H - FLOOR_Y + 20);
  ctx.fillStyle = '#7a5c3e';
  for (let y = FLOOR_Y + 8; y < SCENE_H; y += 10) ctx.fillRect(-20, y, SW + 40, 1);
}

/** おどろきの集中線 */
function drawFocusLines(ctx: CanvasRenderingContext2D, cx: number, cy: number, SW: number, lt: number): void {
  const a = Math.max(0, 1 - lt / 2.2) * 0.9 + 0.1;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = 'rgba(60,70,160,0.14)';
  ctx.fillRect(-20, -20, SW + 40, SCENE_H + 40);
  ctx.fillStyle = '#2a2a50';
  const n = 44;
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 + hash(i) * 0.1;
    const r0 = 40 + hash(i + 7) * 20 + Math.sin(lt * 30 + i) * 3;
    const r1 = 400;
    const wd = 0.012 + hash(i + 3) * 0.02;
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0);
    ctx.lineTo(cx + Math.cos(ang - wd) * r1, cy + Math.sin(ang - wd) * r1);
    ctx.lineTo(cx + Math.cos(ang + wd) * r1, cy + Math.sin(ang + wd) * r1);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

/** 引いている：面接官の後ろが青ざめて、上から縦線が下りてくる */
function drawDrawback(ctx: CanvasRenderingContext2D, cx: number, SW: number, t: number): void {
  ctx.save();
  ctx.fillStyle = 'rgba(80,100,170,0.13)';
  ctx.fillRect(-20, -20, SW + 40, SCENE_H + 40);
  ctx.fillStyle = 'rgba(50,60,120,0.35)';
  for (let i = 0; i < 16; i++) {
    const x = cx - 60 + i * 8 + (hash(i) - 0.5) * 4;
    const len = 26 + hash(i + 11) * 22;
    const drop = Math.min(1, ((t * 0.8 + hash(i + 5)) % 1) * 3);
    ctx.fillRect(Math.round(x), 0, 1, Math.round(len * drop));
  }
  ctx.restore();
}

function drawDesk(ctx: CanvasRenderingContext2D, bossX: number, SW: number): void {
  const x0 = bossX - 74;
  const x1 = Math.min(SW + 10, bossX + 74);
  ctx.fillStyle = '#5a4230';
  ctx.fillRect(x0, DESK_Y, x1 - x0, 4);
  ctx.fillStyle = '#6e5038';
  ctx.fillRect(x0 + 2, DESK_Y + 4, x1 - x0 - 4, FLOOR_Y - DESK_Y - 4);
  ctx.fillStyle = '#5a4230';
  ctx.fillRect(x0 + 2, DESK_Y + 10, x1 - x0 - 4, 1);
  // 机の上の書類と水
  ctx.fillStyle = '#fbfbf4';
  ctx.fillRect(bossX - 12, DESK_Y - 2, 16, 3);
  ctx.fillRect(bossX + 30, DESK_Y - 2, 14, 3);
  ctx.fillStyle = 'rgba(190,225,245,0.9)';
  ctx.fillRect(bossX + 14, DESK_Y - 7, 4, 7);
  ctx.fillRect(bossX - 34, DESK_Y - 7, 4, 7);
}

// ───────────── 面接官 ─────────────

function drawBoss(ctx: CanvasRenderingContext2D, x: number, mood: Mood, talking: boolean, t: number, lt: number): void {
  const bob = talking ? Math.round(Math.abs(Math.sin(t * 14)) * 1) : 0;
  const jump = mood === 'shock' && lt < 0.25 ? -3 : 0;
  const lean = mood === 'hiku' ? -2 : 0; // 引いて、少しのけぞる
  const y = 58 + bob + jump + lean; // 頭のてっぺん
  // 体（スーツ）
  ctx.fillStyle = '#2d3550';
  ctx.fillRect(x - 15, y + 20, 30, DESK_Y - (y + 20) + 2);
  ctx.fillRect(x - 17, y + 24, 34, DESK_Y - (y + 24) + 2);
  // シャツとネクタイ
  ctx.fillStyle = '#f4f4f0';
  ctx.beginPath();
  ctx.moveTo(x - 5, y + 19);
  ctx.lineTo(x + 5, y + 19);
  ctx.lineTo(x, y + 30);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#b8282e';
  ctx.fillRect(x - 1, y + 20, 3, 10);
  // 腕（机の上で手を組む）
  ctx.fillStyle = '#262d45';
  ctx.fillRect(x - 17, DESK_Y - 8, 10, 8);
  ctx.fillRect(x + 7, DESK_Y - 8, 10, 8);
  ctx.fillStyle = '#f1c39c';
  ctx.fillRect(x - 7, DESK_Y - 6, 14, 5);
  // 首と顔
  const skin = mood === 'hiku' ? '#e2cfc6' : mood === 'shock' ? '#e8c8b4' : '#f1c39c';
  ctx.fillStyle = skin;
  ctx.fillRect(x - 3, y + 16, 6, 4);
  ctx.fillRect(x - 8, y + 2, 16, 16);
  ctx.fillRect(x - 9, y + 7, 18, 7);
  // 髪（白髪まじり、横だけ）
  ctx.fillStyle = '#8f8f98';
  ctx.fillRect(x - 9, y + 2, 4, 8);
  ctx.fillRect(x + 5, y + 2, 4, 8);
  ctx.fillRect(x - 7, y, 14, 3);
  ctx.fillStyle = '#a8a8b0';
  ctx.fillRect(x - 4, y, 8, 1);
  // めがね
  ctx.fillStyle = '#20202a';
  ctx.fillRect(x - 7, y + 7, 6, 1);
  ctx.fillRect(x + 1, y + 7, 6, 1);
  ctx.fillRect(x - 1, y + 8, 2, 1);
  ctx.fillRect(x - 7, y + 7, 1, 4);
  ctx.fillRect(x - 2, y + 7, 1, 4);
  ctx.fillRect(x + 1, y + 7, 1, 4);
  ctx.fillRect(x + 6, y + 7, 1, 4);
  ctx.fillRect(x - 7, y + 11, 6, 1);
  ctx.fillRect(x + 1, y + 11, 6, 1);
  // 目
  ctx.fillStyle = '#1a1620';
  if (mood === 'happy') {
    ctx.fillRect(x - 6, y + 9, 1, 1);
    ctx.fillRect(x - 5, y + 8, 2, 1);
    ctx.fillRect(x - 3, y + 9, 1, 1);
    ctx.fillRect(x + 2, y + 9, 1, 1);
    ctx.fillRect(x + 3, y + 8, 2, 1);
    ctx.fillRect(x + 5, y + 9, 1, 1);
  } else if (mood === 'shock') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(x - 6, y + 8, 4, 3);
    ctx.fillRect(x + 2, y + 8, 4, 3);
    ctx.fillStyle = '#1a1620';
    ctx.fillRect(x - 4, y + 9, 1, 1);
    ctx.fillRect(x + 4, y + 9, 1, 1);
  } else if (mood === 'hiku') {
    // 点の目
    ctx.fillRect(x - 4, y + 9, 1, 1);
    ctx.fillRect(x + 4, y + 9, 1, 1);
  } else {
    ctx.fillRect(x - 5, y + 9, 2, 2);
    ctx.fillRect(x + 3, y + 9, 2, 2);
  }
  // まゆ
  ctx.fillStyle = '#6a6a74';
  if (mood === 'sweat' || mood === 'hiku') {
    ctx.fillRect(x - 6, y + 5, 2, 1);
    ctx.fillRect(x - 4, y + 4, 2, 1);
    ctx.fillRect(x + 2, y + 4, 2, 1);
    ctx.fillRect(x + 4, y + 5, 2, 1);
  } else {
    ctx.fillRect(x - 6, y + 4 + (mood === 'shock' ? -1 : 0), 4, 1);
    ctx.fillRect(x + 2, y + 4 + (mood === 'shock' ? -1 : 0), 4, 1);
  }
  // 口
  ctx.fillStyle = '#6a2a2a';
  const open = talking && Math.floor(t * 12) % 2 === 0;
  if (mood === 'shock') {
    ctx.fillRect(x - 2, y + 13, 4, 4);
  } else if (mood === 'hiku') {
    // ひきつった口
    ctx.fillRect(x - 3, y + 14, 6, 1);
    ctx.fillRect(x - 4, y + 15, 1, 1);
    ctx.fillRect(x + 3, y + 15, 1, 1);
  } else if (mood === 'happy') {
    ctx.fillRect(x - 3, y + 13, 6, open ? 3 : 2);
    ctx.fillStyle = skin;
    if (!open) ctx.fillRect(x - 2, y + 13, 4, 1);
  } else if (mood === 'sweat') {
    ctx.fillRect(x - 3, y + 14, 2, 1);
    ctx.fillRect(x - 1, y + 13, 2, 1);
    ctx.fillRect(x + 1, y + 14, 2, 1);
  } else {
    ctx.fillRect(x - 2, y + 14, 4, open ? 2 : 1);
  }
  // おまけの記号
  if (mood === 'sweat' || mood === 'shock' || mood === 'hiku') drawSweat(ctx, x + 10, y + 3, t);
  if (mood === 'hiku') {
    // 顔に青い縦線、汗をもう 1 つ、「……」
    ctx.fillStyle = 'rgba(70,80,200,0.5)';
    for (let i = 0; i < 6; i++) ctx.fillRect(x - 6 + i * 2.4, y + 2, 1, 6);
    drawSweat(ctx, x - 11, y + 6, t + 0.5);
    ctx.fillStyle = '#3a3a60';
    ctx.font = `bold 9px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('……', x + 17, y - 2);
  }
  if (mood === 'shock') {
    // 顔の青線
    ctx.fillStyle = 'rgba(70,80,200,0.55)';
    for (let i = 0; i < 4; i++) ctx.fillRect(x - 5 + i * 3, y + 2, 1, 4);
    ctx.fillStyle = '#d42f2f';
    ctx.font = `bold 12px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const p = Math.min(1, lt * 5);
    ctx.fillText('!!', x - 16, y - 2 - p * 3);
  }
}

function drawSweat(ctx: CanvasRenderingContext2D, x: number, y: number, t: number): void {
  const dy = (t * 6) % 6;
  ctx.fillStyle = '#7cc4f0';
  ctx.beginPath();
  ctx.moveTo(x, y + dy);
  ctx.quadraticCurveTo(x + 3, y + dy + 4, x, y + dy + 5);
  ctx.quadraticCurveTo(x - 3, y + dy + 4, x, y + dy);
  ctx.fill();
}

/** 両わきの面接官（しゃべらない。おどろくと一緒に汗をかく） */
function drawSideInterviewer(ctx: CanvasRenderingContext2D, x: number, kind: 'woman' | 'man', mood: Mood, t: number): void {
  const y = 64;
  ctx.fillStyle = kind === 'woman' ? '#3a3a48' : '#3b4252';
  ctx.fillRect(x - 12, y + 18, 24, DESK_Y - (y + 18) + 2);
  ctx.fillStyle = '#f4f4f0';
  ctx.fillRect(x - 3, y + 17, 6, 5);
  if (kind === 'man') {
    ctx.fillStyle = '#2a5a8a';
    ctx.fillRect(x - 1, y + 18, 2, 7);
  }
  ctx.fillStyle = '#f1c39c';
  ctx.fillRect(x - 2, y + 14, 4, 4);
  ctx.fillRect(x - 6, y + 2, 12, 13);
  if (kind === 'woman') {
    ctx.fillStyle = '#2a1c18';
    ctx.fillRect(x - 7, y, 14, 4);
    ctx.fillRect(x - 8, y + 2, 3, 15);
    ctx.fillRect(x + 5, y + 2, 3, 15);
  } else {
    ctx.fillStyle = '#3a2c26';
    ctx.fillRect(x - 7, y, 14, 4);
    ctx.fillRect(x - 7, y + 2, 2, 5);
    ctx.fillStyle = '#20202a';
    ctx.fillRect(x - 5, y + 7, 4, 1);
    ctx.fillRect(x + 1, y + 7, 4, 1);
  }
  ctx.fillStyle = '#1a1620';
  ctx.fillRect(x - 4, y + 8, 1, 2);
  ctx.fillRect(x + 3, y + 8, 1, 2);
  ctx.fillStyle = '#8a3a3a';
  if (mood === 'shock') ctx.fillRect(x - 1, y + 12, 2, 2);
  else if (mood === 'hiku') ctx.fillRect(x - 2, y + 13, 4, 1);
  else ctx.fillRect(x - 2, y + 12, 4, 1);
  if (mood !== 'normal' && mood !== 'happy') drawSweat(ctx, x + 7, y + 3, t + (kind === 'man' ? 0.4 : 0));
  // 手元のメモ
  ctx.fillStyle = '#fbfbf4';
  ctx.fillRect(x - 6, DESK_Y - 4, 10, 4);
  ctx.fillStyle = kind === 'woman' ? '#3a3a48' : '#3b4252';
  ctx.fillRect(x - 9, DESK_Y - 6, 6, 6);
  ctx.fillRect(x + 3, DESK_Y - 6, 6, 6);
}

// ───────────── 主人公 ─────────────

/** イスに座った主人公（立ち絵の上半身と、すねから下をつなげる） */
function drawSeatedHero(ctx: CanvasRenderingContext2D, x: number, img: HTMLCanvasElement, talking: boolean, t: number, mood: Mood): void {
  const seatY = FLOOR_Y - 13;
  // イスの背もたれ
  ctx.fillStyle = '#3c4048';
  ctx.fillRect(x - 10, seatY - 22, 20, 20);
  ctx.fillStyle = '#4c5260';
  ctx.fillRect(x - 9, seatY - 21, 18, 18);
  // 体：絵の 0〜20 行目（頭〜腰）
  const bob = talking ? Math.round(Math.abs(Math.sin(t * 12))) : 0;
  const shrink = mood === 'hiku' || mood === 'shock' ? 1 : 0; // 驚かれる・引かれると少し縮こまる
  const upper = 21;
  const ox = Math.round(x - img.width / 2);
  ctx.drawImage(img, 0, 0, img.width, upper, ox, seatY - upper + 1 + bob + shrink, img.width, upper);
  // 座面
  ctx.fillStyle = '#2e3138';
  ctx.fillRect(x - 11, seatY, 22, 4);
  ctx.fillStyle = '#4c5260';
  ctx.fillRect(x - 11, seatY, 22, 1);
  // ひざから下：絵の最後の 9 行
  const lower = 9;
  ctx.drawImage(img, 0, img.height - lower - 1, img.width, lower + 1, ox, FLOOR_Y - lower, img.width, lower + 1);
  // イスの脚
  ctx.fillStyle = '#2e3138';
  ctx.fillRect(x - 10, seatY + 4, 2, FLOOR_Y - seatY - 4);
  ctx.fillRect(x + 8, seatY + 4, 2, FLOOR_Y - seatY - 4);
  // 驚かれる・引かれているあいだは汗
  if (mood === 'hiku' || mood === 'shock') drawSweat(ctx, x + 7, seatY - 19, t + 0.2);
}

// ───────────── セリフ ─────────────

/** 吹き出しの幅で折り返す（\n では必ず改行） */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  return text.split('\n').flatMap((part) => wrapLine(ctx, part, maxW));
}

function wrapLine(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const out: string[] = [];
  let cur = '';
  for (const ch of text) {
    if (ctx.measureText(cur + ch).width > maxW && cur) {
      // 句読点や閉じかっこは行頭に来ないように前の行へ
      if ('、。！？」』）…'.includes(ch)) {
        cur += ch;
        continue;
      }
      out.push(cur);
      cur = ch;
    } else {
      cur += ch;
    }
  }
  if (cur) out.push(cur);
  return out;
}

function drawBubble(
  ctx: CanvasRenderingContext2D,
  line: Line,
  text: string,
  ax: number,
  ay: number,
  w: number,
  h: number,
  bar: number,
  arrow: boolean,
): void {
  const boss = line.who === 'boss';
  const fs = line.big ? Math.min(30, h * 0.08) : Math.min(17, Math.max(13, h * 0.042));
  ctx.font = `bold ${fs}px ${FONT}`;
  const maxW = Math.min(w * 0.46, 420);
  // 全文で大きさを決める（文字が出るたびに吹き出しが伸びないように）
  const full = wrap(ctx, line.text, maxW);
  const shown = wrap(ctx, text, maxW);
  const lh = fs * 1.4;
  const bw = Math.max(...full.map((l) => ctx.measureText(l).width)) + 32;
  const bh = full.length * lh + 26;
  let bx = boss ? ax - bw * 0.7 : ax - bw * 0.25;
  bx = Math.max(12, Math.min(w - bw - 12, bx));
  const by = Math.max(bar + 10, ay - bh - 22);
  const tipY = ay - 2;
  const spiky = line.shake;
  const fill = spiky ? '#fffbea' : '#ffffff';

  ctx.save();
  ctx.lineWidth = 3;
  ctx.strokeStyle = '#1c1820';
  ctx.fillStyle = fill;
  if (spiky) {
    // ギザギザの吹き出し
    ctx.beginPath();
    const cx = bx + bw / 2;
    const cy = by + bh / 2;
    const n = 26;
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      const r = i % 2 === 0 ? 1.1 : 0.94;
      const px = cx + Math.cos(a) * (bw / 2 + 10) * r;
      const py = cy + Math.sin(a) * (bh / 2 + 8) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 14);
    ctx.fill();
    ctx.stroke();
  }
  // しっぽ
  const baseX = Math.max(bx + 20, Math.min(bx + bw - 20, ax));
  ctx.beginPath();
  ctx.moveTo(baseX - 8, by + bh - 1);
  ctx.lineTo(ax, tipY);
  ctx.lineTo(baseX + 8, by + bh - 1);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(baseX - 8, by + bh);
  ctx.lineTo(ax, tipY);
  ctx.lineTo(baseX + 8, by + bh);
  ctx.stroke();
  ctx.fillStyle = fill;
  ctx.fillRect(baseX - 7, by + bh - 4, 14, 4);

  // 名札
  const name = boss ? '面接官' : 'シャー☆シン';
  ctx.font = `bold 11px ${FONT}`;
  const nw = ctx.measureText(name).width + 14;
  ctx.fillStyle = boss ? '#2c3a5a' : '#2b2a38';
  ctx.beginPath();
  ctx.roundRect(bx + 10, by - 9, nw, 17, 8);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(name, bx + 17, by - 0.5);

  // 本文
  ctx.font = `bold ${fs}px ${FONT}`;
  ctx.fillStyle = line.big ? '#c81e2e' : '#1c1820';
  ctx.textBaseline = 'top';
  shown.forEach((l, i) => ctx.fillText(l, bx + 16, by + 15 + i * lh));
  if (arrow) {
    ctx.fillStyle = '#c81e2e';
    ctx.beginPath();
    ctx.moveTo(bx + bw - 20, by + bh - 14);
    ctx.lineTo(bx + bw - 12, by + bh - 14);
    ctx.lineTo(bx + bw - 16, by + bh - 9);
    ctx.fill();
  }
  ctx.restore();
}

function drawNarration(ctx: CanvasRenderingContext2D, w: number, h: number, text: string, lt: number): void {
  ctx.save();
  ctx.globalAlpha = Math.min(1, lt * 3);
  ctx.fillStyle = 'rgba(10,8,14,0.72)';
  ctx.fillRect(0, h * 0.4, w, h * 0.2);
  ctx.fillStyle = '#fff6dc';
  ctx.font = `bold ${Math.min(22, h * 0.055)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h * 0.5);
  ctx.restore();
}

// ───────────── おしまい ─────────────

function drawEnding(ctx: CanvasRenderingContext2D, iv: Interview, o: InterviewDrawOpts): ShareRect | null {
  const { w, h } = o;
  const t = iv.endT;
  ctx.save();
  ctx.fillStyle = `rgba(10,8,14,${Math.min(0.78, t * 1.2)})`;
  ctx.fillRect(0, 0, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const cx = w / 2;
  const cy = h * (iv.verdict === 'naitei' ? 0.38 : 0.44);
  if (iv.verdict === 'naitei') {
    // 内定のハンコ
    const p = Math.min(1, t / 0.35);
    const s = 1 + (1 - p) * 1.8;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-0.15);
    ctx.scale(s, s);
    ctx.globalAlpha = p;
    const r = Math.min(h * 0.19, 80);
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#e0303c';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 9, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#e0303c';
    ctx.font = `bold ${r * 0.62}px ${FONT}`;
    ctx.fillText('内定', 0, 2);
    ctx.restore();
    if (t > 0.5) {
      ctx.globalAlpha = Math.min(1, (t - 0.5) * 3);
      ctx.fillStyle = '#ffcf33';
      ctx.font = `bold ${Math.min(22, h * 0.055)}px ${FONT}`;
      ctx.fillText('卒業おめでとう！ 春から社会人！', cx, cy + Math.min(h * 0.19, 80) + 24);
    }
  } else {
    // お祈りメール
    const p = Math.min(1, t / 0.5);
    const mw = Math.min(w * 0.7, 460);
    const mh = Math.min(h * 0.5, 210);
    const mx = cx - mw / 2;
    const my = cy - mh / 2 + (1 - p) * 40;
    ctx.globalAlpha = p;
    ctx.fillStyle = '#fbfbf6';
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, mh, 10);
    ctx.fill();
    ctx.fillStyle = '#2c3a5a';
    ctx.beginPath();
    ctx.roundRect(mx, my, mw, 30, [10, 10, 0, 0]);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('✉ 選考結果のお知らせ', mx + 14, my + 15);
    ctx.fillStyle = '#2a2a33';
    const fs = Math.min(15, h * 0.04);
    ctx.font = `${fs}px ${FONT}`;
    const body = ['先日はお忙しい中、面接にお越しいただき', 'ありがとうございました。', '慎重に検討しました結果、誠に残念ながら……', '今後のご活躍を心よりお祈り申し上げます。'];
    body.forEach((l, i) => ctx.fillText(l, mx + 18, my + 30 + mh * 0.14 + i * fs * 1.6));
    ctx.textAlign = 'center';
    if (t > 0.7) {
      // 「お祈り」のハンコ
      const q = Math.min(1, (t - 0.7) / 0.25);
      ctx.save();
      ctx.translate(mx + mw - 58, my + mh - 46);
      ctx.rotate(0.2);
      const s = 1 + (1 - q) * 1.5;
      ctx.scale(s, s);
      ctx.globalAlpha = q;
      ctx.strokeStyle = '#3a5ad0';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#3a5ad0';
      ctx.font = `bold 17px ${FONT}`;
      ctx.fillText('お祈り', 0, 1);
      ctx.restore();
    }
  }
  ctx.globalAlpha = 1;
  if (t > 1.2) {
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold ${Math.min(28, h * 0.07)}px ${FONT}`;
    ctx.fillText('― おしまい ―', cx, h * 0.84);
    if (Math.floor(t * 2) % 2 === 0) {
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.font = `12px ${FONT}`;
      ctx.fillText(o.touch ? 'タップでステージ選択へ' : 'Space・A でステージ選択へ', cx, h * 0.84 + 26);
    }
  }
  let share: ShareRect | null = null;
  if (t > 1.2 && o.share !== false) {
    const bw = 150;
    const bh = 34;
    share = { x: w - bw - 18, y: Math.round(h * 0.06) + 12, w: bw, h: bh };
    drawShareButton(ctx, share, o.touch);
  }
  ctx.restore();
  return share;
}

/** 「結果をシェア」ボタン（リザルトとおしまいの画面で共通） */
export function drawShareButton(ctx: CanvasRenderingContext2D, r: ShareRect, touch: boolean, fs = 14): void {
  ctx.save();
  ctx.fillStyle = '#1d9bf0';
  ctx.beginPath();
  ctx.roundRect(r.x, r.y, r.w, r.h, r.h / 2);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `bold ${fs}px ${FONT}`;
  ctx.fillText(touch ? '結果をシェア' : '結果をシェア (S)', r.x + r.w / 2, r.y + r.h / 2 + 1);
  ctx.restore();
}

function hash(i: number): number {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}
