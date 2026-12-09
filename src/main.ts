import { Game } from './game';
import { Input } from './input';
import { buildTestStage } from './level';
import { buildYear1 } from './stages/year1';
import { Renderer, cssVar } from './render';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
// #test で操作テスト用の試験ステージ、それ以外は 1 年ステージ
const game = new Game(location.hash === '#test' ? buildTestStage() : buildYear1());
const input = new Input(canvas);
const renderer = new Renderer(ctx);
const portraitTouch = matchMedia('(orientation: portrait) and (pointer: coarse)');

const root = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => void };
renderer.canFullscreen = !!(root.requestFullscreen || root.webkitRequestFullscreen);

function resize(): void {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  renderer.resize(w, h, dpr);
  renderer.safe = { left: cssVar('--sal'), right: cssVar('--sar'), bottom: cssVar('--sab') };
  input.setLayout(w, h, renderer.safe.left, renderer.safe.right, renderer.safe.bottom);
}
window.addEventListener('resize', resize);
window.addEventListener('orientationchange', () => setTimeout(resize, 200));
resize();

async function toggleFullscreen(): Promise<void> {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
      return;
    }
    if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
    else root.webkitRequestFullscreen?.();
    const orientation = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
    await orientation.lock?.('landscape').catch(() => {});
  } catch {
    // 全画面にできない端末では何もしない
  }
}

input.onTap = (x, y) => {
  for (const b of renderer.hudButtons) {
    if (Math.hypot(x - b.x, y - b.y) < b.r + 8) {
      if (b.id === 'retry') game.reset();
      else void toggleFullscreen();
    }
  }
};
input.onKey = (code) => {
  if (code === 'KeyR') game.reset();
  if (code === 'KeyF') void toggleFullscreen();
};

const STEP = 1 / 60;
let acc = 0;
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const state = input.read();
  if (!portraitTouch.matches) {
    acc += dt;
    while (acc >= STEP) {
      game.update(STEP, state);
      acc -= STEP;
    }
  }
  renderer.draw(game, input, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// テスト・デバッグ用
(window as unknown as { __game: Game }).__game = game;
