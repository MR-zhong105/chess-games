/**
 * rapfi-bridge.js - Rapfi 引擎门面（主线程）
 * ---------------------------------------------------------------------------
 * 用起来跟 Bridge（内置引擎）同一个风格：
 *   RapfiBridge.load()            → Promise（首次会下载约 1.3MB，只下一次）
 *   RapfiBridge.think(board,side,timeMs) → Promise<{move,score,ms}|null>
 *   RapfiBridge.status()          → { ready, error, progress }
 *
 * 全部失败路径都 resolve(null)，绝不 reject：调用方（app.js）拿到 null
 * 就退回内置引擎，学生那边最多是"这局 AI 弱一点"，不会白屏。
 *
 * @license 本文件跟随站点；引擎 GPL-3.0（见 engines/rapfi/COPYING）
 */
(function (global) {
  'use strict';

  var worker = null;
  var ready = false;
  var loading = null;
  var error = null;
  var progress = 0;
  var seq = 0;
  var pending = null;          // { id, resolve, timer }

  function ensureWorker() {
    if (worker) return worker;
    worker = new Worker('js/engines/rapfi.worker.js?v=20261215b');
    worker.addEventListener('message', function (ev) {
      var msg = ev.data || {};
      if (msg.type === 'progress') {
        progress = msg.value;
        if (pending && pending.onProgress) pending.onProgress(progress);
        return;
      }
      if (msg.type === 'ready') {
        ready = true;
        progress = 1;
        return;
      }
      if (msg.type === 'error') {
        error = msg.message || '引擎加载失败';
        if (pending && pending.reject) pending.reject(new Error(error));
        return;
      }
      if (msg.type === 'move' || msg.type === 'failed') {
        if (!pending || msg.id !== pending.id) return;   // 过期应答直接丢
        var p = pending;
        pending = null;
        clearTimeout(p.timer);
        if (msg.type === 'failed') {
          p.resolve(null);
          return;
        }
        p.resolve({
          move: msg.y * 15 + msg.x,
          score: msg.score,
          ms: msg.ms
        });
      }
    });
    worker.addEventListener('error', function (ev) {
      error = (ev && ev.message) || '引擎脚本出错';
    });
    return worker;
  }

  /**
   * 加载引擎（幂等）。onProgress 只在"这次真的在下载"时回调。
   * 永远 resolve：成功 true / 失败 false。
   */
  function load(onProgress) {
    if (ready) return Promise.resolve(true);
    if (loading) return loading;
    var w = ensureWorker();
    loading = new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () {
        if (done) return;
        done = true;
        error = error || '加载超时';
        resolve(false);
      }, 60000);

      function onMsg(ev) {
        var msg = ev.data || {};
        if (msg.type === 'progress' && onProgress) onProgress(msg.value);
        if (msg.type === 'ready') {
          done = true;
          clearTimeout(timer);
          w.removeEventListener('message', onMsg);
          ready = true;
          resolve(true);
        } else if (msg.type === 'error') {
          done = true;
          clearTimeout(timer);
          w.removeEventListener('message', onMsg);
          error = msg.message || '加载失败';
          resolve(false);
        }
      }
      w.addEventListener('message', onMsg);
      w.postMessage({ type: 'load' });
    }).then(function (ok) {
      if (!ok) loading = null;   // 下次还能重试
      return ok;
    });
    return loading;
  }

  /**
   * 请引擎算一手。
   * @param {ArrayLike<number>} board 225 格棋盘（0 空 / 1 黑 / 2 白）
   * @param {number} side 轮到的一方（1 黑 / 2 白）
   * @param {number} timeMs 单步思考上限
   * @returns {Promise<{move:number, score:number, ms:number}|null>}
   */
  function think(board, side, timeMs) {
    if (!ready) return Promise.resolve(null);
    var w = ensureWorker();
    var id = ++seq;
    return new Promise(function (resolve) {
      var payload = new Array(board.length);
      for (var i = 0; i < board.length; i++) payload[i] = board[i];
      pending = {
        id: id,
        resolve: resolve,
        timer: setTimeout(function () {
          if (pending && pending.id === id) {
            pending = null;
            resolve(null);
          }
        }, (timeMs || 2000) + 20000)
      };
      w.postMessage({ type: 'think', id: id, board: payload, side: side, rule: 'freestyle', timeMs: timeMs || 2000 });
    });
  }

  function status() {
    return { ready: ready, error: error, progress: progress };
  }

  global.RapfiBridge = {
    load: load,
    think: think,
    status: status
  };
})(typeof window !== 'undefined' ? window : this);
