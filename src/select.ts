// ステージ選択画面の状態（DOM を使わない）
import type { InputState } from './game';
import { type Progress, STAGES, type StageId, isUnlocked } from './stages';

export class StageSelect {
  cursor = 0;
  /** 画面を開いてからの時間 */
  t = 0;
  /** 上に出すお知らせ（解放・ロック中など） */
  notice: { text: string; t: number; color: string } | null = null;
  /** ロック中のカードを押したときに揺らす */
  shake = 0;
  private prev: InputState | null = null;

  constructor(public progress: Progress) {}

  open(cursorTo?: StageId): void {
    this.t = 0;
    this.prev = null;
    if (cursorTo) this.cursor = Math.max(0, STAGES.findIndex((s) => s.id === cursorTo));
  }

  say(text: string, color = '#fff6c8'): void {
    this.notice = { text, t: 0, color };
  }

  /** 決定したステージを返す（まだなら null） */
  update(dt: number, input: InputState): StageId | null {
    this.t += dt;
    this.shake = Math.max(0, this.shake - dt);
    if (this.notice) {
      this.notice.t += dt;
      if (this.notice.t > 3) this.notice = null;
    }
    // 開いた直前のボタンを引きずらないよう、最初のフレームは押しっぱなし扱い
    const prev = this.prev ?? input;
    this.prev = { ...input };
    const pressed = (k: keyof InputState) => input[k] && !prev[k];
    if (pressed('left')) this.cursor = (this.cursor + STAGES.length - 1) % STAGES.length;
    if (pressed('right')) this.cursor = (this.cursor + 1) % STAGES.length;
    if (pressed('jump') || pressed('grab')) return this.choose(this.cursor);
    return null;
  }

  /** i 番目を選ぶ。遊べるならその id を返す */
  choose(i: number): StageId | null {
    const stage = STAGES[i];
    if (!stage) return null;
    this.cursor = i;
    if (!isUnlocked(stage, this.progress)) {
      const need = STAGES.find((s) => s.id === stage.unlockAfter);
      this.say(`${need?.name ?? '前のステージ'}をクリアすると解放されます`, '#ffb0b0');
      this.shake = 0.35;
      return null;
    }
    return stage.id;
  }
}
