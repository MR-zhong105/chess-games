// 拼音王国（二期全量）：单韵母 / 声母 / 复韵母 / 鼻韵母 / 整体认读 + 听音认形 / 看形选音 / 声调挑战 / 拼读拼字
// 发音：优先播预编译 MP3（Edge TTS 预生成，156 个），缺失时回退浏览器 speechSynthesis

import { sfx, speak } from './audio.js';
import { nextPraise } from './praise.js';
import { setMood, playFX } from './dragon.js';
import { recordQuizResult } from './storage.js';

const $ = (sel) => document.querySelector(sel);

/** 单韵母四声调符号（多音条目） */
const MARKS = {
  a: ['ā', 'á', 'ǎ', 'à'],
  o: ['ō', 'ó', 'ǒ', 'ò'],
  e: ['ē', 'é', 'ě', 'è'],
  i: ['ī', 'í', 'ǐ', 'ì'],
  u: ['ū', 'ú', 'ǔ', 'ù'],
  'ü': ['ǖ', 'ǘ', 'ǚ', 'ǜ'],
};

/** 内容池：key → { label, level, items }（items 元素为拼音串） */
export const POOLS = {
  vowel:  { label: '单韵母',   level: 10, items: Object.keys(MARKS) },
  initial:{ label: '声母',     level: 11, items: ['b','p','m','f','d','t','n','l','g','k','h','j','q','x','zh','ch','sh','r','z','c','s','y','w'] },
  final:  { label: '复韵母',   level: 12, items: ['ai','ei','ui','ao','ou','iu','ie','üe','er'] },
  nasal:  { label: '鼻韵母',   level: 13, items: ['an','en','in','un','ün','ang','eng','ing','ong'] },
  whole:  { label: '整体认读', level: 14, items: ['zhi','chi','shi','ri','zi','ci','si','yi','wu','yu','ye','yue','yuan','yin','yun','ying'] },
};

/** 文件名映射（ü 系列特殊名） */
const FILE = {
  a:'a', o:'o', e:'e', i:'i', u:'u', 'ü':'v',
  'üe':'ve', 'ün':'vn',
};

/** 声调标注规则（供 SYLLABLES 构建与拼读展示使用） */
const TONE_MARKS = { a:['ā','á','ǎ','à'], o:['ō','ó','ǒ','ò'], e:['ē','é','ě','è'], i:['ī','í','ǐ','ì'], u:['ū','ú','ǔ','ù'], 'ü':['ǖ','ǘ','ǚ','ǜ'] };
/** 每个韵母标调的主元音（有 a 找 a，没 a 找 o e，i u 并列标在后） */
const MAIN_VOWEL = {
  a:'a', o:'o', e:'e', i:'i', u:'u', 'ü':'ü',
  ai:'a', ei:'e', ui:'i', ao:'a', ou:'o', iu:'u', ie:'e', 'üe':'e', ue:'e', er:'e',
  an:'a', en:'e', in:'i', un:'u', 'ün':'ü', ang:'a', eng:'e', ing:'i', ong:'o',
};
/** 给韵母加上正确位置的声调符号，如 in+2 → ín（语文标准：ai 标 a、iu 标 u、ün 标 ü…） */
export function toneFinal(fin, tone) {
  const v = MAIN_VOWEL[fin];
  if (!v) return fin;
  const marked = TONE_MARKS[v]?.[tone - 1];
  return marked ? fin.replace(v, marked) : fin;
}

/** 拼读音节库（拼读拼字玩法 / 学习乐园例字）：[声母, 韵母, 声调, 例字, 文件名] */
export const SYLLABLES = [
  ['b','a',4,'爸'], ['m','a',1,'妈'], ['d','a',4,'大'], ['h','a',3,'哈'],
  ['p','o',1,'坡'], ['m','o',1,'摸'], ['b','o',2,'伯'],
  ['g','e',1,'哥'], ['k','e',2,'颗'], ['h','e',4,'贺'], ['d','e',2,'德'],
  ['j','i',1,'鸡'], ['q','i',2,'棋'], ['x','i',3,'喜'], ['d','i',4,'地'], ['t','i',2,'提'], ['l','i',3,'里'],
  ['g','u',1,'姑'], ['h','u',2,'壶'], ['t','u',3,'土'], ['d','u',4,'度'], ['k','u',4,'酷'],
  ['b','ai',2,'白'], ['p','ai',4,'派'], ['m','ai',3,'买'], ['l','ai',2,'来'],
  ['b','ei',4,'贝'], ['p','ei',2,'陪'], ['m','ei',4,'妹'], ['f','ei',1,'飞'],
  ['d','ao',4,'到'], ['t','ao',1,'涛'], ['n','ao',3,'脑'], ['l','ao',4,'老'], ['g','ao',1,'高'], ['h','ao',3,'好'],
  ['g','ou',3,'狗'], ['h','ou',4,'后'], ['t','ou',2,'头'], ['d','ou',4,'豆'],
  ['n','iu',2,'牛'], ['l','iu',4,'六'], ['q','iu',2,'球'], ['j','iu',3,'酒'],
  ['x','ie',4,'谢'], ['j','ie',3,'姐'],
  ['x','ue',3,'雪'], ['q','ue',1,'缺'],
  ['n','ü',3,'女'], ['l','ü',4,'绿'],
  ['sh','an',1,'山'], ['s','an',3,'伞'], ['r','an',2,'然'],
  ['m','en',2,'门'], ['r','en',2,'人'], ['f','en',1,'分'],
  ['j','in',1,'金'], ['x','in',1,'心'], ['q','in',2,'琴'],
  ['b','ang',1,'帮'], ['f','ang',2,'房'], ['t','ang',2,'糖'], ['l','ang',2,'狼'], ['h','ang',2,'航'],
  ['zh','ang',1,'张'], ['sh','ang',4,'上'],
  ['d','eng',1,'灯'], ['f','eng',1,'风'], ['t','eng',2,'疼'], ['m','eng',4,'梦'],
  ['x','ing',1,'星'], ['q','ing',2,'晴'], ['j','ing',1,'京'],
  ['zh','ong',1,'中'], ['ch','ong',1,'冲'],
].map(([ini, fin, tone, char]) => ({
  ini, fin, tone, char,
  file: `${ini}-${fin.replace('ü', 'v')}${tone}`,
  py: ini + toneFinal(fin, tone), // 展示用带调音节（声调标主元音）
}));

const TONE_NAMES = ['第一声（一声平）', '第二声（二声扬）', '第三声（三声拐弯）', '第四声（四声降）'];
/** 拼读展示用韵母：j/q/x 后的 üe 写作 ue，但教学时要还原成 üe（雪 = x + üe） */
const DISPLAY_FINAL = { ue: 'üe' };
/** 带调韵母展示，如 in+1 → īn */
export const finalLabel = (syl) => toneFinal(DISPLAY_FINAL[syl.fin] || syl.fin, syl.tone);
/** 拼读音节展示：声母 + 带调韵母，如 x + īn */
export const sylLabel = (syl) => `${syl.ini} + ${finalLabel(syl)}`;
const TOTAL = 10;

let player = null;
let state = null;
let inited = false;
let lastPool = 'vowel'; // 记住内容池选择（结算后再来一轮不丢失）
let timers = []; // 本轮所有定时器（中途返回时必须清掉，否则结算面板会延迟弹出并误记星星）
const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };

/** 音频文件名（含声调数字）：单韵母 1-4，其余条目固定 1 */
export function audioFile(py, tone = 1) {
  return `./assets/audio/pinyin/${FILE[py] || py}${MARKS[py] ? tone : 1}.mp3`;
}

/** 播一个拼音的发音（预编译 MP3 优先，TTS 保底） */
export function playPinyin(py, tone = 1) {
  try { if (player) player.pause(); } catch { /* 静默 */ }
  player = new Audio(audioFile(py, tone));
  const p = player;
  p.play().catch(() => {
    const text = MARKS[py] ? MARKS[py][tone - 1] : py;
    speak(text, { lang: 'zh-CN' });
  });
}

/** 播拼读音节（例字发音） */
export function playSyllable(syl) {
  try { if (player) player.pause(); } catch { /* 静默 */ }
  player = new Audio(`./assets/audio/pinyin/${syl.file}.mp3`);
  const p = player;
  p.play().catch(() => speak(syl.char, { lang: 'zh-CN' }));
}

/** 显示用文本：单韵母带调，其余原样 */
export const show = (py, tone = 1) => (MARKS[py] ? MARKS[py][tone - 1] : py);

const rand = (n) => Math.floor(Math.random() * n);
/** 洗牌（Fisher-Yates，避免 sort 随机有偏） */
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = rand(i + 1);
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** 易混声母 / 韵母：出干扰项时优先挑这些（孩子最容易混的一组） */
const CONFUSABLE = {
  b: ['d', 'p', 'q'], d: ['b', 'p', 'q'], p: ['b', 'd', 'q'], q: ['p', 'b', 'd'],
  n: ['l'], l: ['n'],
  z: ['zh'], zh: ['z'], c: ['ch'], ch: ['c'], s: ['sh'], sh: ['s'],
  an: ['ang'], ang: ['an'], en: ['eng'], eng: ['en'], in: ['ing'], ing: ['in'],
};

/** 抽 3 个干扰项：优先易混项，不够再随机补 */
function pickDistracts(items, answer) {
  const others = items.filter(x => x !== answer);
  const prefer = shuffle((CONFUSABLE[answer] || []).filter(x => others.includes(x)));
  const rest = shuffle(others.filter(x => !prefer.includes(x)));
  return [...prefer, ...rest].slice(0, 3);
}

function genQuestion() {
  const { pool, mode } = state;
  if (mode === 'tone') {
    // 声调挑战：同一个单韵母的 4 个声调辨析
    const py = POOLS.vowel.items[rand(POOLS.vowel.items.length)];
    const tone = 1 + rand(4);
    return {
      kind: 'tone', py, tone,
      options: shuffle([1, 2, 3, 4]),
      label: show(py, tone),
    };
  }
  if (mode === 'word') {
    // 拼读拼字：声母 + 韵母 → 选例字（干扰项优先同声母/同韵母，拼读最像）
    const syl = SYLLABLES[rand(SYLLABLES.length)];
    const others = SYLLABLES.filter(s => s.char !== syl.char);
    const alike = shuffle(others.filter(s => s.ini === syl.ini || s.fin === syl.fin));
    const chars = [];
    for (const s of [...alike, ...shuffle(others)]) {
      if (chars.includes(s.char)) continue;
      chars.push(s.char);
      if (chars.length === 3) break;
    }
    return {
      kind: 'word', syl,
      options: shuffle([syl.char, ...chars]),
      label: sylLabel(syl),
    };
  }
  if (mode === 'blend') {
    // 拼拼乐：听音节 + 看汉字，自己挑声母卡、韵母卡拼出来
    const syl = SYLLABLES[rand(SYLLABLES.length)];
    const inis = [...new Set(SYLLABLES.map(s => s.ini))];
    const fins = [...new Set(SYLLABLES.map(s => s.fin))];
    return {
      kind: 'blend', syl,
      iniOpts: shuffle([syl.ini, ...pickDistracts(inis, syl.ini)]),
      finOpts: shuffle([syl.fin, ...pickDistracts(fins, syl.fin)]),
      pickIni: null, pickFin: null,
      label: syl.char,
    };
  }
  // 听音认形 / 看形选音：从当前内容池抽条目
  const items = POOLS[pool].items;
  let py;
  let guard = 0;
  do { py = items[rand(items.length)]; } while (state.used.has(py) && guard++ < 30);
  state.used.add(py);
  const tone = MARKS[py] ? 1 + rand(4) : 1;
  const distract = pickDistracts(items, py);
  return {
    kind: mode, py, tone,
    options: shuffle([py, ...distract]),
    label: show(py, tone), // 看形选音的题干（听音认形用 🔊 占位）
  };
}

function startRound(mode) {
  clearTimers();
  state = { mode, pool: lastPool, idx: 0, correct: 0, used: new Set(), locked: false, wrongs: [] };
  $('#py-home').classList.add('hidden');
  $('#py-game').classList.remove('hidden');
  $('#py-finish').classList.add('hidden');
  nextQuestion();
}

function nextQuestion() {
  if (!state) return;
  state.idx++;
  state.locked = false;
  state.current = genQuestion();
  const q = state.current;
  $('#py-progress').textContent = `第 ${state.idx} / ${TOTAL} 题 · ${
    q.kind === 'tone' ? '声调挑战' : q.kind === 'word' ? '拼读拼字' : q.kind === 'blend' ? '拼拼乐' : POOLS[state.pool].label
  }`;
  $('#py-note').textContent = '';
  $('#py-note').classList.add('hidden');
  $('#py-bubble').textContent = '选好啦？点击卡片就知道对不对！';

  if (q.kind === 'listen' || q.kind === 'tone') {
    $('#py-target').textContent = q.kind === 'tone' ? q.py.toUpperCase() : '🔊';
    later(() => playPinyin(q.py, q.tone), 350);
  } else {
    $('#py-target').textContent = q.label;
    if (q.kind === 'word' || q.kind === 'blend') later(() => playSyllable(q.syl), 350);
  }

  const box = $('#py-options');
  box.classList.remove('blend');
  box.innerHTML = '';
  if (q.kind === 'blend') return renderBlend(q);
  q.options.forEach(opt => {
    const btn = document.createElement('button');
    btn.className = 'py-option';
    if (q.kind === 'listen') btn.textContent = show(opt, q.tone);
    else if (q.kind === 'tone') btn.textContent = MARKS[q.py][opt - 1];
    else if (q.kind === 'word') btn.textContent = opt;
    else btn.textContent = '🔊';
    btn.addEventListener('click', () => {
      if (!state || state.locked) return; // 连点保护：一题只判一次
      if (q.kind === 'read') {
        // 看形选音：先点读该选项，1 秒后再判题（期间锁住，避免连点重复判题）
        state.locked = true;
        [...box.children].forEach(b => b.disabled = true);
        playPinyin(opt, q.tone);
        later(() => answer(opt, btn), 1000);
      } else {
        answer(opt, btn);
      }
    });
    box.appendChild(btn);
  });
}

/** 拼拼乐：声母槽 + 韵母槽，各 4 张卡片，拼对后合成带调音节 */
function renderBlend(q) {
  const box = $('#py-options');
  box.classList.add('blend');
  const finText = (f) => DISPLAY_FINAL[f] || f;
  box.innerHTML = `
    <div class="py-slots">
      <span class="py-slot ${q.pickIni ? 'on' : ''}">${q.pickIni || '声母'}</span>
      <span class="py-op">+</span>
      <span class="py-slot ${q.pickFin ? 'on' : ''}">${q.pickFin ? finText(q.pickFin) : '韵母'}</span>
      <span class="py-op">=</span>
      <span class="py-slot result ${q.done ? 'on' : ''}">${q.done ? q.syl.py : '？'}</span>
    </div>
    <div class="py-blend-row" id="py-ini-row"></div>
    <div class="py-blend-row" id="py-fin-row"></div>`;
  const addRow = (rowId, opts, picked, textOf, which) => {
    const row = box.querySelector(rowId);
    opts.forEach((opt) => {
      const btn = document.createElement('button');
      btn.className = 'py-option' + (picked === opt ? ' picked' : '');
      btn.textContent = textOf(opt);
      btn.disabled = !!q.done;
      btn.addEventListener('click', () => pickBlend(q, which, opt));
      row.appendChild(btn);
    });
  };
  addRow('#py-ini-row', q.iniOpts, q.pickIni, (f) => f, 'ini');
  addRow('#py-fin-row', q.finOpts, q.pickFin, finText, 'fin');
}

function pickBlend(q, which, opt) {
  if (!state || state.locked || q.done) return;
  if (which === 'ini') { q.pickIni = opt; playPinyin(opt); }
  else { q.pickFin = opt; playPinyin(DISPLAY_FINAL[opt] || opt); }
  renderBlend(q);
  if (q.pickIni && q.pickFin) judgeBlend(q);
}

function judgeBlend(q) {
  state.locked = true;
  const ok = q.pickIni === q.syl.ini && q.pickFin === q.syl.fin;
  q.done = true;
  renderBlend(q);
  const bubble = $('#py-bubble');
  if (ok) {
    state.correct++;
    sfx.correct();
    setMood('happy');
    playFX('confetti', 1000);
    const praise = nextPraise();
    speak(praise.text, { lang: praise.tts });
    bubble.textContent = praise.text;
    later(() => playSyllable(q.syl), 400);
  } else {
    sfx.wrong();
    setMood('sad');
    bubble.textContent = '再拼一拼～';
    state.wrongs.push({
      text: `拼拼乐：${q.syl.char}`,
      right: `${sylLabel(q.syl)} → ${q.syl.py}`,
      wrong: `${q.pickIni} + ${DISPLAY_FINAL[q.pickFin] || q.pickFin}`,
    });
    $('#py-note').innerHTML = `正确拼法是 <strong>${sylLabel(q.syl)}</strong> → ${q.syl.char}（${q.syl.py}）`;
    $('#py-note').classList.remove('hidden');
    later(() => playSyllable(q.syl), 500);
  }
  later(() => {
    if (!state) return;
    if (state.idx >= TOTAL) finishRound();
    else nextQuestion();
  }, ok ? 1700 : 2700);
}

function answer(opt, btn) {
  if (!state) return;
  state.locked = true;
  const q = state.current;
  let isRight, noteHtml, wrongRecord;
  if (q.kind === 'tone') {
    isRight = opt === q.tone;
    noteHtml = `正确答案是 <strong>${show(q.py, q.tone)}</strong> · ${TONE_NAMES[q.tone - 1]}`;
    wrongRecord = { text: `声调挑战：${q.py}`, right: `${show(q.py, q.tone)} ${TONE_NAMES[q.tone - 1]}`, wrong: MARKS[q.py][opt - 1] };
  } else if (q.kind === 'word') {
    isRight = opt === q.syl.char;
    noteHtml = `正确答案是 <strong>${q.syl.char}</strong>（${q.syl.py}）· 拼读：${sylLabel(q.syl)}`;
    wrongRecord = { text: `拼读拼字：${sylLabel(q.syl)}`, right: `${q.syl.char}（${q.syl.py}）`, wrong: opt };
  } else {
    isRight = opt === q.py;
    const toneTip = MARKS[q.py] ? ' · ' + TONE_NAMES[q.tone - 1] : '';
    noteHtml = `正确答案是 <strong>${show(q.py, q.tone)}</strong>${toneTip}`;
    wrongRecord = {
      text: `${q.kind === 'listen' ? '听音认形' : '看形选音'}：${POOLS[state.pool].label}`,
      right: `${show(q.py, q.tone)}${toneTip}`,
      wrong: show(opt, q.tone),
    };
  }
  const bubble = $('#py-bubble');

  if (isRight) {
    state.correct++;
    sfx.correct();
    setMood('happy');
    playFX('confetti', 1000);
    const praise = nextPraise();
    speak(praise.text, { lang: praise.tts });
    bubble.textContent = praise.text;
    btn.classList.add('right');
  } else {
    sfx.wrong();
    setMood('sad');
    btn.classList.add('wrong');
    bubble.textContent = '唔，再听一听～';
    state.wrongs.push(wrongRecord);
    // 解析：正确答案 + 声调口诀 / 拼读过程
    $('#py-note').innerHTML = noteHtml;
    $('#py-note').classList.remove('hidden');
    if (q.kind === 'word') later(() => playSyllable(q.syl), 500);
    else later(() => playPinyin(q.py, q.tone), 500);
  }
  [...$('#py-options').children].forEach(b => b.disabled = true);

  later(() => {
    if (!state) return;
    [...$('#py-options').children].forEach(b => {
      b.classList.remove('right', 'wrong');
      b.disabled = false;
    });
    if (state.idx >= TOTAL) finishRound();
    else nextQuestion();
  }, isRight ? 1300 : 2400);
}

function finishRound() {
  clearTimers();
  const { mode, pool } = state;
  // 听音认形 / 看形选音 分开统计（level 10~14 听音认形，40~44 看形选音）
  const level = mode === 'tone' ? 15 : mode === 'word' ? 20 : mode === 'blend' ? 21 : POOLS[pool].level + (mode === 'read' ? 30 : 0);
  const rate = Math.round(state.correct / TOTAL * 100);
  const { starsEarned, streakDays } = recordQuizResult({
    module: 'py', level, correct: state.correct, total: TOTAL, wrongs: state.wrongs,
  });
  $('#py-game').classList.add('hidden');
  const fin = $('#py-finish');
  fin.classList.remove('hidden');
  fin.innerHTML = `
    <div class="py-finish-title">${state.correct >= 8 ? '🎉 太厉害啦！' : state.correct >= 6 ? '💪 很不错！' : '📚 继续加油！'}</div>
    <div class="py-finish-score">答对 <strong>${state.correct}</strong> / ${TOTAL} 题（${rate}%）</div>
    <div class="py-finish-stars">⭐ +${starsEarned} ${starsEarned >= 2 ? '（今日首次完成翻倍）' : ''} · 已连续打卡 ${streakDays} 天</div>
    <div class="py-finish-actions">
      <button class="btn-start small" id="py-again">🔄 再来一轮</button>
      <button class="btn-start small" id="py-modes">📖 玩法选择</button>
      <button class="btn-start small" id="py-back">🏠 返回首页</button>
    </div>`;
  const again = $('#py-again');
  const back = $('#py-back');
  const lastMode = mode;
  again.addEventListener('click', () => { sfx.pickup(); startRound(lastMode); });
  $('#py-modes').addEventListener('click', () => {
    sfx.pickup();
    fin.classList.add('hidden');
    $('#py-home').classList.remove('hidden');
  });
  back.addEventListener('click', () => goHome());
  if (state.correct >= 8) playFX('confetti', 1600);
  speak(`本轮答对${state.correct}题，${rate >= 80 ? '太棒啦！' : '继续练习哦！'}`);
  state = null;
}

function goHome() {
  document.dispatchEvent(new CustomEvent('py:home'));
}

/** 中途退出本轮：清定时器 + 丢弃状态（否则结算面板会延迟弹出、误记星星和打卡） */
export function stopRound() {
  clearTimers();
  try { if (player) player.pause(); } catch { /* 静默 */ }
  state = null;
}

/** 初始化拼音王国（懒加载，只绑一次） */
export function initPinyin() {
  if (inited) return;
  inited = true;

  // 页面返回按钮（main.js 派发 py:quit）时中止进行中的本轮
  document.addEventListener('py:quit', stopRound);

  // 内容池切换标签
  const tabs = $('#py-pools');
  Object.entries(POOLS).forEach(([key, pool]) => {
    const tab = document.createElement('button');
    tab.className = 'py-pool-tab';
    tab.textContent = pool.label;
    tab.dataset.pool = key;
    tab.addEventListener('click', () => {
      lastPool = key;
      [...tabs.children].forEach(t => t.classList.toggle('active', t.dataset.pool === key));
      sfx.pickup();
    });
    tabs.appendChild(tab);
  });
  tabs.firstChild.classList.add('active');

  $('#py-btn-listen').addEventListener('click', () => { sfx.pickup(); startRound('listen'); });
  $('#py-btn-read').addEventListener('click', () => { sfx.pickup(); startRound('read'); });
  $('#py-btn-tone').addEventListener('click', () => { sfx.pickup(); startRound('tone'); });
  $('#py-btn-word').addEventListener('click', () => { sfx.pickup(); startRound('word'); });
  $('#py-btn-blend').addEventListener('click', () => { sfx.pickup(); startRound('blend'); });
  $('#py-replay').addEventListener('click', () => {
    if (!state || !state.current) return;
    const q = state.current;
    if (q.kind === 'word' || q.kind === 'blend') playSyllable(q.syl);
    else playPinyin(q.py, q.tone);
  });
  $('#py-target').addEventListener('click', () => {
    if (!state || !state.current) return;
    const q = state.current;
    if (q.kind === 'listen') playPinyin(q.py, q.tone);
    else if (q.kind === 'blend') playSyllable(q.syl);
  });
}
