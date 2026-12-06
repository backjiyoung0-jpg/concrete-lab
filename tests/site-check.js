// 실제 배포 사이트 자동 점검 + 화면 캡처
// 실행: node tests/site-check.js [사이트 주소]
//  - 브라우저(Edge/Chrome)를 화면 없이(headless) 띄워 실제 사이트를 사용자처럼 조작하고 결과를 확인한다.
//  - 결과: docs/CHECK.md (점검표), docs/screenshots/*.png (화면 캡처), 움직임 프레임(scratch → GIF 변환용)
// 외부 패키지 없이 Node 내장 fetch·WebSocket과 브라우저 개발자 프로토콜(CDP)만 사용한다.
"use strict";
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const SITE = (process.argv[2] || "https://concrete-lab-three.vercel.app").replace(/\/$/, "");
const ROOT = path.join(__dirname, "..");
const SHOTS = path.join(ROOT, "docs", "screenshots");
const FRAMES = process.env.FRAMES_DIR || path.join(os.tmpdir(), "concrete-lab-frames");
const PORT = 9333;
const BROWSERS = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
];
const ROUTES = [
  ["home", "HOME"], ["experiment", "MIX EXPERIMENT"], ["result", "MIX RESULT"],
  ["compare", "MIX COMPARE"], ["ai", "AI ANALYSIS"]
];
const VIEWPORTS = [
  { name: "pc", label: "PC 1280×800", width: 1280, height: 800, mobile: false },
  { name: "mobile", label: "모바일 375×812", width: 375, height: 812, mobile: true }
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = []; // { group, name, ok, detail }
function check(group, name, ok, detail) {
  results.push({ group, name, ok: !!ok, detail: detail == null ? "" : String(detail) });
  console.log((ok ? "  ✓ " : "  ✗ ") + group + " · " + name + (detail ? " — " + detail : ""));
}

// ---------------- CDP 연결 ----------------
async function launchBrowser() {
  const exe = BROWSERS.find((p) => fs.existsSync(p));
  if (!exe) throw new Error("Edge 또는 Chrome을 찾을 수 없습니다");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cl-profile-"));
  const proc = spawn(exe, [
    "--headless=new", "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile,
    "--no-first-run", "--no-default-browser-check", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows", "--hide-scrollbars", "--lang=ko-KR", "about:blank"
  ], { stdio: "ignore" });
  for (let i = 0; i < 50; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) return { proc, profile, exe, ws: page.webSocketDebuggerUrl };
    } catch (e) { /* 아직 시작 중 */ }
    await sleep(200);
  }
  proc.kill();
  throw new Error("브라우저 연결 실패");
}

function connect(url) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    let id = 0;
    const pending = new Map();
    const listeners = [];
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && pending.has(msg.id)) {
        const { res, rej } = pending.get(msg.id);
        pending.delete(msg.id);
        msg.error ? rej(new Error(msg.error.message)) : res(msg.result);
      } else if (msg.method) listeners.forEach((fn) => fn(msg));
    };
    ws.onerror = reject;
    ws.onopen = () => resolve({
      send(method, params) {
        return new Promise((res, rej) => { const i = ++id; pending.set(i, { res, rej }); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
      },
      on(fn) { listeners.push(fn); },
      close() { ws.close(); }
    });
  });
}

async function main() {
  fs.mkdirSync(SHOTS, { recursive: true });
  fs.rmSync(FRAMES, { recursive: true, force: true });
  fs.mkdirSync(FRAMES, { recursive: true });
  const started = new Date();
  console.log("점검 대상: " + SITE);

  // ---------------- 1. 서버 응답 점검 ----------------
  const files = ["/", "/css/style.css", "/js/calc.js", "/js/insight.js", "/js/missions.js", "/js/mixer.js", "/js/app.js"];
  for (const f of files) {
    const t0 = Date.now();
    const r = await fetch(SITE + f, { headers: { "Cache-Control": "no-cache" } });
    const ms = Date.now() - t0;
    check("서버 응답", f, r.status === 200, `HTTP ${r.status} · ${ms}ms`);
  }
  {
    const r = await fetch(SITE + "/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" });
    const data = await r.json().catch(() => ({}));
    check("서버 응답", "/api/analyze (AI 서버 함수)", r.status === 200 || r.status === 400,
      `HTTP ${r.status} — ${data.fallback === "rules" ? "AI 미연결(무료 운영) → 규칙 기반 해설 사용 안내, 정상" : (data.error || "응답 확인")}`);
    const g = await fetch(SITE + "/api/analyze");
    check("서버 응답", "AI 서버 함수 GET 차단", g.status === 405, `HTTP ${g.status}`);
  }
  {
    const r = await fetch("https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.min.js", { method: "HEAD" });
    check("서버 응답", "Chart.js CDN", r.status === 200, `HTTP ${r.status}`);
  }
  {
    const html = await (await fetch(SITE + "/")).text();
    check("보안", "페이지 소스에 API 키 문자열 없음", !/sk-ant-/.test(html), "sk-ant- 검색 0건");
  }

  // ---------------- 2. 브라우저 점검 ----------------
  const b = await launchBrowser();
  console.log("브라우저: " + path.basename(b.exe));
  const cdp = await connect(b.ws);
  const errors = [];
  cdp.on((m) => {
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
    if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(m.params.args.map((a) => a.value || a.description).join(" "));
    if (m.method === "Log.entryAdded" && m.params.entry.level === "error") errors.push(m.params.entry.text + " " + (m.params.entry.url || ""));
  });
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Log.enable");

  const evaluate = async (expr) => {
    const r = await cdp.send("Runtime.evaluate", { expression: `(async () => { ${expr} })()`, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const navigate = async (url) => {
    let loaded;
    const p = new Promise((res) => { loaded = res; });
    const fn = (m) => { if (m.method === "Page.loadEventFired") loaded(); };
    cdp.on(fn);
    await cdp.send("Page.navigate", { url });
    await Promise.race([p, sleep(15000)]);
    await sleep(1200);
  };
  const setViewport = (vp) => cdp.send("Emulation.setDeviceMetricsOverride", { width: vp.width, height: vp.height, deviceScaleFactor: 1, mobile: vp.mobile });
  const setMotion = (reduce) => cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: reduce ? "reduce" : "no-preference" }] });
  const shot = async (file, clip) => {
    const params = { format: "png", captureBeyondViewport: !clip };
    if (clip) params.clip = Object.assign({ scale: 1 }, clip);
    else {
      const h = await evaluate("return Math.ceil(document.documentElement.scrollHeight)");
      const w = await evaluate("return document.documentElement.clientWidth");
      params.clip = { x: 0, y: 0, width: w, height: Math.min(h, 12000), scale: 1 };
    }
    const r = await cdp.send("Page.captureScreenshot", params);
    fs.writeFileSync(file, Buffer.from(r.data, "base64"));
  };
  const fill = (which, mix) => evaluate(`
    const mix = ${JSON.stringify(mix)};
    for (const k in mix) { const i = document.querySelector('#in-${which}-' + k); i.value = mix[k]; i.dispatchEvent(new Event('input', { bubbles: true })); }
    await new Promise(r => setTimeout(r, 400)); return true;`);
  const go = async (route) => { await evaluate(`location.hash = '#${route}'; await new Promise(r => setTimeout(r, 900)); return true;`); };

  // ---- 2-1. 화면별 표시·가로 넘침·오류 (PC, 모바일) ----
  await setMotion(true); // 캡처가 애니메이션 도중에 찍히지 않도록
  for (const vp of VIEWPORTS) {
    await setViewport(vp);
    await navigate(SITE + "/");
    await fill("main", { cement: "350", water: "175", fine: "780", coarse: "1000", admix: "3.5" });
    for (const [route, label] of ROUTES) {
      errors.length = 0;
      await go(route);
      if (route === "ai") { await evaluate("document.querySelector('#btn-ai').click(); await new Promise(r => setTimeout(r, 2500)); return true;"); }
      await evaluate("window.scrollTo(0, 0); return true;");
      const info = await evaluate(`
        const p = document.querySelector('#page-${route}');
        return { visible: !!p && !p.hidden, sw: document.documentElement.scrollWidth, iw: window.innerWidth };`);
      check(vp.label, label + " 화면 표시", info.visible, "");
      check(vp.label, label + " 가로 넘침 없음", info.sw <= info.iw, `문서 폭 ${info.sw}px / 화면 폭 ${info.iw}px`);
      check(vp.label, label + " 오류 없음", errors.length === 0, errors.length ? errors.slice(0, 2).join(" | ") : "콘솔 오류 0건");
      await shot(path.join(SHOTS, `${vp.name}-${ROUTES.findIndex((r) => r[0] === route) + 1}-${route}.png`));
      if (vp.mobile) { // 휴대폰 첫 화면 크기 캡처 (요약 표용)
        const r = await cdp.send("Page.captureScreenshot", { format: "png", clip: { x: 0, y: 0, width: vp.width, height: vp.height, scale: 1 } });
        fs.writeFileSync(path.join(SHOTS, `phone-${ROUTES.findIndex((r) => r[0] === route) + 1}-${route}.png`), Buffer.from(r.data, "base64"));
      }
    }
  }

  // ---- 2-2. 기능 점검 (PC) ----
  const pc = VIEWPORTS[0];
  await setViewport(pc);
  await navigate(SITE + "/#experiment");
  const G = "기능";

  await fill("main", { cement: "350", water: "175", fine: "780", coarse: "1000", admix: "0" });
  let v = await evaluate("return { cards: document.querySelector('#cards-main').innerText, ratio: document.querySelector('#ratio-main').innerText };");
  check(G, "기본 배합 W/C 계산 (C350·W175)", /50\.0/.test(v.cards), "화면 W/C 50.0% · 손계산 175 ÷ 350 × 100 = 50.0%");
  check(G, "배합비 표시", /1 : 0\.50 : 2\.23 : 2\.86/.test(v.ratio), "1 : 0.50 : 2.23 : 2.86 (손계산 일치)");
  check(G, "전체 질량 합계", /2,305/.test(v.cards), "2,305kg (350+175+780+1000)");

  await fill("main", { admix: "3.5" });
  v = await evaluate("return document.querySelector('#cards-main').innerText;");
  check(G, "혼화제 사용률", /1\.00/.test(v), "3.5 ÷ 350 × 100 = 1.00%");

  for (const bad of ["", "0", "-5", "abc", "1e3"]) {
    await fill("main", { cement: bad });
    v = await evaluate("const e = document.querySelector('#in-main-cement-err'); return { shown: !e.hidden, msg: e.textContent };");
    check(G, `잘못된 입력 차단: 시멘트 "${bad}"`, v.shown, v.msg);
  }
  await fill("main", { cement: "350", water: "175", fine: "780", coarse: "1000", admix: "0" });

  // 프리셋 버튼
  v = await evaluate("document.querySelector('[data-preset=\"lowWater\"]').click(); await new Promise(r => setTimeout(r, 400)); return document.querySelector('#in-main-water').value;");
  check(G, "예시 배합 버튼(물 적게)", v !== "175", "물 " + v + "kg로 변경");
  await fill("main", { cement: "350", water: "175", fine: "780", coarse: "1000", admix: "0" });

  // 믹서 애니메이션이 그려지는지 (캔버스 픽셀)
  v = await evaluate(`
    const c = document.querySelector('#mixer-exp'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let n = 0; for (let i = 3; i < d.length; i += 16) if (d[i] > 0) n++;
    return { n, legend: document.querySelector('#mixer-legend-exp').innerText.replace(/\\n/g, ' ') };`);
  check(G, "배합 시뮬레이션(믹서) 그림", v.n > 1000, "범례: " + v.legend);

  // 결과 화면: 부피 검토, 슬라이더 연동
  await go("result");
  v = await evaluate("return document.querySelector('#volume-card').innerText;");
  check(G, "1m³ 부피 검토(절대용적)", /983\.5/.test(v), "111.1 + 175.0 + 300.0 + 377.4 + 공기 20.0 = 983.5L");
  v = await evaluate(`
    const s = document.querySelector('#sl-water'); s.value = 140; s.dispatchEvent(new Event('input', { bubbles: true }));
    await new Promise(r => setTimeout(r, 500));
    return { wc: document.querySelector('#cards-result').innerText, input: document.querySelector('#in-main-water').value };`);
  check(G, "물 슬라이더 → W/C 즉시 갱신", /40\.0/.test(v.wc) && v.input === "140", "물 140kg → W/C 40.0%, 입력칸도 140");
  v = await evaluate(`
    const b = document.querySelector('#btn-apply-1m3'); if (!b) return null; b.click(); await new Promise(r => setTimeout(r, 600));
    return document.querySelector('#volume-card').innerText;`);
  check(G, "1m³ 환산 적용 버튼", v && /1,000|999\.\d|1000/.test(v), "적용 후 합계가 1,000L 근처");
  await fill("main", { cement: "350", water: "175", fine: "780", coarse: "1000", admix: "0" });

  // 비교 화면
  await fill("A", { cement: "350", water: "175", fine: "780", coarse: "1000", admix: "0" });
  await fill("B", { cement: "350", water: "210", fine: "760", coarse: "980", admix: "0" });
  await go("compare");
  v = await evaluate("return { body: !document.querySelector('#compare-body').hidden, text: document.querySelector('#compare-explain').innerText, table: document.querySelector('#table-compare').innerText };");
  check(G, "배합 A·B 비교", v.body && /\+?10\.0/.test(v.table + v.text), "W/C 차이 +10.0%p (50.0 → 60.0)");
  v = await evaluate("document.querySelector('#btn-swap').click(); await new Promise(r => setTimeout(r, 300)); return document.querySelector('#in-A-water').value;");
  check(G, "A ↔ B 바꾸기 버튼", v === "210", "A의 물 → 210kg");

  // AI 화면
  await go("ai");
  v = await evaluate(`document.querySelector('#btn-ai').click(); await new Promise(r => setTimeout(r, 3000));
    return { src: document.querySelector('#ai-source').innerText, out: document.querySelector('#ai-output').innerText };`);
  check(G, "AI ANALYSIS 해설 표시", v.out.length > 100, "해설 " + v.out.length + "자 · 출처 표시: " + v.src.replace(/\n/g, " "));
  check(G, "해설에 강도·슬럼프 예측 수치 없음", !/\d+(\.\d+)?\s*(MPa|mm)/.test(v.out), "MPa·mm 숫자 0건");

  // 링크 공유
  await navigate(SITE + "/?mix=400_200_760_990_4#result");
  v = await evaluate("return { c: document.querySelector('#in-main-cement').value, url: location.search, wc: document.querySelector('#cards-result').innerText };");
  check(G, "공유 링크로 배합 불러오기", v.c === "400" && v.url === "" && /50\.0/.test(v.wc), "시멘트 400kg · W/C 50.0% · 주소 정리됨");

  // 메뉴 이동, 모바일 메뉴
  v = await evaluate(`
    const out = [];
    for (const a of document.querySelectorAll('.nav a')) { a.click(); await new Promise(r => setTimeout(r, 300)); out.push(!document.querySelector('#page-' + a.dataset.route).hidden); }
    return out;`);
  check(G, "상단 메뉴 5개 이동", v.length === 5 && v.every(Boolean), v.filter(Boolean).length + " / 5");
  await setViewport(VIEWPORTS[1]);
  v = await evaluate("document.querySelector('.nav-toggle').click(); await new Promise(r => setTimeout(r, 300)); return document.querySelector('#nav').classList.contains('open');");
  check(G, "모바일 메뉴 열기", v, "");
  await setViewport(pc);

  // ---- 2-3. 움직임 프레임 (GIF용) ----
  await setMotion(false);
  // 믹서 캔버스를 페이지 안에서 일정 간격으로 찍어 프레임으로 저장 → GIF 변환은 별도 스크립트
  const frames = async (name, ms, canvasSel, actionJs) => {
    const dir = path.join(FRAMES, name);
    fs.mkdirSync(dir, { recursive: true });
    const out = await evaluate(`
      const c = document.querySelector('${canvasSel}');
      c.scrollIntoView({ block: 'center', behavior: 'instant' });
      await new Promise(r => setTimeout(r, 300));
      const shots = [], t0 = performance.now();
      setTimeout(() => { ${actionJs} }, 400);
      while (performance.now() - t0 < ${ms}) {
        shots.push([Math.round(performance.now() - t0), c.toDataURL('image/png')]);
        await new Promise(r => setTimeout(r, 60));
      }
      return shots;`);
    out.forEach(([t, url], i) => fs.writeFileSync(path.join(dir, String(i).padStart(3, "0") + ".png"), Buffer.from(url.split(",")[1], "base64")));
    fs.writeFileSync(path.join(dir, "times.json"), JSON.stringify(out.map((o) => o[0])));
  };

  await setViewport({ width: 900, height: 800, mobile: false });
  // 주소가 해시만 다르면 새로 불러오지 않으므로, 움직임 설정을 다시 읽도록 쿼리를 붙여 새로 연다
  await navigate(SITE + "/?capture=1#experiment");
  await fill("main", { cement: "250", water: "175", fine: "780", coarse: "1000", admix: "0" });
  await sleep(1500);
  // 시멘트 250 → 450kg: 투입 애니메이션
  await frames("pour", 2600, "#mixer-exp",
    "const i = document.querySelector('#in-main-cement'); i.value = '450'; i.dispatchEvent(new Event('input', { bubbles: true }));");
  // 결과 화면: 섞기 애니메이션
  await go("result");
  await sleep(4000); // 들어올 때 자동으로 섞는 것이 끝날 때까지
  await frames("mix", 4200, "#mixer-result", "document.querySelector('#btn-mix-result').click();");

  cdp.close();
  b.proc.kill();
  try { fs.rmSync(b.profile, { recursive: true, force: true }); } catch (e) { /* 브라우저가 아직 파일을 잡고 있을 수 있음 */ }

  // ---------------- 3. 보고서 ----------------
  const pass = results.filter((r) => r.ok).length;
  const groups = [...new Set(results.map((r) => r.group))];
  const stamp = started.toLocaleString("ko-KR", { timeZone: "Asia/Seoul" });
  let md = `# 실제 사이트 자동 점검 결과\n\n` +
    `- 점검 대상: ${SITE}\n- 점검 시각: ${stamp} (한국 시간)\n- 점검 도구: \`node tests/site-check.js\` (헤드리스 ${path.basename(b.exe).replace(".exe", "")} 브라우저로 실제 사이트를 사용자처럼 조작)\n` +
    `- **결과: ${pass} / ${results.length} 통과**\n\n` +
    `> 이 파일은 점검 스크립트가 자동으로 만듭니다. 다시 점검하려면 \`node tests/site-check.js\`를 실행하세요.\n\n`;
  for (const g of groups) {
    md += `## ${g}\n\n| 항목 | 결과 | 내용 |\n|---|---|---|\n`;
    results.filter((r) => r.group === g).forEach((r) => {
      md += `| ${r.name.replace(/\|/g, "\\|")} | ${r.ok ? "✅ 통과" : "❌ 실패"} | ${r.detail.replace(/\|/g, "\\|")} |\n`;
    });
    md += "\n";
  }
  md += `## 화면 캡처\n\n점검 중 자동으로 찍은 화면은 [screenshots](screenshots/) 폴더에 있습니다 (PC·모바일 × 5개 화면).\n`;
  fs.writeFileSync(path.join(ROOT, "docs", "CHECK.md"), md);
  console.log(`\n결과: ${pass} / ${results.length} 통과 → docs/CHECK.md`);
  console.log("프레임: " + FRAMES);
  process.exitCode = pass === results.length ? 0 : 1;
}

main().catch((e) => { console.error(e); process.exit(2); });
