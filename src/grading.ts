// 成績の計算。配点や減る枚数はここの数値を変えれば調整できる。
// 画面や DOM には触らない（テストしやすいように）。

export const GRADING = {
  /** 出席点の満点（集めた出席コインの割合で決まる） */
  attendancePoints: 35,
  /** 試験点の満点（クリアタイムで決まる） */
  timePoints: 35,
  /** 必修点の満点（必修単位を全部取ると満点。1 枚落とすと 1/3 減る） */
  requiredPoints: 30,
  /** 目標タイムの何倍で試験点が 0 になるか */
  zeroTimeRatio: 2,
  /** 被弾 1 回で、リザルトで減る出席コインの枚数 */
  coinsLostPerHit: 2,
  /** 穴・トゲに落ちたときに減る枚数 */
  coinsLostPerFall: 4,
  /** ステージ 1 つで取れる単位数（F だと 0） */
  creditsPerStage: 2,
};

export type Grade = 'S' | 'A' | 'B' | 'C' | 'F';

/** 減点の原因：被弾（敵・二度寝）か、転落（穴・トゲ） */
export type Penalty = 'hit' | 'fall';

export function coinsLost(p: Penalty): number {
  return p === 'fall' ? GRADING.coinsLostPerFall : GRADING.coinsLostPerHit;
}

/** 点数 → 評価。上から順に、この点数以上ならこの評価 */
export const GRADE_TABLE: { min: number; grade: Grade; gp: number }[] = [
  { min: 90, grade: 'S', gp: 4 },
  { min: 80, grade: 'A', gp: 3 },
  { min: 70, grade: 'B', gp: 2 },
  { min: 60, grade: 'C', gp: 1 },
  { min: 0, grade: 'F', gp: 0 },
];

export interface StageStats {
  attendance: number;
  attendanceTotal: number;
  required: number;
  requiredTotal: number;
  time: number;
  targetTime: number;
  /** 被弾・転落の記録（起きた順） */
  penalties: Penalty[];
}

export interface Score {
  attendance: number;
  attendancePoints: number;
  timePoints: number;
  requiredPoints: number;
  total: number;
  grade: Grade;
  gp: number;
  credits: number;
}

export interface Report {
  stats: StageStats;
  /** 被弾する前の成績 */
  before: Score;
  /** 被弾・転落を 1 つずつ反映した成績（steps[i] は i+1 個目まで反映したもの） */
  steps: Score[];
  /** 最終成績 */
  after: Score;
}

export function gradeOf(total: number): { grade: Grade; gp: number } {
  const row = GRADE_TABLE.find((r) => total >= r.min) ?? GRADE_TABLE[GRADE_TABLE.length - 1]!;
  return { grade: row.grade, gp: row.gp };
}

export function timePoints(time: number, target: number): number {
  const ratio = time / target;
  if (ratio <= 1) return GRADING.timePoints;
  const k = (GRADING.zeroTimeRatio - ratio) / (GRADING.zeroTimeRatio - 1);
  return Math.max(0, Math.round(GRADING.timePoints * k));
}

export function scoreWith(stats: StageStats, attendance: number): Score {
  const attendancePoints = stats.attendanceTotal > 0 ? Math.round((GRADING.attendancePoints * attendance) / stats.attendanceTotal) : GRADING.attendancePoints;
  const tp = timePoints(stats.time, stats.targetTime);
  const requiredPoints = stats.requiredTotal > 0 ? Math.round((GRADING.requiredPoints * stats.required) / stats.requiredTotal) : GRADING.requiredPoints;
  const total = attendancePoints + tp + requiredPoints;
  const { grade, gp } = gradeOf(total);
  return {
    attendance,
    attendancePoints,
    timePoints: tp,
    requiredPoints,
    total,
    grade,
    gp,
    credits: grade === 'F' ? 0 : GRADING.creditsPerStage,
  };
}

export function makeReport(stats: StageStats): Report {
  const before = scoreWith(stats, stats.attendance);
  const steps: Score[] = [];
  let att = stats.attendance;
  for (const pen of stats.penalties) {
    att = Math.max(0, att - coinsLost(pen));
    steps.push(scoreWith(stats, att));
  }
  return { stats, before, steps, after: steps[steps.length - 1] ?? before };
}
