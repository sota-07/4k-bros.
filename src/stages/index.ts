// ステージの一覧と、進級（解放）・留年・卒業のルール、成績の保存
import { type CareerNote, PROMOTION, round2 } from '../grading';
import type { Level } from '../level';
import { buildPlaceholder } from './placeholder';
import { buildYear1 } from './year1';
import { buildYear2 } from './year2';
import { buildYear3 } from './year3';
import { buildYear4 } from './year4';

export type StageId = 'y1' | 'y2' | 'y3' | 'y4' | 'job';

export interface StageInfo {
  id: StageId;
  name: string;
  /** 中身ができていれば true（false のときは仮ステージ） */
  ready: boolean;
  /** この学年を修了（必修がそろってクリア）すると解放される */
  unlockAfter?: StageId;
  /** 卒業すると解放される */
  needsGraduation?: boolean;
  build: () => Level;
}

export const STAGES: StageInfo[] = [
  { id: 'y1', name: '1年', ready: true, build: buildYear1 },
  { id: 'y2', name: '2年', ready: true, unlockAfter: 'y1', build: buildYear2 },
  // 3・4 年は地形だけの骨組み（序盤に新敵を置いて試せるようにしている。コインはこれから）
  { id: 'y3', name: '3年', ready: false, unlockAfter: 'y2', build: buildYear3 },
  { id: 'y4', name: '4年', ready: false, unlockAfter: 'y3', build: buildYear4 },
  { id: 'job', name: '就活', ready: false, needsGraduation: true, build: () => buildPlaceholder('就活') },
];

/** 学年ごとのいちばん良い成績 */
export interface StageRecord {
  credits: number;
  gpa: number;
  /** 必修がそろっていたか（そろっていないと次の学年へ進めない） */
  requiredOk: boolean;
}

export interface Progress {
  records: Partial<Record<StageId, StageRecord>>;
  graduated: boolean;
}

export function newProgress(): Progress {
  return { records: {}, graduated: false };
}

export function stageById(id: StageId): StageInfo {
  return STAGES.find((s) => s.id === id)!;
}

/** その学年を修了したか（必修がそろってクリア） */
export function passed(p: Progress, id: StageId): boolean {
  return !!p.records[id]?.requiredOk;
}

export function isUnlocked(stage: StageInfo, p: Progress): boolean {
  if (stage.needsGraduation) return p.graduated;
  return !stage.unlockAfter || passed(p, stage.unlockAfter);
}

/** 鍵がかかっているときの説明 */
export function unlockHint(stage: StageInfo): string {
  if (stage.needsGraduation) return `卒業（${PROMOTION.graduateCredits}単位）で解放`;
  return `${stageById(stage.unlockAfter!).name}を修了で解放`;
}

export function totalCredits(p: Progress, ids?: StageId[]): number {
  let sum = 0;
  for (const [id, r] of Object.entries(p.records) as [StageId, StageRecord][]) if (!ids || ids.includes(id)) sum += r.credits;
  return sum;
}

export function cumulativeGpa(p: Progress): number | null {
  const rs = Object.values(p.records);
  if (rs.length === 0) return null;
  return round2(rs.reduce((a, r) => a + r.gpa, 0) / rs.length);
}

/** a のほうが良い成績か（修了しているか → 単位 → GPA の順に比べる） */
function better(a: StageRecord, b: StageRecord): boolean {
  if (a.requiredOk !== b.requiredOk) return a.requiredOk;
  if (a.credits !== b.credits) return a.credits > b.credits;
  return a.gpa > b.gpa;
}

/**
 * クリアを記録して、進級のお知らせを返す。
 * ・2 年を終えたとき、1・2 年の単位が足りなければ留年（記録を消して 1 年から）
 * ・4 年を修了したとき、合計単位が足りていれば卒業（就活が解放）
 */
export function recordClear(p: Progress, id: StageId, rec: StageRecord): CareerNote {
  const before = STAGES.filter((s) => isUnlocked(s, p));
  const old = p.records[id];
  if (!old || better(rec, old)) p.records[id] = rec;

  let event: CareerNote['event'] = null;
  let missing = 0;
  if (id === 'y2') {
    const got = totalCredits(p, ['y1', 'y2']);
    if (got < PROMOTION.year2Credits) {
      event = 'ryunen';
      missing = PROMOTION.year2Credits - got;
    }
  }
  if (id === 'y4' && passed(p, 'y4')) {
    const got = totalCredits(p);
    if (got >= PROMOTION.graduateCredits) {
      if (!p.graduated) event = 'graduated';
      p.graduated = true;
    } else {
      event = 'notGraduated';
      missing = PROMOTION.graduateCredits - got;
    }
  }
  const note: CareerNote = {
    totalCredits: totalCredits(p),
    cumulativeGpa: cumulativeGpa(p),
    event,
    missing,
    unlocked: [],
  };
  if (event === 'ryunen') {
    // 留年：1 年からやり直し
    p.records = {};
    p.graduated = false;
  } else {
    note.unlocked = STAGES.filter((s) => isUnlocked(s, p) && !before.includes(s)).map((s) => s.name);
  }
  return note;
}

const KEY = 'tani-buttobi-progress-v2';

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return newProgress();
    const p = JSON.parse(raw) as Progress;
    return { records: p.records ?? {}, graduated: !!p.graduated };
  } catch {
    return newProgress();
  }
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // 保存できない環境（プライベートモードなど）では何もしない
  }
}
