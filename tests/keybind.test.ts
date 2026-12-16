import { beforeEach, describe, expect, it } from 'vitest';
import { actionsOf, assign, clearSlot, getBinds, isBound, keyName, keysText, resetBinds } from '../src/keybind';

describe('キー設定', () => {
  beforeEach(() => resetBinds());

  it('初期設定では今までと同じキーで動く', () => {
    expect(actionsOf('KeyA')).toEqual(['left']);
    expect(actionsOf('ArrowRight')).toEqual(['right']);
    expect(actionsOf('KeyW').sort()).toEqual(['jump', 'up']);
    expect(actionsOf('Space')).toEqual(['jump']);
    expect(actionsOf('ShiftRight')).toEqual(['dash']); // 右 Shift も左と同じ
    expect(actionsOf('KeyE')).toEqual(['grab']);
    expect(isBound('KeyR')).toBe(false);
  });

  it('割り当てを変えると、そのキーで動くようになり、元のキーは外れる', () => {
    assign('jump', 0, 'KeyL');
    expect(actionsOf('KeyL')).toEqual(['jump']);
    expect(actionsOf('Space')).toEqual([]);
    expect(getBinds().jump).toEqual(['KeyL', 'KeyW']);
  });

  it('ほかの操作で使っているキーを割り当てると、そちらからは外れる', () => {
    assign('dash', 0, 'KeyE');
    expect(actionsOf('KeyE')).toEqual(['dash']);
    expect(getBinds().grab).toEqual([null, 'KeyK']);
  });

  it('メニュー用のキーは割り当てられない', () => {
    expect(assign('jump', 0, 'Escape')).toBe(false);
    expect(assign('jump', 0, 'Enter')).toBe(false);
    expect(assign('jump', 0, 'F10')).toBe(false);
    expect(getBinds().jump[0]).toBe('Space');
  });

  it('空にしたり、初期設定に戻したりできる', () => {
    clearSlot('left', 0);
    expect(actionsOf('KeyA')).toEqual([]);
    expect(keysText('left')).toBe('←');
    resetBinds();
    expect(actionsOf('KeyA')).toEqual(['left']);
  });

  it('キーの名前を読みやすく出す', () => {
    expect(keyName('KeyQ')).toBe('Q');
    expect(keyName('ArrowLeft')).toBe('←');
    expect(keyName('Digit3')).toBe('3');
    expect(keyName(null)).toBe('―');
    expect(keysText('jump')).toBe('Space・W');
  });
});
