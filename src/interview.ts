// 4 年が終わったあとの「就活の面接」シーン（DOM を使わない。描画は render.ts）
// ・卒業できてもできなくても、4 年をクリアしたら流れる
// ・あいさつ → GPA → 念のため単位 の順に聞かれて、成績が低いほど面接官が驚いて、ドン引きする（怒りはしない）
// ・最後に「内定」か「お祈り」が出て、おしまい
import { type InputState } from './game';
import { PROMOTION, formatGpa } from './grading';

export type Speaker = 'boss' | 'hero' | 'narration';
/** 面接官の顔：ふつう・にっこり・あせり・おどろき・ドン引き（怒りはしない） */
export type Mood = 'normal' | 'happy' | 'sweat' | 'shock' | 'hiku';

export interface Line {
  who: Speaker;
  text: string;
  mood?: Mood;
  /** 画面がゆれる */
  shake?: boolean;
  /** 文字を大きく出す */
  big?: boolean;
}

export interface InterviewStats {
  /** 4 年間の合計単位 */
  credits: number;
  /** 通算 GPA */
  gpa: number;
  /** 4 年の必修がそろっているか */
  requiredOk: boolean;
}

export type Verdict = 'naitei' | 'oinori';

export interface Script {
  lines: Line[];
  verdict: Verdict;
}

/** 卒業できているか（124 単位あって、4 年の必修もそろっている） */
export function canGraduate(s: InterviewStats): boolean {
  return s.credits >= PROMOTION.graduateCredits && s.requiredOk;
}

/** 成績から面接の台本を作る */
export function interviewScript(s: InterviewStats): Script {
  const need = PROMOTION.graduateCredits;
  const c = s.credits;
  const g = formatGpa(s.gpa);
  const L: Line[] = [
    { who: 'narration', text: '― 数か月後　某社・最終面接 ―' },
    { who: 'boss', text: 'どうぞ、おかけください。' },
    { who: 'hero', text: '失礼します！ よろしくお願いします！' },
    { who: 'boss', text: 'では、簡単に自己紹介をお願いします。' },
    { who: 'hero', text: '単位を取るために走り回ってきました、\nシャー☆シンです！' },
    { who: 'boss', text: 'ほう、元気がいいですね。では、成績を確認させてください。', mood: 'happy' },
  ];

  // GPA
  L.push({ who: 'boss', text: 'まず、GPAはいくつですか？' });
  L.push({ who: 'hero', text: s.gpa >= 2.5 ? `${g}です！` : `……${g}、です……。` });
  if (s.gpa >= 3.5) {
    L.push({ who: 'boss', text: `${g}！？ すばらしい！ 学年トップクラスじゃないですか！`, mood: 'happy', big: true });
  } else if (s.gpa >= 2.5) {
    L.push({ who: 'boss', text: `${g}。まずまずですね。`, mood: 'normal' });
  } else if (s.gpa >= 1.5) {
    L.push({ who: 'boss', text: `${g}……ちょっと低いですね。`, mood: 'sweat' });
    L.push({ who: 'boss', text: '授業、ちゃんと出てました？', mood: 'sweat' });
  } else if (s.gpa >= 0.8) {
    L.push({ who: 'boss', text: `GPA ${g}！？`, mood: 'shock', shake: true, big: true });
    L.push({ who: 'boss', text: 'ほとんど「可」か「不可」……ですね……。', mood: 'hiku' });
    L.push({ who: 'hero', text: 'す、すみません……寝坊の足場が消えてしまって……' });
    L.push({ who: 'boss', text: 'ね、寝坊の……足場……？', mood: 'hiku' });
  } else {
    L.push({ who: 'boss', text: `GPAが${g}！！！？？`, mood: 'shock', shake: true, big: true });
    L.push({ who: 'boss', text: 'え……それって、ほぼ全部「不可」……ですよね……？', mood: 'hiku' });
    L.push({ who: 'hero', text: '睡魔とスマホに勝てなくて……' });
    L.push({ who: 'boss', text: 'そ、そうですか……。', mood: 'hiku' });
    L.push({ who: 'boss', text: '（よくこの成績で面接に来たな……）', mood: 'hiku' });
  }

  // 念のため単位
  L.push({ who: 'boss', text: '念のため、取得単位数も教えてもらえますか？', mood: s.gpa >= 2.5 ? 'normal' : 'sweat' });
  L.push({ who: 'hero', text: c >= need ? `${c}単位です！` : `……${c}単位、です。` });
  if (c >= need) {
    L.push({ who: 'boss', text: `卒業に必要な${need}単位はクリア。いいですね。`, mood: 'happy' });
  } else if (c >= 100) {
    L.push({ who: 'boss', text: `${c}単位？ 卒業には${need}単位いりますよね？`, mood: 'sweat' });
  } else if (c >= 60) {
    L.push({ who: 'boss', text: `${c}単位！？ 卒業まであと${need - c}単位もあるじゃないですか！`, mood: 'shock', shake: true });
  } else {
    L.push({ who: 'boss', text: `${c}単位！！？？`, mood: 'shock', shake: true, big: true });
    L.push({ who: 'boss', text: `4年間で……${c}単位……。`, mood: 'hiku' });
  }
  if (!s.requiredOk) L.push({ who: 'boss', text: 'あれ……4年の必修も、落として……？', mood: 'hiku' });

  // 結果
  let verdict: Verdict;
  if (canGraduate(s) && s.gpa >= 2.5) {
    verdict = 'naitei';
    L.push({ who: 'boss', text: 'ぜひ、うちに来てください。内定です！', mood: 'happy', big: true });
    L.push({ who: 'hero', text: 'ありがとうございます！！' });
  } else if (canGraduate(s) && s.gpa >= 1.5) {
    verdict = 'oinori';
    L.push({ who: 'boss', text: '本日はありがとうございました。結果は後日、メールでお知らせします。', mood: 'normal' });
    L.push({ who: 'hero', text: '（……手ごたえ、なかったな）' });
  } else {
    verdict = 'oinori';
    L.push({ who: 'boss', text: 'えっと……本日は、ありがとうございました……。', mood: 'hiku' });
    L.push({ who: 'boss', text: 'まずは……卒業できるといいですね……。', mood: 'hiku' });
    L.push({ who: 'hero', text: 'し、失礼しました……！' });
  }
  return { lines: L, verdict };
}

/** 文字が出る速さ（文字/秒） */
export const TYPE_SPEED = 22;

/** 1 行を出し切ってから、次へ自動で進むまでの秒数 */
export function holdTime(line: Line): number {
  return 1.3 + line.text.length * 0.035;
}

export class Interview {
  readonly lines: Line[];
  readonly verdict: Verdict;
  /** いまの行 */
  index = 0;
  /** いまの行が始まってからの秒数 */
  t = 0;
  /** 全部しゃべり終わって、結果の札を出しているところ */
  ending = false;
  /** 結果の札を出してからの秒数 */
  endT = 0;
  /** 終わった（ステージ選択へもどる） */
  done = false;
  private prev: InputState | null = null;

  constructor(readonly stats: InterviewStats) {
    const s = interviewScript(stats);
    this.lines = s.lines;
    this.verdict = s.verdict;
  }

  get line(): Line {
    return this.lines[this.index]!;
  }

  /** いまの行で見えている文字 */
  visibleText(): string {
    const n = Math.floor(this.t * TYPE_SPEED);
    return this.line.text.slice(0, n);
  }

  get typing(): boolean {
    return this.t * TYPE_SPEED < this.line.text.length;
  }

  update(dt: number, input: InputState): void {
    if (this.done) return;
    const prev = this.prev ?? input;
    this.prev = { ...input };
    const pressed = (['jump', 'grab', 'dash'] as const).some((k) => input[k] && !prev[k]);
    if (this.ending) {
      this.endT += dt;
      if (pressed) this.tap();
      return;
    }
    this.t += dt;
    if (pressed) this.tap();
    else if (!this.typing && this.t * TYPE_SPEED >= this.line.text.length + holdTime(this.line) * TYPE_SPEED) this.next();
  }

  /** タップ・ボタン：文字を出し切る → 次の行へ → 最後は終わり */
  tap(): void {
    if (this.ending) {
      if (this.endT > 1.2) this.done = true;
      return;
    }
    if (this.typing) this.t = this.line.text.length / TYPE_SPEED;
    else this.next();
  }

  private next(): void {
    if (this.index < this.lines.length - 1) {
      this.index++;
      this.t = 0;
    } else {
      this.ending = true;
      this.endT = 0;
    }
  }
}
