/* CONCRETE LAB — 계산 모듈
 * 모든 계산은 이 파일의 코드로만 처리한다. (AI는 계산하지 않음)
 * 브라우저(window.ConcreteCalc)와 Node(module.exports) 양쪽에서 쓸 수 있게 작성.
 */
(function (root) {
  "use strict";

  // 재료 정의 — key, 이름, 영문, 필수 여부(0 허용 여부)
  var MATERIALS = [
    { key: "cement", name: "시멘트", en: "Cement", symbol: "C", required: true },
    { key: "water", name: "물", en: "Water", symbol: "W", required: true },
    { key: "fine", name: "잔골재", en: "Fine Aggregate", symbol: "S", required: true },
    { key: "coarse", name: "굵은골재", en: "Coarse Aggregate", symbol: "G", required: true },
    { key: "admix", name: "혼화제", en: "Admixture", symbol: "Ad", required: false }
  ];

  // 학습용 W/C 구간 표시 기준 (본 서비스의 화면 표시용 구분이며, 규준값이 아님)
  var WC_BANDS = { low: 40, high: 60, min: 20, max: 80 };

  function parseValue(raw) {
    if (raw === null || raw === undefined) return { ok: false, reason: "empty" };
    var s = String(raw).trim().replace(/,/g, "");
    if (s === "") return { ok: false, reason: "empty" };
    // 숫자 형식만 허용 (지수표기·문자 혼입 차단)
    if (!/^[+-]?(\d+(\.\d*)?|\.\d+)$/.test(s)) return { ok: false, reason: "nan" };
    var n = Number(s);
    if (!isFinite(n)) return { ok: false, reason: "nan" };
    return { ok: true, value: n };
  }

  /**
   * 입력값 검증
   * @returns {{ valid: boolean, values: object, errors: object, warnings: string[] }}
   */
  function validate(input) {
    var values = {};
    var errors = {};
    MATERIALS.forEach(function (m) {
      var p = parseValue(input ? input[m.key] : undefined);
      if (!p.ok) {
        errors[m.key] = p.reason === "empty"
          ? m.name + " 값을 입력해 주세요."
          : m.name + " 값은 숫자로만 입력해 주세요.";
        return;
      }
      if (m.required && p.value <= 0) {
        errors[m.key] = m.name + " 값은 0보다 커야 합니다.";
        return;
      }
      if (!m.required && p.value < 0) {
        errors[m.key] = m.name + " 값은 0 이상이어야 합니다. (사용하지 않으면 0)";
        return;
      }
      if (p.value > 100000) {
        errors[m.key] = m.name + " 값이 너무 큽니다. (100,000kg 이하로 입력)";
        return;
      }
      values[m.key] = p.value;
    });
    return { valid: Object.keys(errors).length === 0, values: values, errors: errors };
  }

  function round(n, d) {
    var f = Math.pow(10, d);
    return Math.round((n + Number.EPSILON) * f) / f;
  }

  /**
   * 배합 계산
   * W/C(%)   = 물 ÷ 시멘트 × 100
   * 배합비    = 각 재료 ÷ 시멘트 (시멘트 = 1)
   * 혼화제율(%) = 혼화제 ÷ 시멘트 × 100
   * 잔골재 질량비(%) = 잔골재 ÷ (잔골재 + 굵은골재) × 100  ※ 참고값(질량 기준)
   */
  function calculate(input) {
    var v = validate(input);
    if (!v.valid) return { ok: false, errors: v.errors };
    var x = v.values;
    var total = x.cement + x.water + x.fine + x.coarse + x.admix;
    var wc = (x.water / x.cement) * 100;
    var ratio = {};
    var share = {};
    MATERIALS.forEach(function (m) {
      ratio[m.key] = x[m.key] / x.cement;
      share[m.key] = (x[m.key] / total) * 100;
    });
    var admixPct = (x.admix / x.cement) * 100;
    var fineShare = (x.fine / (x.fine + x.coarse)) * 100;

    var warnings = [];
    if (wc < 25) warnings.push("W/C가 25% 미만으로 매우 낮습니다. 입력값(물·시멘트)을 다시 확인해 보세요.");
    if (wc > 80) warnings.push("W/C가 80%를 넘어 매우 높습니다. 입력값(물·시멘트)을 다시 확인해 보세요.");
    if (admixPct > 5) warnings.push("혼화제가 시멘트 질량의 5%를 넘습니다. 제품마다 권장 사용량이 다르므로 제조사 기준을 확인하세요.");

    return {
      ok: true,
      values: x,
      total: total,
      wc: wc,
      wcBand: wc < WC_BANDS.low ? "low" : wc > WC_BANDS.high ? "high" : "mid",
      ratio: ratio,
      share: share,
      admixPct: admixPct,
      fineShare: fineShare,
      warnings: warnings
    };
  }

  /** 배합비 문자열: C : W : S : G = 1 : 0.50 : 2.23 : 2.86 */
  function ratioText(result) {
    var r = result.ratio;
    return "1 : " + r.water.toFixed(2) + " : " + r.fine.toFixed(2) + " : " + r.coarse.toFixed(2);
  }

  /** 두 배합 비교 (B - A) */
  function compare(a, b) {
    var ra = calculate(a);
    var rb = calculate(b);
    if (!ra.ok || !rb.ok) return { ok: false, a: ra, b: rb };
    var diff = {};
    MATERIALS.forEach(function (m) {
      diff[m.key] = rb.values[m.key] - ra.values[m.key];
    });
    return {
      ok: true,
      a: ra,
      b: rb,
      diff: diff,
      wcDiff: rb.wc - ra.wc,
      admixPctDiff: rb.admixPct - ra.admixPct,
      fineShareDiff: rb.fineShare - ra.fineShare,
      totalDiff: rb.total - ra.total
    };
  }

  // 절대용적 검토용 예시 밀도(g/cm³ = kg/L). 실제 값은 재료 시험 성적서 값을 입력해야 한다.
  var DEFAULT_DENSITY = { cement: "3.15", water: "1.00", fine: "2.60", coarse: "2.65", admix: "1.05" };
  var DEFAULT_AIR = "2.0";

  /**
   * 1m³ 부피(절대용적) 검토
   * 재료 부피(L) = 질량(kg) ÷ 밀도(kg/L)
   * 공기 부피(L) = 1000 × 공기량(%) ÷ 100   (공기량은 사용자가 정하는 가정값)
   * 합계 부피(L) = 재료 부피 합 + 공기 부피
   * 1m³ 환산 질량 = 질량 × (1000 − 공기 부피) ÷ 재료 부피 합
   */
  function volumeCheck(mixInput, densityInput, airInput) {
    var mix = calculate(mixInput);
    if (!mix.ok) return { ok: false, mixErrors: mix.errors, errors: {} };
    var errors = {};
    var density = {};
    MATERIALS.forEach(function (m) {
      var p = parseValue(densityInput ? densityInput[m.key] : undefined);
      if (!p.ok) errors[m.key] = m.name + " 밀도를 숫자로 입력해 주세요.";
      else if (p.value <= 0) errors[m.key] = m.name + " 밀도는 0보다 커야 합니다.";
      else if (p.value > 10) errors[m.key] = m.name + " 밀도가 너무 큽니다. (g/cm³ 단위로 입력)";
      else density[m.key] = p.value;
    });
    var a = parseValue(airInput);
    var air = null;
    if (!a.ok) errors.air = "공기량을 숫자로 입력해 주세요.";
    else if (a.value < 0 || a.value >= 20) errors.air = "공기량은 0 이상 20 미만(%)으로 입력해 주세요.";
    else air = a.value;
    if (Object.keys(errors).length) return { ok: false, errors: errors };

    var volume = {};
    var matSum = 0;
    MATERIALS.forEach(function (m) {
      volume[m.key] = mix.values[m.key] / density[m.key];
      matSum += volume[m.key];
    });
    var airL = 1000 * air / 100;
    var total = matSum + airL;
    var factor = (1000 - airL) / matSum;
    var scaled = {};
    MATERIALS.forEach(function (m) { scaled[m.key] = mix.values[m.key] * factor; });
    return {
      ok: true,
      mix: mix,
      density: density,
      air: air,
      volume: volume,
      materialVolume: matSum,
      airVolume: airL,
      totalVolume: total,
      diff: total - 1000,
      factor: factor,
      scaled: scaled
    };
  }

  var api = {
    MATERIALS: MATERIALS,
    WC_BANDS: WC_BANDS,
    DEFAULT_DENSITY: DEFAULT_DENSITY,
    DEFAULT_AIR: DEFAULT_AIR,
    volumeCheck: volumeCheck,
    parseValue: parseValue,
    validate: validate,
    calculate: calculate,
    compare: compare,
    ratioText: ratioText,
    round: round
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ConcreteCalc = api;
})(typeof window !== "undefined" ? window : this);
