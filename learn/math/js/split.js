// 拆数乐园：凑十（a + ? = 10，十格阵可视化）+ 破十（退位减法拆成 10 + 个位，三步引导）
// 目标：把「凑十法 / 破十法」从解析动画变成孩子自己动手拆的过程

import { sfx, speak } from './audio.js';
import { nextPraise } from './praise.js';
import { setMood, playFX } from './dragon.js';
import { recordQuizResult } from './storage.js';

const $ = (sel) => document.querySelector(sel);
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const TOTAL = 10;
const LEVEL = { make: 50, break: 51 };

let state = null;
let inited = false;
let timers = [];
const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

/** 4 选 1：答案附近取值，保证有解且不越界 */
function makeOptions(answer, min = 0, max = 20) {
  const set = new Set([answer]);
  let guard = 0;
  while (set.size < 4 && guard++ < 200) {
    const v = answer + rand(-3, 3);
    if (v >= min && v <= max) set.add(v);
  }
  // 兜底：答案两侧依次外扩（仍越界则夹到范围内）
  for (let k = 1; set.size < 4 && k <= max - min; k++) {
    for (const v of [answer + k, answer - k]) {
      if (set.size < 4 && v >= min && v <= max) set.add(v);
    }
  }
  return shuffle([...set]);
}

// ---------- 出题 ----------
/** 凑十：a + ? = 10 */
function genMake() {
  const a = rand(1, 9);
  return { kind: 'make', a, answer: 10 - a, title: `${a} + ? = 10` };
}
/** 破十：两位数退位减法，拆成 10 + 个位，分三步算 */
function genBreak() {
  const a = rand(11, 18);
  const b = rand(a - 10 + 1, 9); // 个位不够减，必须破十
  return {
    kind: 'break', a, b, answer: a - b, title: `${a} − ${b} = ?`,
    steps: [
      { text: `把 ${a} 拆成 10 和`, answer: a - 10, tail: '' },
      { text: `先算 10 − ${b} =`, answer: 10 - b, tail: '' },
      { text: `再算 ${10 - b} + ${a - 10} =`, answer: a - b, tail: '' },
    ],
  };
}

// ---------- 渲染 ----------
/** 十格阵：前 n 个实心，剩下空位（答对后补满） */
function frameHtml(n, filledAll = false) {
  let html = '';
  for (let i = 0; i < 10; i++) {
    const on = filledAll || i < n;
    html += `<span class="sp-cell ${on ? 'on' : ''}"></span>`;
  }
  return html;
}

function render() {
  const q = state.current;
  $('#sp-progress').textContent = `第 ${state.idx} / ${TOTAL} 题 · ${state.mode === 'make' ? '凑十' : '破十'}`;
  $('#sp-note').classList.add('hidden');
  $('#sp-bubble').textContent = '选好啦？点击卡片就知道对不对！';
  $('#sp-title').textContent = q.title;

  const stage = $('#sp-stage');
  if (q.kind === 'make') {
    stage.innerHTML = `<div class="sp-frame">${frameHtml(q.a)}</div>
      <p class="sp-hint">已经有 <b>${q.a}</b> 个，再放几个就凑满 10 个？</p>`;
  } else {
    stage.innerHTML = q.steps.map((st, i) => `
      <div class="sp-step ${i === state.step ? 'active' : ''} ${i < state.step ? 'done' : ''}" data-step="${i}">
        <span class="sp-step-no">${i + 1}</span>
        <span class="sp-step-text">${st.text}</span>
        <span class="sp-step-ans">${i < state.step || (i === state.step && state.revealed) ? st.answer : '?'}</span>
      </div>`).join('');
  }

  const box = $('#sp-options');
  box.innerHTML = '';
  const options = q.kind === 'make' ? makeOptions(q.answer, 1, 9) : makeOptions(q.steps[state.step].answer, 0, 18);
  options.forEach((opt) => {
    const btn = document.createElement('button');
    btn.className = 'py-option';
    btn.textContent = opt;
    btn.addEventListener('click', () => answer(opt, btn));
    box.appendChild(btn);
  });
}

// ---------- 流程 ----------
function startRound(mode) {
  clearTimers();
  state = { mode, idx: 0, correct: 0, wrongs: [], step: 0, stepWrong: false, revealed: false, locked: false };
  $('#sp-home').classList.add('hidden');
  $('#sp-game').classList.remove('hidden');
  $('#sp-finish').classList.add('hidden');
  nextQuestion();
}

function nextQuestion() {
  if (!state) return;
  state.idx++;
  state.step = 0;
  state.stepWrong = false;
  state.revealed = false;
  state.locked = false;
  state.current = state.mode === 'make' ? genMake() : genBreak();
  render();
}

function answer(opt, btn) {
  if (!state || state.locked) return;
  state.locked = true;
  const q = state.current;
  const expect = q.kind === 'make' ? q.answer : q.steps[state.step].answer;
  const isRight = opt === expect;
  const bubble = $('#sp-bubble');

  if (isRight) {
    sfx.correct();
    btn.classList.add('right');
    bubble.textContent = '对啦！';
  } else {
    sfx.wrong();
    btn.classList.add('wrong');
    bubble.textContent = '再想一想～';
    if (!state.stepWrong) {
      state.stepWrong = true;
      state.wrongs.push({
        text: q.kind === 'make' ? `凑十：${q.a} + ? = 10` : `破十：${q.a} − ${q.b}`,
        right: q.kind === 'make' ? `${q.a} + ${10 - q.a} = 10` : `${q.a} − ${q.b} = ${q.answer}`,
        wrong: String(opt),
      });
    }
  }
  state.revealed = true;
  [...$('#sp-options').children].forEach(b => b.disabled = true);

  later(() => {
    if (!state) return;
    if (q.kind === 'make') {
      // 凑十：补满十格阵 + 口诀
      $('#sp-stage').innerHTML = `<div class="sp-frame">${frameHtml(q.a, true)}</div>
        <p class="sp-hint"><b>${q.a}</b> 和 <b>${10 - q.a}</b> 是好朋友，${q.a} + ${10 - q.a} = 10</p>`;
    } else if (state.step < q.steps.length - 1) {
      state.step++;
      state.revealed = false;
      state.locked = false;
      render();
      return;
    }
    // 本题结束
    if (!state.stepWrong) {
      state.correct++;
      setMood('happy');
      playFX('confetti', 800);
      const praise = nextPraise();
      speak(praise.text, { lang: praise.tts });
      bubble.textContent = praise.text;
    } else {
      setMood('sad');
    }
    later(() => {
      if (!state) return;
      if (state.idx >= TOTAL) finishRound();
      else nextQuestion();
    }, isRight ? 1300 : 2200);
  }, isRight ? 500 : 900);
}

function finishRound() {
  clearTimers();
  const rate = Math.round(state.correct / TOTAL * 100);
  const { starsEarned, streakDays } = recordQuizResult({
    module: 'split', level: LEVEL[state.mode], correct: state.correct, total: TOTAL, wrongs: state.wrongs,
  });
  $('#sp-game').classList.add('hidden');
  const fin = $('#sp-finish');
  fin.classList.remove('hidden');
  fin.innerHTML = `
    <div class="py-finish-title">${state.correct >= 8 ? '🎉 拆数小高手！' : state.correct >= 6 ? '💪 很不错！' : '📚 继续加油！'}</div>
    <div class="py-finish-score">答对 <strong>${state.correct}</strong> / ${TOTAL} 题（${rate}%）</div>
    <div class="py-finish-stars">⭐ +${starsEarned} ${starsEarned >= 2 ? '（今日首次完成翻倍）' : ''} · 已连续打卡 ${streakDays} 天</div>
    <div class="py-finish-actions">
      <button class="btn-start small" id="sp-again">🔄 再来一轮</button>
      <button class="btn-start small" id="sp-modes">📖 玩法选择</button>
      <button class="btn-start small" id="sp-back">🏠 返回首页</button>
    </div>`;
  const mode = state.mode;
  $('#sp-again').addEventListener('click', () => { sfx.pickup(); startRound(mode); });
  $('#sp-modes').addEventListener('click', () => {
    sfx.pickup();
    fin.classList.add('hidden');
    $('#sp-home').classList.remove('hidden');
  });
  $('#sp-back').addEventListener('click', () => document.dispatchEvent(new CustomEvent('split:home')));
  if (state.correct >= 8) playFX('confetti', 1600);
  speak(`本轮答对${state.correct}题，${rate >= 80 ? '太棒啦！' : '继续练习哦！'}`);
  state = null;
}

/** 中途退出：清定时器，避免结算面板延迟弹出、误记星星 */
export function stopRound() {
  clearTimers();
  state = null;
}

/** 初始化拆数乐园（懒加载，只绑一次） */
export function initSplit() {
  if (inited) return;
  inited = true;
  document.addEventListener('split:quit', stopRound);
  $('#sp-btn-make').addEventListener('click', () => { sfx.pickup(); startRound('make'); });
  $('#sp-btn-break').addEventListener('click', () => { sfx.pickup(); startRound('break'); });
}
