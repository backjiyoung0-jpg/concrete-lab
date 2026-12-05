/* CONCRETE LAB — 일반적 경향 해설 (규칙 기반, 코드로 생성)
 * - 비교 화면의 "일반적인 특성 차이" 설명
 * - AI 서버에 연결할 수 없을 때 보여 주는 기본 해설
 * 수치 예측(강도, 슬럼프 값)은 하지 않고, 교재 수준의 정성적 경향만 서술한다.
 */
(function (root) {
  "use strict";

  function f1(n) { return n.toFixed(1); }
  function f2(n) { return n.toFixed(2); }
  function signed(n, d) {
    var s = n.toFixed(d);
    return n > 0 ? "+" + s : s;
  }

  /** 비교 결과(ConcreteCalc.compare)를 받아 설명 항목 배열을 만든다 */
  function compareInsights(cmp) {
    var items = [];
    var a = cmp.a, b = cmp.b;
    var dwc = cmp.wcDiff;

    // 1) 물-시멘트비
    if (Math.abs(dwc) < 0.05) {
      items.push({
        title: "물-시멘트비: 두 배합이 같아요",
        calc: "A " + f1(a.wc) + "%  ·  B " + f1(b.wc) + "%",
        text: "W/C가 같으므로, 두 배합의 차이는 주로 골재 구성이나 혼화제, 전체 양에서 나옵니다."
      });
    } else {
      var higher = dwc > 0 ? "B" : "A";
      var lower = dwc > 0 ? "A" : "B";
      items.push({
        title: "물-시멘트비: " + higher + "가 " + f1(Math.abs(dwc)) + "%p 높아요",
        calc: "A " + f1(a.wc) + "%  ·  B " + f1(b.wc) + "%  (차이 " + signed(dwc, 1) + "%p)",
        text: "일반적으로 W/C가 높은 " + higher + "는 반죽이 더 묽어 다루기 쉬운 대신, 굳은 뒤 강도와 내구성이 낮아지고 " +
          "건조수축·재료분리(블리딩) 위험이 커지는 경향이 있습니다. W/C가 낮은 " + lower +
          "는 그 반대 경향을 보이지만, 물이 적은 만큼 반죽이 되직해질 수 있습니다."
      });
    }

    // 2) 혼화제
    var dad = cmp.admixPctDiff;
    if (a.values.admix === 0 && b.values.admix === 0) {
      items.push({
        title: "혼화제: 두 배합 모두 사용하지 않아요",
        calc: "A 0%  ·  B 0%",
        text: "혼화제가 없으면 작업성은 물의 양에 더 크게 좌우됩니다. 물을 늘리지 않고 작업성을 얻으려면 감수제 같은 혼화제를 고려할 수 있습니다."
      });
    } else if (Math.abs(dad) < 0.005) {
      items.push({
        title: "혼화제: 사용률이 같아요",
        calc: "A " + f2(a.admixPct) + "%  ·  B " + f2(b.admixPct) + "%",
        text: "혼화제 사용률(시멘트 대비)이 같아 혼화제로 인한 차이는 크지 않다고 볼 수 있습니다."
      });
    } else {
      var more = dad > 0 ? "B" : "A";
      items.push({
        title: "혼화제: " + more + "가 더 많이 써요",
        calc: "A " + f2(a.admixPct) + "%  ·  B " + f2(b.admixPct) + "%  (차이 " + signed(dad, 2) + "%p)",
        text: "감수제 계열이라면 일반적으로 같은 물의 양에서 작업성(유동성)이 좋아지는 경향이 있습니다. 다만 혼화제는 종류(감수제·AE제·지연제 등)에 따라 " +
          "효과가 다르고, 과다하게 쓰면 응결 지연이나 재료분리가 생길 수 있어 제조사 권장 범위를 따라야 합니다."
      });
    }

    // 3) 골재 구성
    var dfs = cmp.fineShareDiff;
    if (Math.abs(dfs) >= 0.5) {
      var moreFine = dfs > 0 ? "B" : "A";
      items.push({
        title: "골재 구성: " + moreFine + "가 잔골재 비중이 더 커요",
        calc: "잔골재 ÷ 전체 골재 (질량)  A " + f1(a.fineShare) + "%  ·  B " + f1(b.fineShare) + "%",
        text: "잔골재 비중이 커지면 반죽이 끈기 있고 마감이 쉬워지는 경향이 있지만, 골재 표면적이 늘어나 같은 작업성을 얻는 데 물이 더 필요해질 수 있습니다. " +
          "잔골재가 너무 적으면 굵은골재가 분리되기 쉬워집니다. (실제 설계에서는 부피 기준 잔골재율 s/a를 사용합니다.)"
      });
    } else {
      items.push({
        title: "골재 구성: 거의 같아요",
        calc: "잔골재 ÷ 전체 골재 (질량)  A " + f1(a.fineShare) + "%  ·  B " + f1(b.fineShare) + "%",
        text: "잔골재와 굵은골재의 비율이 비슷해 골재 구성으로 인한 차이는 작다고 볼 수 있습니다."
      });
    }

    // 4) 시멘트량 / 단위 수량
    var dc = cmp.diff.cement, dw = cmp.diff.water;
    if (Math.abs(dc) >= 0.5 || Math.abs(dw) >= 0.5) {
      var parts = [];
      if (Math.abs(dc) >= 0.5) parts.push("시멘트 " + signed(dc, 1) + "kg");
      if (Math.abs(dw) >= 0.5) parts.push("물 " + signed(dw, 1) + "kg");
      items.push({
        title: "시멘트·물의 양 (B − A)",
        calc: parts.join("  ·  "),
        text: "W/C가 같더라도 시멘트와 물을 함께 늘리면 시멘트 페이스트가 많아져, 일반적으로 수화열과 건조수축이 커지고 재료비도 늘어나는 경향이 있습니다. " +
          "W/C만이 아니라 물과 시멘트의 절대량도 함께 보는 것이 좋습니다."
      });
    }

    return items;
  }

  /** AI 서버를 쓸 수 없을 때 보여 줄 단일 배합 기본 해설 (마크다운) */
  function localAnalysis(r) {
    var x = r.values;
    var band = r.wcBand === "low" ? "낮은 편(40% 미만)" : r.wcBand === "high" ? "높은 편(60% 초과)" : "중간 범위(40~60%)";
    var md = [];
    md.push("### 1. 현재 배합의 특징");
    md.push("- 배합비(시멘트=1): **C : W : S : G = 1 : " + r.ratio.water.toFixed(2) + " : " + r.ratio.fine.toFixed(2) + " : " + r.ratio.coarse.toFixed(2) + "**");
    md.push("- 전체 재료 질량은 **" + r.total.toFixed(1) + " kg**이고, 그중 골재(잔골재+굵은골재)가 **" + (r.share.fine + r.share.coarse).toFixed(1) + "%**를 차지합니다.");
    md.push("- 잔골재는 전체 골재 질량의 **" + r.fineShare.toFixed(1) + "%**입니다.");
    md.push("### 2. 물-시멘트비가 의미하는 것");
    md.push("- 현재 W/C는 **" + r.wc.toFixed(1) + "%**로, 이 서비스의 학습용 구분에서 " + band + "에 해당합니다.");
    md.push("- 시멘트 1kg당 물 " + r.ratio.water.toFixed(2) + "kg을 넣었다는 뜻입니다.");
    md.push("- 일반적으로 W/C가 낮을수록 강도·내구성이 높아지고, 높을수록 반죽은 묽어지지만 강도가 낮아지는 경향이 있습니다.");
    md.push("### 3. 물·혼화제 변화에 따른 일반적인 경향");
    md.push("- 시멘트는 그대로 두고 **물을 늘리면** W/C가 올라가 작업성은 좋아지지만 강도·내구성은 낮아지는 경향이 있습니다.");
    md.push(x.admix > 0
      ? "- 현재 혼화제는 시멘트 대비 **" + r.admixPct.toFixed(2) + "%**입니다. 감수제라면 물을 늘리지 않고도 작업성을 높이는 데 도움이 되는 경향이 있습니다."
      : "- 현재 혼화제를 쓰지 않았습니다. 감수제를 넣으면 물을 늘리지 않고도 작업성을 높일 수 있는 경향이 있습니다.");
    md.push("### 4. 고려할 점과 주의점");
    md.push("- 계산된 W/C와 배합비만으로는 실제 압축강도나 슬럼프를 알 수 없습니다. 시험 배합으로 측정해야 합니다.");
    md.push("- 실제 설계에서는 골재의 함수 상태를 보정해 물의 양을 조정하고, 재료 밀도로 부피(1m³)를 맞춥니다.");
    md.push("- 노출 환경(동결융해, 염해 등)에 따라 W/C 상한 같은 내구성 조건이 정해지므로 해당 기준을 확인해야 합니다.");
    r.warnings.forEach(function (w) { md.push("- ⚠ " + w); });
    return md.join("\n");
  }

  function localCompareAnalysis(cmp) {
    var md = ["### 비교 요약"];
    compareInsights(cmp).forEach(function (it) {
      md.push("- **" + it.title + "** (" + it.calc + ") — " + it.text);
    });
    md.push("### 주의점");
    md.push("- 위 내용은 일반적인 경향이며, 실제 강도·슬럼프 차이는 같은 재료로 시험체를 만들어 측정해야 확인할 수 있습니다.");
    md.push("- 한 번에 한 가지 재료만 바꿔 비교하면 그 재료의 영향을 더 분명하게 알 수 있습니다.");
    return md.join("\n");
  }

  var api = { compareInsights: compareInsights, localAnalysis: localAnalysis, localCompareAnalysis: localCompareAnalysis };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.ConcreteInsight = api;
})(typeof window !== "undefined" ? window : this);
