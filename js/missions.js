/* CONCRETE LAB — 실험 미션
 * 각 미션의 달성 여부는 calc.js의 계산 결과로만 판정한다.
 * check(r, v): r = Calc.calculate 결과(ok), v = Calc.volumeCheck 결과(ok가 아닐 수 있음)
 */
(function (root) {
  "use strict";

  var MISSIONS = [
    {
      id: "wc45",
      title: "W/C를 45%로 맞춰 보세요",
      goal: "물-시멘트비 44.5% 이상 45.5% 미만",
      hint: "시멘트 350kg이라면 물은 350 × 0.45 = 약 157kg입니다.",
      learn: "W/C를 낮추면 일반적으로 강도·내구성 측면에서 유리해지는 경향이 있지만, 물이 줄어 반죽이 되직해집니다. 그래서 낮은 W/C 배합에는 감수제를 함께 쓰는 경우가 많습니다.",
      check: function (r) { return r.wc >= 44.5 && r.wc < 45.5; },
      progress: function (r) { return "현재 W/C " + r.wc.toFixed(1) + "%"; }
    },
    {
      id: "admix1",
      title: "혼화제를 시멘트의 1%만큼 넣어 보세요",
      goal: "혼화제 사용률 0.95% 이상 1.05% 미만",
      hint: "혼화제(kg) = 시멘트(kg) × 0.01 입니다.",
      learn: "혼화제는 시멘트 질량에 대한 비율로 관리합니다. 아주 적은 양이지만 작업성·공기량·응결 시간에 영향을 줄 수 있어 제조사 권장 범위를 지킵니다.",
      check: function (r) { return r.admixPct >= 0.95 && r.admixPct < 1.05; },
      progress: function (r) { return "현재 " + r.admixPct.toFixed(2) + "%"; }
    },
    {
      id: "keepwc",
      title: "W/C 50%를 유지한 채 시멘트를 400kg으로 늘려 보세요",
      goal: "시멘트 400kg, W/C 49.5% 이상 50.5% 미만",
      hint: "W/C를 유지하려면 시멘트를 늘린 만큼 물도 같은 비율로 늘려야 합니다.",
      learn: "W/C가 같아도 시멘트와 물의 절대량이 늘면 시멘트 페이스트가 많아져, 일반적으로 수화열과 건조수축이 커지는 경향이 있습니다. W/C와 함께 단위 수량·단위 시멘트량도 봐야 하는 이유입니다.",
      check: function (r) { return Math.abs(r.values.cement - 400) < 0.01 && r.wc >= 49.5 && r.wc < 50.5; },
      progress: function (r) { return "시멘트 " + r.values.cement + "kg · W/C " + r.wc.toFixed(1) + "%"; }
    },
    {
      id: "fine40",
      title: "잔골재 비율을 40~42%로 조절해 보세요",
      goal: "잔골재 ÷ 전체 골재(질량) 40% 이상 42% 미만",
      hint: "잔골재를 줄이고 굵은골재를 늘려 보세요. 전체 골재량은 비슷하게 유지하면 좋습니다.",
      learn: "잔골재 비율이 낮아지면 같은 작업성을 얻는 데 필요한 물이 줄어드는 경향이 있지만, 너무 낮으면 굵은골재가 분리되기 쉽습니다. 실제 설계에서는 부피 기준 잔골재율(s/a)을 씁니다.",
      check: function (r) { return r.fineShare >= 40 && r.fineShare < 42; },
      progress: function (r) { return "현재 " + r.fineShare.toFixed(1) + "%"; }
    },
    {
      id: "volume1m3",
      title: "배합 부피를 정확히 1m³로 맞춰 보세요",
      goal: "MIX RESULT의 1m³ 부피 검토 합계 995L 이상 1,005L 이하",
      hint: "결과 화면의 '1m³ 환산' 열 값을 입력칸에 그대로 옮겨 적어 보세요.",
      learn: "배합표는 보통 1m³ 기준으로 씁니다. 재료 부피(질량 ÷ 밀도)와 공기량의 합이 1,000L가 되도록 맞추는 방법을 절대용적법이라고 합니다.",
      check: function (r, v) { return !!(v && v.ok && Math.abs(v.diff) <= 5); },
      progress: function (r, v) { return v && v.ok ? "현재 " + v.totalVolume.toFixed(1) + "L" : "부피 검토 입력 확인 필요"; }
    }
  ];

  var api = { MISSIONS: MISSIONS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ConcreteMissions = api;
})(typeof window !== "undefined" ? window : this);
