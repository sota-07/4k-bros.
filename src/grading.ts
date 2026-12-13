// 成績の計算。数値はここを変えれば調整できる。画面や DOM には触らない（テストしやすいように）。
// ・ステージ中の小さいコインは「単位」（1 枚 1 単位）
// ・その年の GPA はクリアタイムで決まる（目標タイムで 2.5）
// ・リザルトで、被弾・転落・吐いた回数だけ単位と GPA がぶっとぶ
// ・最後に必修チェック。必修が足りなければ、その年の単位は全部ぶっとぶ

export const GRADING = {
  /** 目標タイムちょうどのときの GPA */
  gpaAtTarget: 2.5,
  /** 目標タイムより 10% 速い（遅い）ごとに増える（減る）GPA */
  gpaPer10Percent: 0.3,
  gpaMax: 4.0,
  gpaMin: 0.0,
  creditsLostPerHit: 2,
  creditsLostPerFall: 4,
  gpaLostPerHit: 0.1,
  gpaLostPerFall: 0.2,
  /** 酒で吐いた（転落と同じ重さ） */
  creditsLostPerVomit: 4,
  gpaLostPerVomit: 0.2,
} as const;

/** 進級・卒業の条件 */
export const PROMOTION = {
  /** 2 年の終わりにこれだけ単位がないと留年（1 年からやり直し） */
  year2Credits: 48,
  /** 4 年の終わりにこれだけ単位があれば卒業 */
  graduateCredits: 124,
} as const;

export type Penalty = 'hit' | 'fall' | 'vomit';

export function creditsLost(p: Penalty): number {
  return p === 'fall' ? GRADING.creditsLostPerFall : p === 'vomit' ? GRADING.creditsLostPerVomit : GRADING.creditsLostPerHit;
}

export function gpaLost(p: Penalty): number {
  return p === 'fall' ? GRADING.gpaLostPerFall : p === 'vomit' ? GRADING.gpaLostPerVomit : GRADING.gpaLostPerHit;
}

export interface StageStats {
  /** 取った単位コインの数 */
  credits: number;
  creditsTotal: number;
  required: number;
  requiredTotal: number;
  time: number;
  targetTime: number;
  penalties: Penalty[];
}

export interface Score {
  credits: number;
  gpa: number;
}

export interface Report {
  stats: StageStats;
  /** ぶっとぶ前の成績 */
  before: Score;
  /** 被弾・転落を 1 つずつ反映した成績（steps[i] は i+1 個目まで反映したもの） */
  steps: Score[];
  /** 必修がそろっているか */
  requiredOk: boolean;
  /** 最終成績（必修が足りなければ単位は 0） */
  after: Score;
}

/** 小数第 2 位までに丸める（0.1 を何度も引いたときの誤差を消す） */
export function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function clampGpa(v: number): number {
  return round2(Math.max(GRADING.gpaMin, Math.min(GRADING.gpaMax, v)));
}

/** クリアタイムから GPA を出す。目標タイムで 2.5、10% 速いごとに +0.3、遅いごとに -0.3 */
export function timeGpa(time: number, target: number): number {
  const fasterBy = 1 - time / target; // 0.1 なら 10% 速い
  return clampGpa(GRADING.gpaAtTarget + (fasterBy / 0.1) * GRADING.gpaPer10Percent);
}

export function makeReport(stats: StageStats): Report {
  const before: Score = { credits: stats.credits, gpa: timeGpa(stats.time, stats.targetTime) };
  const steps: Score[] = [];
  let cur = before;
  for (const pen of stats.penalties) {
    cur = { credits: Math.max(0, cur.credits - creditsLost(pen)), gpa: clampGpa(cur.gpa - gpaLost(pen)) };
    steps.push(cur);
  }
  const requiredOk = stats.required >= stats.requiredTotal;
  const after = requiredOk ? cur : { credits: 0, gpa: cur.gpa };
  return { stats, before, steps, requiredOk, after };
}

/** GPA の表示（2.50 のように小数 2 桁） */
export function formatGpa(v: number): string {
  return v.toFixed(2);
}

/** リザルトの最後に出す、通算の成績と進級のお知らせ */
export interface CareerNote {
  /** これまでの合計単位（今回の分も含む） */
  totalCredits: number;
  /** 通算 GPA（遊んだ学年の平均）。まだなければ null */
  cumulativeGpa: number | null;
  /** 留年した / 卒業した / 卒業できなかった */
  event: 'ryunen' | 'graduated' | 'notGraduated' | null;
  /** 足りなかった単位（留年・卒業できなかったとき） */
  missing: number;
  /** 新しく解放された学年の名前 */
  unlocked: string[];
  /** 4 年が終わったので、このあと就活の面接シーンに入る */
  interview: boolean;
}
