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

// 5) 1m³ 절대용적 검토
const v = Calc.volumeCheck(
  { cement: 350, water: 175, fine: 780, coarse: 1000, admix: 0 },
  { cement: "3.15", water: "1.00", fine: "2.60", coarse: "2.65", admix: "1.05" },
  "2.0"
);
assert.ok(v.ok);
near(v.volume.cement, 350 / 3.15);    // 111.11 L
near(v.volume.fine, 300);             // 780 / 2.6
near(v.airVolume, 20);
const matSum = 350 / 3.15 + 175 + 300 + 1000 / 2.65;
near(v.materialVolume, matSum);
near(v.totalVolume, matSum + 20);
near(v.scaled.cement, 350 * (980 / matSum));
// 환산 배합은 W/C를 바꾸지 않는다
near(v.scaled.water / v.scaled.cement, 0.5);
// 밀도·공기량 오류
assert.equal(Calc.volumeCheck({ cement: 350, water: 175, fine: 780, coarse: 1000, admix: 0 }, { cement: "0", water: "1", fine: "2.6", coarse: "2.65", admix: "1" }, "2").ok, false);
assert.equal(Calc.volumeCheck({ cement: 350, water: 175, fine: 780, coarse: 1000, admix: 0 }, Calc.DEFAULT_DENSITY, "25").ok, false);

// 6) 실험 미션 판정
const { MISSIONS } = require("../js/missions.js");
const byId = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));
const std = Calc.calculate({ cement: 350, water: 175, fine: 780, coarse: 1000, admix: 0 });
assert.equal(MISSIONS.filter((m) => m.check(std, null)).length, 0); // 기본 배합은 아무 미션도 자동 달성하지 않음
assert.ok(byId.wc45.check(Calc.calculate({ cement: 350, water: 157.5, fine: 780, coarse: 1000, admix: 0 })));
assert.ok(byId.admix1.check(Calc.calculate({ cement: 350, water: 175, fine: 780, coarse: 1000, admix: 3.5 })));
assert.ok(byId.keepwc.check(Calc.calculate({ cement: 400, water: 200, fine: 780, coarse: 1000, admix: 0 })));
assert.ok(!byId.keepwc.check(Calc.calculate({ cement: 400, water: 175, fine: 780, coarse: 1000, admix: 0 })));
assert.ok(byId.fine40.check(Calc.calculate({ cement: 350, water: 175, fine: 720, coarse: 1060, admix: 0 }))); // 40.4%
assert.ok(byId.volume1m3.check(std, { ok: true, diff: 3 }));
assert.ok(!byId.volume1m3.check(std, { ok: true, diff: -34 }));

console.log("calc tests passed");
