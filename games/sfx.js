// sfx.js — 小游戏合集共用音效（WebAudio 纯合成，零素材零请求）
// 全站页面 <script src="sfx.js"></script> 放在主脚本之前即可。
// SFX.set(false) 关；localStorage 键 gb_sfx（"0"=关）。
window.SFX = (function () {
  "use strict";
  var ctx = null, on = true, unlocked = false;
  try { on = localStorage.getItem("gb_sfx") !== "0"; } catch (e) {}

  function ac() {
    if (!ctx) {
      try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
      catch (e) { ctx = null; }
    }
    return ctx;
  }
  function unlock() {
    if (unlocked) return;
    var a = ac();
    if (a && a.state === "suspended") { try { a.resume(); } catch (e) {} }
    unlocked = true;
  }
  function tone(f, dur, type, gain, delay, slideTo) {
    if (!on) return;
    var a = ac();
    if (!a) return;
    try {
      var o = a.createOscillator(), g = a.createGain();
      o.type = type || "square";
      var t = a.currentTime + (delay || 0);
      o.frequency.setValueAtTime(f, t);
      if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain || 0.06, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(a.destination);
      o.start(t); o.stop(t + dur + 0.03);
    } catch (e) {}
  }
  // 任意点击先解锁（浏览器自动播放策略）
  ["mousedown", "touchstart", "keydown"].forEach(function (ev) {
    document.addEventListener(ev, unlock, true);
  });
  return {
    set: function (v) { on = !!v; try { localStorage.setItem("gb_sfx", on ? "1" : "0"); } catch (e) {} },
    isOn: function () { return on; },
    unlock: unlock,
    click:  function () { tone(760, 0.045, "square", 0.045); },
    pop:    function () { tone(560, 0.06, "square", 0.05); tone(840, 0.05, "square", 0.04, 0.045); },
    good:   function () { tone(523, 0.09, "triangle", 0.07); tone(659, 0.09, "triangle", 0.07, 0.09); tone(784, 0.13, "triangle", 0.07, 0.18); },
    bad:    function () { tone(220, 0.15, "sawtooth", 0.055); tone(165, 0.2, "sawtooth", 0.05, 0.1); },
    coin:   function () { tone(988, 0.05, "square", 0.05); tone(1319, 0.1, "square", 0.05, 0.05); },
    drop:   function () { tone(300, 0.07, "triangle", 0.05, 0, 180); },
    jump:   function () { tone(320, 0.12, "square", 0.05, 0, 640); },
    shoot:  function () { tone(900, 0.06, "sawtooth", 0.04, 0, 300); },
    over:   function () { tone(392, 0.12, "square", 0.06); tone(311, 0.16, "square", 0.06, 0.13); tone(233, 0.3, "square", 0.06, 0.29); },
    win:    function () { [523, 659, 784, 1047].forEach(function (f, i) { tone(f, 0.13, "triangle", 0.07, i * 0.12); }); },
    merge:  function () { tone(440, 0.06, "triangle", 0.06); tone(660, 0.08, "triangle", 0.06, 0.05); }
  };
})();
// 默认：全站点击轻音（关闭=设置页里 SFX.set(false)）
try {
  if (localStorage.getItem("gb_sfx") !== "0") {
    document.addEventListener("click", function () { window.SFX.click(); }, true);
  }
} catch (e) {}
