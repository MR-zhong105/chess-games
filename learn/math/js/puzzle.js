// 数字华容道：3×3（8 个数字）/ 4×4（15 个数字），点击空格相邻的数字滑动，全部归位即通关
// 洗牌用「从已完成状态随机走合法步」实现，保证一定有解

import { sfx, speak } from './audio.js';
import { nextPraise } from './praise.js';
import { setMood, playFX } from './dragon.js';
import { recordQuizResult } from './storage.js';

const $ = (sel) => document.querySelector(sel);
const LEVEL = { 3: 60, 4: 61 };

let size = 3;
let board = []; // 长度 size*size，0 表示空格
let moves = 0;
let startedAt = 0;
let tick = null;
let solved = false;
let inited = false;

const idx = (r, c) => r * size + c;
const rowOf = (i) => Math.floor(i / size);
const colOf = (i) => i % size;

/** 与空格相邻的位置 */
function neighbors(blank) {
  const r = rowOf(blank);
  const c = colOf(blank);
  const list = [];
  if (r > 0) list.push(idx(r - 1, c));
  if (r < size - 1) list.push(idx(r + 1, c));
  if (c > 0) list.push(idx(r, c - 1));
  if (c < size - 1) list.push(idx(r, c + 1));
  return list;
}

const isSolved = () => board.every((v, i) => v === (i === board.length - 1 ? 0 : i + 1));

/** 随机走合法步打乱（不走回头路），避免出现无解局面 */
function shuffleBoard() {
  board = Array.from({ length: size * size }, (_, i) => (i === size * size - 1 ? 0 : i + 1));
  let blank = board.length - 1;
  let prev = -1;
  const steps = size === 3 ? 120 : 260;
  for (let i = 0; i < steps; i++) {
    const options = neighbors(blank).filter(n => n !== prev);
    const pick = options[Math.floor(Math.random() * options.length)];
    [board[blank], board[pick]] = [board[pick], board[blank]];
    prev = blank;
    blank = pick;
  }
  if (isSolved()) shuffleBoard();
}

function render() {
  const el = $('#pz-board');
  el.className = `pz-board pz-${size}`;
  el.innerHTML = '';
  board.forEach((v, i) => {
    if (v === 0) {
      const hole = document.createElement('div');
      hole.className = 'pz-tile hole';
      el.appendChild(hole);
      return;
    }
    const btn = document.createElement('button');
    btn.className = 'pz-tile';
    btn.textContent = v;
    btn.addEventListener('click', () => slide(i));
    el.appendChild(btn);
  });
  $('#pz-moves').textContent = moves;
  $('#pz-size').textContent = `${size} × ${size}`;
}

function startTimer() {
  stopTimer();
  startedAt = Date.now();
  $('#pz-time').textContent = '0';
  tick = setInterval(() => {
    $('#pz-time').textContent = Math.floor((Date.now() - startedAt) / 1000);
  }, 500);
}
function stopTimer() {
  if (tick) clearInterval(tick);
  tick = null;
}

function slide(i) {
  if (solved) return;
  const blank = board.indexOf(0);
  if (!neighbors(blank).includes(i)) {
    sfx.wrong();
    return;
  }
  [board[blank], board[i]] = [board[i], board[blank]];
  moves++;
  sfx.pickup();
  render();
  if (isSolved()) win();
}

function win() {
  solved = true;
  stopTimer();
  const secs = Math.floor((Date.now() - startedAt) / 1000);
  const { starsEarned, streakDays } = recordQuizResult({
    module: 'puzzle', level: LEVEL[size], correct: 10, total: 10, wrongs: [],
  });
  setMood('happy');
  playFX('confetti', 1600);
  sfx.correct();
  const praise = nextPraise();
  speak(praise.text, { lang: praise.tts });
  $('#pz-bubble').innerHTML = `🎉 排好啦！用了 <b>${moves}</b> 步、<b>${secs}</b> 秒 · ⭐ +${starsEarned}（已连续打卡 ${streakDays} 天）`;
}

function start(n) {
  size = n;
  moves = 0;
  solved = false;
  shuffleBoard();
  render();
  startTimer();
  $('#pz-bubble').textContent = '点一点空格旁边的数字！';
  $('#pz-home').classList.add('hidden');
  $('#pz-game').classList.remove('hidden');
}

function backToModes() {
  stopTimer();
  $('#pz-game').classList.add('hidden');
  $('#pz-home').classList.remove('hidden');
}

/** 中途退出：停表，避免后台一直计时 */
export function stopRound() {
  stopTimer();
  solved = true;
}

/** 初始化数字华容道（懒加载，只绑一次） */
export function initPuzzle() {
  if (inited) return;
  inited = true;
  document.addEventListener('puzzle:quit', stopRound);
  $('#pz-btn-3').addEventListener('click', () => { sfx.pickup(); start(3); });
  $('#pz-btn-4').addEventListener('click', () => { sfx.pickup(); start(4); });
  $('#pz-restart').addEventListener('click', () => { sfx.pickup(); start(size); });
  $('#pz-modes').addEventListener('click', () => { sfx.pickup(); backToModes(); });
  // 键盘方向键也能滑（仅在游戏区可见时生效）
  document.addEventListener('keydown', (e) => {
    if ($('#pz-game').classList.contains('hidden') || solved) return;
    const blank = board.indexOf(0);
    const r = rowOf(blank);
    const c = colOf(blank);
    const map = {
      ArrowUp: r < size - 1 ? idx(r + 1, c) : -1,
      ArrowDown: r > 0 ? idx(r - 1, c) : -1,
      ArrowLeft: c < size - 1 ? idx(r, c + 1) : -1,
      ArrowRight: c > 0 ? idx(r, c - 1) : -1,
    };
    if (map[e.key] >= 0) { e.preventDefault(); slide(map[e.key]); }
  });
}
