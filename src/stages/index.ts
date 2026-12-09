// ステージの一覧と解放ルール
import type { Grade } from '../grading';
import type { Level } from '../level';
import { buildPlaceholder } from './placeholder';
import { buildYear1 } from './year1';

export type StageId = 'y1' | 'y2' | 'y3' | 'y4' | 'job';

export interface StageInfo {
  id: StageId;
  name: string;
  /** 中身ができていれば true（false のときは仮ステージ） */
  ready: boolean;
  /** このステージをクリアすると解放される（なければ最初から遊べる） */
  unlockAfter?: StageId;
  build: () => Level;
}

export const STAGES: StageInfo[] = [
  { id: 'y1', name: '1年', ready: true, build: buildYear1 },
  { id: 'y2', name: '2年', ready: false, build: () => buildPlaceholder('2年') },
  { id: 'y3', name: '3年', ready: false, build: () => buildPlaceholder('3年') },
  { id: 'y4', name: '4年', ready: false, build: () => buildPlaceholder('4年') },
  { id: 'job', name: '就活', ready: false, unlockAfter: 'y4', build: () => buildPlaceholder('就活') },
];

/** ステージごとのいちばん良い成績 */
export interface StageRecord {
  grade: Grade;
  total: number;
}
export type Progress = Partial<Record<StageId, StageRecord>>;

export function isUnlocked(stage: StageInfo, progress: Progress): boolean {
  return !stage.unlockAfter || !!progress[stage.unlockAfter];
}

/** クリアを記録する（前より良い点のときだけ上書き）。新しく解放されたステージを返す */
export function recordClear(progress: Progress, id: StageId, rec: StageRecord): StageInfo[] {
  const before = STAGES.filter((s) => isUnlocked(s, progress));
  const old = progress[id];
  if (!old || rec.total > old.total) progress[id] = rec;
  return STAGES.filter((s) => isUnlocked(s, progress) && !before.includes(s));
}

const KEY = 'tani-buttobi-progress';

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Progress) : {};
  } catch {
    return {};
  }
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // 保存できない環境（プライベートモードなど）では何もしない
  }
}
