// 进度同步：localStorage 存档 ↔ 同步码/同步链接/二维码（纯前端，无后端，不上传数据）
// 原理：星星/打卡/统计 JSON → deflate 压缩（CompressionStream）→ Base64URL → 「MD1.xxx」同步码
//       同步链接 = 网站地址 + #s=同步码；二维码内容即同步链接（系统相机扫码即可打开导入）
// 同步范围：仅星星 + 连续打卡 + 各模块统计（不含错题本）
// 合并策略（取较优，避免覆盖丢失）：星星/打卡取大、统计按题数取大；错题本各设备各自保留

import { getRawSave, saveRaw } from './storage.js';
import { renderReport } from './report.js';

const CODE_RE = /MD1\.([A-Za-z0-9_-]+)/; // 同步码（deflate 压缩）
const CODE_PLAIN_RE = /MD0\.([A-Za-z0-9_-]+)/; // 兜底码（未压缩，老浏览器生成）
let inited = false;

/* ---------- 编解码 ---------- */

const b64urlEncode = (u8) => {
  let bin = '';
  for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode(...u8.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64urlDecode = (str) => {
  const bin = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - str.length % 4) % 4));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
};

async function deflate(str) {
  const stream = new Blob([str]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
async function inflate(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Response(stream).text();
}

/** 提取同步范围：仅星星 + 打卡 + 统计（错题本等本地数据不同步） */
function pickSyncable(save) {
  return {
    totalStars: save.totalStars || 0,
    streakDays: save.streakDays || 0,
    lastDone: save.lastDone || '',
    stats: save.stats || {},
  };
}

/** 生成同步码：MD1.xxx（压缩）或 MD0.xxx（CompressionStream 不可用时的兜底） */
export async function encodeSave(save = getRawSave()) {
  const syncable = pickSyncable(save);
  if (!syncable.totalStars && !syncable.stats && Object.keys(syncable.stats).length === 0) {
    throw new Error('本机还没有学习记录，先去答几道题吧！');
  }
  const json = JSON.stringify(syncable);
  if (typeof CompressionStream !== 'function') {
    return 'MD0.' + b64urlEncode(new TextEncoder().encode(json));
  }
  return 'MD1.' + b64urlEncode(await deflate(json));
}

/** 解析同步码：支持直接粘贴码或整条同步链接（二维码内容也可） */
export async function decodeSave(text = '') {
  const raw = String(text).trim();
  const m = CODE_RE.exec(raw) || CODE_PLAIN_RE.exec(raw);
  if (!m) throw new Error('没有找到有效的同步码');
  const compressed = m[0].startsWith('MD1.');
  const json = compressed ? await inflate(b64urlDecode(m[1])) : new TextDecoder().decode(b64urlDecode(m[1]));
  const save = JSON.parse(json);
  if (typeof save !== 'object' || save === null) throw new Error('同步码内容无效');
  return save;
}

/* ---------- 合并策略（取较优） ---------- */

export function mergeSave(remote, local) {
  const merged = { ...local }; // 本机错题本等数据原样保留
  merged.totalStars = Math.max(remote.totalStars || 0, local.totalStars || 0);
  merged.streakDays = Math.max(remote.streakDays || 0, local.streakDays || 0);
  const dates = [remote.lastDone, local.lastDone].filter(Boolean).sort();
  if (dates.length) merged.lastDone = dates[dates.length - 1];

  // 统计：同模块同难度，取做题更多的那份（避免重复导入时翻倍虚高）
  merged.stats = {};
  const keys = new Set([...Object.keys(remote.stats || {}), ...Object.keys(local.stats || {})]);
  keys.forEach(k => {
    const a = (local.stats || {})[k];
    const b = (remote.stats || {})[k];
    if (!b || (a && a.attempts >= b.attempts)) merged.stats[k] = { ...a };
    else merged.stats[k] = { ...b };
  });
  return merged;
}

/* ---------- 通用弹窗 ---------- */

function showSyncModal(html) {
  const panel = document.createElement('div');
  panel.className = 'explain-panel';
  panel.innerHTML = `<div class="explain-card sync-modal">${html}</div>`;
  document.body.appendChild(panel);
  return panel;
}
const summarize = (save) => {
  const questions = Object.values(save.stats || {}).reduce((n, s) => n + (s.attempts || 0), 0);
  return `⭐ ${save.totalStars || 0} · 🔥 连续 ${save.streakDays || 0} 天 · 📝 ${questions} 题`;
};

/** 弹出导入确认（合并预览）：同步链接打开 / 扫码共用 */
function confirmImport(remote) {
  const local = getRawSave();
  const panel = showSyncModal(`
    <div class="explain-title">🔄 发现同步进度</div>
    <p class="sync-modal-text">检测到来自其他设备的进度：<br><strong>${summarize(remote)}</strong></p>
    <p class="sync-modal-text">本机当前：<br><strong>${summarize(local)}</strong></p>
    <p class="sync-modal-text">合并后两边都取更好的成绩，不会覆盖丢失。</p>
    <div class="sync-modal-actions">
      <button class="btn-back" id="sync-skip">❌ 不导入</button>
      <button class="btn-start small" id="sync-apply">✅ 合并到这台设备</button>
    </div>`);
  panel.querySelector('#sync-skip').addEventListener('click', () => panel.remove());
  panel.querySelector('#sync-apply').addEventListener('click', () => {
    saveRaw(mergeSave(remote, local));
    panel.remove();
    const done = showSyncModal(`
      <div class="explain-title">🎉 合并成功！</div>
      <p class="sync-modal-text">这台设备现在是：<br><strong>${summarize(getRawSave())}</strong></p>
      <button class="btn-start small" id="sync-ok">太好了！</button>`);
    done.querySelector('#sync-ok').addEventListener('click', () => {
      done.remove();
      window.dispatchEvent(new CustomEvent('sync:imported')); // 首页刷新星星/打卡
    });
  });
}

/* ---------- 二维码 ---------- */

function renderQr(container, link) {
  try {
    const qr = window.qrcode(0, 'L'); // typeNumber 0 = 自动选最小可容纳版本
    qr.addData(link);
    qr.make();
    container.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2 });
    container.classList.add('has-qr');
    return true;
  } catch {
    container.innerHTML = '<p class="sync-modal-text">二维码生成失败（内容过长），请直接复制链接或同步码。</p>';
    return false;
  }
}

/* ---------- 扫码导入（BarcodeDetector，Safari 不支持时提示用系统相机） ---------- */

let camStream = null;
async function startScan() {
  const msgEl = document.querySelector('#sync-msg');
  const setMsg = (t, ok = false) => { if (msgEl) { msgEl.textContent = t; msgEl.style.color = ok ? '#2e7d32' : '#c62828'; } };

  if (!('BarcodeDetector' in window)) {
    setMsg('当前浏览器不支持应用内扫码：请用另一台设备的系统相机扫上面的二维码，打开链接即可导入；或直接粘贴同步码。');
    return;
  }
  try {
    camStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
  } catch {
    setMsg('无法打开摄像头，请检查权限；也可以用系统相机扫码或直接粘贴同步码。');
    return;
  }

  const panel = showSyncModal(`
    <div class="explain-title">📷 对准另一台设备的二维码</div>
    <video id="sync-cam" playsinline muted></video>
    <p class="sync-modal-text">识别到二维码后会自动合并进度。</p>
    <button class="btn-back" id="sync-cam-close">取消</button>`);
  const stop = () => {
    camStream?.getTracks().forEach(t => t.stop());
    camStream = null;
    panel.remove();
  };
  panel.querySelector('#sync-cam-close').addEventListener('click', stop);

  const video = panel.querySelector('#sync-cam');
  video.srcObject = camStream;
  await video.play();

  const detector = new BarcodeDetector({ formats: ['qr_code'] });
  const loop = async () => {
    if (!camStream || !panel.isConnected) return;
    try {
      const codes = await detector.detect(video);
      if (codes.length && codes[0].rawValue) {
        const value = codes[0].rawValue;
        stop();
        try {
          confirmImport(await decodeSave(value));
        } catch (e) {
          setMsg('识别到二维码但内容无效：' + e.message);
        }
        return;
      }
    } catch { /* 单帧识别失败，继续 */ }
    setTimeout(loop, 250);
  };
  loop();
}

/* ---------- 页面 UI ---------- */

async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const ta = document.getElementById('sync-code');
    if (!ta) return false;
    ta.focus();
    ta.select();
    return document.execCommand('copy');
  }
}

export function initSync() {
  if (inited) return;
  inited = true;
  const $ = (sel) => document.querySelector(sel);
  const setMsg = (text, ok = true) => {
    const el = $('#sync-msg');
    el.textContent = text;
    el.style.color = ok ? '#2e7d32' : '#c62828';
  };

  // 生成同步码 / 链接 / 二维码
  $('#btn-sync-gen').addEventListener('click', async () => {
    try {
      const code = await encodeSave();
      $('#sync-out').classList.remove('hidden');
      $('#sync-in').classList.add('hidden');
      $('#sync-code').value = code;
      $('#sync-link').value = `${location.origin}${location.pathname}#s=${code}`;
      renderQr($('#sync-qr'), $('#sync-link').value);
      setMsg('');
    } catch (e) {
      setMsg('😅 ' + e.message, false);
    }
  });
  $('#btn-sync-copy').addEventListener('click', async () => {
    const ok = await copyText($('#sync-code').value);
    setMsg(ok ? '📋 同步码已复制，微信/QQ 粘贴发给另一台设备即可！' : '复制失败，请手动长按选择复制', ok);
  });
  $('#btn-sync-copy-link').addEventListener('click', async () => {
    const ok = await copyText($('#sync-link').value);
    setMsg(ok ? '🔗 同步链接已复制，在另一台设备的浏览器打开就会弹出导入！' : '复制失败，请手动长按选择复制', ok);
  });
  $('#btn-sync-share').addEventListener('click', async () => {
    const link = $('#sync-link').value;
    if (!link) return;
    if (navigator.share) {
      try {
        await navigator.share({ title: '小火龙数学进化论 · 学习进度', text: '点开链接，把学习进度同步到这台设备！', url: link });
        setMsg('📤 已唤起系统分享，选择微信/QQ 发送即可！');
      } catch { /* 用户取消分享 */ }
    } else {
      const ok = await copyText(link);
      setMsg(ok ? '当前设备不支持系统分享，已改为复制链接。' : '复制失败，请手动长按选择复制', ok);
    }
  });

  // 导入：粘贴
  $('#btn-sync-import').addEventListener('click', () => {
    $('#sync-in').classList.remove('hidden');
    $('#sync-out').classList.add('hidden');
    $('#sync-input').value = '';
    $('#sync-input').focus();
    setMsg('');
  });
  $('#btn-sync-do-import').addEventListener('click', async () => {
    try {
      const remote = await decodeSave($('#sync-input').value);
      saveRaw(mergeSave(remote, getRawSave()));
      renderReport();
      window.dispatchEvent(new CustomEvent('sync:imported'));
      setMsg(`✅ 合并完成！现在这台设备：${summarize(getRawSave())}`);
    } catch (e) {
      setMsg('😢 导入失败：' + e.message, false);
    }
  });
  // 导入：扫码
  $('#btn-sync-scan').addEventListener('click', () => startScan());
}

/** 首页「同步进度」按钮：跳到报告页同步区并高亮 */
export function focusSync() {
  const block = document.getElementById('sync-block');
  if (!block) return;
  block.scrollIntoView({ behavior: 'smooth', block: 'center' });
  block.classList.remove('sync-flash');
  requestAnimationFrame(() => block.classList.add('sync-flash'));
}

/** 从同步链接打开网站（#s=xxx）时，弹出导入确认 */
export async function checkHashImport() {
  if (!location.hash.includes('s=')) return false;
  let remote = null;
  try { remote = await decodeSave(decodeURIComponent(location.hash)); } catch { /* 无效码，忽略 */ }
  history.replaceState(null, '', location.pathname); // 清掉 hash，避免刷新重复弹
  if (!remote) return false;
  confirmImport(remote);
  return true;
}
