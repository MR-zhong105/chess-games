// 打印练习卷：按模块 / 难度 / 题数生成 A4 试卷（答案单独一页），一键打印或存 PDF
// 题目完全复用 js/questions.js 的生成规则，和线上答题保持一致

import { generateQuestions } from './questions.js';
import { sfx } from './audio.js';

const $ = (sel) => document.querySelector(sel);

const MODULES = [
  { key: 'add', label: '➕ 加法' },
  { key: 'sub', label: '➖ 减法' },
  { key: 'mult', label: '✖️ 乘法' },
  { key: 'div', label: '➗ 除法' },
  { key: 'eq', label: '⚖️ 方程' },
  { key: 'mix', label: '🎲 混合' },
];
const LEVELS = [{ key: 10, label: '10 以内' }, { key: 20, label: '20 以内' }, { key: 100, label: '100 以内' }];
const COUNTS = [{ key: 20, label: '20 题' }, { key: 30, label: '30 题' }, { key: 50, label: '50 题' }];
const FLAGS = [{ key: 'answers', label: '📄 附答案页' }, { key: 'name', label: '✏️ 姓名/日期栏' }];

const cfg = { module: 'add', level: 10, count: 20, answers: true, name: true };
let inited = false;

/** 渲染一组可切换的标签 */
function renderTabs(sel, items, getActive, onPick) {
  const box = $(sel);
  box.innerHTML = '';
  items.forEach((it) => {
    const btn = document.createElement('button');
    btn.className = 'py-pool-tab' + (getActive(it.key) ? ' active' : '');
    btn.textContent = it.label;
    btn.addEventListener('click', () => {
      sfx.pickup();
      onPick(it.key);
      [...box.children].forEach(c => c.classList.toggle('active', c === btn));
    });
    box.appendChild(btn);
  });
}

/** 题面文本 */
function textOf(q) {
  if (q.op !== 'eq') return `${q.a} ${q.op} ${q.b} =`;
  if (q.form === 'x+a') return `x + ${q.a} = ${q.b}`;
  if (q.form === 'x-a') return `x − ${q.a} = ${q.b}`;
  if (q.form === 'a×x') return `${q.a} × x = ${q.b}`;
  return `x ÷ ${q.a} = ${q.b}`;
}

/** 出题：混合模式按模块轮换，保证题型均匀 */
function buildQuestions() {
  if (cfg.module !== 'mix') return generateQuestions(cfg.module, cfg.level, cfg.count);
  const list = [];
  const keys = MODULES.map(m => m.key).filter(k => k !== 'mix');
  for (let i = 0; i < cfg.count; i++) {
    list.push(...generateQuestions(keys[i % keys.length], cfg.level, 1));
  }
  return list;
}

function generate() {
  const qs = buildQuestions();
  const modName = MODULES.find(m => m.key === cfg.module).label.replace(/^\S+\s/, '');
  const title = `小火龙数学练习卷 · ${modName}（${cfg.level} 以内）`;
  const head = cfg.name
    ? `<div class="ws-meta"><span>姓名：__________</span><span>日期：____月____日</span><span>用时：______ 分钟</span><span>得分：______</span></div>`
    : '';
  const body = qs.map((q, i) => `
    <div class="ws-q"><span class="ws-no">${i + 1}.</span><span class="ws-expr">${textOf(q)}</span><span class="ws-blank"></span></div>`).join('');
  const answers = cfg.answers
    ? `<div class="ws-answers"><h2>参考答案</h2><p>${qs.map((q, i) => `${i + 1}) ${q.answer}`).join('　')}</p></div>`
    : '';
  $('#print-sheet').innerHTML = `
    <div class="ws-paper">
      <h1 class="ws-title">${title}</h1>
      ${head}
      <div class="ws-grid">${body}</div>
      ${answers}
      <p class="ws-foot">🐉 小火龙数学进化论 · 每天 10 题，见证进化</p>
    </div>`;
}

/** 初始化打印练习卷（懒加载，只绑一次） */
export function initWorksheet() {
  if (inited) return;
  inited = true;

  const refresh = () => {
    renderTabs('#ws-modules', MODULES, k => k === cfg.module, (k) => { cfg.module = k; generate(); });
    renderTabs('#ws-levels', LEVELS, k => k === cfg.level, (k) => { cfg.level = k; generate(); });
    renderTabs('#ws-counts', COUNTS, k => k === cfg.count, (k) => { cfg.count = k; generate(); });
    refreshFlags();
  };
  // 选项是开关（可多选），每次点击后按当前状态重画
  const refreshFlags = () => {
    renderTabs('#ws-flags', FLAGS, k => !!cfg[k], (k) => { cfg[k] = !cfg[k]; generate(); refreshFlags(); });
  };
  refresh();
  generate();

  $('#ws-generate').addEventListener('click', () => { sfx.pickup(); generate(); });
  $('#ws-print').addEventListener('click', () => { sfx.pickup(); window.print(); });
}
