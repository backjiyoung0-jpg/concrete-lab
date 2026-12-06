/* CONCRETE LAB — 배합 시뮬레이션 애니메이션 (canvas, 외부 라이브러리 없음)
 *
 * 재료의 부피(L)를 입자 개수로 바꿔 믹서 통에 쌓고(투입), 섞으면(mix)
 * 시멘트·물·혼화제는 시멘트 페이스트가 되어 골재를 감싸는 모습으로 바뀐다.
 * 입자 수 = 부피(L) ÷ (입자 1개당 리터). 통의 점선 = 1m³(1,000L) 높이.
 * ※ 그림은 개념 이해용 단순화이며, 계산값은 calc.js가 담당한다.
 */
(function (root) {
  "use strict";

  // 쌓이는 순서(아래 → 위): 무거운 골재가 아래, 물·혼화제가 위
  var ORDER = ["coarse", "fine", "cement", "water", "admix"];
  var NAMES = { cement: "시멘트", water: "물", fine: "잔골재", coarse: "굵은골재", admix: "혼화제" };
  var STYLE = {
    cement: { color: [107, 112, 119], r: 0.40, shape: "powder" },
    water: { color: [95, 149, 201], r: 0.44, shape: "drop" },
    fine: { color: [205, 185, 143], r: 0.33, shape: "grain" },
    coarse: { color: [139, 144, 150], r: 0.60, shape: "stone" },
    admix: { color: [176, 121, 58], r: 0.38, shape: "drop" }
  };
  var PASTE = [163, 163, 157];
  var FILL_1M3 = 0.82; // 1m³가 통 용량의 82% 높이가 되도록

  var REDUCED = root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function now() { return (root.performance && performance.now()) || Date.now(); }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function easeInOut(t) { return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2; }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeOutBounce(t) {
    var n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  }
  function seeded(i) { var x = Math.sin(i * 9301 + 49297) * 233280; return x - Math.floor(x); }
  function rgba(c, a) { return "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a + ")"; }
  function shade(c, d) { return [clamp(c[0] + d, 0, 255) | 0, clamp(c[1] + d, 0, 255) | 0, clamp(c[2] + d, 0, 255) | 0]; }

  var uid = 0;

  function Mixer(canvas, opts) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.opts = opts || {};
    this.height = this.opts.height || 270;
    this.capacity = this.opts.capacity || 360;
    this.particles = [];
    this.labels = [];
    this.vol = null;
    this.ready = false;
    this.mixed = false;
    this.phase = "idle"; // idle | swirl | settle
    this.paste = { v: 0, from: 0, to: 0, t0: 0, dur: 1 };
    this.message = "";
    this.overflow = false;
    this.running = false;
    var self = this;
    if (root.ResizeObserver) {
      new ResizeObserver(function () { self.resize(); }).observe(canvas);
    } else {
      root.addEventListener("resize", function () { self.resize(); });
    }
  }

  Mixer.prototype.resize = function () {
    var w = this.canvas.clientWidth;
    if (!w) return;
    if (this.ready && Math.abs(w - this.cssW) < 1) return;
    this.layout();
    if (this.vol) this.apply(this.vol, true);
    this.kick();
  };

  // 통 크기와 입자 자리(slot) 계산
  Mixer.prototype.layout = function () {
    var dpr = root.devicePixelRatio || 1;
    var w = this.canvas.clientWidth;
    var h = this.height;
    this.cssW = w;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.height = h + "px";
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var bw = Math.min(w - 48, 360);
    var bh = h - 78;
    var b = { x: (w - bw) / 2, y: 58, w: bw, h: bh, r: 26 };
    this.bucket = b;
    var pad = 9;
    var ix = b.x + pad, iy = b.y + 6, iw = b.w - pad * 2, ih = b.h - pad - 6;
    var s = Math.sqrt((iw * ih) / this.capacity);
    var cols = Math.max(4, Math.floor(iw / s));
    var rows = Math.max(4, Math.floor(ih / s));
    s = Math.min(iw / cols, ih / rows);
    this.s = s;
    this.cols = cols;
    this.rows = rows;
    var slots = [];
    for (var r = 0; r < rows; r++) {
      for (var c = 0; c < cols; c++) {
        var i = r * cols + c;
        var off = (r % 2 ? 0.22 : -0.22) * s;
        var x = ix + (c + 0.5) * s + off + (seeded(i) - 0.5) * s * 0.25;
        var y = iy + ih - (r + 0.5) * s + (seeded(i + 777) - 0.5) * s * 0.2;
        slots.push({ x: clamp(x, ix + s * 0.35, ix + iw - s * 0.35), y: y, row: r });
      }
    }
    this.slots = slots;
    this.C = slots.length;
    this.lpp = 1000 / (this.C * FILL_1M3); // 입자 1개가 나타내는 리터
    this.line1m3 = iy + ih - (this.C * FILL_1M3 / cols) * s;
    this.inner = { x: ix, y: iy, w: iw, h: ih };
    this.spoutX = w / 2;
    this.ready = true;
  };

  /** 재료별 부피(L)를 받아 입자 수를 맞춘다. instant=true면 쏟아붓는 애니메이션 없이 바로 배치 */
  Mixer.prototype.setVolumes = function (vol, instant) {
    this.vol = vol;
    this.message = "";
    if (!this.ready) { this.resize(); if (!this.ready) return; }
    this.apply(vol, instant);
    this.kick();
  };

  Mixer.prototype.setMessage = function (msg) {
    this.message = msg;
    this.kick();
  };

  Mixer.prototype.apply = function (vol, instant) {
    var self = this;
    var t = now();
    if (this.mixed || this.phase !== "idle") this.unmix(true);

    // 목표 입자 수
    var target = {};
    var sum = 0;
    ORDER.forEach(function (k) {
      var n = Math.round((vol[k] || 0) / self.lpp);
      if (k === "admix" && vol[k] > 0) n = Math.max(1, n); // 아주 적어도 보이게
      target[k] = n;
      sum += n;
    });
    this.overflow = sum > this.C;
    if (this.overflow) {
      var f = this.C / sum;
      ORDER.forEach(function (k) { target[k] = Math.floor(target[k] * f); });
    }

    ORDER.forEach(function (k) {
      var alive = self.particles.filter(function (p) { return p.k === k && !p.dying; });
      var diff = target[k] - alive.length;
      if (diff > 0) {
        var stagger = instant || REDUCED ? 0 : Math.min(14, 700 / diff);
        for (var i = 0; i < diff; i++) self.particles.push(self.makeParticle(k, instant ? 0 : t + i * stagger));
      } else if (diff < 0) {
        // 줄어든 만큼 위쪽(나중에 넣은) 입자부터 사라짐
        alive.slice(diff).forEach(function (p) { p.dying = true; p.dieT0 = t; });
      }
    });

    // 바뀐 양을 실제 부피(L) 차이로 표시
    var prev = this.lastVol || {};
    if (!instant && !REDUCED && Object.keys(vol).length) {
      var li = 0;
      ORDER.forEach(function (k) {
        var d = (vol[k] || 0) - (prev[k] || 0);
        if (Math.abs(d) < 0.5) return;
        self.labels.push({ text: NAMES[k] + (d > 0 ? " 투입 +" : " 덜어냄 −") + Math.abs(d).toFixed(1) + "L", k: k, row: li % 3, t0: t + li++ * 220 });
      });
    }
    this.lastVol = vol;
    this.assignLayered(instant);
  };

  Mixer.prototype.makeParticle = function (k, startAt) {
    var st = STYLE[k];
    var p = {
      id: uid++, k: k,
      x: this.spoutX + (Math.random() - 0.5) * 40, y: -20,
      fx: 0, fy: 0, tx: 0, ty: 0, t0: 0, dur: 1, ease: easeOutBounce,
      born: startAt, isNew: startAt > 0,
      r: st.r * (0.85 + Math.random() * 0.3),
      color: shade(st.color, (Math.random() - 0.5) * 26),
      rot: Math.random() * Math.PI * 2,
      verts: null
    };
    if (st.shape === "stone") {
      p.verts = [];
      for (var i = 0; i < 7; i++) p.verts.push(0.72 + Math.random() * 0.35);
    }
    return p;
  };

  Mixer.prototype.tween = function (p, x, y, t0, dur, ease) {
    p.fx = p.x; p.fy = p.y; p.tx = x; p.ty = y; p.t0 = t0; p.dur = dur; p.ease = ease;
  };

  // 재료별로 층을 이루도록 자리 배정
  Mixer.prototype.assignLayered = function (instant) {
    var self = this;
    var t = now();
    var alive = this.particles.filter(function (p) { return !p.dying; });
    alive.sort(function (a, b) { return ORDER.indexOf(a.k) - ORDER.indexOf(b.k) || a.id - b.id; });
    alive.forEach(function (p, i) {
      var slot = self.slots[i];
      if (!slot) return;
      p.slot = i;
      if (instant || REDUCED) {
        p.x = p.tx = slot.x; p.y = p.ty = slot.y; p.t0 = 0; p.dur = 1; p.isNew = false;
      } else if (p.isNew && p.born > t - 5) {
        p.x = p.fx = self.spoutX + (Math.random() - 0.5) * 36; p.y = p.fy = self.bucket.y - 46;
        p.tx = slot.x; p.ty = slot.y; p.t0 = p.born; p.dur = 650 + Math.random() * 250; p.ease = easeOutBounce;
      } else {
        self.tween(p, slot.x, slot.y, t, 480, easeInOut);
      }
    });
  };

  /** 섞기: 소용돌이 → 무작위 자리로 정착 + 페이스트 생성 */
  Mixer.prototype.mix = function (onDone) {
    var alive = this.particles.filter(function (p) { return !p.dying; });
    if (!alive.length || this.phase !== "idle") return;
    this.onDone = onDone || null;
    var t = now();
    if (REDUCED) { this.settle(t, true); return; }
    var cx = this.inner.x + this.inner.w / 2;
    var cy = this.fillTopY() + (this.inner.y + this.inner.h - this.fillTopY()) / 2;
    this.center = { x: cx, y: cy, rx: this.inner.w / 2 - this.s, ry: Math.max(this.s * 2, (this.inner.y + this.inner.h - this.fillTopY()) / 2 - this.s * 0.5) };
    var c = this.center;
    alive.forEach(function (p) {
      var dx = (p.x - c.x) / c.rx, dy = (p.y - c.y) / c.ry;
      p.ang = Math.atan2(dy, dx);
      p.rad = clamp(Math.sqrt(dx * dx + dy * dy), 0.12, 1);
      p.spd = (2.2 + Math.random() * 2.2) * (Math.random() < 0.5 ? 1 : 1.15);
      p.sx = p.x; p.sy = p.y;
    });
    this.phase = "swirl";
    this.swirlT0 = t;
    this.swirlDur = 2100;
    this.kick();
  };

  Mixer.prototype.settle = function (t, instant) {
    var self = this;
    var alive = this.particles.filter(function (p) { return !p.dying; });
    // 사용 중인 자리들을 섞어서 다시 배정 → 재료가 골고루 섞인 모습
    var idx = alive.map(function (p, i) { return i; });
    for (var i = idx.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var tmp = idx[i]; idx[i] = idx[j]; idx[j] = tmp; }
    alive.forEach(function (p, i) {
      var slot = self.slots[idx[i]];
      if (!slot) return;
      if (instant) { p.x = p.tx = slot.x; p.y = p.ty = slot.y; p.t0 = 0; }
      else self.tween(p, slot.x, slot.y, t + Math.random() * 120, 700 + Math.random() * 300, easeOutCubic);
    });
    this.phase = instant ? "idle" : "settle";
    this.settleEnd = t + 1150;
    this.mixed = true;
    this.paste = { v: this.paste.v, from: this.paste.v, to: 1, t0: t + 150, dur: instant ? 1 : 900 };
    if (instant && this.onDone) { var cb = this.onDone; this.onDone = null; cb(); }
    this.kick();
  };

  Mixer.prototype.unmix = function (instant) {
    this.phase = "idle";
    this.onDone = null;
    this.mixed = false;
    var t = now();
    this.paste = { v: instant ? 0 : this.paste.v, from: instant ? 0 : this.paste.v, to: 0, t0: t, dur: instant ? 1 : 350 };
    this.assignLayered(instant);
    this.kick();
  };

  Mixer.prototype.fillTopY = function () {
    var n = this.particles.filter(function (p) { return !p.dying; }).length;
    var rowsUsed = Math.ceil(n / this.cols);
    return this.inner.y + this.inner.h - rowsUsed * this.s;
  };

  Mixer.prototype.kick = function () {
    if (this.running || !this.ready) return;
    this.running = true;
    var self = this;
    requestAnimationFrame(function loop() {
      var active = self.frame();
      if (active) requestAnimationFrame(loop);
      else self.running = false;
    });
  };

  // 한 프레임 계산 + 그리기. 움직이는 것이 남아 있으면 true
  Mixer.prototype.frame = function () {
    var self = this;
    var t = now();
    var active = false;

    // 위치 갱신
    if (this.phase === "swirl") {
      var e = (t - this.swirlT0) / this.swirlDur;
      var c = this.center;
      var blend = clamp((t - this.swirlT0) / 350, 0, 1);
      var speedRamp = Math.sin(clamp(e, 0, 1) * Math.PI); // 천천히 시작 → 빠르게 → 천천히
      this.particles.forEach(function (p) {
        if (p.dying) return;
        p.ang += p.spd * 0.016 * (0.4 + speedRamp * 1.6);
        var wob = Math.sin(t / 180 + p.id) * 0.06;
        var sx = c.x + c.rx * (p.rad + wob) * Math.cos(p.ang);
        var sy = c.y + c.ry * (p.rad + wob) * Math.sin(p.ang);
        p.x = p.sx + (sx - p.sx) * blend;
        p.y = p.sy + (sy - p.sy) * blend;
      });
      if (e >= 1) this.settle(t, false);
      active = true;
    } else {
      this.particles.forEach(function (p) {
        if (p.t0 && t < p.t0) { active = true; return; }
        var k = clamp((t - p.t0) / p.dur, 0, 1);
        if (k < 1) active = true;
        var ek = p.ease(k);
        p.x = p.fx + (p.tx - p.fx) * ek;
        p.y = p.fy + (p.ty - p.fy) * ek;
        if (k >= 1) p.isNew = false;
      });
      if (this.phase === "settle" && t >= this.settleEnd) {
        this.phase = "idle";
        if (this.onDone) { var cb = this.onDone; this.onDone = null; cb(); }
      }
      if (this.phase === "settle") active = true;
    }

    // 사라지는 입자
    this.particles = this.particles.filter(function (p) {
      if (!p.dying) return true;
      var a = 1 - (t - p.dieT0) / 300;
      p.alpha = a;
      if (a > 0) { active = true; return true; }
      return false;
    });

    // 페이스트 농도
    var pz = this.paste;
    var pk = clamp((t - pz.t0) / pz.dur, 0, 1);
    pz.v = pz.from + (pz.to - pz.from) * easeInOut(pk);
    if (pk < 1) active = true;

    this.labels = this.labels.filter(function (l) { return t - l.t0 < 1400; });
    if (this.labels.length) active = true;

    this.draw(t);
    return active;
  };

  Mixer.prototype.draw = function (t) {
    var ctx = this.ctx;
    var b = this.bucket;
    var s = this.s;
    var W = this.cssW, H = this.height;
    ctx.clearRect(0, 0, W, H);

    // 통 안쪽 배경
    roundRect(ctx, b.x, b.y, b.w, b.h, b.r);
    var g = ctx.createLinearGradient(b.x, 0, b.x + b.w, 0);
    g.addColorStop(0, "#e9ebee"); g.addColorStop(0.5, "#f7f8f9"); g.addColorStop(1, "#e3e6ea");
    ctx.fillStyle = g;
    ctx.fill();

    ctx.save();
    roundRect(ctx, b.x + 3, b.y - 40, b.w - 6, b.h + 37, b.r - 3);
    ctx.clip();

    // 시멘트 페이스트 (섞인 뒤)
    var pv = this.paste.v;
    if (pv > 0.01) {
      var top = this.fillTopY() - s * 0.35;
      var pg = ctx.createLinearGradient(0, top, 0, b.y + b.h);
      pg.addColorStop(0, rgba(shade(PASTE, 12), 0.95 * pv));
      pg.addColorStop(1, rgba(shade(PASTE, -18), 0.95 * pv));
      ctx.fillStyle = pg;
      ctx.beginPath();
      // 윗면이 살짝 출렁이는 모양
      ctx.moveTo(b.x, b.y + b.h);
      ctx.lineTo(b.x, top + 4);
      for (var x = 0; x <= b.w; x += 12) ctx.lineTo(b.x + x, top + Math.sin(x / 22 + t / 400) * 2.2);
      ctx.lineTo(b.x + b.w, b.y + b.h);
      ctx.closePath();
      ctx.fill();
    }

    // 입자: 페이스트가 생기면 시멘트·물·혼화제는 페이스트 속으로 녹아듦
    var parts = this.particles;
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (p.isNew && t < p.t0) continue;
      var a = p.dying ? Math.max(0, p.alpha) : 1;
      var st = STYLE[p.k];
      if (st.shape === "powder" || p.k === "water" || p.k === "admix") a *= 1 - pv;
      if (a <= 0.01) continue;
      drawParticle(ctx, p, st, s, a, pv);
    }

    // 섞는 날개
    if (this.phase === "swirl") {
      var c = this.center;
      var ang = (t - this.swirlT0) / 160;
      ctx.strokeStyle = "rgba(31,51,84,.55)";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      for (var k = 0; k < 2; k++) {
        var aa = ang + k * Math.PI;
        ctx.beginPath();
        ctx.moveTo(c.x, c.y);
        ctx.lineTo(c.x + Math.cos(aa) * c.rx * 0.85, c.y + Math.sin(aa) * c.ry * 0.85);
        ctx.stroke();
      }
      ctx.fillStyle = "#1f3354";
      ctx.beginPath(); ctx.arc(c.x, c.y, 5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();

    // 1m³ 높이 점선
    ctx.save();
    ctx.setLineDash([5, 5]);
    ctx.strokeStyle = "rgba(179,54,47,.75)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(b.x - 6, this.line1m3);
    ctx.lineTo(b.x + b.w + 6, this.line1m3);
    ctx.stroke();
    ctx.restore();
    ctx.fillStyle = "rgba(179,54,47,.9)";
    ctx.font = "700 11px Pretendard, 'Malgun Gothic', sans-serif";
    ctx.textAlign = "right";
    ctx.fillText("1m³", b.x + b.w - 8, this.line1m3 - 5);

    // 통 테두리(금속)
    roundRect(ctx, b.x, b.y, b.w, b.h, b.r);
    ctx.lineWidth = 4;
    ctx.strokeStyle = "#5f6368";
    ctx.stroke();
    ctx.fillStyle = "#4b5056";
    ctx.fillRect(b.x - 8, b.y - 3, 14, 7);
    ctx.fillRect(b.x + b.w - 6, b.y - 3, 14, 7);

    // 투입 깔때기
    var sx = this.spoutX;
    ctx.fillStyle = "#c4c0b7";
    ctx.beginPath();
    ctx.moveTo(sx - 26, 6); ctx.lineTo(sx + 26, 6); ctx.lineTo(sx + 8, 30); ctx.lineTo(sx - 8, 30);
    ctx.closePath(); ctx.fill();

    // 투입 라벨
    var self = this;
    this.labels.forEach(function (l) {
      if (t < l.t0) return;
      var k = (t - l.t0) / 1400;
      ctx.globalAlpha = k < 0.15 ? k / 0.15 : 1 - Math.max(0, (k - 0.6) / 0.4);
      ctx.fillStyle = rgba(STYLE[l.k].color, 1);
      ctx.font = "700 13px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.textAlign = "left";
      var lx = Math.min(sx + 34, W - ctx.measureText(l.text).width - 6);
      ctx.fillText(l.text, lx, 22 + l.row * 15 - k * 8);
      ctx.globalAlpha = 1;
    });

    // 안내 문구
    var msg = this.message || (this.overflow ? "통보다 많아 일부만 표시했어요" : "");
    if (msg) {
      ctx.font = "600 13px Pretendard, 'Malgun Gothic', sans-serif";
      ctx.textAlign = "center";
      ctx.fillStyle = this.message ? "#b3362f" : "#b26a12";
      ctx.fillText(msg, W / 2, b.y + b.h / 2);
    }
  };

  function drawParticle(ctx, p, st, s, a, pv) {
    var r = p.r * s;
    var col = p.color;
    // 섞인 뒤 잔골재는 페이스트에 살짝 묻은 색
    if (p.k === "fine" && pv > 0) col = [col[0] - 18 * pv | 0, col[1] - 14 * pv | 0, col[2] - 4 * pv | 0];
    if (st.shape === "stone") {
      ctx.beginPath();
      var n = p.verts.length;
      for (var i = 0; i < n; i++) {
        var ang = p.rot + (i / n) * Math.PI * 2;
        var rr = r * p.verts[i];
        var x = p.x + Math.cos(ang) * rr, y = p.y + Math.sin(ang) * rr;
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fillStyle = rgba(col, a);
      ctx.fill();
      ctx.strokeStyle = rgba(shade(col, -38), a);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = rgba(shade(col, 30), a * 0.6);
      ctx.beginPath(); ctx.arc(p.x - r * 0.25, p.y - r * 0.25, r * 0.22, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      ctx.fillStyle = rgba(col, a * (st.shape === "drop" ? 0.85 : 1));
      ctx.fill();
      if (st.shape === "drop") {
        ctx.fillStyle = "rgba(255,255,255," + (0.55 * a) + ")";
        ctx.beginPath(); ctx.arc(p.x - r * 0.3, p.y - r * 0.3, r * 0.28, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    // 위는 열린 통: 위쪽 모서리는 각지게, 아래는 둥글게
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + h - r);
    ctx.quadraticCurveTo(x, y + h, x + r, y + h);
    ctx.lineTo(x + w - r, y + h);
    ctx.quadraticCurveTo(x + w, y + h, x + w, y + h - r);
    ctx.lineTo(x + w, y);
  }

  Mixer.NAMES = NAMES;
  Mixer.colorOf = function (k) { return rgba(STYLE[k].color, 1); };
  Mixer.ORDER = ORDER;
  root.ConcreteMixer = Mixer;
})(window);
