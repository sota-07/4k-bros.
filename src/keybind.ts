// キーボードのキー設定（キーバインド）。1 つの操作に 2 つまでキーを割り当てられる
import type { InputState } from './game';

export type Action = keyof InputState;

export const ACTIONS: { id: Action; label: string }[] = [
  { id: 'left', label: '左へ移動' },
  { id: 'right', label: '右へ移動' },
  { id: 'up', label: '上を向く' },
  { id: 'down', label: '下を向く' },
  { id: 'jump', label: 'ジャンプ' },
  { id: 'dash', label: 'ダッシュ' },
  { id: 'grab', label: 'つかむ・投げる' },
];

export type Binds = Record<Action, [string | null, string | null]>;

export const DEFAULT_BINDS: Binds = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
  jump: ['Space', 'KeyW'],
  dash: ['ShiftLeft', 'KeyJ'],
  grab: ['KeyE', 'KeyK'],
};

/** 操作には割り当てられないキー（メニュー・体験モードの切り替えに使う） */
export const RESERVED = new Set(['Escape', 'Enter', 'NumpadEnter', 'F10', 'Tab', 'Backspace', 'Delete', 'MetaLeft', 'MetaRight']);

const KEY = 'gpa5-keybinds';

function cloneBinds(b: Binds): Binds {
  const out = {} as Binds;
  for (const a of ACTIONS) out[a.id] = [b[a.id][0], b[a.id][1]];
  return out;
}

function load(): Binds {
  const b = cloneBinds(DEFAULT_BINDS);
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return b;
    const saved = JSON.parse(raw) as Partial<Record<Action, unknown>>;
    for (const a of ACTIONS) {
      const v = saved[a.id];
      if (Array.isArray(v) && v.length === 2) {
        b[a.id] = [typeof v[0] === 'string' ? v[0] : null, typeof v[1] === 'string' ? v[1] : null];
      }
    }
  } catch {
    // 読めなければ初期設定
  }
  return b;
}

let binds = load();
let map = buildMap(binds);

/** 左右どちらの Shift なども同じキーとして扱う */
export function normalize(code: string): string {
  if (code === 'ShiftRight') return 'ShiftLeft';
  if (code === 'ControlRight') return 'ControlLeft';
  if (code === 'AltRight') return 'AltLeft';
  return code;
}

export function buildMap(b: Binds): Record<string, Action[]> {
  const m: Record<string, Action[]> = {};
  for (const a of ACTIONS) {
    for (const code of b[a.id]) {
      if (!code) continue;
      (m[code] ??= []).push(a.id);
    }
  }
  return m;
}

function save(): void {
  map = buildMap(binds);
  try {
    localStorage.setItem(KEY, JSON.stringify(binds));
  } catch {
    // 保存できなくても、開いているあいだは有効
  }
}

export function getBinds(): Binds {
  return binds;
}

/** そのキーで動く操作 */
export function actionsOf(code: string): Action[] {
  return map[normalize(code)] ?? [];
}

/** そのキーが何かの操作に使われているか（ショートカットと重ならないように） */
export function isBound(code: string): boolean {
  return actionsOf(code).length > 0;
}

/**
 * action の slot 番目に code を割り当てる。ほかの操作で使っていたら、そちらからは外す。
 * 割り当てられないキーなら false
 */
export function assign(action: Action, slot: 0 | 1, code: string): boolean {
  const c = normalize(code);
  if (RESERVED.has(c)) return false;
  for (const a of ACTIONS) {
    for (const s of [0, 1] as const) {
      if (binds[a.id][s] === c && !(a.id === action && s === slot)) binds[a.id][s] = null;
    }
  }
  binds[action][slot] = c;
  save();
  return true;
}

export function clearSlot(action: Action, slot: 0 | 1): void {
  binds[action][slot] = null;
  save();
}

export function resetBinds(): void {
  binds = cloneBinds(DEFAULT_BINDS);
  save();
}

/** 画面に出すキーの名前 */
export function keyName(code: string | null): string {
  if (!code) return '―';
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return `テンキー${code.slice(6)}`;
  const names: Record<string, string> = {
    ArrowLeft: '←',
    ArrowRight: '→',
    ArrowUp: '↑',
    ArrowDown: '↓',
    Space: 'Space',
    ShiftLeft: 'Shift',
    ControlLeft: 'Ctrl',
    AltLeft: 'Alt',
    CapsLock: 'CapsLock',
    Comma: ',',
    Period: '.',
    Slash: '/',
    Semicolon: ';',
    Quote: "'",
    BracketLeft: '[',
    BracketRight: ']',
    Backslash: '\\',
    Minus: '-',
    Equal: '=',
    Backquote: '`',
    IntlRo: '\\',
    IntlYen: '¥',
  };
  return names[code] ?? code;
}

/** 「W・Space」のように、その操作のキーをまとめて書く */
export function keysText(action: Action): string {
  const ks = binds[action].filter((c): c is string => !!c).map(keyName);
  return ks.length ? ks.join('・') : '未設定';
}
