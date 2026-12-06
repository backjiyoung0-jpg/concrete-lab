/* CONCRETE LAB — 화면 동작 */
(function () {
  "use strict";

  var Calc = window.ConcreteCalc;
  var Insight = window.ConcreteInsight;
  var MISSIONS = window.ConcreteMissions.MISSIONS;
  var MATERIALS = Calc.MATERIALS;
  var STORAGE_KEY = "concretelab:v1";
  var AI_COOLDOWN_MS = 15000;
  var REDUCED_MOTION = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var COLORS = {
    cement: "#1f3354",
    water: "#6f9fc8",
    fine: "#cdb98f",
    coarse: "#8e9296",
    admix: "#b0793a"
  };
  var COLOR_A = "#1f3354";
  var COLOR_B = "#b0793a";

  // 학습용 예시 배합 (1m³ 가정, kg)
  var PRESETS = {
    standard: { cement: "350", water: "175", fine: "780", coarse: "1000", admix: "0" },
    lowWater: { cement: "350", water: "150", fine: "800", coarse: "1010", admix: "0" },
    highWater: { cement: "350", water: "210", fine: "760", coarse: "980", admix: "0" },
    admix: { cement: "350", water: "160", fine: "790", coarse: "1005", admix: "3.5" }
  };

  // ---------------- state ----------------
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function defaultState() {
    return {
      main: clone(PRESETS.standard), A: clone(PRESETS.standard), B: clone(PRESETS.highWater),
      density: clone(Calc.DEFAULT_DENSITY), air: Calc.DEFAULT_AIR, missions: {}
    };
  }
  function loadState() {
    var d = defaultState();
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.main && s.A && s.B) {
          // 이전 버전에 저장된 상태에는 새 항목이 없으므로 기본값으로 채운다
          if (!s.density) s.density = d.density;
          if (s.air === undefined) s.air = d.air;
          if (!s.missions) s.missions = {};
          return s;
        }
      }
    } catch (e) { /* 저장소를 쓸 수 없으면 기본값 사용 */ }
    return d;
  }
  var state = loadState();
  function saveState() {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { /* 무시 */ }
  }

  // ---------------- helpers ----------------
  function $(sel, ctx) { return (ctx || document).querySelector(sel); }
  function $all(sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); }
  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function fmt(n, d) {
    return Number(n).toLocaleString("ko-KR", { minimumFractionDigits: d, maximumFractionDigits: d });
  }
  function signed(n, d) {
    if (Math.abs(n) < Math.pow(10, -d) / 2) return fmt(0, d);
    return (n > 0 ? "+" : "") + fmt(n, d);
  }
  function diffClass(n, d) {
    if (Math.abs(n) < Math.pow(10, -d) / 2) return "zero";
    return n > 0 ? "pos" : "neg";
  }
  var hasChart = function () { return typeof window.Chart !== "undefined"; };

  var toastTimer = null;
  function toast(msg) {
    var t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove("show"); }, 2600);
  }

  // 숫자 카운트 애니메이션 — 이전 값에서 새 값으로 부드럽게 바뀐다 (표시만 바뀌며 계산값은 그대로)
  var lastNum = {};
  function animateNum(el, key, to, digits) {
    var from = lastNum[key];
    lastNum[key] = to;
    if (REDUCED_MOTION || from === undefined || from === to || !isFinite(from)) { el.textContent = fmt(to, digits); return; }
    var start = null, dur = 450;
    if (el._raf) cancelAnimationFrame(el._raf);
    function step(ts) {
      if (start === null) start = ts;
      var p = Math.min(1, (ts - start) / dur);
      var e = 1 - Math.pow(1 - p, 3);
      el.textContent = fmt(from + (to - from) * e, digits);
      if (p < 1) el._raf = requestAnimationFrame(step);
      else el.textContent = fmt(to, digits);
    }
    el._raf = requestAnimationFrame(step);
  }

  // ---------------- forms ----------------
  function buildForm(formEl, which) {
    formEl.innerHTML = MATERIALS.map(function (m) {
      var id = "in-" + which + "-" + m.key;
      return '<div class="field" data-key="' + m.key + '">' +
        '<label class="field-label" for="' + id + '"><b><span class="swatch" style="background:' + COLORS[m.key] + '"></span>' +
        esc(m.name) + '</b><small>' + esc(m.en) + (m.required ? "" : " · 선택") + '</small></label>' +
        '<div class="input-wrap"><input id="' + id + '" name="' + m.key + '" type="text" inputmode="decimal" ' +
        'aria-describedby="' + id + '-err" /><span class="suffix">kg</span></div>' +
        '<p class="field-error" id="' + id + '-err" role="alert" hidden></p></div>';
    }).join("");
    syncForm(which);
    formEl.addEventListener("input", function (e) {
      var t = e.target;
      if (!t.name) return;
      state[which][t.name] = t.value;
      saveState();
      if (which === "main") clearPresetActive();
      refresh(which);
    });
    formEl.addEventListener("submit", function (e) { e.preventDefault(); });
  }

  function syncForm(which) {
    var formEl = $('[data-form="' + which + '"]');
    if (!formEl) return;
    MATERIALS.forEach(function (m) {
      var input = formEl.querySelector('[name="' + m.key + '"]');
      if (input && input !== document.activeElement) input.value = state[which][m.key];
    });
  }

  function showErrors(which, errors) {
    var formEl = $('[data-form="' + which + '"]');
    MATERIALS.forEach(function (m) {
      var field = formEl.querySelector('[data-key="' + m.key + '"]');
      var errEl = field.querySelector(".field-error");
      var input = field.querySelector("input");
      if (errors && errors[m.key]) {
        field.classList.add("has-error");
        errEl.textContent = errors[m.key];
        errEl.hidden = false;
        input.setAttribute("aria-invalid", "true");
      } else {
        field.classList.remove("has-error");
        errEl.hidden = true;
        input.removeAttribute("aria-invalid");
      }
    });
  }

  function clearPresetActive() { $all("[data-preset]").forEach(function (b) { b.classList.remove("active"); }); }

  // ---------------- gauge (한 번 만들고 표시만 갱신 → 바늘이 부드럽게 움직임) ----------------
  function renderGauge(container, wc, variant) {
    var B = Calc.WC_BANDS;
    var span = B.max - B.min;
    if (!container.querySelector(".gauge")) {
      var pLow = ((B.low - B.min) / span) * 100;
      var pMid = ((B.high - B.low) / span) * 100;
      var pHigh = 100 - pLow - pMid;
      container.innerHTML = '<div class="gauge"><div class="gauge-outer">' +
        '<div class="gauge-marker' + (variant === "B" ? " is-b" : "") + '" style="left:0%"><span class="bubble"></span><span class="stem"></span></div>' +
        '<div class="gauge-track" role="img">' +
        '<div class="gauge-zone low" style="width:' + pLow + '%"></div>' +
        '<div class="gauge-zone mid" style="width:' + pMid + '%"></div>' +
        '<div class="gauge-zone high" style="width:' + pHigh + '%"></div></div></div>' +
        '<div class="gauge-scale"><span>' + B.min + '%</span><span>30</span><span>' + B.low + '</span><span>50</span><span>' + B.high + '</span><span>70</span><span>' + B.max + '%</span></div>' +
        (variant === "full" ?
          '<div class="gauge-legend"><span><i style="background:#d6dfec"></i>낮음 (&lt;40%)</span><span><i style="background:#e9e3d4"></i>중간 (40~60%)</span><span><i style="background:#efd9cf"></i>높음 (&gt;60%)</span></div>' +
          '<p class="gauge-note">※ 구간은 학습을 돕기 위한 본 서비스의 표시 기준이며, 설계 규준값이 아닙니다.</p>' : "") +
        "</div>";
    }
    var marker = container.querySelector(".gauge-marker");
    var track = container.querySelector(".gauge-track");
    if (wc === null || !isFinite(wc)) {
      marker.style.visibility = "hidden";
      track.setAttribute("aria-label", "물-시멘트비 계산 불가");
      return;
    }
    var pos = Math.max(0, Math.min(100, ((wc - B.min) / span) * 100));
    marker.style.visibility = "visible";
    marker.style.left = pos + "%";
    marker.querySelector(".bubble").textContent = fmt(wc, 1) + "%" + (wc < B.min ? " ◀" : wc > B.max ? " ▶" : "");
    track.setAttribute("aria-label", "물-시멘트비 " + fmt(wc, 1) + "%");
  }

  // ---------------- stat cards ----------------
  var CARD_DEFS = [
    { key: "wc", label: "물-시멘트비 (W/C)", unit: "%", sub: "물 ÷ 시멘트 × 100", digits: 1, primary: true, get: function (r) { return r.wc; } },
    { key: "total", label: "전체 재료 질량", unit: "kg", sub: "5가지 재료의 합", digits: 1, get: function (r) { return r.total; } },
    { key: "admix", label: "혼화제 사용률", unit: "%", sub: "혼화제 ÷ 시멘트 × 100", digits: 2, get: function (r) { return r.admixPct; } },
    { key: "fine", label: "잔골재 질량비", unit: "%", sub: "잔골재 ÷ 전체 골재 (참고)", digits: 1, get: function (r) { return r.fineShare; } }
  ];

  function renderCards(container, r) {
    if (!container.querySelector(".stat")) {
      container.innerHTML = CARD_DEFS.map(function (c) {
        return '<div class="stat' + (c.primary ? " primary" : "") + '" data-card="' + c.key + '">' +
          '<div class="stat-label">' + c.label + '</div>' +
          '<div class="stat-value"><span class="num">—</span><small>' + c.unit + '</small></div>' +
          '<div class="stat-sub">' + c.sub + '</div></div>';
      }).join("");
    }
    CARD_DEFS.forEach(function (c) {
      var card = container.querySelector('[data-card="' + c.key + '"]');
      var num = card.querySelector(".num");
      if (r && r.ok) {
        card.classList.remove("is-empty");
        animateNum(num, container.id + ":" + c.key, c.get(r), c.digits);
      } else {
        card.classList.add("is-empty");
        num.textContent = "—";
        lastNum[container.id + ":" + c.key] = undefined;
      }
    });
  }

  // ---------------- ratio bars ----------------
  function renderRatio(container, r) {
    if (!r.ok) {
      container.innerHTML = '<p class="muted">입력값을 확인하면 배합비가 표시됩니다.</p>';
      return;
    }
    if (!container.querySelector(".ratio-bars")) {
      container.innerHTML = '<div class="ratio-line">C : W : S : G</div><div class="ratio-main"></div><div class="ratio-bars">' +
        MATERIALS.map(function (m) {
          return '<div class="ratio-bar" data-key="' + m.key + '"><span>' + esc(m.name) + '</span><div class="track"><div class="fill" style="width:0%;background:' + COLORS[m.key] + '"></div></div><span class="num"></span></div>';
        }).join("") + "</div>";
    }
    container.querySelector(".ratio-main").textContent = Calc.ratioText(r);
    var max = Math.max(r.ratio.water, r.ratio.fine, r.ratio.coarse, 1);
    MATERIALS.forEach(function (m) {
      var row = container.querySelector('.ratio-bar[data-key="' + m.key + '"]');
      var v = r.ratio[m.key];
      row.querySelector(".fill").style.width = Math.max(v > 0 ? 1.5 : 0, (v / max) * 100) + "%";
      row.querySelector(".num").textContent = fmt(v, m.key === "admix" ? 3 : 2);
    });
  }

  function warningsHTML(r) {
    if (!r.ok || !r.warnings.length) return "";
    return '<div class="alert warn"><b>확인해 보세요</b><ul>' + r.warnings.map(function (w) { return "<li>" + esc(w) + "</li>"; }).join("") + "</ul></div>";
  }

  function wcExplainHTML(r) {
    var band = r.wcBand === "low" ? "낮은 편" : r.wcBand === "high" ? "높은 편" : "중간 범위";
    var tend = r.wcBand === "low"
      ? "물이 적은 배합이라 일반적으로 강도·내구성 측면에서 유리한 경향이 있지만, 반죽이 되직해 작업성이 떨어질 수 있어 감수제 사용을 함께 고려합니다."
      : r.wcBand === "high"
        ? "물이 많은 배합이라 반죽은 묽어 다루기 쉬운 편이지만, 일반적으로 강도·내구성이 낮아지고 블리딩·건조수축이 커지는 경향이 있습니다."
        : "교재에서 일반 콘크리트 예제로 자주 다루는 범위입니다. 실제 적정 W/C는 목표 강도와 노출 환경에 따라 시험으로 정합니다.";
    return "현재 W/C <b>" + fmt(r.wc, 1) + "%</b> — 시멘트 1kg당 물 " + fmt(r.ratio.water, 2) + "kg을 넣은 배합으로, 학습용 구분에서 <b>" + band + "</b>입니다. " + tend;
  }

  // ---------------- charts ----------------
  var charts = {};

  function ensurePie() {
    if (!hasChart()) {
      $("#pie-fallback").hidden = false;
      $("#pie-fallback").textContent = "그래프 라이브러리를 불러오지 못했습니다. 인터넷 연결을 확인하세요. (아래 계산 상세 표에서 수치를 확인할 수 있습니다)";
      return null;
    }
    if (charts.pie) return charts.pie;
    charts.pie = new Chart($("#chart-pie"), {
      type: "doughnut",
      data: {
        labels: MATERIALS.map(function (m) { return m.name; }),
        datasets: [{ data: [0, 0, 0, 0, 0], backgroundColor: MATERIALS.map(function (m) { return COLORS[m.key]; }), borderColor: "#fff", borderWidth: 2, hoverOffset: 10 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: "55%",
        animation: REDUCED_MOTION ? false : { animateRotate: true, duration: 700, easing: "easeOutQuart" },
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 12, font: { family: "Pretendard" } } },
          tooltip: {
            callbacks: {
              label: function (ctx) {
                var r = Calc.calculate(state.main);
                if (!r.ok) return "";
                var key = MATERIALS[ctx.dataIndex].key;
                return " " + ctx.label + ": " + fmt(r.values[key], 1) + "kg (" + fmt(r.share[key], 1) + "%)";
              }
            }
          }
        }
      }
    });
    return charts.pie;
  }

  function barChart(canvas, opts) {
    return new Chart(canvas, {
      type: "bar",
      data: {
        labels: opts.labels,
        datasets: [
          { label: "배합 A", data: [], backgroundColor: COLOR_A, borderRadius: 4 },
          { label: "배합 B", data: [], backgroundColor: COLOR_B, borderRadius: 4 }
        ]
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        animation: REDUCED_MOTION ? false : { duration: 600, easing: "easeOutQuart" },
        plugins: {
          legend: { position: "bottom", labels: { boxWidth: 12, font: { family: "Pretendard" } } },
          tooltip: { callbacks: { label: function (ctx) { return " " + ctx.dataset.label + ": " + fmt(ctx.parsed.y, opts.digits) + opts.unit; } } }
        },
        scales: {
          y: { beginAtZero: true, grid: { color: "#ecebe7" }, title: { display: true, text: opts.yTitle } },
          x: { grid: { display: false } }
        }
      }
    });
  }

  // ---------------- render: experiment ----------------
  function renderExperiment(entering) {
    var r = Calc.calculate(state.main);
    updateExpMixer(entering);
    showErrors("main", r.ok ? null : r.errors);
    renderCards($("#cards-main"), r);
    renderRatio($("#ratio-main"), r);
    renderGauge($("#gauge-main-mini"), r.ok ? r.wc : null, "full");
    $("#warn-main").innerHTML = r.ok ? warningsHTML(r) :
      '<div class="alert"><b>입력값을 확인해 주세요.</b> 잘못된 값이 있어 계산하지 않았습니다.</div>';
    renderMissions();
  }

  // ---------------- missions ----------------
  var missionsBuilt = false;
  function renderMissions() {
    var list = $("#mission-list");
    if (!missionsBuilt) {
      list.innerHTML = MISSIONS.map(function (m, i) {
        return '<li class="mission" data-mission="' + m.id + '">' +
          '<span class="mission-check" aria-hidden="true"><span class="mission-no">' + (i + 1) + '</span><svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></span>' +
          '<div class="mission-body"><h3>' + esc(m.title) + '</h3><p class="mission-goal">' + esc(m.goal) + '</p>' +
          '<p class="mission-now"></p>' +
          '<details class="mission-hint"><summary>힌트 보기</summary><p>' + esc(m.hint) + '</p></details>' +
          '<div class="mission-learn"><b>배운 점</b><p>' + esc(m.learn) + '</p></div></div></li>';
      }).join("");
      missionsBuilt = true;
    }
    var r = Calc.calculate(state.main);
    var v = r.ok ? Calc.volumeCheck(state.main, state.density, state.air) : null;
    var newly = [];
    MISSIONS.forEach(function (m) {
      var li = list.querySelector('[data-mission="' + m.id + '"]');
      var nowOk = r.ok && m.check(r, v);
      if (nowOk && !state.missions[m.id]) { state.missions[m.id] = true; newly.push(m); }
      var done = !!state.missions[m.id];
      li.classList.toggle("done", done);
      li.classList.toggle("active-now", nowOk);
      li.querySelector(".mission-now").textContent = r.ok ? m.progress(r, v) + (nowOk ? " ✓ 달성 중" : "") : "입력값을 확인해 주세요";
    });
    if (newly.length) {
      saveState();
      newly.forEach(function (m) {
        var li = list.querySelector('[data-mission="' + m.id + '"]');
        li.classList.remove("just-done"); void li.offsetWidth; li.classList.add("just-done");
      });
      toast("🎉 미션 달성: " + newly[0].title);
    }
    var count = MISSIONS.filter(function (m) { return state.missions[m.id]; }).length;
    $("#mission-count").textContent = count + " / " + MISSIONS.length + " 완료";
    $("#mission-meter-fill").style.width = (count / MISSIONS.length) * 100 + "%";
  }

  // ---------------- render: result ----------------
  function renderResult(entering) {
    var r = Calc.calculate(state.main);
    $("#result-empty").hidden = r.ok;
    $("#result-body").hidden = !r.ok;
    if (!r.ok) return;
    updateResultMixer(entering);

    renderCards($("#cards-result"), r);
    renderGauge($("#gauge-result"), r.wc, "full");
    $("#wc-explain").innerHTML = wcExplainHTML(r);

    var rows = MATERIALS.map(function (m) {
      return "<tr><td><span class='swatch' style='background:" + COLORS[m.key] + "'></span>" + esc(m.name) + "</td>" +
        "<td>" + fmt(r.values[m.key], 1) + "</td><td>" + fmt(r.ratio[m.key], m.key === "admix" ? 3 : 2) + "</td><td>" + fmt(r.share[m.key], 1) + "%</td></tr>";
    }).join("");
    $("#table-result").innerHTML = "<thead><tr><th>재료</th><th>질량 (kg)</th><th>배합비 (시멘트=1)</th><th>질량 구성비</th></tr></thead>" +
      "<tbody>" + rows + "</tbody><tfoot><tr><td>합계</td><td>" + fmt(r.total, 1) + "</td><td>—</td><td>100.0%</td></tr></tfoot>";

    var sw = $("#sl-water"), sa = $("#sl-admix");
    if (document.activeElement !== sw) sw.value = r.values.water;
    if (document.activeElement !== sa) sa.value = r.values.admix;
    $("#sl-water-val").textContent = fmt(r.values.water, 0);
    $("#sl-admix-val").textContent = fmt(r.values.admix, 1);

    var pie = ensurePie();
    if (pie) {
      pie.data.datasets[0].data = MATERIALS.map(function (m) { return Calc.round(r.share[m.key], 2); });
      pie.update();
    }
    renderVolume();
  }

  // ---------------- render: 1m³ volume check ----------------
  var volumeTableBuilt = false;

  function buildVolumeTable() {
    var rows = MATERIALS.map(function (m) {
      return "<tr data-key='" + m.key + "'><td><span class='swatch' style='background:" + COLORS[m.key] + "'></span>" + esc(m.name) + "</td>" +
        "<td class='v-mass'></td>" +
        "<td><input class='mini-input' id='den-" + m.key + "' data-density='" + m.key + "' type='text' inputmode='decimal' aria-label='" + esc(m.name) + " 밀도 (g/cm³)' /></td>" +
        "<td class='v-vol'></td><td class='v-scaled'></td></tr>";
    }).join("");
    rows += "<tr class='air-row'><td><span class='swatch swatch-air'></span>공기 (가정)</td><td>—</td>" +
      "<td><span class='air-wrap'><input class='mini-input' id='air-pct' type='text' inputmode='decimal' aria-label='공기량 (%)' /> %</span></td>" +
      "<td class='v-air'></td><td>—</td></tr>";
    $("#table-volume").innerHTML = "<thead><tr><th>재료</th><th>질량 (kg)</th><th>밀도 (g/cm³)</th><th>부피 (L)</th><th>1m³ 환산 (kg)</th></tr></thead>" +
      "<tbody>" + rows + "</tbody><tfoot><tr><td>합계</td><td class='v-mass-total'></td><td>—</td><td class='v-vol-total'></td><td class='v-scaled-total'></td></tr></tfoot>";

    $("#table-volume").addEventListener("input", function (e) {
      var t = e.target;
      if (t.dataset.density) state.density[t.dataset.density] = t.value;
      else if (t.id === "air-pct") state.air = t.value;
      else return;
      saveState();
      renderVolume();
      renderMissions();
    });

    var segs = MATERIALS.map(function (m) {
      return "<span class='vseg' data-seg='" + m.key + "' style='width:0%;background:" + COLORS[m.key] + "'></span>";
    }).join("") + "<span class='vseg air' data-seg='air' style='width:0%'></span>";
    $("#volume-bar").innerHTML = "<div class='vbar' role='img'>" + segs + "<span class='vline'><em>1m³ (1,000L)</em></span></div>";
    volumeTableBuilt = true;
  }

  function syncVolumeInputs() {
    MATERIALS.forEach(function (m) {
      var el = $("#den-" + m.key);
      if (el !== document.activeElement) el.value = state.density[m.key];
    });
    var air = $("#air-pct");
    if (air !== document.activeElement) air.value = state.air;
  }

  function renderVolume() {
    if (!volumeTableBuilt) buildVolumeTable();
    syncVolumeInputs();
    var v = Calc.volumeCheck(state.main, state.density, state.air);
    var errBox = $("#volume-error");
    var errs = (v && v.errors) || {};

    MATERIALS.forEach(function (m) { $("#den-" + m.key).classList.toggle("is-error", !!errs[m.key]); });
    $("#air-pct").classList.toggle("is-error", !!errs.air);

    if (!v.ok) {
      var msgs = Object.keys(errs).map(function (k) { return errs[k]; });
      errBox.innerHTML = msgs.length ? "<b>입력값을 확인해 주세요.</b><ul>" + msgs.map(function (s) { return "<li>" + esc(s) + "</li>"; }).join("") + "</ul>" : "배합 입력값에 오류가 있습니다.";
      errBox.hidden = false;
      $all("#table-volume .v-vol, #table-volume .v-scaled, #table-volume .v-air").forEach(function (td) { td.textContent = "—"; });
      $("#table-volume .v-vol-total").textContent = "—";
      $("#table-volume .v-scaled-total").textContent = "—";
      $("#volume-bar").classList.add("is-empty");
      $("#volume-status").innerHTML = "";
      return;
    }
    errBox.hidden = true;
    $("#volume-bar").classList.remove("is-empty");

    var scaledTotal = 0;
    MATERIALS.forEach(function (m) {
      var tr = $("#table-volume tr[data-key='" + m.key + "']");
      tr.querySelector(".v-mass").textContent = fmt(v.mix.values[m.key], 1);
      tr.querySelector(".v-vol").textContent = fmt(v.volume[m.key], 1);
      tr.querySelector(".v-scaled").textContent = fmt(v.scaled[m.key], 1);
      scaledTotal += v.scaled[m.key];
    });
    $("#table-volume .v-air").textContent = fmt(v.airVolume, 1);
    $("#table-volume .v-mass-total").textContent = fmt(v.mix.total, 1);
    $("#table-volume .v-vol-total").textContent = fmt(v.totalVolume, 1);
    $("#table-volume .v-scaled-total").textContent = fmt(scaledTotal, 1);

    // 부피 구성 막대 (1,000L 기준선)
    var scaleMax = Math.max(1000, v.totalVolume) * 1.05;
    MATERIALS.forEach(function (m) {
      var seg = $("#volume-bar [data-seg='" + m.key + "']");
      seg.style.width = (v.volume[m.key] / scaleMax) * 100 + "%";
      seg.title = m.name + " " + fmt(v.volume[m.key], 1) + "L";
    });
    var airSeg = $("#volume-bar [data-seg='air']");
    airSeg.style.width = (v.airVolume / scaleMax) * 100 + "%";
    airSeg.title = "공기 " + fmt(v.airVolume, 1) + "L";
    $("#volume-bar .vline").style.left = (1000 / scaleMax) * 100 + "%";
    $("#volume-bar .vbar").setAttribute("aria-label", "부피 합계 " + fmt(v.totalVolume, 1) + "L, 기준 1000L");

    var d = v.diff, cls, head, body;
    if (Math.abs(d) <= 5) {
      cls = "ok";
      head = "거의 정확히 1m³입니다 (" + fmt(v.totalVolume, 1) + "L)";
      body = "재료 부피와 공기를 더한 값이 1,000L에 가깝습니다. 이 배합표는 1m³ 기준 배합으로 볼 수 있습니다.";
    } else {
      cls = "warn";
      head = "1m³보다 " + fmt(Math.abs(d), 1) + "L " + (d > 0 ? "많습니다" : "적습니다") + " (합계 " + fmt(v.totalVolume, 1) + "L)";
      body = "모든 재료에 같은 비율(×" + fmt(v.factor, 3) + ")을 곱하면 1m³가 됩니다. <b>1m³ 환산</b> 열이 그 결과이며, 재료 비율을 그대로 유지하므로 <b>W/C(" + fmt(v.mix.wc, 1) + "%)와 배합비는 변하지 않습니다.</b>";
    }
    $("#volume-status").innerHTML = "<div class='vstatus " + cls + "'><b>" + head + "</b><p>" + body + "</p>" +
      (cls === "warn" ? "<button type='button' class='btn btn-small btn-primary' id='btn-apply-1m3'>1m³ 환산값을 실험 배합에 적용</button>" : "") + "</div>";
  }

  // ---------------- render: compare ----------------
  function renderCompare() {
    var ra = Calc.calculate(state.A);
    var rb = Calc.calculate(state.B);
    showErrors("A", ra.ok ? null : ra.errors);
    showErrors("B", rb.ok ? null : rb.errors);

    var errBox = $("#compare-error");
    if (!ra.ok || !rb.ok) {
      var who = [!ra.ok ? "배합 A" : null, !rb.ok ? "배합 B" : null].filter(Boolean).join(", ");
      errBox.innerHTML = "<b>" + who + "</b>의 입력값을 확인해 주세요. 모든 값이 올바르게 입력되어야 비교할 수 있습니다.";
      errBox.hidden = false;
      $("#compare-body").hidden = true;
      return;
    }
    errBox.hidden = true;
    $("#compare-body").hidden = false;

    var cmp = Calc.compare(state.A, state.B);
    renderGauge($("#gauge-A"), ra.wc, "A");
    renderGauge($("#gauge-B"), rb.wc, "B");

    var rows = MATERIALS.map(function (m) {
      var d = cmp.diff[m.key];
      return "<tr><td><span class='swatch' style='background:" + COLORS[m.key] + "'></span>" + esc(m.name) + " (kg)</td><td>" + fmt(ra.values[m.key], 1) + "</td><td>" + fmt(rb.values[m.key], 1) +
        "</td><td class='" + diffClass(d, 1) + "'>" + signed(d, 1) + "</td></tr>";
    }).join("");
    function row(label, va, vb, d, digits, unit) {
      return "<tr><td>" + label + "</td><td>" + fmt(va, digits) + unit + "</td><td>" + fmt(vb, digits) + unit + "</td><td class='" + diffClass(d, digits) + "'>" + signed(d, digits) + (unit === "%" ? "%p" : unit) + "</td></tr>";
    }
    rows += row("<b>물-시멘트비 (W/C)</b>", ra.wc, rb.wc, cmp.wcDiff, 1, "%");
    rows += row("혼화제 사용률", ra.admixPct, rb.admixPct, cmp.admixPctDiff, 2, "%");
    rows += row("잔골재 질량비 (참고)", ra.fineShare, rb.fineShare, cmp.fineShareDiff, 1, "%");
    rows += row("전체 재료 질량", ra.total, rb.total, cmp.totalDiff, 1, " kg");
    rows += "<tr><td>배합비 C:W:S:G</td><td>" + Calc.ratioText(ra) + "</td><td>" + Calc.ratioText(rb) + "</td><td class='zero'>—</td></tr>";
    $("#table-compare").innerHTML = "<thead><tr><th>항목</th><th>배합 A</th><th>배합 B</th><th>차이 (B − A)</th></tr></thead><tbody>" + rows + "</tbody>";

    $("#compare-explain").innerHTML = Insight.compareInsights(cmp).map(function (it) {
      return '<div class="explain-item"><h4>' + esc(it.title) + '</h4><p class="calc">' + esc(it.calc) + "</p><p>" + esc(it.text) + "</p></div>";
    }).join("");

    if (!hasChart()) return;
    if (!charts.compare) charts.compare = barChart($("#chart-compare"), { labels: MATERIALS.map(function (m) { return m.name; }), unit: " kg", digits: 1, yTitle: "kg" });
    if (!charts.ratio) charts.ratio = barChart($("#chart-ratio"), { labels: ["물", "잔골재", "굵은골재", "혼화제"], unit: "", digits: 3, yTitle: "시멘트 대비 배수" });
    charts.compare.data.datasets[0].data = MATERIALS.map(function (m) { return ra.values[m.key]; });
    charts.compare.data.datasets[1].data = MATERIALS.map(function (m) { return rb.values[m.key]; });
    charts.compare.update();
    var keys = ["water", "fine", "coarse", "admix"];
    charts.ratio.data.datasets[0].data = keys.map(function (k) { return Calc.round(ra.ratio[k], 3); });
    charts.ratio.data.datasets[1].data = keys.map(function (k) { return Calc.round(rb.ratio[k], 3); });
    charts.ratio.update();
  }

  // ---------------- render: 해설 화면 요약 ----------------
  function aiTarget() { return ($('input[name="ai-target"]:checked') || {}).value || "main"; }

  function summaryDL(r) {
    return "<dl><dt>W/C</dt><dd>" + fmt(r.wc, 1) + "%</dd><dt>배합비</dt><dd>" + Calc.ratioText(r) + "</dd>" +
      "<dt>혼화제율</dt><dd>" + fmt(r.admixPct, 2) + "%</dd><dt>전체 질량</dt><dd>" + fmt(r.total, 1) + " kg</dd></dl>";
  }

  function renderAISummary() {
    var box = $("#ai-summary");
    var btn = $("#btn-ai");
    if (aiTarget() === "main") {
      var r = Calc.calculate(state.main);
      box.innerHTML = r.ok ? '<p class="sum-title">현재 실험 배합 (코드 계산값)</p>' + summaryDL(r)
        : '<div class="alert">실험 배합 입력값에 오류가 있습니다. <a href="#experiment">MIX EXPERIMENT</a>에서 수정해 주세요.</div>';
      btn.dataset.blocked = r.ok ? "" : "1";
    } else {
      var ra = Calc.calculate(state.A), rb = Calc.calculate(state.B);
      var ok = ra.ok && rb.ok;
      box.innerHTML = ok ? '<p class="sum-title"><span class="tag tag-a">A</span> 배합 A</p>' + summaryDL(ra) + '<p class="sum-title"><span class="tag tag-b">B</span> 배합 B</p>' + summaryDL(rb)
        : '<div class="alert">비교 배합 입력값에 오류가 있습니다. <a href="#compare">MIX COMPARE</a>에서 수정해 주세요.</div>';
      btn.dataset.blocked = ok ? "" : "1";
    }
    updateAIButton();
  }

  // ---------------- 해설 요청 ----------------
  // aiMode: "unknown"(아직 확인 전) / "rules"(서버에 AI 키 없음 → 규칙 기반 해설) / "ai"(AI 연결됨)
  var aiMode = "unknown";
  var lastAI = 0;
  var aiBusy = false;
  var cooldownTimer = null;

  function updateAIButton() {
    var btn = $("#btn-ai");
    var cooling = aiMode !== "rules" && lastAI > 0;
    var remain = cooling ? Math.ceil((lastAI + AI_COOLDOWN_MS - Date.now()) / 1000) : 0;
    btn.disabled = aiBusy || btn.dataset.blocked === "1" || remain > 0;
    $("#ai-cooldown").textContent = aiBusy ? "" : remain > 0 ? remain + "초 후에 다시 요청할 수 있어요. (AI 사용량 보호를 위한 연속 요청 제한)" : "";
    if (remain > 0 && !cooldownTimer) {
      cooldownTimer = setInterval(function () {
        if (Date.now() >= lastAI + AI_COOLDOWN_MS) { clearInterval(cooldownTimer); cooldownTimer = null; }
        updateAIButton();
      }, 1000);
    }
  }

  // 아주 작은 마크다운 렌더러 (### 제목, - 목록, **굵게**). 입력은 먼저 이스케이프한다.
  function renderMarkdown(md) {
    var lines = String(md).split(/\r?\n/);
    var html = [];
    var inList = false;
    function inline(s) { return esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>"); }
    lines.forEach(function (line) {
      var t = line.trim();
      var h = t.match(/^#{1,4}\s+(.*)$/);
      var li = t.match(/^[-*•]\s+(.*)$/);
      if (h) {
        if (inList) { html.push("</ul>"); inList = false; }
        html.push("<h3>" + inline(h[1]) + "</h3>");
      } else if (li) {
        if (!inList) { html.push("<ul>"); inList = true; }
        html.push("<li>" + inline(li[1]) + "</li>");
      } else if (t === "") {
        if (inList) { html.push("</ul>"); inList = false; }
      } else {
        if (inList) { html.push("</ul>"); inList = false; }
        html.push("<p>" + inline(t) + "</p>");
      }
    });
    if (inList) html.push("</ul>");
    return html.join("");
  }

  function showAnalysis(md, source, note) {
    var badge = $("#ai-source");
    badge.hidden = false;
    badge.className = "source-badge" + (source === "ai" ? "" : " local");
    badge.textContent = source === "ai" ? "AI 해설 · Claude" : "규칙 기반 해설";
    var out = $("#ai-output");
    out.classList.remove("reveal"); void out.offsetWidth;
    out.innerHTML = (note ? '<p class="hint note-top">' + esc(note) + "</p>" : "") + renderMarkdown(md) +
      '<p class="hint">※ 계산값(W/C, 배합비 등)은 코드로 계산한 값이며, 경향 설명은 교재 수준의 일반론입니다. 실제 강도·슬럼프는 시험으로 확인해야 합니다.</p>';
    out.classList.add("reveal");
  }

  function rulesAnalysis(target, note) {
    var md = target === "main"
      ? Insight.localAnalysis(Calc.calculate(state.main))
      : Insight.localCompareAnalysis(Calc.compare(state.A, state.B));
    showAnalysis(md, "rules", note);
  }

  function requestAnalysis() {
    var btn = $("#btn-ai");
    if (btn.disabled) return;
    var target = aiTarget();

    // AI가 연결되지 않은 것을 이미 확인했으면 서버에 묻지 않고 바로 규칙 기반 해설
    if (aiMode === "rules" || location.protocol === "file:") {
      aiMode = "rules";
      rulesAnalysis(target);
      return;
    }

    var payload = target === "main" ? { mode: "single", mix: state.main } : { mode: "compare", a: state.A, b: state.B };
    aiBusy = true;
    lastAI = Date.now();
    updateAIButton();
    $("#ai-source").hidden = true;
    $("#ai-output").innerHTML = '<div class="loading"><span class="spinner"></span> 배합 해설을 준비하고 있어요…</div>';

    var ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timeout = setTimeout(function () { if (ctrl) ctrl.abort(); }, 60000);

    fetch("/api/analyze", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) { return { res: res, data: data }; });
    }).then(function (o) {
      if (o.res.ok && o.data && o.data.text) {
        aiMode = "ai";
        showAnalysis(o.data.text, "ai");
      } else if ((o.res.ok && o.data && o.data.fallback === "rules") || o.res.status === 503 || o.res.status === 404 || o.res.status === 501 || o.res.status === 405) {
        // AI 서버 미설정(무료 운영) — 정상 동작으로 보고 규칙 기반 해설 사용
        aiMode = "rules";
        rulesAnalysis(target);
      } else {
        rulesAnalysis(target, "AI 해설을 받지 못해 규칙 기반 해설을 보여 드립니다.");
      }
    }).catch(function () {
      rulesAnalysis(target, "AI 서버에 연결하지 못해 규칙 기반 해설을 보여 드립니다.");
    }).then(function () {
      clearTimeout(timeout);
      aiBusy = false;
      updateAIButton();
    });
  }

  // ---------------- 링크 공유 ----------------
  var MIX_KEYS = MATERIALS.map(function (m) { return m.key; });
  function encodeMix(mix) { return MIX_KEYS.map(function (k) { return String(mix[k]).trim(); }).join("_"); }
  function decodeMix(s) {
    var parts = String(s || "").split("_");
    if (parts.length !== MIX_KEYS.length) return null;
    var mix = {};
    MIX_KEYS.forEach(function (k, i) { mix[k] = parts[i]; });
    return Calc.calculate(mix).ok ? mix : null;
  }
  function shareURL(params, hash) {
    var q = Object.keys(params).map(function (k) { return k + "=" + encodeURIComponent(params[k]); }).join("&");
    return location.origin + location.pathname + "?" + q + hash;
  }
  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement("textarea");
      ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      toast(ok ? okMsg : "복사하지 못했어요. 주소: " + text);
    }
    if (navigator.clipboard && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { toast(okMsg); }, fallback);
    } else fallback();
  }
  // 주소에 배합이 담겨 있으면 불러온다 (예: ?mix=350_175_780_1000_0#result)
  function loadFromURL() {
    if (!location.search) return;
    var p = new URLSearchParams(location.search);
    var loaded = false;
    var m = p.get("mix") && decodeMix(p.get("mix"));
    if (m) { state.main = m; loaded = true; }
    var a = p.get("a") && decodeMix(p.get("a"));
    var b = p.get("b") && decodeMix(p.get("b"));
    if (a && b) { state.A = a; state.B = b; loaded = true; }
    if (loaded) {
      saveState();
      setTimeout(function () { toast("🔗 공유받은 배합을 불러왔어요"); }, 400);
    }
    // 새로고침해도 다시 덮어쓰지 않도록 주소에서 지운다
    if (history.replaceState) history.replaceState(null, "", location.pathname + location.hash);
  }

  // ---------------- 보고서 인쇄 ----------------
  function printReport() {
    var now = new Date();
    $("#print-date").textContent = "작성일 " + now.getFullYear() + "." + (now.getMonth() + 1) + "." + now.getDate() +
      " · 교육용 시뮬레이터 결과이며 실제 강도·품질을 확정하지 않습니다.";
    if (charts.pie) charts.pie.resize();
    setTimeout(function () { window.print(); }, 150);
  }

  // ---------------- refresh ----------------
  function refresh(which) {
    if (which === "main" || !which) { renderExperiment(); if (currentRoute === "result") renderResult(); }
    if (which === "A" || which === "B" || !which) {
      if (currentRoute === "compare") renderCompare();
      else { showErrors("A", Calc.calculate(state.A).errors); showErrors("B", Calc.calculate(state.B).errors); }
    }
    if (currentRoute === "ai") renderAISummary();
  }

  // ---------------- mixer animation ----------------
  // 그림용 부피(L): 1m³ 검토와 같은 절대용적 계산값을 쓰고, 밀도 입력이 잘못됐으면 예시 밀도로 그린다.
  var mixers = {};
  var expPoured = false;
  var expTimer = null, resultTimer = null;

  function getMixer(id) {
    if (!window.ConcreteMixer) return null;
    if (!mixers[id]) mixers[id] = new window.ConcreteMixer($("#" + id));
    return mixers[id];
  }
  function mixVolumes() {
    if (!Calc.calculate(state.main).ok) return null;
    var v = Calc.volumeCheck(state.main, state.density, state.air);
    if (!v.ok) v = Calc.volumeCheck(state.main, Calc.DEFAULT_DENSITY, Calc.DEFAULT_AIR);
    return v.ok ? v.volume : null;
  }
  function renderMixLegend(el, vol) {
    if (!vol) { el.innerHTML = ""; return; }
    el.innerHTML = window.ConcreteMixer.ORDER.map(function (k) {
      return '<li><i style="background:' + window.ConcreteMixer.colorOf(k) + '"></i>' +
        esc(window.ConcreteMixer.NAMES[k]) + ' <b>' + fmt(vol[k], 1) + 'L</b></li>';
    }).join("");
  }
  function updateExpMixer(entering) {
    var m = getMixer("mixer-exp");
    if (!m) return;
    var vol = mixVolumes();
    renderMixLegend($("#mixer-legend-exp"), vol);
    clearTimeout(expTimer);
    setMixButton($("#btn-mix-exp"), false, "섞어 보기");
    if (!vol) { m.setVolumes({}, false); m.setMessage("입력값을 확인해 주세요"); return; }
    if (entering) { m.setVolumes(vol, expPoured); expPoured = true; return; }
    if (currentRoute !== "experiment") { m.setVolumes(vol, true); return; }
    expTimer = setTimeout(function () { m.setVolumes(vol, false); }, 200);
  }
  function setMixButton(btn, busy, idleText) {
    btn.disabled = busy;
    btn.textContent = busy ? "섞는 중…" : idleText;
  }
  function runMix(m, btn, idleText) {
    if (m.phase !== "idle") return;
    setMixButton(btn, true, idleText);
    m.mix(function () { setMixButton(btn, false, idleText); });
  }
  function updateResultMixer(entering) {
    var m = getMixer("mixer-result");
    if (!m) return;
    var vol = mixVolumes();
    renderMixLegend($("#mixer-legend-result"), vol);
    clearTimeout(resultTimer);
    if (!vol) return;
    var btn = $("#btn-mix-result");
    m.setVolumes(vol, !!entering);
    setMixButton(btn, false, "다시 섞기");
    resultTimer = setTimeout(function () { runMix(m, btn, "다시 섞기"); }, entering ? 600 : 900);
  }
  function remix(id, btn, idleText) {
    var m = getMixer(id);
    if (!m || !mixVolumes()) return;
    if (m.mixed) { m.unmix(false); setTimeout(function () { runMix(m, btn, idleText); }, 450); }
    else runMix(m, btn, idleText);
  }

  // ---------------- routing ----------------
  var ROUTES = ["home", "experiment", "result", "compare", "ai"];
  var currentRoute = "home";

  function route() {
    var r = (location.hash || "#home").slice(1);
    if (ROUTES.indexOf(r) < 0) r = "home";
    currentRoute = r;
    $all(".page").forEach(function (p) {
      var show = p.dataset.page === r;
      p.hidden = !show;
      if (show && !REDUCED_MOTION) { p.classList.remove("page-enter"); void p.offsetWidth; p.classList.add("page-enter"); }
    });
    $all(".nav a").forEach(function (a) { a.classList.toggle("active", a.dataset.route === r); });
    $("#nav").classList.remove("open");
    $(".nav-toggle").setAttribute("aria-expanded", "false");
    if (r === "experiment") renderExperiment(true);
    if (r === "result") renderResult(true);
    if (r === "compare") renderCompare();
    if (r === "ai") renderAISummary();
    window.scrollTo(0, 0);
  }

  // ---------------- events ----------------
  function bind() {
    buildForm($("#form-main"), "main");
    buildForm($("#form-A"), "A");
    buildForm($("#form-B"), "B");

    $all("[data-preset]").forEach(function (b) {
      b.addEventListener("click", function () {
        state.main = clone(PRESETS[b.dataset.preset]);
        saveState(); syncForm("main"); refresh("main");
        clearPresetActive(); b.classList.add("active");
      });
    });

    $("#btn-reset").addEventListener("click", function () {
      state.main = { cement: "", water: "", fine: "", coarse: "", admix: "" };
      saveState(); syncForm("main"); clearPresetActive(); refresh("main");
      $("#in-main-cement").focus();
    });

    $("#sl-water").addEventListener("input", function (e) {
      state.main.water = e.target.value; saveState(); syncForm("main"); refresh("main");
    });
    $("#sl-admix").addEventListener("input", function (e) {
      state.main.admix = e.target.value; saveState(); syncForm("main"); refresh("main");
    });

    $("#btn-density-reset").addEventListener("click", function () {
      state.density = clone(Calc.DEFAULT_DENSITY); state.air = Calc.DEFAULT_AIR;
      saveState(); renderVolume(); renderMissions();
      toast("예시 밀도와 공기량으로 되돌렸어요");
    });
    $("#volume-status").addEventListener("click", function (e) {
      if (e.target.id !== "btn-apply-1m3") return;
      var v = Calc.volumeCheck(state.main, state.density, state.air);
      if (!v.ok) return;
      MATERIALS.forEach(function (m) { state.main[m.key] = String(Calc.round(v.scaled[m.key], 1)); });
      saveState(); syncForm("main"); refresh("main");
      toast("1m³ 환산 배합을 실험 배합에 적용했어요");
    });

    $all("[data-send]").forEach(function (b) {
      b.addEventListener("click", function () {
        state[b.dataset.send] = clone(state.main); saveState(); syncForm(b.dataset.send);
        location.hash = "#compare";
        toast("배합 " + b.dataset.send + "로 보냈어요");
      });
    });
    $all("[data-load]").forEach(function (b) {
      b.addEventListener("click", function () {
        state[b.dataset.load] = clone(state.main); saveState(); syncForm(b.dataset.load); renderCompare();
      });
    });
    $("#btn-copy-ab").addEventListener("click", function () {
      state.B = clone(state.A); saveState(); syncForm("B"); renderCompare();
    });
    $("#btn-swap").addEventListener("click", function () {
      var t = state.A; state.A = state.B; state.B = t; saveState(); syncForm("A"); syncForm("B"); renderCompare();
    });
    $("#btn-compare-ai").addEventListener("click", function () {
      $('input[name="ai-target"][value="compare"]').checked = true;
    });

    $("#btn-share-main").addEventListener("click", function () {
      if (!Calc.calculate(state.main).ok) return toast("입력값에 오류가 있어 링크를 만들 수 없어요");
      copyText(shareURL({ mix: encodeMix(state.main) }, "#result"), "🔗 배합 링크를 복사했어요. 친구에게 보내 보세요!");
    });
    $("#btn-share-compare").addEventListener("click", function () {
      if (!Calc.calculate(state.A).ok || !Calc.calculate(state.B).ok) return toast("입력값에 오류가 있어 링크를 만들 수 없어요");
      copyText(shareURL({ a: encodeMix(state.A), b: encodeMix(state.B) }, "#compare"), "🔗 비교 링크를 복사했어요");
    });
    $("#btn-print").addEventListener("click", printReport);
    $("#btn-mix-exp").addEventListener("click", function () { remix("mixer-exp", this, "섞어 보기"); });
    $("#btn-mix-result").addEventListener("click", function () { clearTimeout(resultTimer); remix("mixer-result", this, "다시 섞기"); });

    $("#btn-mission-reset").addEventListener("click", function () {
      state.missions = {}; saveState(); renderMissions();
      toast("미션 기록을 초기화했어요");
    });

    $all('input[name="ai-target"]').forEach(function (r) { r.addEventListener("change", renderAISummary); });
    $("#btn-ai").addEventListener("click", requestAnalysis);

    $(".nav-toggle").addEventListener("click", function () {
      var nav = $("#nav");
      var open = nav.classList.toggle("open");
      this.setAttribute("aria-expanded", open ? "true" : "false");
    });

    window.addEventListener("hashchange", route);
  }

  loadFromURL();
  bind();
  renderMissions(); // 어느 화면으로 들어와도 미션 목록·진행도를 미리 준비
  route();
})();
