// 英语乐园：左侧学习（字母墙 / 单词卡点读）+ 右侧练习（听发音猜单词 / 猜中文 / 选字母）
// 发音：优先播预编译 MP3（Edge TTS en-US-AnaNeural 预生成 130 个），缺失时回退浏览器 speechSynthesis

import { sfx, speak } from './audio.js';
import { nextPraise } from './praise.js';
import { setMood, playFX } from './dragon.js';
import { recordQuizResult } from './storage.js';
import { LETTERS, WORDS, FAMILIES } from './english-data.js';

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => document.querySelectorAll(sel);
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
const TOTAL = 10;

let player = null;
let state = null;
let inited = false;
let lastCat = 'animal';
let timers = []; // 练习区本轮所有定时器（中途返回时必须清掉，否则状态机会串台）
const later = (fn, ms) => { timers.push(setTimeout(fn, ms)); };
const clearTimers = () => { timers.forEach(clearTimeout); timers = []; };
let chainTimers = []; // 左侧字母点读三连播的定时器（连点另一张卡时清掉，避免串音）
const laterChain = (fn, ms) => { chainTimers.push(setTimeout(fn, ms)); };
const clearChain = () => { chainTimers.forEach(clearTimeout); chainTimers = []; };

/** 播一个预编译音频（缺失时 TTS 保底） */
function playEn(file, ttsText) {
  try { if (player) player.pause(); } catch { /* 静默 */ }
  player = new Audio(`./assets/audio/english/${file}.mp3`);
  const p = player;
  p.play().catch(() => speak(ttsText, { lang: 'en-US' }));
}

const playWord = (w) => playEn(`word-${w.en}`, w.en);
const playLetterName = (L) => playEn(`letter-${L.l}`, L.u);
const playLetterSound = (L) => playEn(`sound-${L.l}`, L.say || L.example);

/** 字母卡点读：字母名 → 拼读音 → 例词，三连播 */
function playLetterChain(L) {
  playLetterName(L);
  laterChain(() => playLetterSound(L), 1100);
  laterChain(() => playWord({ en: L.example }), 2400);
}

// ---------- 左侧：学习区 ----------

function renderWall() {
  const wall = $('#en-wall');
  wall.innerHTML = '';
  LETTERS.forEach((L) => {
    const card = document.createElement('button');
    card.className = 'en-letter';
    card.innerHTML = `<span class="en-upper">${L.u}</span><span class="en-lower">${L.l}</span><span class="en-sound">${L.sound}</span><span class="en-eg">${L.emoji} ${L.example} <i>${L.zh}</i></span>`;
    card.addEventListener('click', () => {
      sfx.pickup();
      clearChain();
      playLetterChain(L);
      [...wall.children].forEach(c => c.classList.remove('speaking'));
      card.classList.add('speaking');
      laterChain(() => card.classList.remove('speaking'), 3600);
    });
    wall.appendChild(card);
  });
}

function renderCats() {
  const cats = $('#en-cats');
  cats.innerHTML = '';
  Object.entries(WORDS).forEach(([key, cat]) => {
    const tab = document.createElement('button');
    tab.className = 'py-pool-tab';
    tab.textContent = cat.label.replace(/ \S+$/, '');
    tab.dataset.cat = key;
    tab.addEventListener('click', () => {
      lastCat = key;
      [...cats.children].forEach(t => t.classList.toggle('active', t.dataset.cat === key));
      renderWordGrid();
      sfx.pickup();
    });
    cats.appendChild(tab);
  });
  cats.firstChild?.classList.add('active');
}

function renderWordGrid() {
  const grid = $('#en-word-grid');
  grid.innerHTML = '';
  (WORDS[lastCat] || WORDS.animal).items.forEach((w) => {
    const card = document.createElement('button');
    card.className = 'en-word-card';
    card.innerHTML = `<span class="en-word-emoji">${w.emoji}</span><span class="en-word-en">${w.en}</span><span class="en-word-zh">${w.zh}</span><span class="en-word-ipa">${w.ipa}</span>`;
    card.addEventListener('click', () => {
      sfx.pickup();
      playWord(w);
      [...grid.children].forEach(c => c.classList.remove('speaking'));
      card.classList.add('speaking');
      setTimeout(() => card.classList.remove('speaking'), 1600);
    });
    grid.appendChild(card);
  });
}

function switchTab(tab) {
  $('#en-abc').classList.toggle('hidden', tab !== 'abc');
  $('#en-words').classList.toggle('hidden', tab !== 'words');
  $$('#en-learn .en-tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
}

// ---------- 右侧：练习区 ----------

function pickDistracts(items, key, exclude) {
  return shuffle(items.filter(x => x[key] !== exclude[key])).slice(0, 3);
}

function genQuestion(mode) {
  if (mode === 'letter') {
    // 听发音选字母：50% 字母名、50% 自然拼读音
    const L = LETTERS[rand(LETTERS.length)];
    // 同音字母（c / k 都是 /k/）：拼读音题会出现两个正确答案 → 改出字母名题，干扰项也要排除同音
    const sameSound = LETTERS.filter(x => x.u !== L.u && x.sound === L.sound);
    const bySound = !sameSound.length && Math.random() < 0.5;
    const pool = LETTERS.filter(x => x.u !== L.u && x.sound !== L.sound);
    const distract = pickDistracts(pool, 'u', L.u);
    return { mode, L, bySound, answerOpt: L, options: shuffle([L, ...distract]) };
  }
  if (mode === 'family') {
    // 词族拼词：给尾音 + 中文 + 发音，从 4 个首字母里挑出正确的拼成单词
    const fam = FAMILIES[rand(FAMILIES.length)];
    const w = fam.items[rand(fam.items.length)];
    const on = w.en.slice(0, w.en.length - fam.tail.length);
    const allOnsets = [...new Set(FAMILIES.flatMap(f => f.items.map(i => i.en.slice(0, i.en.length - f.tail.length))))];
    const distract = shuffle(allOnsets.filter(x => x !== on)).slice(0, 3);
    return { mode, w, tail: fam.tail, on, answerOpt: on, options: shuffle([on, ...distract]) };
  }
  // 单词两玩法：从全部分类抽词，干扰项优先同分类（提高辨音难度）
  const cats = Object.values(WORDS);
  const cat = cats[rand(cats.length)];
  const w = cat.items[rand(cat.items.length)];
  const distract = pickDistracts(cat.items, 'en', w.en);
  return { mode, w, answerOpt: w, options: shuffle([w, ...distract]) };
}

function startRound(mode) {
  clearTimers();
  state = { mode, idx: 0, correct: 0, locked: false, wrongs: [] };
  $('#en-right-home').classList.add('hidden');
  $('#en-game').classList.remove('hidden');
  $('#en-finish').classList.add('hidden');
  nextQuestion();
}

function nextQuestion() {
  if (!state) return;
  state.idx++;
  state.locked = false;
  state.current = genQuestion(state.mode);
  const q = state.current;
  const modeName = q.mode === 'letter' ? '听发音选字母' : q.mode === 'word' ? '听发音猜单词' : q.mode === 'mean' ? '听发音猜中文' : '词族拼词';
  $('#en-progress').textContent = `第 ${state.idx} / ${TOTAL} 题 · ${modeName}`;
  $('#en-note').classList.add('hidden');
  $('#en-bubble').textContent = '选好啦？点击卡片就知道对不对！';

  // 大喇叭 + 题面提示（听音猜，不直接显示答案）
  $('#en-target').textContent = q.mode === 'letter' ? '🔤' : '🔊';
  $('#en-prompt').textContent = q.mode === 'letter'
    ? (q.bySound ? '听拼读音，选字母' : '听字母名，选字母')
    : q.mode === 'word' ? '听一听，是哪个单词？' : q.mode === 'mean' ? '听一听，是哪个中文意思？' : '听一听，把单词拼出来';
  later(() => q.mode === 'letter' ? (q.bySound ? playLetterSound(q.L) : playLetterName(q.L)) : playWord(q.w), 350);

  const box = $('#en-options');
  box.classList.toggle('family', q.mode === 'family');
  box.innerHTML = '';
  if (q.mode === 'family') {
    // 词族：空槽 + 尾音 + 中文提示，下面 4 个首字母积木
    box.innerHTML = `<div class="en-family">
      <span class="en-slot">?</span><span class="en-tail">${q.tail}</span>
      <span class="en-family-zh">${q.w.zh}</span>
    </div>`;
  }
  q.options.forEach((opt) => {
    const btn = document.createElement('button');
    btn.className = 'en-option';
    if (q.mode === 'letter') btn.innerHTML = `<span class="en-opt-letter">${opt.u}${opt.l}</span>`;
    else if (q.mode === 'family') btn.innerHTML = `<span class="en-opt-letter">${opt}</span>`;
    else if (q.mode === 'word') btn.innerHTML = `<span class="en-opt-emoji">${opt.emoji}</span><span class="en-opt-word">${opt.en}</span>`;
    else btn.innerHTML = `<span class="en-opt-emoji">${opt.emoji}</span><span class="en-opt-word zh">${opt.zh}</span>`;
    btn.addEventListener('click', () => {
      if (!state || state.locked) return; // 连点保护：一题只判一次
      if (q.mode === 'word') {
        // 点单词选项先发音，让孩子把音和形对上；期间锁住按钮，避免连点分数虚高
        state.locked = true;
        [...box.children].forEach(b => b.disabled = true);
        playWord(opt);
        later(() => answer(opt, btn), 1100);
      } else {
        answer(opt, btn);
      }
    });
    box.appendChild(btn);
  });
}

function answer(opt, btn) {
  if (!state) return;
  state.locked = true;
  const q = state.current;
  const isRight = opt === q.answerOpt;
  const bubble = $('#en-bubble');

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
    bubble.textContent = '再听一听～';
    const rightText = q.mode === 'letter'
      ? `<strong>${q.L.u} ${q.L.l}</strong> · ${q.L.sound} · ${q.L.emoji} ${q.L.example}`
      : q.mode === 'family'
        ? `<strong>${q.w.en}</strong> · ${q.w.zh}`
        : `<strong>${q.w.en}</strong> ${q.w.ipa} · ${q.w.zh} ${q.w.emoji}`;
    $('#en-note').innerHTML = `正确答案是 ${rightText}`;
    $('#en-note').classList.remove('hidden');
    state.wrongs.push(q.mode === 'letter'
      ? { text: `选字母：${q.L.u}${q.L.l}`, right: `${q.L.u}${q.L.l} ${q.L.sound} ${q.L.example}`, wrong: `${opt.u}${opt.l}` }
      : q.mode === 'family'
        ? { text: `词族拼词：?${q.tail}`, right: `${q.w.en} ${q.w.zh}`, wrong: `${opt}${q.tail}` }
        : { text: `听音：${q.w.en}`, right: `${q.w.en} ${q.w.zh}`, wrong: q.mode === 'word' ? opt.en : opt.zh });
    // 重播正确答案发音（两遍加深印象）
    const replay = q.mode === 'letter'
      ? () => (q.bySound ? playLetterSound(q.L) : playLetterName(q.L))
      : () => playWord(q.w);
    later(replay, 500);
    later(replay, q.mode === 'letter' ? 1900 : 2100);
  }
  [...$('#en-options').children].forEach(b => b.disabled = true);

  later(() => {
    if (!state) return;
    [...$('#en-options').children].forEach(b => { b.classList.remove('right', 'wrong'); b.disabled = false; });
    if (state.idx >= TOTAL) finishRound();
    else nextQuestion();
  }, isRight ? 1300 : 2700);
}

function finishRound() {
  clearTimers();
  const level = { letter: 30, word: 31, mean: 32, family: 33 }[state.mode];
  const rate = Math.round(state.correct / TOTAL * 100);
  const { starsEarned, streakDays } = recordQuizResult({
    module: 'en', level, correct: state.correct, total: TOTAL, wrongs: state.wrongs,
  });
  $('#en-game').classList.add('hidden');
  const fin = $('#en-finish');
  fin.classList.remove('hidden');
  fin.innerHTML = `
    <div class="py-finish-title">${state.correct >= 8 ? '🎉 Amazing！太厉害啦！' : state.correct >= 6 ? '💪 Good job！很不错！' : '📚 继续加油！'}</div>
    <div class="py-finish-score">答对 <strong>${state.correct}</strong> / ${TOTAL} 题（${rate}%）</div>
    <div class="py-finish-stars">⭐ +${starsEarned} ${starsEarned >= 2 ? '（今日首次完成翻倍）' : ''} · 已连续打卡 ${streakDays} 天</div>
    <div class="py-finish-actions">
      <button class="btn-start small" id="en-again">🔄 再来一轮</button>
      <button class="btn-start small" id="en-modes">📖 玩法选择</button>
      <button class="btn-start small" id="en-back">🏠 返回首页</button>
    </div>`;
  const mode = state.mode;
  $('#en-again').addEventListener('click', () => { sfx.pickup(); startRound(mode); });
  $('#en-modes').addEventListener('click', () => {
    sfx.pickup();
    fin.classList.add('hidden');
    $('#en-right-home').classList.remove('hidden');
  });
  $('#en-back').addEventListener('click', goHome);
  if (state.correct >= 8) playFX('confetti', 1600);
  speak(`本轮答对${state.correct}题，${rate >= 80 ? '太棒啦！' : '继续练习哦！'}`);
  state = null;
}

function goHome() {
  document.dispatchEvent(new CustomEvent('en:home'));
}

/** 中途退出本轮：清定时器 + 丢弃状态（否则结算面板会延迟弹出、误记星星和打卡） */
export function stopRound() {
  clearTimers();
  try { if (player) player.pause(); } catch { /* 静默 */ }
  state = null;
}

/** 初始化英语乐园（懒加载，只绑一次） */
export function initEnglish() {
  if (inited) return;
  inited = true;

  // 页面返回按钮（main.js 派发 en:quit）时中止进行中的本轮
  document.addEventListener('en:quit', stopRound);

  // 左侧学习区
  renderWall();
  renderCats();
  renderWordGrid();
  $$('#en-learn .en-tab').forEach(t => t.addEventListener('click', () => { sfx.pickup(); switchTab(t.dataset.tab); }));

  // 右侧练习区
  $('#en-btn-word').addEventListener('click', () => { sfx.pickup(); startRound('word'); });
  $('#en-btn-mean').addEventListener('click', () => { sfx.pickup(); startRound('mean'); });
  $('#en-btn-letter').addEventListener('click', () => { sfx.pickup(); startRound('letter'); });
  $('#en-btn-family').addEventListener('click', () => { sfx.pickup(); startRound('family'); });
  $('#en-replay').addEventListener('click', () => {
    if (!state?.current) return;
    const q = state.current;
    if (q.mode === 'letter') q.bySound ? playLetterSound(q.L) : playLetterName(q.L);
    else playWord(q.w);
  });
  $('#en-target').addEventListener('click', () => $('#en-replay').click());
}
