// 题目生成模块：加/减/乘/除 × 10以内/20以内/100以内

const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const shuffle = (arr) => arr.map(v => [Math.random(), v]).sort((a, b) => a[0] - b[0]).map(([, v]) => v);

/**
 * 生成一组题目
 * @param {'add'|'sub'|'mult'|'div'} module 加/减/乘/除
 * @param {10|20|100} level 阶段
 * @param {number} count 题数
 */
export function generateQuestions(module, level, count) {
  const seen = new Set();
  const questions = [];
  let guard = 0;
  while (questions.length < count && guard < count * 200) {
    guard++;
    const q = { add: genAdd, sub: genSub, mult: genMult, div: genDiv, eq: genEquation }[module](level);
    const key = `${q.a}${module}${q.b}${q.form || ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    questions.push(q);
  }
  // 题数不足时（如 10 以内组合有限）允许重复补充
  while (questions.length < count) {
    const q = { add: genAdd, sub: genSub, mult: genMult, div: genDiv, eq: genEquation }[module](level);
    questions.push(q);
  }
  return questions.map(q => ({ ...q, options: makeOptions(q.answer) }));
}

// ---------- 简单方程（一步方程，答案为 x） ----------
// 形式：x + a = b / x − a = b / a × x = b / x ÷ a = b
function genEquation(level) {
  const max = level;
  const form = ['x+a', 'x-a', 'a×x', 'x÷a'][rand(0, 3)];
  if (form === 'x+a') {
    const a = rand(1, max - 1);
    const x = rand(1, max - a);
    return { a, b: x + a, op: 'eq', form, answer: x };
  }
  if (form === 'x-a') {
    const a = rand(1, max - 1);
    const x = rand(a + 1, max);
    return { a, b: x - a, op: 'eq', form, answer: x };
  }
  if (form === 'a×x') {
    const a = max === 100 ? rand(2, 9) : rand(2, Math.min(5, max));
    const x = rand(1, Math.floor(max / a));
    return { a, b: a * x, op: 'eq', form, answer: x };
  }
  // x ÷ a = b → x = b × a
  const a = max === 100 ? rand(2, 9) : rand(2, Math.min(5, max));
  const b = rand(1, Math.floor(max / a));
  return { a, b, op: 'eq', form: 'x÷a', answer: b * a };
}

/** 由错题本记录重建题目（重做错题用） */
export function questionsFromWrongs(wrongs) {
  return wrongs.map(w => ({ a: w.a, b: w.b, op: w.op, form: w.form, answer: w.answer, options: makeOptions(w.answer) }));
}

// ---------- 加法 ----------
// 规则：「N 以内」= 两个加数都在 1~N 之间（和可以超过 N）
function genAdd(level) {
  if (level === 10 || level === 20) {
    const a = rand(1, level);
    const b = rand(1, level);
    return { a, b, op: '+', answer: a + b };
  }
  // 100 以内：两位数为主，偏重进位
  const crossing = Math.random() < 0.6;
  if (crossing) {
    // 个位相加超过 10
    const a = rand(11, 89);
    const onesA = a % 10;
    const b = onesA + rand(10 - onesA, Math.min(9, 100 - a - (10 - onesA)));
    if (b < 1 || a + b > 100) return genAdd(100);
    return { a, b, op: '+', answer: a + b, cross10: true };
  }
  const a = rand(11, 88);
  const b = rand(1, Math.min(99 - a, a > 50 ? 11 : 30));
  if (a + b > 100) return genAdd(100);
  return { a, b, op: '+', answer: a + b };
}

// ---------- 减法 ----------
// 规则：「N 以内」= 被减数和减数都在 N 以内，且被减数更大
function genSub(level) {
  if (level === 10 || level === 20) {
    const a = rand(2, level);
    const b = rand(1, a - 1);
    return { a, b, op: '−', answer: a - b };
  }
  // 100 以内：两位数减，偏重退位
  const crossing = Math.random() < 0.6;
  if (crossing) {
    const a = rand(21, 98);
    const onesA = a % 10;
    if (onesA === 0) return genSub(100);
    const b = rand(onesA + 1, Math.min(9, a - 10)); // 个位不够减
    return { a, b, op: '−', answer: a - b, cross10: true };
  }
  const a = rand(21, 99);
  const b = rand(1, a % 10);
  return { a, b, op: '−', answer: a - b };
}

// ---------- 乘法 ----------
function genMult(level) {
  if (level === 10) {
    // 积不超过 10
    const a = rand(1, 5);
    const b = rand(1, Math.floor(10 / a));
    return { a, b, op: '×', answer: a * b };
  }
  if (level === 20) {
    // 表内乘法，积不超过 20
    const a = rand(1, 9);
    const b = rand(1, Math.min(9, Math.floor(20 / a)));
    return { a, b, op: '×', answer: a * b };
  }
  // 100 以内：两位数 × 一位数
  const a = rand(11, 30);
  const b = rand(2, Math.min(9, Math.floor(100 / a)));
  return { a, b, op: '×', answer: a * b };
}

// ---------- 除法（都能整除） ----------
// 规则：「N 以内」= 被除数和除数都在 N 以内
function genDiv(level) {
  if (level === 10) {
    // 被除数不超过 10：除数 1~5，商取 1~⌊10÷除数⌋
    const b = rand(1, 5);
    const q = rand(1, Math.floor(10 / b));
    return { a: b * q, b, op: '÷', answer: q };
  }
  if (level === 20) {
    const b = rand(2, 9);
    const q = rand(2, Math.min(9, Math.floor(20 / b)));
    return { a: b * q, b, op: '÷', answer: q };
  }
  // 100 以内：两位数 ÷ 一位数
  const b = rand(2, 9);
  const q = rand(4, Math.min(20, Math.floor(100 / b)));
  return { a: b * q, b, op: '÷', answer: q };
}

// ---------- 选项 ----------
function makeOptions(answer) {
  const opts = new Set([answer]);
  const spread = Math.max(1, Math.round(answer * 0.15));
  const candidates = [1, -1, 2, -2, 10, -10, spread, -spread, rand(1, spread + 2), rand(-spread - 2, -1)];
  shuffle(candidates).forEach(d => {
    const v = answer + d;
    if (opts.size < 4 && v >= 0 && v !== answer) opts.add(v);
  });
  let n = 0;
  while (opts.size < 4) { n++; const v = answer + n; if (!opts.has(v)) opts.add(v); }
  return shuffle([...opts]);
}
