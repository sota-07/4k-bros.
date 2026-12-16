import { Game } from './game';
import { formatGpa, makeReport } from './grading';
import { Input } from './input';
import { Interview, type InterviewStats } from './interview';
import { ACTIONS, RESERVED, assign, clearSlot, isBound, normalize, resetBinds } from './keybind';
import { buildTestStage } from './level';
import { Renderer, cssVar } from './render';
import { StageSelect } from './select';
import { STAGES, type StageId, cumulativeGpa, loadProgress, newProgress, passed, recordClear, saveProgress, totalCredits } from './stages';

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
/** 遊び方（2 ページ）。終わったら then のステージを始める */
let howto: { page: number; then: StageId | null } | null = null;
const HOWTO_KEY = 'gpa5-howto-seen';

function howtoSeen(): boolean {
  try {
    return localStorage.getItem(HOWTO_KEY) === '1';
  } catch {
    return true;
  }
}

/** ステージ選択から始めるとき。はじめての 1 年は、先に遊び方を見せる */
function chooseStage(id: StageId): void {
  if (id === 'y1' && !howtoSeen()) {
    howto = { page: 0, then: id };
    input.menuMode = true;
    return;
  }
  startStage(id);
}

/** キー設定の画面（ステージ選択から開く） */
let keybind: { row: number; col: number; waiting: boolean; message: string } | null = null;

function openKeybind(): void {
  keybind = { row: 0, col: 0, waiting: false, message: '' };
  input.menuMode = true;
}

/** キー設定の画面でキーが押されたとき */
function keybindKey(code: string): void {
  const kb = keybind!;
  if (kb.waiting) {
    const action = ACTIONS[kb.row]!.id;
    const slot = kb.col as 0 | 1;
    if (code === 'Escape') {
      kb.waiting = false;
      kb.message = '';
    } else if (code === 'Backspace' || code === 'Delete') {
      clearSlot(action, slot);
      kb.waiting = false;
      kb.message = '';
    } else if (RESERVED.has(normalize(code))) {
      kb.message = 'そのキーは使えません（メニュー用）';
    } else {
      assign(action, slot, code);
      kb.waiting = false;
      kb.message = '';
    }
    return;
  }
  kb.message = '';
  const last = ACTIONS.length;
  if (code === 'Escape') {
    keybind = null;
    return;
  }
  if (code === 'ArrowUp') kb.row = (kb.row + last) % (last + 1);
  else if (code === 'ArrowDown') kb.row = (kb.row + 1) % (last + 1);
  else if (code === 'ArrowLeft' || code === 'ArrowRight') kb.col = kb.col === 0 ? 1 : 0;
  else if (code === 'Enter' || code === 'Space') keybindSelect();
  else if ((code === 'Backspace' || code === 'Delete') && kb.row < last) clearSlot(ACTIONS[kb.row]!.id, kb.col as 0 | 1);
}

/** いま選んでいる場所を決定 */
function keybindSelect(): void {
  const kb = keybind!;
  if (kb.row < ACTIONS.length) {
    kb.waiting = true;
    return;
  }
  if (kb.col === 0) {
    resetBinds();
    kb.message = '初期設定に戻しました';
  } else keybind = null;
}

/** ステージ選択から、遊び方だけを見る */
function openHowto(): void {
  howto = { page: 0, then: null };
  input.menuMode = true;
}

function howtoNext(): void {
  if (!howto) return;
  if (howto.page === 0) {
    howto.page = 1;
    return;
  }
  const then = howto.then;
  howto = null;
  try {
    localStorage.setItem(HOWTO_KEY, '1');
  } catch {
    // 保存できなくても遊べる
  }
  if (then) startStage(then);
  else backToSelect();
}

// LINE などが前のページ情報を覚えていても、新しい共有カードが出るよう URL を少し変えておく（開くページは同じ）
// ───────────── 展示用の体験モード ─────────────
// ステージ選択で F10 を押すと切り替え。オンのあいだは、30 秒操作がないと「まだプレイしていますか？」を出し、
// そこからさらに 20 秒操作がないと、成績を消してステージ選択に戻る（次の人が最初から遊べるように）
const KIOSK_KEY = 'gpa5-kiosk';
export const KIOSK = { warnAfter: 30, resetAfter: 50 } as const;
let kiosk = (() => {
  try {
    return localStorage.getItem(KIOSK_KEY) === '1';
  } catch {
    return false;
  }
})();
/** 体験モードの切り替えを確かめている（on: オンにするか / off: 解除するか） */
let kioskAsk: 'on' | 'off' | null = null;
/** 最後に操作してからの秒数 */
let idle = 0;

function setKiosk(on: boolean): void {
  kiosk = on;
  try {
    if (on) localStorage.setItem(KIOSK_KEY, '1');
    else localStorage.removeItem(KIOSK_KEY);
  } catch {
    // 保存できなくても、このページを開いているあいだは有効
  }
  if (on) kioskReset();
  select.say(on ? '体験モードをオンにしました' : '体験モードを解除しました', '#9ee6ff');
}

/** 成績と遊び方の既読を消して、ステージ選択に戻す（次の人のため） */
function kioskReset(): void {
  game = null;
  interview = null;
  interviewNext = null;
  howto = null;
  stageId = null;
  recorded = false;
  testMode = false;
  select.progress = newProgress();
  saveProgress(select.progress);
  try {
    localStorage.removeItem(HOWTO_KEY);
  } catch {
    // 何もしない
  }
  select.cursor = 0;
  select.open();
  input.menuMode = true;
  idle = 0;
}

/** 無操作で戻す必要があるか（もう最初の状態でステージ選択にいるなら数えない） */
function kioskCounting(): boolean {
  if (!kiosk || kioskAsk) return false;
  const fresh = !game && !interview && !howto && Object.keys(select.progress.records).length === 0;
  return !fresh;
}

input.onActivity = () => {
  idle = 0;
};

const GAME_URL = 'https://4k-bros.vercel.app/?share';

/** いまの結果（成績表かおしまいの画面）をシェアする */
function shareResult(): void {
  let text = '';
  if (interview?.ending) {
    const s = interview.stats;
    const head = interview.verdict === 'naitei' ? '内定をもらいました！🎉' : 'お祈りメールが届きました…📩';
    text = `【GPA V】最終面接の結果、${head}\n4年間で${s.credits}単位・GPA ${formatGpa(s.gpa)}`;
  } else if (game?.result) {
    const r = game.result;
    const perfect = r.steps.length === 0 && r.requiredOk;
    const head = perfect ? '完全単位死守！' : r.requiredOk ? '必修そろった！' : '単位がぶっとんだ…';
    text = `【GPA V】${game.level.name}の成績：${r.after.credits}単位・GPA ${formatGpa(r.after.gpa)}　${head}`;
  } else return;
  // スマホでも PC でも同じ文になるよう、ハッシュタグは文に入れる
  text += ' #GPAV';
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (nav.share) {
    nav.share({ text, url: GAME_URL }).catch(() => {});
    return;
  }
  const q = new URLSearchParams({ text, url: GAME_URL });
  window.open(`https://x.com/intent/post?${q.toString()}`, '_blank', 'noopener');
}

function hitShare(x: number, y: number): boolean {
  if (kiosk) return false;
  const b = renderer.shareButton;
  return !!b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}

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
  const hash = location.hash.slice(1);
  if (INTERVIEW_PREVIEW[hash]) {
    startInterview(INTERVIEW_PREVIEW[hash]);
    return;
  }
  interview = null;
  if (hash === 'howto') {
    game = null;
    howto = { page: 0, then: null };
    input.menuMode = true;
    return;
  }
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
  if (keybind) {
    const hits = renderer.keybindHits;
    const inside = (b: { x: number; y: number; w: number; h: number } | null) => !!b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    const slot = hits.slots.find((s) => inside(s.r));
    if (slot) {
      keybind.row = slot.row;
      keybind.col = slot.col;
      keybind.waiting = true;
      keybind.message = '';
    } else if (inside(hits.reset)) {
      keybind.row = ACTIONS.length;
      keybind.col = 0;
      keybindSelect();
    } else if (inside(hits.close)) keybind = null;
    else if (keybind.waiting) keybind.waiting = false;
    return;
  }
  if (kioskAsk) {
    const yes = renderer.kioskButtons.yes;
    const no = renderer.kioskButtons.no;
    const inside = (b: { x: number; y: number; w: number; h: number } | null) => !!b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    if (inside(yes)) {
      setKiosk(kioskAsk === 'on');
      kioskAsk = null;
    } else if (inside(no)) kioskAsk = null;
    return;
  }
  if (!game && !interview && !howto) {
    const inside = (b: { x: number; y: number; w: number; h: number } | null) => !!b && x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
    if (inside(renderer.menuButtons.howto)) {
      openHowto();
      return;
    }
    if (inside(renderer.menuButtons.keys)) {
      openKeybind();
      return;
    }
    if (kiosk && inside(renderer.menuButtons.reset)) {
      kioskReset();
      select.say('データをリセットしました', '#9ee6ff');
      return;
    }
  }
  if (hitShare(x, y)) {
    shareResult();
    return;
  }
  if (howto) {
    howtoNext();
    return;
  }
  if (interview) {
    interview.tap();
    return;
  }
  if (!game) {
    const card = renderer.selectCards.find((c) => x >= c.x && x <= c.x + c.w && y >= c.y - 50 && y <= c.y + c.h);
    if (card) {
      const id = select.choose(card.index);
      if (id) chooseStage(id);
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
  if (keybind) {
    keybindKey(code);
    return;
  }
  // 体験モードの切り替え（ステージ選択の画面だけ）
  if (kioskAsk) {
    if (code === 'Enter' || code === 'KeyY') {
      setKiosk(kioskAsk === 'on');
      kioskAsk = null;
    } else if (code === 'Escape' || code === 'KeyN' || code === 'F10') kioskAsk = null;
    return;
  }
  // R・F・S・H のショートカットは、そのキーを操作に割り当てていないときだけ
  const shortcut = !isBound(code);
  if (code === 'KeyH' && shortcut && !game && !interview && !howto) {
    openHowto();
    return;
  }
  if (code === 'F10' && !game && !interview && !howto) {
    kioskAsk = kiosk ? 'off' : 'on';
    return;
  }
  if (code === 'KeyF' && shortcut) void toggleFullscreen();
  if (code === 'KeyS' && shortcut && renderer.shareButton && !kiosk) shareResult();
  if (howto && (code === 'Enter' || code === 'Space')) {
    howtoNext();
    return;
  }
  if (interview && code === 'Escape') interview.done = true;
  if (!game) return;
  if (code === 'KeyR' && shortcut) game.reset();
  if (code === 'Escape') backToSelect();
};

const STEP = 1 / 60;
let acc = 0;
let last = performance.now();
function frame(now: number): void {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  const state = input.read();
  // 体験モード：押しっぱなしも操作とみなす
  if (Object.values(state).some(Boolean)) idle = 0;
  if (kioskCounting()) {
    idle += dt;
    if (idle >= KIOSK.resetAfter) kioskReset();
  } else idle = 0;
  if (!portraitTouch.matches) {
    acc += dt;
    while (acc >= STEP) {
      if (kioskAsk || keybind) {
        // 体験モードの確認中・キー設定中は止めておく
      } else if (howto) {
        // 遊び方を出しているあいだは何も進めない（次へはタップか Space・Enter）
      } else if (interview) {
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
        if (id) chooseStage(id);
      }
      acc -= STEP;
    }
  }
  renderer.hideShare = kiosk;
  if (interview) renderer.drawInterview(interview, input.touchMode, dt);
  else if (game) renderer.draw(game, input, dt);
  else renderer.drawSelect(select, input.touchMode, dt);
  if (howto) renderer.drawHowto(howto.page, input.touchMode);
  if (kiosk && !game && !interview && !howto) renderer.drawKioskBadge();
  if (keybind) renderer.drawKeybind(keybind);
  if (kioskAsk) renderer.drawKioskAsk(kioskAsk, input.touchMode);
  if (kiosk && idle >= KIOSK.warnAfter) renderer.drawIdleWarning(Math.ceil(KIOSK.resetAfter - idle), input.touchMode);
  input.tapZones = renderer.shareButton && game ? [renderer.shareButton] : [];
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// テスト・デバッグ用
Object.assign(window as object, {
  __app: { get game() { return game; }, get interview() { return interview; }, get howto() { return howto; }, get kiosk() { return kiosk; }, get idle() { return idle; }, set idle(v: number) { idle = v; }, renderer, select, startStage, startInterview, backToSelect },
});
