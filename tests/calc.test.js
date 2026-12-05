// 계산 모듈 검산 테스트 — 실행: node tests/calc.test.js
const assert = require("node:assert/strict");
const Calc = require("../js/calc.js");

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} ≠ ${b}`);

// 1) 기본 배합: C350 W175 S780 G1000 Ad0
let r = Calc.calculate({ cement: 350, water: 175, fine: 780, coarse: 1000, admix: 0 });
assert.ok(r.ok);
near(r.wc, 50);                       // 175/350×100
near(r.total, 2305);
near(r.ratio.fine, 780 / 350);        // 2.2286
near(r.ratio.coarse, 1000 / 350);     // 2.8571
near(r.admixPct, 0);
near(r.fineShare, 780 / 1780 * 100); // 43.82
assert.equal(Calc.ratioText(r), "1 : 0.50 : 2.23 : 2.86");

// 2) 혼화제 3.5kg → 1%
r = Calc.calculate({ cement: "350", water: "160", fine: "790", coarse: "1005", admix: "3.5" });
near(r.admixPct, 1);
near(r.wc, 160 / 350 * 100);

// 3) 오류 처리
assert.equal(Calc.calculate({ cement: "", water: 1, fine: 1, coarse: 1, admix: 0 }).ok, false);
assert.equal(Calc.calculate({ cement: 0, water: 1, fine: 1, coarse: 1, admix: 0 }).ok, false);
assert.equal(Calc.calculate({ cement: -5, water: 1, fine: 1, coarse: 1, admix: 0 }).ok, false);
assert.equal(Calc.calculate({ cement: "abc", water: 1, fine: 1, coarse: 1, admix: 0 }).ok, false);
assert.equal(Calc.calculate({ cement: "1e3", water: 1, fine: 1, coarse: 1, admix: 0 }).ok, false);
assert.equal(Calc.calculate({ cement: 1, water: 1, fine: 1, coarse: 1, admix: -1 }).ok, false);
assert.equal(Calc.calculate({ cement: "1,000", water: 500, fine: 1, coarse: 1, admix: 0 }).wc, 50);

// 4) 비교
const c = Calc.compare(
  { cement: 350, water: 175, fine: 780, coarse: 1000, admix: 0 },
  { cement: 350, water: 210, fine: 760, coarse: 980, admix: 0 }
);
near(c.wcDiff, 10);
near(c.diff.water, 35);

console.log("calc tests passed");
