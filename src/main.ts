import { Game, RESULT_DANCES } from './game';
import { makeReport } from './grading';
import { Input } from './input';
import { Interview, type InterviewStats } from './interview';
import { buildTestStage } from './level';
import { Renderer, cssVar } from './render';
import { StageSelect } from './select';
import { STAGES, type StageId, cumulativeGpa, loadProgress, passed, recordClear, saveProgress, totalCredits } from './stages';

const canvas = document.getElementById('game') as HTMLCanvasElement;
const ctx = canvas.getContext('2d')!;
const input = new Input(canvas);
const renderer = new Renderer(ctx);
const portraitTouch = matchMedia('(orientation: portrait) and (pointer: coarse)');

const select = new StageSelect(loadProgress());
// #test で試験ステージ、#y1〜#y4 でそのステージを直接開く、#result / #result-ng でリザルト演出プレビュー、
// #interview（成績が低い）/ #interview-mid / #interview-good で就活の面接シーンのプレビュー
let testMode = false;
/** 就活の面接シーン（4 年が終わったあと） */
let interview: Interview | null = null;
/** リザルトを閉じたら面接に入る */
let interviewNext: InterviewStats | null = null;
let game: Game | null = null;
let stageId: StageId | null = null;
let recorded = false;

function startResultPreview(mode: 'ok' | 'perfect' | 'ng'): void {
  const stage = STAGES[0]!;
  testMode = false;
  stageId = null;
  recorded = true;
  const g = new Game(stage.build());
  g.phase = 'clear';
  g.phaseTime = 0;
  g.result = makeReport({
    credits: mode === 'perfect' ? 36 : 30,
    creditsTotal: 36,
    required: mode === 'ng' ? 2 : 3,
    requiredTotal: 3,
    time: mode === 'perfect' ? 45.2 : 62.4,
    targetTime: stage.build().targetTime,
    penalties: mode === 'perfect' ? [] : mode === 'ok' ? ['hit', 'hit', 'fall', 'vomit'] : ['hit', 'fall'],
  });
  // #result-perfect-1 のように番号を付けると、そのダンスで見られる（付けなければランダム）
  const m = /-(\d)$/.exec(location.hash);
  g.resultDance = m ? Number(m[1]) - 1 : Math.floor(Math.random() * RESULT_DANCES);
  game = g;
  input.menuMode = false;
  renderer.resetCamera();
}

const INTERVIEW_PREVIEW: Record<string, InterviewStats> = {
  interview: { credits: 52, gpa: 0.4, requiredOk: false },
  'interview-mid': { credits: 118, gpa: 1.9, requiredOk: true },
  'interview-good': { credits: 132, gpa: 3.6, requiredOk: true },
};

function startInterview(stats: InterviewStats): void {
  game = null;
  interviewNext = null;
  interview = new Interview(stats);
  input.menuMode = true;
}

function startStage(id: StageId): void {
  const stage = STAGES.find((s) => s.id === id)!;
  interview = null;
  interviewNext = null;
  testMode = false;
  stageId = id;
  recorded = false;
  game = new Game(stage.build());
  input.menuMode = false;
  renderer.resetCamera();
}

function applyHash(): void {
  let hash = location.hash.slice(1);
  const dance = /^(result(?:-perfect|-ng)?)-\d$/.exec(hash);
  if (dance) hash = dance[1]!;
  const preview = INTERVIEW_PREVIEW[hash];
  if (preview) {
    startInterview(preview);
    return;
  }
  interview = null;
  if (hash === 'test') {
    testMode = true;
    stageId = null;
    recorded = false;
    game = new Game(buildTestStage());
    input.menuMode = false;
    renderer.resetCamera();
    return;
  }
  if (hash === 'result') {
    startResultPreview('ok');
    return;
  }
  if (hash === 'result-perfect') {
    startResultPreview('perfect');
    return;
  }
  if (hash === 'result-ng') {
    startResultPreview('ng');
    return;
  }
  const direct = STAGES.find((s) => s.id === hash);
  if (direct) {
    // URL ハッシュ直開きは確認用なので進級セーブには記録しない
    testMode = false;
    stageId = null;
    recorded = false;
    game = new Game(direct.build());
    input.menuMode = false;
    renderer.resetCamera();
  }
}
applyHash();
window.addEventListener('hashchange', applyHash);

function backToSelect(): void {
  if (testMode && game) {
    game.reset();
    return;
  }
  if (interviewNext && game?.phase === 'clear') {
    // 4 年のリザルトを閉じたら、そのまま就活の面接へ
    startInterview(interviewNext);
    return;
  }
  interviewNext = null;
  game = null;
  interview = null;
  input.menuMode = true;
  select.open(stageId ?? undefined);
}
input.menuMode = !game;

/** ゴールしたら成績を記録して、進級・留年・卒業をリザルトとステージ選択に知らせる */
function recordIfCleared(): void {
  if (!game || !stageId || recorded || game.phase !== 'clear' || !game.result) return;
  recorded = true;
  const r = game.result;
  const note = recordClear(select.progress, stageId, { credits: r.after.credits, gpa: r.after.gpa, requiredOk: r.requiredOk });
  saveProgress(select.progress);
  game.career = note;
  if (note.event === 'ryunen') {
    select.say(`留年…あと${note.missing}単位足りなかった。1年からやり直し`, '#ff9a9a');
    stageId = 'y1';
  } else if (note.interview) {
    // 卒業できてもできなくても、4 年が終わったら就活の面接へ
    const p = select.progress;
    interviewNext = { credits: totalCredits(p), gpa: cumulativeGpa(p) ?? 0, requiredOk: passed(p, 'y4') };
  } else if (note.unlocked.length > 0) {
    select.say(`${note.unlocked.join('・')}が解放された！`, '#ffcf33');
    stageId = STAGES.find((s) => s.name === note.unlocked[0])?.id ?? stageId;
  } else if (!r.requiredOk) {
    select.say('必修が足りず、もう一度この学年をやり直し', '#ff9a9a');
  }
}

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
  if (interview) {
    interview.tap();
    return;
  }
  if (!game) {
    const card = renderer.selectCards.find((c) => x >= c.x && x <= c.x + c.w && y >= c.y - 50 && y <= c.y + c.h);
    if (card) {
      const id = select.choose(card.index);
      if (id) startStage(id);
    }
    return;
  }
  for (const b of renderer.hudButtons) {
    if (Math.hypot(x - b.x, y - b.y) < b.r + 8) {
      if (b.id === 'retry') game.reset();
      else if (b.id === 'menu') backToSelect();
      else void toggleFullscreen();
    }
  }
};
input.onKey = (code) => {
  if (code === 'KeyF') void toggleFullscreen();
  if (interview && code === 'Escape') interview.done = true;
  if (!game) return;
  if (code === 'KeyR') game.reset();
  if (code === 'Escape') backToSelect();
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
      if (interview) {
        interview.update(STEP, state);
        if (interview.done) {
          interview = null;
          backToSelect();
        }
      } else if (game) {
        game.update(STEP, state);
        recordIfCleared();
        if (game.exitRequested) backToSelect();
      } else {
        const id = select.update(STEP, state);
        if (id) startStage(id);
      }
      acc -= STEP;
    }
  }
  if (interview) renderer.drawInterview(interview, input.touchMode, dt);
  else if (game) renderer.draw(game, input, dt);
  else renderer.drawSelect(select, input.touchMode, dt);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// テスト・デバッグ用
Object.assign(window as object, {
  __app: { get game() { return game; }, get interview() { return interview; }, select, startStage, startInterview, backToSelect },
});
