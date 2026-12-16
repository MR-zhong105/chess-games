/**
 * rapfi.worker.js - 职业级五子棋引擎 Rapfi 的 Web Worker 封装
 * ---------------------------------------------------------------------------
 * 引擎来源：Rapfi（https://github.com/dhbloo/rapfi，GPL-3.0），
 * 编译产物取自 virgoone/pixi-gomoku 的 public/engines/rapfi
 * （单线程 + WASM SIMD128，经典评估，约 1.3 MB，不需要 COOP/COEP 头，
 *  所以能被本项目这个纯静态服务直接托管）。
 *
 * 为什么单独做一个 Worker：
 *   Rapfi 的 Emscripten 胶水是同步式的——sendCommand 之后行棋结果就在
 *   回调里同步产出。放在主线程会卡住棋盘动画，所以整块塞进 Worker。
 *
 * 消息协议
 *   入：{type:'load'}
 *       {type:'think', id, board:[...], side:1|2, rule:'freestyle'|'renju', timeMs}
 *   出：{type:'progress', value:0~1}
 *       {type:'ready'} / {type:'error', message}
 *       {type:'move', id, x, y, score, ms}
 *       {type:'failed', id, message}
 *
 * 棋盘编号：本项目用 idx = row*15 + col；对引擎说 x=col, y=row。
 * @license 本文件跟随站点；引擎本身 GPL-3.0（见 engines/rapfi/COPYING）
 */
'use strict';

var SIZE = 15;
var engine = null;
var output = [];
var loaded = 0;

var FILES = {
  script: 'rapfi-single-simd128.js',
  wasm: 'rapfi-single-simd128.wasm',
  data: 'rapfi-single-simd128.data'
};
/** 解压后总字节数（wasm + data），用于进度条；服务器可能 gzip，读不到真实长度 */
var EXPECTED = 1238122 + 83253;

function post(msg) { self.postMessage(msg); }

function baseUrl() {
  // worker 位于 /gomoku/js/engines/，引擎产物位于 /gomoku/engines/rapfi/
  return new URL('../../engines/rapfi/', self.location.href).href;
}

/**
 * 带本地缓存的下载：第一次走网络（有进度），之后从 Cache Storage 直接取。
 * 机房场景一次课 50 台机器各下 1.3MB 是没必要的浪费，而且学生机浏览器
 * 会因为这个静态服务器的 no-cache 头每次都重新拉。
 * 缓存键带 VER：引擎文件换了就把 VER 加一，旧缓存自然失效。
 */
var VER = '20261215';
var cachePromise = (typeof caches !== 'undefined' && caches.open)
  ? caches.open('rapfi-web-' + VER).catch(function () { return null; })
  : Promise.resolve(null);

function downloadWithCache(url, mime) {
  return cachePromise.then(function (cache) {
    var hit = cache ? cache.match(url).catch(function () { return null; }) : Promise.resolve(null);
    return hit.then(function (resp) {
      if (resp) return resp.blob();               // 命中缓存：不再下载
      return fetch(url).then(function (res) {
        if (!res.ok || !res.body) throw new Error('下载失败 HTTP ' + res.status + ' ' + url);
        if (cache) {
          // 先克隆一份塞缓存（不阻塞本次读取），失败也不影响本次对局
          try { cache.put(url, res.clone()).catch(function () {}); } catch (e) { /* 忽略 */ }
        }
        var reader = res.body.getReader();
        var chunks = [];
        var pump = function () {
          return reader.read().then(function (r) {
            if (r.done) return new Blob(chunks, { type: mime });
            chunks.push(r.value);
            loaded += r.value.byteLength;
            post({ type: 'progress', value: Math.min(0.99, loaded / EXPECTED) });
            return pump();
          });
        };
        return pump();
      });
    }).then(function (blob) {
      return URL.createObjectURL(blob);
    });
  });
}

function load() {
  if (engine) return Promise.resolve();
  if (typeof WebAssembly !== 'object') return Promise.reject(new Error('这台机器的浏览器不支持 WebAssembly'));

  var base = baseUrl();
  return Promise.all([
    downloadWithCache(base + FILES.wasm, 'application/wasm'),
    downloadWithCache(base + FILES.data, 'application/octet-stream')
  ]).then(function (urls) {
    var wasmUrl = urls[0], dataUrl = urls[1];
    importScripts(base + FILES.script);
    var factory = self.Rapfi;
    if (typeof factory !== 'function') throw new Error('引擎脚本未就绪');
    return factory({
      locateFile: function (path) {
        if (/\.wasm$/.test(path)) return wasmUrl;
        if (/\.data$/.test(path)) return dataUrl;
        return base + path;
      },
      onReceiveStdout: function (line) { output.push(String(line)); },
      onReceiveStderr: function () {},
      onExit: function () {}
    });
  }).then(function (mod) {
    engine = mod;
    engine.sendCommand('START ' + SIZE);
    return true;
  }).catch(function (err) {
    // 失败就把缓存清掉：万一是缓存里的字节坏了，下次访问能重新下载自愈
    if (cachePromise) {
      cachePromise.then(function (cache) {
        if (!cache) return;
        return cache.keys().then(function (keys) {
          return Promise.all(keys.map(function (k) { return cache.delete(k); }));
        });
      }).catch(function () {});
    }
    throw err;
  });
}

/**
 * 让引擎在这个局面下给一手棋。
 * 局面按"黑一手、白一手"配对喂给引擎，第三列标 1=轮到的一方、2=对方，
 * 这样引擎不会搞错谁该走。
 */
function think(board, side, rule, timeMs) {
  if (!engine) throw new Error('引擎未加载');

  var blacks = [], whites = [];
  for (var i = 0; i < board.length; i++) {
    var cell = board[i];
    if (!cell) continue;
    var x = i % SIZE, y = (i / SIZE) | 0;
    var rel = cell === side ? 1 : 2;
    if (cell === 1) blacks.push(x + ',' + y + ',' + rel);
    else whites.push(x + ',' + y + ',' + rel);
  }
  var moves = [];
  for (var k = 0; k < blacks.length; k++) {
    moves.push(blacks[k]);
    if (whites[k]) moves.push(whites[k]);
  }

  output = [];
  var t0 = Date.now();
  engine.sendCommand('INFO rule ' + (rule === 'renju' ? 4 : 0));
  engine.sendCommand('INFO timeout_turn ' + Math.max(100, timeMs | 0));
  engine.sendCommand('INFO timeout_match 100000000');
  engine.sendCommand('INFO time_left 100000000');
  engine.sendCommand(['BOARD'].concat(moves, ['DONE']).join('\n'));

  var reply = null;
  for (var j = output.length - 1; j >= 0; j--) {
    if (/^\d+,\d+$/.test(output[j].trim())) { reply = output[j].trim(); break; }
  }
  if (!reply) {
    var err = null;
    for (var m = 0; m < output.length; m++) {
      if (output[m].indexOf('ERROR') === 0) { err = output[m]; break; }
    }
    throw new Error(err || '引擎没有给出着法');
  }
  var parts = reply.split(',');
  return {
    x: Number(parts[0]),
    y: Number(parts[1]),
    score: lastScore(output),
    ms: Date.now() - t0
  };
}

/** 从搜索日志里取最后一个 Eval；"+M5"/"VAL_INF" 这类强制胜/负按大分处理 */
function lastScore(lines) {
  for (var i = lines.length - 1; i >= 0; i--) {
    var m = /Eval (\S+)/.exec(lines[i]);
    if (!m) continue;
    var token = m[1];
    if (token === 'VAL_NONE') continue;
    if (/M|VAL_INF/.test(token)) return token.charAt(0) === '-' ? -30000 : 30000;
    var v = Number(token);
    if (isFinite(v)) return v;
  }
  return null;
}

self.onmessage = function (ev) {
  var msg = ev.data || {};
  if (msg.type === 'load') {
    load().then(function () {
      post({ type: 'ready' });
    }, function (err) {
      post({ type: 'error', message: (err && err.message) || String(err) });
    });
    return;
  }
  if (msg.type === 'think') {
    try {
      var r = think(msg.board, msg.side, msg.rule, msg.timeMs);
      post({ type: 'move', id: msg.id, x: r.x, y: r.y, score: r.score, ms: r.ms });
    } catch (err) {
      post({ type: 'failed', id: msg.id, message: (err && err.message) || String(err) });
    }
  }
};
