/**
 * app.js - 主控（装配棋盘、裁判、引擎；对局流程）
 *
 * 全应用唯一的调度中心：谁该走、走完判什么、什么时候轮到引擎、悔棋退几步、
 * 终局怎么收尾，都在这里。棋盘/面板/菜单三个视图模块只负责渲染，
 * 规则全交给 rules.js，难度档位与采样全交给 difficulty.js。
 *
 * 依赖的全局对象（由 index.html 里的经典脚本提供）：
 *   window.Difficulty  js/difficulty.js
 *   window.Bridge      js/engines/bridge.js
 *
 * ── generation 机制 ──────────────────────────────────────────────────
 * 每次重开/悔棋/回菜单都 +1。引擎结果回来时先对 seq/generation，
 * 过期的直接丢弃——用户连点、悔棋时在途的旧搜索不会污染新局面。
 *
 * @license MIT
 */

import * as rules from './rules.js';
import { createBoard } from './ui/board.js';
import * as panel from './ui/panel.js';
import * as menu from './ui/menu.js';

const COUNTER_KEY = 'gomoku-counters';
const Difficulty = window.Difficulty;
const Bridge = window.Bridge;

const BLACK = rules.BLACK, WHITE = rules.WHITE;

/**
 * 版本预设：同一套代码两个入口。
 *   gomoku/            小学版（六档，默认中级）
 *   gomoku/?v=middle   初中挑战版（只留高级以上四档，默认宗师，默认执白后行）
 */
function readPresetKey() {
  try {
    const q = new URLSearchParams(window.location.search);
    return String(q.get('v') || q.get('preset') || '').toLowerCase();
  } catch (err) {
    return '';
  }
}

const PRESET = Difficulty.getPreset(readPresetKey());

let game = rules.createGame();
let board = null;

const state = {
  mode: 'pve',            // 'pve' | 'pvp' | 'eve'
  humanColor: PRESET.defaultColor === 2 ? WHITE : BLACK,   // pve 下玩家执子
  level: PRESET.defaultLevel,
  generation: 0,          // 作废在途引擎结果
  thinking: false,
  started: false,         // 是否已开局（菜单遮罩期间 false）
  eveTimer: null
};

// ── 工具 ─────────────────────────────────────────────────────────────

function isHumanTurn() {
  if (game.over || !state.started) return false;
  if (state.mode === 'pvp') return true;
  if (state.mode === 'eve') return false;
  return rules.turnOf(game) === state.humanColor;
}

function loadCounters() {
  try {
    const raw = localStorage.getItem(COUNTER_KEY);
    if (!raw) return { b: 0, w: 0 };
    const obj = JSON.parse(raw);
    return { b: Number(obj.b) || 0, w: Number(obj.w) || 0 };
  } catch (err) {
    return { b: 0, w: 0 };
  }
}

function saveCounters(c) {
  try { localStorage.setItem(COUNTER_KEY, JSON.stringify(c)); } catch (err) { /* 忽略 */ }
}

function bumpCounter(color) {
  const counters = loadCounters();
  if (color === BLACK) counters.b += 1;
  else if (color === WHITE) counters.w += 1;
  saveCounters(counters);
  const el = document.getElementById(color === BLACK ? 'black-counter' : 'white-counter');
  if (el) {
    el.textContent = color === BLACK ? counters.b : counters.w;
    el.classList.add('bump');
    setTimeout(() => el.classList.remove('bump'), 260);
  }
}

function renderCounters() {
  const counters = loadCounters();
  document.getElementById('black-counter').textContent = counters.b;
  document.getElementById('white-counter').textContent = counters.w;
}

/** 引擎分（行棋方视角）→ 黑方视角（评估条与表格统一口径） */
function toBlackScore(score, mover) {
  if (score === null || score === undefined || Number.isNaN(score)) return null;
  return mover === BLACK ? score : -score;
}

// ── 刷新视图 ─────────────────────────────────────────────────────────

function refresh(animateLast) {
  board.setPosition(game, animateLast);
  board.setInteractive(isHumanTurn());
  document.getElementById('board-stage').classList.toggle('thinking', state.thinking);
  panel.setInfo({
    mode: state.mode,
    level: state.mode === 'pvp' ? 0 : state.level,
    turn: game.over ? null : rules.turnOf(game),
    thinking: state.thinking,
    lastMove: game.moves.length ? game.moves[game.moves.length - 1] : -1,
    moveCount: game.moves.length
  });
}

// ── 终局 ─────────────────────────────────────────────────────────────

function finishGame(result) {
  state.thinking = false;
  refresh(false);

  if (result.win) {
    bumpCounter(game.winner);
    const from = rules.coordName(game.winLine[0]);
    const to = rules.coordName(game.winLine[game.winLine.length - 1]);
    menu.showSummary({
      title: game.winner === BLACK ? '黑方五连获胜' : '白方五连获胜',
      text: `获胜连线 <strong>${from} → ${to}</strong>，共 ${game.moves.length} 手。`
    });
  } else {
    menu.showSummary({
      title: '和棋',
      text: '225 个交叉点全部落满，未分出胜负。'
    });
  }
  panel.setCurrent(
    game.over ? (game.winner ? `${rules.colorName(game.winner)}获胜（${game.moves.length} 手）` : '满盘和棋') : '引擎就绪。'
  );
}

/** 落子总入口：place 之后刷新、记录、判终局、轮转 */
function applyMove(idx, stats) {
  const mover = rules.turnOf(game);
  const result = rules.place(game, idx);
  if (!result.legal) return;

  panel.addMoveRow(Object.assign(
    {
      color: mover,
      source: 'human',
      move: idx,
      depth: undefined, nodes: undefined, nps: undefined, timeMs: undefined,
      score: undefined
    },
    stats || {}
  ));

  refresh(true);

  if (result.win || result.full) {
    finishGame(result);
    return true;
  }
  return false;
}

// ── AI 行棋 ──────────────────────────────────────────────────────────

/** 机机对战：稍等片刻再走下一手，便于学生看清 */
function scheduleEveNext() {
  if (state.mode !== 'eve') return;
  state.eveTimer = setTimeout(() => {
    state.eveTimer = null;
    aiMove();
  }, 650);
}

function aiMove() {
  if (game.over || !state.started) return;
  const mover = rules.turnOf(game);
  const gen = state.generation;
  const def = Difficulty.getLevel(state.level);

  state.thinking = true;
  refresh(false);

  // 档位带 engine:'rapfi' 就走职业级引擎；其余走自研引擎
  if (def.engine === 'rapfi') {
    rapfiMove(mover, gen, def);
    return;
  }
  builtinMove(mover, gen);
}

/** 职业级引擎 Rapfi（WebAssembly）：一手棋、不给候选，失败自动退回内置引擎 */
function rapfiMove(mover, gen, def) {
  const bridge = window.RapfiBridge;
  if (!bridge) { fallbackToBuiltin(mover, gen, '挑战引擎脚本没加载，已换回内置引擎'); return; }

  panel.setCurrent('挑战引擎准备中…', true);

  const loadPromise = bridge.status().ready
    ? Promise.resolve(true)
    : bridge.load((v) => {
      if (gen === state.generation) {
        panel.setCurrent(`挑战引擎加载 ${Math.round(v * 100)}%（只有第一次要下 1.3MB）`, true);
      }
    });

  loadPromise
    .then((ok) => (ok ? bridge.think(game.board, mover, def.timeMs) : null))
    .then((res) => {
      if (gen !== state.generation) return;     // 局面已经变了，丢掉
      state.thinking = false;
      if (!res) {
        fallbackToBuiltin(mover, gen, '挑战引擎不可用（' + (bridge.status().error || '未知原因') + '），已换回内置引擎');
        return;
      }
      const ended = applyMove(res.move, {
        source: 'ai-rapfi',
        depth: undefined,
        nodes: undefined,
        nps: undefined,
        timeMs: res.ms,
        score: toBlackScore(res.score, mover)
      });
      if (ended) return;
      // 一开局那几手 Rapfi 直接查棋谱库，耗时只有几毫秒，别让面板写"思考 2ms"像卡了
      panel.setCurrent(
        (res.ms < 120 ? 'Rapfi 开局应手（棋谱库）' : `Rapfi 思考 ${res.ms}ms`) +
        (res.score === null || res.score === undefined ? '' : ` · 评估 ${res.score}`)
      );
      refresh(false);
      scheduleEveNext();
    })
    .catch((err) => {
      if (gen !== state.generation) return;
      state.thinking = false;
      fallbackToBuiltin(mover, gen, '挑战引擎出错（' + (err && err.message) + '），已换回内置引擎');
    });
}

/** 内置引擎不可用时的兜底：用「宗师」档算一手，学生照样能下 */
function fallbackToBuiltin(mover, gen, note) {
  const level = 6;
  state.thinking = true;
  panel.setCurrent(note, true);
  refresh(false);

  Bridge.search(game.moves.slice(), level, (info) => {
    if (gen === state.generation) panel.showInfo(info);
  }).then((result) => {
    if (gen !== state.generation) return;
    state.thinking = false;
    if (!result || !result.candidates.length) {
      panel.setCurrent('引擎无应答。');
      refresh(false);
      return;
    }
    const pick = result.forced !== 'none' || result.vcf || result.candidates.length <= 1
      ? { move: result.move, score: result.candidates[0].score }
      : Difficulty.pickMove(result.candidates, level, game.moves.length + 1);
    const ended = applyMove(pick.move, {
      source: result.vcf ? 'ai-vcf' : 'ai',
      depth: result.depth,
      nodes: result.nodes,
      nps: result.nps,
      timeMs: result.timeMs,
      score: toBlackScore(pick.score, mover)
    });
    if (ended) return;
    panel.setCurrent('内置引擎（宗师档）代打。');
    refresh(false);
    scheduleEveNext();
  });
}

/** 自研引擎：迭代加深 α-β + VCF，按档位采样/变招 */
function builtinMove(mover, gen) {
  panel.setCurrent('引擎思考中…', true);

  Bridge.search(game.moves.slice(), state.level, (info) => {
    if (gen === state.generation) panel.showInfo(info);
  }).then((result) => {
    // 过期结果（重开/悔棋/回菜单之后回来的）直接丢弃
    if (gen !== state.generation || !result) {
      if (gen === state.generation && !result) {
        state.thinking = false;
        refresh(false);
        panel.setCurrent('引擎无应答。');
      }
      return;
    }
    state.thinking = false;

    // 选点：硬规则触发（win1/block1）或 VCF 算杀时只有一个候选、
    // 不采样；其余档位交给 Difficulty.pickMove 做温度/失误采样
    let pick;
    let source = 'ai';
    if (result.forced !== 'none' || result.vcf || result.candidates.length <= 1) {
      pick = { move: result.move, score: result.candidates[0] ? result.candidates[0].score : 0, suboptimal: false };
      if (result.vcf) source = 'ai-vcf';
    } else {
      // 第三参 ply：让高档位在开局第一二手做「变招」，同一档位每局开局不完全一样
      pick = Difficulty.pickMove(result.candidates, state.level, game.moves.length + 1);
      if (pick && pick.suboptimal) source = 'ai-sub';
    }
    if (!pick || pick.move === null || pick.move === undefined) {
      panel.setCurrent('引擎无应答。');
      refresh(false);
      return;
    }

    const ended = applyMove(pick.move, {
      source,
      // 硬情形（开局天元/一步成五/必挡）没走搜索，深度与节点数留空，表格显示“—”
      depth: result.nodes === 0 ? undefined : result.depth,
      nodes: result.nodes === 0 ? undefined : result.nodes,
      nps: result.nodes === 0 ? undefined : result.nps,
      timeMs: result.timeMs,
      score: toBlackScore(pick.score, mover)
    });

    if (ended) return;

    if (state.mode === 'eve') {
      scheduleEveNext();
      return;
    }

    // 开局第一手/一步成五/必挡这类不走搜索的硬情形，别给"节点 0"这种看不懂的字
    let why;
    if (result.vcf) why = 'VCF 算杀';
    else if (result.forced !== 'none') why = '强制应手';
    else if (result.nodes === 0) why = '开局天元';
    else why = '搜索完成';
    panel.setCurrent(
      result.nodes === 0
        ? `${why} · ${result.timeMs}ms`
        : `深度 ${result.depth} · 节点 ${result.nodes.toLocaleString('en-US')} · ${result.timeMs}ms · ${why}`
    );
    refresh(false);
  });
}

// ── 人落子 ───────────────────────────────────────────────────────────

function onHumanPlace(idx) {
  if (!isHumanTurn()) return;
  if (game.board[idx] !== rules.EMPTY) return;
  const ended = applyMove(idx, null);
  if (!ended && !isHumanTurn()) aiMove();
}

// ── 对局控制 ─────────────────────────────────────────────────────────

function startGame(opts) {
  state.generation += 1;
  if (state.eveTimer) { clearTimeout(state.eveTimer); state.eveTimer = null; }
  Bridge.cancel();

  state.mode = opts.mode;
  state.humanColor = opts.humanColor || (PRESET.defaultColor === 2 ? WHITE : BLACK);
  state.level = opts.level || PRESET.defaultLevel;
  state.thinking = false;
  state.started = true;

  game = rules.createGame();
  panel.reset();
  panel.setEngineFacts(state.mode === 'pvp' ? PRESET.defaultLevel : state.level);
  refresh(false);
  panel.setCurrent('引擎就绪。');

  // 人机且 AI 执黑先行 / 机机对战：直接开搜
  if (state.mode === 'eve' || (state.mode === 'pve' && state.humanColor === WHITE)) {
    aiMove();
  }
}

function undoMoves() {
  if (!state.started || game.moves.length === 0) return;
  // 机机对战不给悔棋（观赏用）
  if (state.mode === 'eve') { menu.showToast('机机对战不支持悔棋'); return; }

  state.generation += 1;                 // 作废在途引擎结果
  if (state.eveTimer) { clearTimeout(state.eveTimer); state.eveTimer = null; }
  Bridge.cancel();
  state.thinking = false;

  const n = state.mode === 'pve' ? 2 : 1;
  const removed = rules.undo(game, n);
  if (removed === 0) return;

  // 统计表同步去掉对应行（人机撤 AI+人 各一行）
  const body = document.getElementById('ai-stats-body');
  for (let i = 0; i < removed && body.children.length; i++) {
    body.removeChild(body.lastChild);
  }
  if (!body.children.length) {
    document.getElementById('stats-empty').classList.remove('hide');
  }
  panel.setEvalBar(null);
  panel.setCurrent(`已悔 ${removed} 手。`);
  refresh(false);

  // 悔完如果轮到 AI（例如玩家悔掉自己唯一的着法后 AI 先行的场景），继续让 AI 走
  if (!game.over && state.started && !isHumanTurn() && state.mode === 'pve') aiMove();
}

function backToMenu() {
  state.generation += 1;
  if (state.eveTimer) { clearTimeout(state.eveTimer); state.eveTimer = null; }
  Bridge.cancel();
  state.thinking = false;
  state.started = false;
  menu.hideSummary();
  menu.showOverlay();
  refresh(false);
}

const $ = (id) => document.getElementById(id);

// ── 装配 ─────────────────────────────────────────────────────────────

/** 预设决定页面标题、角标和切换入口（小学版 ⇄ 初中挑战版） */
function applyPresetChrome() {
  const isMiddle = PRESET.key === 'middle';
  document.title = isMiddle ? '五子棋 · 初中挑战版' : '五子棋 · Gomoku';

  const h1 = document.querySelector('.content-title .title');
  if (h1) h1.textContent = PRESET.title;

  const badge = $('preset-badge');
  if (badge) {
    badge.innerHTML = isMiddle
      ? '<b>初中挑战版</b>　高级以上五档 · <a href="./">切回小学版</a>'
      : '<b>小学版</b>　六档难度 · <a href="?v=middle">初中挑战版 →</a>';
  }
}

function init() {
  board = createBoard($('board'), {
    onPlace: onHumanPlace,
    canPlace: (idx) => game.board[idx] === rules.EMPTY && isHumanTurn()
  });

  menu.initMenu({
    onStart: startGame,
    onSummaryRestart: () => startGame({
      mode: state.mode,
      humanColor: state.humanColor,
      level: state.level
    })
  }, PRESET);

  $('undobtn').addEventListener('click', undoMoves);
  $('restartbtn2').addEventListener('click', () => {
    if (state.started) startGame({ mode: state.mode, humanColor: state.humanColor, level: state.level });
  });
  $('menubtn').addEventListener('click', backToMenu);

  renderCounters();
  applyPresetChrome();
  panel.setEngineFacts(PRESET.defaultLevel);
  panel.reset();
  panel.setInfo({ mode: 'pve', level: 0, turn: null, lastMove: -1, moveCount: 0 });

  Bridge.load().catch((err) => {
    panel.setCurrent('引擎加载失败：' + err.message);
  });
}

init();
