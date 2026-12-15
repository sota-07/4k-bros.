// キーボードと、スマホ用の半透明コントローラー
import { type InputState, emptyInput } from './game';

export type ButtonId = 'A' | 'B' | 'X' | 'Y';

export const BUTTON_LABEL: Record<ButtonId, string> = {
  A: 'ジャンプ',
  B: 'ダッシュ',
  X: 'つかむ',
  Y: '',
};

export interface PadLayout {
  dpad: { x: number; y: number; r: number };
  buttons: Record<ButtonId, { x: number; y: number; r: number }>;
}

const KEYMAP: Record<string, (keyof InputState)[]> = {
  KeyA: ['left'],
  ArrowLeft: ['left'],
  KeyD: ['right'],
  ArrowRight: ['right'],
  KeyW: ['jump', 'up'],
  ArrowUp: ['up'],
  KeyS: ['down'],
  ArrowDown: ['down'],
  Space: ['jump'],
  ShiftLeft: ['dash'],
  ShiftRight: ['dash'],
  KeyJ: ['dash'],
  KeyE: ['grab'],
  KeyK: ['grab'],
};

interface TouchPoint {
  x: number;
  y: number;
  /** 指を置いた場所で、十字キー用かボタン用かを決める */
  side: 'pad' | 'buttons' | 'ui';
}

export class Input {
  private keys = new Set<string>();
  private touches = new Map<number, TouchPoint>();
  touchMode: boolean;
  layout: PadLayout = { dpad: { x: 0, y: 0, r: 1 }, buttons: {} as PadLayout['buttons'] };
  pressedButtons = new Set<ButtonId>();
  padVector = { x: 0, y: 0 };
  /** 画面上部（HUD のボタンなど）をタップしたとき */
  onTap: (x: number, y: number) => void = () => {};
  onKey: (code: string) => void = () => {};
  /** キー・タッチ・マウスで何か操作があったとき（体験モードの無操作タイマー用） */
  onActivity: () => void = () => {};
  /** メニュー画面のときは、どこをタップしても onTap に渡す（コントローラーは使わない） */
  menuMode = false;
  /** ゲーム中でも、ここを押したらコントローラーではなく onTap に渡す（リザルトのシェアボタンなど） */
  tapZones: { x: number; y: number; w: number; h: number }[] = [];

  constructor(private el: HTMLElement) {
    this.touchMode = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    window.addEventListener('keydown', (e) => {
      if (KEYMAP[e.code] || e.code === 'KeyR' || e.code === 'Enter' || e.code === 'F10') e.preventDefault();
      this.onActivity();
      if (!e.repeat) this.onKey(e.code);
      this.keys.add(e.code);
      this.touchMode = false;
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touches.clear();
    });

    el.addEventListener('pointerdown', (e) => {
      this.onActivity();
      if (e.pointerType === 'touch') this.touchMode = true;
      const inZone = this.tapZones.some((z) => e.clientX >= z.x && e.clientX <= z.x + z.w && e.clientY >= z.y && e.clientY <= z.y + z.h);
      if (inZone || this.menuMode || (e.pointerType === 'mouse' && !this.touchMode)) {
        this.onTap(e.clientX, e.clientY);
        return;
      }
      el.setPointerCapture?.(e.pointerId);
      const side = this.sideOf(e.clientX, e.clientY);
      this.touches.set(e.pointerId, { x: e.clientX, y: e.clientY, side });
      if (side === 'ui') this.onTap(e.clientX, e.clientY);
      e.preventDefault();
    });
    el.addEventListener('pointermove', (e) => {
      const t = this.touches.get(e.pointerId);
      if (!t) return;
      this.onActivity();
      t.x = e.clientX;
      t.y = e.clientY;
      e.preventDefault();
    });
    const end = (e: PointerEvent) => {
      this.touches.delete(e.pointerId);
    };
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** 画面サイズ（CSS px）とセーフエリアから、コントローラーの位置を決める */
  setLayout(w: number, h: number, safeLeft: number, safeRight: number, safeBottom: number): void {
    const s = Math.max(0.75, Math.min(1.35, Math.min(w, h) / 380));
    const r = 64 * s;
    const margin = 18 * s;
    const bottom = Math.max(safeBottom, 10 * s);
    const dpad = { x: safeLeft + margin + r, y: h - bottom - margin - r, r };
    const br = 27 * s;
    const d = 46 * s;
    const cx = w - safeRight - margin - d - br;
    const cy = h - bottom - margin - d - br + 6 * s;
    this.layout = {
      dpad,
      buttons: {
        A: { x: cx + d, y: cy, r: br },
        B: { x: cx, y: cy + d, r: br },
        X: { x: cx, y: cy - d, r: br },
        Y: { x: cx - d, y: cy, r: br },
      },
    };
  }

  private sideOf(x: number, y: number): TouchPoint['side'] {
    const { dpad } = this.layout;
    const w = this.el.clientWidth;
    if (y < 64 && Math.hypot(x - dpad.x, y - dpad.y) > dpad.r * 1.6) return 'ui';
    return x < w / 2 ? 'pad' : 'buttons';
  }

  read(): InputState {
    const s = emptyInput();
    for (const code of this.keys) for (const k of KEYMAP[code] ?? []) s[k] = true;

    this.pressedButtons.clear();
    this.padVector = { x: 0, y: 0 };
    const { dpad, buttons } = this.layout;
    for (const t of this.touches.values()) {
      if (t.side === 'pad') {
        const dx = t.x - dpad.x;
        const dy = t.y - dpad.y;
        const dist = Math.hypot(dx, dy);
        if (dist < dpad.r * 0.22) continue;
        const k = Math.min(1, dist / dpad.r);
        this.padVector = { x: (dx / dist) * k, y: (dy / dist) * k };
        // 斜めも取りやすいよう、軸から 22.5° より外なら両方押し
        const lim = dist * 0.38;
        if (dx > lim) s.right = true;
        if (dx < -lim) s.left = true;
        if (dy > lim) s.down = true;
        if (dy < -lim) s.up = true;
      } else if (t.side === 'buttons') {
        let best: ButtonId | null = null;
        let bestD = Infinity;
        for (const id of Object.keys(buttons) as ButtonId[]) {
          const b = buttons[id];
          const d = Math.hypot(t.x - b.x, t.y - b.y);
          if (d < b.r * 1.15) this.pressedButtons.add(id);
          if (d < bestD) {
            bestD = d;
            best = id;
          }
        }
        if (best && bestD < buttons[best].r * 2.2) this.pressedButtons.add(best);
      }
    }
    if (this.pressedButtons.has('A')) s.jump = true;
    if (this.pressedButtons.has('B')) s.dash = true;
    if (this.pressedButtons.has('X')) s.grab = true;
    return s;
  }
}
