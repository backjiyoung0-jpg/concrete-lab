/* CONCRETE LAB — 화면 동작 */
(function () {
  "use strict";

  var Calc = window.ConcreteCalc;
  var Insight = window.ConcreteInsight;
  var MATERIALS = Calc.MATERIALS;
  var STORAGE_KEY = "concretelab:v1";
  var AI_COOLDOWN_MS = 15000;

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
  var state = loadState();

  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function defaultState() {
    return { main: clone(PRESETS.standard), A: clone(PRESETS.standard), B: clone(PRESETS.highWater) };
  }
  function loadState() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var s = JSON.parse(raw);
        if (s && s.main && s.A && s.B) return s;
      }
    } catch (e) { /* 저장소를 쓸 수 없으면 기본값 사용 */ }
    return defaultState();
  }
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

  // ---------------- gauge ----------------
  function gaugeHTML(wc, variant) {
    var B = Calc.WC_BANDS;
    var span = B.max - B.min;
    var pLow = ((B.low - B.min) / span) * 100;
    var pMid = ((B.high - B.low) / span) * 100;
    var pHigh = 100 - pLow - pMid;
    var marker = "";
    if (wc !== null && isFinite(wc)) {
      var pos = Math.max(0, Math.min(100, ((wc - B.min) / span) * 100));
      var label = fmt(wc, 1) + "%" + (wc < B.min ? " ◀" : wc > B.max ? " ▶" : "");
      marker = '<div class="gauge-marker' + (variant === "B" ? " is-b" : "") + '" style="left:' + pos + '%"><span class="bubble">' + label + '</span><span class="stem"></span></div>';
    }
    return '<div class="gauge"><div class="gauge-outer">' + marker +
      '<div class="gauge-track" role="img" aria-label="물-시멘트비 ' + (wc !== null ? fmt(wc, 1) + "%" : "계산 불가") + '">' +
      '<div class="gauge-zone low" style="width:' + pLow + '%"></div>' +
      '<div class="gauge-zone mid" style="width:' + pMid + '%"></div>' +
      '<div class="gauge-zone high" style="width:' + pHigh + '%"></div></div></div>' +
      '<div class="gauge-scale"><span>' + B.min + '%</span><span>30</span><span>' + B.low + '</span><span>50</span><span>' + B.high + '</span><span>70</span><span>' + B.max + '%</span></div>' +
      (variant === "full" ?
        '<div class="gauge-legend"><span><i style="background:#d6dfec"></i>낮음 (&lt;40%)</span><span><i style="background:#e9e3d4"></i>중간 (40~60%)</span><span><i style="background:#efd9cf"></i>높음 (&gt;60%)</span></div>' +
        '<p class="gauge-note">※ 구간은 학습을 돕기 위한 본 서비스의 표시 기준이며, 설계 규준값이 아닙니다.</p>' : "") +
      "</div>";
  }

  // ---------------- cards ----------------
  function statCard(label, value, unit, sub, primary) {
    var empty = value === null;
    return '<div class="stat' + (primary ? " primary" : "") + (empty ? " is-empty" : "") + '">' +
      '<div class="stat-label">' + label + '</div>' +
      '<div class="stat-value">' + (empty ? "—" : value + (unit ? "<small>" + unit + "</small>" : "")) + '</div>' +
      (sub ? '<div class="stat-sub">' + sub + '</div>' : "") + '</div>';
  }

  function cardsHTML(r, wide) {
    var ok = r && r.ok;
    var html = statCard("물-시멘트비 (W/C)", ok ? fmt(r.wc, 1) : null, "%", "물 ÷ 시멘트 × 100", true) +
      statCard("전체 재료 질량", ok ? fmt(r.total, 1) : null, "kg", "5가지 재료의 합") +
      statCard("혼화제 사용률", ok ? fmt(r.admixPct, 2) : null, "%", "혼화제 ÷ 시멘트 × 100") +
      statCard("잔골재 질량비", ok ? fmt(r.fineShare, 1) : null, "%", "잔골재 ÷ 전체 골재 (참고)");
    return html;
  }

  function ratioHTML(r) {
    if (!r.ok) return '<p class="muted">입력값을 확인하면 배합비가 표시됩니다.</p>';
    var max = Math.max(r.ratio.water, r.ratio.fine, r.ratio.coarse, 1);
    var bars = MATERIALS.map(function (m) {
      var v = r.ratio[m.key];
      var w = Math.max(v > 0 ? 1.5 : 0, (v / max) * 100);
      return '<div class="ratio-bar"><span>' + esc(m.name) + '</span><div class="track"><div class="fill" style="width:' + w + "%;background:" + COLORS[m.key] + '"></div></div><span class="num">' + fmt(v, m.key === "admix" ? 3 : 2) + "</span></div>";
    }).join("");
    return '<div class="ratio-line">C : W : S : G</div><div class="ratio-main">' + Calc.ratioText(r) + "</div>" +
      '<div class="ratio-bars">' + bars + "</div>";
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
        datasets: [{ data: [0, 0, 0, 0, 0], backgroundColor: MATERIALS.map(function (m) { return COLORS[m.key]; }), borderColor: "#fff", borderWidth: 2 }]
      },
      options: {
        responsive: true, maintainAspectRatio: false, cutout: "55%",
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
  function renderExperiment() {
    var r = Calc.calculate(state.main);
    showErrors("main", r.ok ? null : r.errors);
    $("#cards-main").innerHTML = cardsHTML(r);
    $("#ratio-main").innerHTML = ratioHTML(r);
    $("#gauge-main-mini").innerHTML = gaugeHTML(r.ok ? r.wc : null, "full");
    $("#warn-main").innerHTML = r.ok ? warningsHTML(r) :
      '<div class="alert"><b>입력값을 확인해 주세요.</b> 잘못된 값이 있어 계산하지 않았습니다.</div>';
  }

  // ---------------- render: result ----------------
  function renderResult() {
    var r = Calc.calculate(state.main);
    $("#result-empty").hidden = r.ok;
    $("#result-body").hidden = !r.ok;
    if (!r.ok) return;

    $("#cards-result").innerHTML = cardsHTML(r, true);
    $("#gauge-result").innerHTML = gaugeHTML(r.wc, "full");
    $("#wc-explain").innerHTML = wcExplainHTML(r);

    var rows = MATERIALS.map(function (m) {
      return "<tr><td><span class='swatch' style='background:" + COLORS[m.key] + "'></span>" + esc(m.name) + "</td>" +
        "<td>" + fmt(r.values[m.key], 1) + "</td><td>" + fmt(r.ratio[m.key], m.key === "admix" ? 3 : 2) + "</td><td>" + fmt(r.share[m.key], 1) + "%</td></tr>";
    }).join("");
    $("#table-result").innerHTML = "<thead><tr><th>재료</th><th>질량 (kg)</th><th>배합비 (시멘트=1)</th><th>질량 구성비</th></tr></thead>" +
      "<tbody>" + rows + "</tbody><tfoot><tr><td>합계</td><td>" + fmt(r.total, 1) + "</td><td>—</td><td>100.0%</td></tr></tfoot>";

    // sliders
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
    $("#gauge-A").innerHTML = gaugeHTML(ra.wc, "A");
    $("#gauge-B").innerHTML = gaugeHTML(rb.wc, "B");

    // table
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

    // explain
    $("#compare-explain").innerHTML = Insight.compareInsights(cmp).map(function (it) {
      return '<div class="explain-item"><h4>' + esc(it.title) + '</h4><p class="calc">' + esc(it.calc) + "</p><p>" + esc(it.text) + "</p></div>";
    }).join("");

    // charts (보이는 상태에서만 생성)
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

  // ---------------- render: AI summary ----------------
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

  // ---------------- AI request ----------------
  var lastAI = 0;
  var aiBusy = false;
  var cooldownTimer = null;

  function updateAIButton() {
    var btn = $("#btn-ai");
    var remain = Math.ceil((lastAI + AI_COOLDOWN_MS - Date.now()) / 1000);
    btn.disabled = aiBusy || btn.dataset.blocked === "1" || remain > 0;
    $("#ai-cooldown").textContent = aiBusy ? "" : remain > 0 ? remain + "초 후에 다시 요청할 수 있어요. (사용량 보호를 위한 연속 요청 제한)" : "";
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

  function showAIResult(md, source, note) {
    var badge = $("#ai-source");
    badge.hidden = false;
    badge.className = "source-badge" + (source === "ai" ? "" : " local");
    badge.textContent = source === "ai" ? "AI 해설 · Claude" : "기본 해설 · 코드 생성";
    $("#ai-output").innerHTML = (note ? '<div class="alert warn">' + esc(note) + "</div>" : "") + renderMarkdown(md) +
      '<p class="hint">※ 계산값(W/C, 배합비 등)은 코드로 계산한 값이며, 해설의 경향 설명은 일반론입니다. 실제 강도·슬럼프는 시험으로 확인해야 합니다.</p>';
  }

  function localFallback(target, reason) {
    var md;
    if (target === "main") md = Insight.localAnalysis(Calc.calculate(state.main));
    else md = Insight.localCompareAnalysis(Calc.compare(state.A, state.B));
    showAIResult(md, "local", reason + " 대신 코드로 만든 기본 해설을 보여 드립니다.");
  }

  function requestAI() {
    var btn = $("#btn-ai");
    if (btn.disabled) return;
    var target = aiTarget();
    var payload = target === "main" ? { mode: "single", mix: state.main } : { mode: "compare", a: state.A, b: state.B };

    aiBusy = true;
    lastAI = Date.now();
    updateAIButton();
    $("#ai-source").hidden = true;
    $("#ai-output").innerHTML = '<div class="loading"><span class="spinner"></span> AI가 배합을 분석하고 있어요… (10~30초 정도 걸릴 수 있어요)</div>';

    if (location.protocol === "file:") {
      aiBusy = false; updateAIButton();
      localFallback(target, "로컬 파일로 열어 AI 서버에 연결할 수 없습니다.");
      return;
    }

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
      if (o.res.ok && o.data && o.data.text) showAIResult(o.data.text, "ai");
      else localFallback(target, (o.data && o.data.error) ? "AI 분석을 받지 못했습니다(" + o.data.error + ")." : "AI 서버에 연결하지 못했습니다.");
    }).catch(function () {
      localFallback(target, "AI 서버에 연결하지 못했습니다.");
    }).then(function () {
      clearTimeout(timeout);
      aiBusy = false;
      updateAIButton();
    });
  }

  // ---------------- refresh ----------------
  function refresh(which) {
    if (which === "main" || !which) { renderExperiment(); if (currentRoute === "result") renderResult(); }
    if (which === "A" || which === "B" || !which) { if (currentRoute === "compare") renderCompare(); else { showErrors("A", Calc.calculate(state.A).errors); showErrors("B", Calc.calculate(state.B).errors); } }
    if (currentRoute === "ai") renderAISummary();
  }

  // ---------------- routing ----------------
  var ROUTES = ["home", "experiment", "result", "compare", "ai"];
  var currentRoute = "home";

  function route() {
    var r = (location.hash || "#home").slice(1);
    if (ROUTES.indexOf(r) < 0) r = "home";
    currentRoute = r;
    $all(".page").forEach(function (p) { p.hidden = p.dataset.page !== r; });
    $all(".nav a").forEach(function (a) { a.classList.toggle("active", a.dataset.route === r); });
    $("#nav").classList.remove("open");
    $(".nav-toggle").setAttribute("aria-expanded", "false");
    if (r === "experiment") renderExperiment();
    if (r === "result") renderResult();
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

    $all("[data-send]").forEach(function (b) {
      b.addEventListener("click", function () {
        state[b.dataset.send] = clone(state.main); saveState(); syncForm(b.dataset.send);
        location.hash = "#compare";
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
      var radio = $('input[name="ai-target"][value="compare"]'); radio.checked = true;
    });

    $all('input[name="ai-target"]').forEach(function (r) { r.addEventListener("change", renderAISummary); });
    $("#btn-ai").addEventListener("click", requestAI);

    $(".nav-toggle").addEventListener("click", function () {
      var nav = $("#nav");
      var open = nav.classList.toggle("open");
      this.setAttribute("aria-expanded", open ? "true" : "false");
    });

    window.addEventListener("hashchange", route);
  }

  bind();
  route();
})();
