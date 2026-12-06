// 자막 시연 영상 자동 생성 (목소리 없음, 약 90초, MP4)
// 실행: node scripts/demo-video.js [사이트 주소]
//  - 헤드리스 Edge/Chrome으로 실제 배포 사이트를 열고, 정해진 순서대로 조작하면서 그 페이지의 화면만 프레임으로 받는다
//    (브라우저 개발자 프로토콜의 screencast — 컴퓨터 화면 캡처 권한은 쓰지 않는다).
//  - 받은 프레임을 초당 30장으로 맞춰 브라우저 내장 H.264 인코더(WebCodecs)로 압축하고, mp4-writer.js로 MP4 파일을 쓴다.
//  - 자막·마우스 표시는 녹화하는 동안에만 페이지 위에 덧씌우며, 사이트 자체는 바꾸지 않는다.
//  - 결과: docs/demo/concrete-lab-demo.mp4
// 외부 패키지 없이 Node 내장 기능, 브라우저 개발자 프로토콜(CDP), 브라우저 내장 인코더만 사용한다.
const http = require("node:http");
const { writeMp4 } = require("./mp4-writer.js");
"use strict";
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");

const SITE = (process.argv[2] || "https://concrete-lab-three.vercel.app").replace(/\/$/, "");
const OUT = path.join(__dirname, "..", "docs", "demo", "concrete-lab-demo.mp4");
const PORT = 9338;
const W = 1280, H = 720;
const BROWSERS = [
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "/usr/bin/google-chrome", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const exe = BROWSERS.find((p) => fs.existsSync(p));
  if (!exe) throw new Error("Edge 또는 Chrome을 찾을 수 없습니다");
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "cl-demo-"));
  const proc = spawn(exe, [
    "--headless=new", "--remote-debugging-port=" + PORT, "--user-data-dir=" + profile,
    "--window-size=" + W + "," + H, "--hide-scrollbars", "--lang=ko-KR",
    "--no-first-run", "--no-default-browser-check",
    "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "--disable-backgrounding-occluded-windows",
    "about:blank"
  ], { stdio: "ignore" });

  let wsUrl;
  for (let i = 0; i < 50 && !wsUrl; i++) {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = list.find((t) => t.type === "page");
      if (page) wsUrl = page.webSocketDebuggerUrl;
    } catch (e) { /* 시작 중 */ }
    if (!wsUrl) await sleep(200);
  }
  if (!wsUrl) throw new Error("브라우저 연결 실패");

  const ws = new WebSocket(wsUrl);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  let id = 0;
  const pending = new Map();
  const frames = []; // { ts(ms), data(Buffer) }
  let recording = false;
  ws.onmessage = (ev) => {
    const m = JSON.parse(ev.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); return; }
    if (m.method === "Page.screencastFrame") {
      ws.send(JSON.stringify({ id: ++id, method: "Page.screencastFrameAck", params: { sessionId: m.params.sessionId } }));
      if (recording) frames.push({ ts: m.params.metadata.timestamp * 1000, data: Buffer.from(m.params.data, "base64") });
    }
  };
  const send = (method, params) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  const js = async (code) => {
    const m = await send("Runtime.evaluate", { expression: `(async () => { ${code} })()`, awaitPromise: true, returnByValue: true, userGesture: true });
    if (m.error) throw new Error(m.error.message);
    if (m.result.exceptionDetails) throw new Error(m.result.exceptionDetails.exception?.description || m.result.exceptionDetails.text);
    return m.result.result.value;
  };

  await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: SITE + "/?demo=1#home" });
  await sleep(4000);

  // ---------------- 녹화용 덧씌우기: 자막, 마우스, 제목 화면 ----------------
  await js(`
    const st = document.createElement('style');
    st.textContent = \`
      #demo-cap { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%) translateY(10px); z-index: 99999;
        max-width: 1000px; padding: 14px 26px; border-radius: 14px; background: rgba(23, 37, 62, .92); color: #fff;
        font: 600 21px/1.45 Pretendard, 'Malgun Gothic', sans-serif; text-align: center; opacity: 0;
        transition: opacity .35s, transform .35s; box-shadow: 0 10px 30px rgba(0,0,0,.25); pointer-events: none; }
      #demo-cap.on { opacity: 1; transform: translateX(-50%) translateY(0); }
      #demo-cap small { display: block; font-weight: 500; font-size: 15px; opacity: .8; margin-top: 2px; }
      #demo-cursor { position: fixed; left: 640px; top: 400px; z-index: 100000; width: 26px; height: 26px; pointer-events: none;
        transition: left .7s cubic-bezier(.4,0,.2,1), top .7s cubic-bezier(.4,0,.2,1); filter: drop-shadow(0 2px 3px rgba(0,0,0,.35)); }
      .demo-ripple { position: fixed; z-index: 99998; width: 14px; height: 14px; margin: -7px 0 0 -7px; border-radius: 50%;
        border: 3px solid rgba(176,121,58,.9); pointer-events: none; animation: demoRipple .6s ease-out forwards; }
      @keyframes demoRipple { to { transform: scale(3.2); opacity: 0; } }
      #demo-title { position: fixed; inset: 0; z-index: 100001; display: flex; flex-direction: column; align-items: center; justify-content: center;
        background: linear-gradient(135deg, #17253e, #2b3f63); color: #fff; font-family: Pretendard, 'Malgun Gothic', sans-serif;
        transition: opacity .6s; }
      #demo-title.off { opacity: 0; }
      #demo-title .t1 { font-size: 15px; letter-spacing: .25em; opacity: .75; }
      #demo-title .t2 { font-size: 64px; font-weight: 800; margin: 10px 0 6px; letter-spacing: .02em; }
      #demo-title .t3 { font-size: 24px; opacity: .9; }
      #demo-title .t4 { margin-top: 26px; font-size: 18px; color: #e6d3b3; }
    \`;
    document.head.appendChild(st);
    const cap = document.createElement('div'); cap.id = 'demo-cap'; document.body.appendChild(cap);
    const cur = document.createElement('div'); cur.id = 'demo-cursor';
    cur.innerHTML = '<svg viewBox="0 0 24 24" width="26" height="26"><path d="M4 2l15 11-6.5 1.2L16 21l-3 1.4-3.4-6.8L4 20z" fill="#fff" stroke="#17253e" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    document.body.appendChild(cur);
    const title = document.createElement('div'); title.id = 'demo-title';
    title.innerHTML = '<div class="t1">CONCRETE MIX SIMULATOR</div><div class="t2">CONCRETE LAB</div>' +
      '<div class="t3">건축공학 학생을 위한 콘크리트 배합 실험 시뮬레이터</div><div class="t4">concrete-lab-three.vercel.app</div>';
    document.body.appendChild(title);

    window.demo = {
      sleep: (ms) => new Promise(r => setTimeout(r, ms)),
      cap(text, sub) { cap.classList.remove('on'); setTimeout(() => { cap.innerHTML = text + (sub ? '<small>' + sub + '</small>' : ''); cap.classList.add('on'); }, text ? 250 : 0); if (!text) cap.classList.remove('on'); },
      async move(sel) {
        const el = typeof sel === 'string' ? document.querySelector(sel) : sel;
        const r = el.getBoundingClientRect();
        cur.style.left = (r.left + Math.min(r.width / 2, 60)) + 'px'; cur.style.top = (r.top + r.height / 2) + 'px';
        await this.sleep(800); return el;
      },
      async click(sel) {
        const el = await this.move(sel);
        const rp = document.createElement('div'); rp.className = 'demo-ripple';
        rp.style.left = cur.style.left; rp.style.top = cur.style.top; document.body.appendChild(rp); setTimeout(() => rp.remove(), 700);
        await this.sleep(120); el.click(); await this.sleep(400); return el;
      },
      async type(sel, text) {
        const el = await this.click(sel);
        el.focus(); el.select && el.select(); await this.sleep(250);
        el.value = ''; el.dispatchEvent(new Event('input', { bubbles: true }));
        for (const ch of String(text)) { el.value += ch; el.dispatchEvent(new Event('input', { bubbles: true })); await this.sleep(140); }
        el.blur();
      },
      async scrollTo(sel, offset) {
        const el = document.querySelector(sel);
        const y = el.getBoundingClientRect().top + scrollY - (offset == null ? 90 : offset);
        window.scrollTo({ top: y, behavior: 'smooth' }); await this.sleep(1100);
      },
      async slide(sel, to, steps) {
        const el = await this.move(sel);
        const from = Number(el.value);
        for (let i = 1; i <= steps; i++) {
          el.value = from + (to - from) * i / steps; el.dispatchEvent(new Event('input', { bubbles: true }));
          const r = el.getBoundingClientRect(), k = (el.value - el.min) / (el.max - el.min);
          cur.style.transition = 'none'; cur.style.left = (r.left + r.width * k) + 'px'; cur.style.top = (r.top + r.height / 2) + 'px';
          await this.sleep(70);
        }
        cur.style.transition = '';
      }
    };
    return true;`);

  // ---------------- 녹화 시작 (페이지 화면만 프레임으로 받기) ----------------
  recording = true;
  await send("Page.startScreencast", { format: "jpeg", quality: 88, maxWidth: W, maxHeight: H, everyNthFrame: 1 });
  await sleep(600);
  frames.length = 0; // 녹화 시작 직전의 오래된 화면은 버리고, 제목 화면부터 다시 받는다
  await js("document.querySelector('#demo-title .t4').style.opacity = '0.99'; return true;");
  console.log("녹화 시작");

  // ---------------- 장면 ----------------
  const scenes = [
    // 1. 제목 → HOME
    `await demo.sleep(2600); document.querySelector('#demo-title').classList.add('off'); await demo.sleep(700); document.querySelector('#demo-title').remove();
     demo.cap('배합 비율을 바꾸면 콘크리트는 어떻게 달라질까?', '재료량을 직접 바꿔 보며 배합 원리를 익히는 교육용 시뮬레이터');
     await demo.sleep(3200);`,
    // 2. 실험 화면
    `await demo.click('.hero a[href="#experiment"]'); await demo.sleep(600);
     demo.cap('MIX EXPERIMENT — 재료량(kg)을 넣으면 W/C·배합비·전체 질량이 즉시 계산됩니다');
     await demo.click('[data-preset="standard"]'); await demo.sleep(1800);`,
    // 3. 시멘트 투입
    `await demo.scrollTo('#form-main', 100);
     demo.cap('시멘트를 350 → 450kg으로 늘리면', '늘어난 부피(질량 ÷ 밀도 = 31.7L)만큼 시멘트가 믹서에 들어갑니다');
     await demo.type('#in-main-cement', '450'); await demo.sleep(3200);`,
    // 4. 섞어 보기
    `demo.cap('섞으면 시멘트·물이 시멘트 페이스트가 되어 골재를 감쌉니다', '개념 그림 · 강도·슬럼프를 나타내지 않습니다');
     await demo.click('#btn-mix-exp'); await demo.sleep(4200);`,
    // 5. 결과 카드
    `await demo.scrollTo('#cards-main', 100);
     demo.cap('W/C 38.9% · 배합비 · 혼화제 사용률 · 잔골재 비율이 바로 바뀝니다', '175 ÷ 450 × 100 = 38.9% — 계산은 모두 코드가 합니다');
     await demo.sleep(3600);`,
    // 6. 실험 미션
    `await demo.scrollTo('.mission-card', 90);
     demo.cap('실험 미션 — W/C를 45%로 맞춰 보세요', '시멘트 450kg이면 물 450 × 0.45 = 202.5kg');
     await demo.sleep(1200);
     window.scrollTo({ top: 0, behavior: 'smooth' }); await demo.sleep(900);
     await demo.type('#in-main-water', '202.5'); await demo.sleep(700);
     await demo.scrollTo('.mission-card', 90);
     demo.cap('미션을 달성하면 그 배합의 의미가 「배운 점」으로 열립니다');
     await demo.sleep(3400);`,
    // 7. 결과 화면
    `window.scrollTo({ top: 0, behavior: 'smooth' }); await demo.sleep(900);
     await demo.click('#btn-to-result'); await demo.sleep(500);
     demo.cap('MIX RESULT — 넣은 재료가 섞이는 과정', '시멘트·물·혼화제는 시멘트 페이스트가 되고, 잔골재·굵은골재는 그대로 남습니다');
     await demo.scrollTo('#mixer-result', 120); await demo.sleep(4600);`,
    // 8. 그래프·게이지·슬라이더
    `await demo.scrollTo('#chart-pie', 120);
     demo.cap('재료 구성비 그래프와 W/C 게이지', '슬라이더로 물을 바꾸면 그래프와 게이지 바늘이 즉시 따라 움직입니다');
     await demo.sleep(1500);
     await demo.scrollTo('#sl-water', 260);
     await demo.slide('#sl-water', 160, 24); await demo.sleep(700);
     await demo.slide('#sl-water', 202.5, 16); await demo.sleep(1800);`,
    // 9. 1m³ 부피 검토
    `await demo.scrollTo('#volume-card', 90);
     demo.cap('1m³ 부피 검토 — 질량 ÷ 밀도로 재료 부피를 더해 1,000L와 비교합니다 (절대용적법)');
     await demo.sleep(3200);
     const b = document.querySelector('#btn-apply-1m3');
     if (b) { demo.cap('버튼 하나로 1m³ 배합으로 환산 — 비율로 환산하므로 W/C는 그대로 유지됩니다'); await demo.click('#btn-apply-1m3'); await demo.sleep(3000); }`,
    // 10. 비교 화면
    `await demo.scrollTo('[data-send="A"]', 400);
     demo.cap('지금 배합을 비교 A로 보내고');
     await demo.click('[data-send="A"]'); await demo.sleep(1200);
     demo.cap('MIX COMPARE — 두 배합의 W/C·재료량·배합비 차이를 그래프와 표로 비교합니다');
     await demo.sleep(1500);
     await demo.scrollTo('#compare-body', 90); await demo.sleep(2600);
     await demo.scrollTo('#compare-explain', 120); await demo.sleep(2600);`,
    // 11. AI ANALYSIS
    `window.scrollTo({ top: 0, behavior: 'smooth' }); await demo.sleep(800);
     await demo.click('.nav a[data-route="ai"]'); await demo.sleep(600);
     demo.cap('AI ANALYSIS — 계산값 · 일반적 경향 · 실험이 필요한 부분을 나눠 해설합니다');
     await demo.click('#btn-ai'); await demo.sleep(2200);
     await demo.scrollTo('#ai-output', 100);
     demo.cap('압축강도(MPa)·슬럼프(mm)는 실험으로만 알 수 있으므로 수치를 예측하지 않습니다');
     await demo.sleep(2500);
     window.scrollBy({ top: 380, behavior: 'smooth' }); await demo.sleep(2600);`,
    // 12. 마무리
    `demo.cap('');
     const t = document.createElement('div'); t.id = 'demo-title'; t.style.opacity = '0';
     t.innerHTML = '<div class="t1">CONCRETE LAB</div><div class="t2" style="font-size:44px">직접 바꿔 보며 배우는 콘크리트 배합</div>' +
       '<div class="t3">계산은 코드로 · 강도·슬럼프는 예측하지 않음 · 무료 · 설치 없이 웹에서</div><div class="t4">https://concrete-lab-three.vercel.app</div>';
     document.body.appendChild(t); await demo.sleep(50); t.style.opacity = '1'; await demo.sleep(3600);`
  ];
  for (let i = 0; i < scenes.length; i++) {
    process.stdout.write("장면 " + (i + 1) + "/" + scenes.length + "\r");
    await js(scenes[i] + " return true;");
  }

  // ---------------- 녹화 종료 ----------------
  await send("Page.stopScreencast");
  await sleep(300);
  recording = false;
  if (frames.length < 10) throw new Error("받은 프레임이 너무 적습니다: " + frames.length);
  if (process.env.DUMP_FRAMES) { // 점검용: 일부 프레임을 그림 파일로 저장
    fs.mkdirSync(process.env.DUMP_FRAMES, { recursive: true });
    frames.forEach((f, i) => { if (i % 200 === 0) fs.writeFileSync(path.join(process.env.DUMP_FRAMES, String(i).padStart(5, "0") + ".jpg"), f.data); });
  }
  const t0 = frames[0].ts;
  const times = frames.map((f) => Math.round(f.ts - t0));
  console.log(`
프레임 ${frames.length}장, ${(times[times.length - 1] / 1000).toFixed(1)}초`);

  // ---------------- MP4 만들기: 초당 30장으로 맞춰 H.264 압축 ----------------
  const server = http.createServer((req, res) => {
    const m = req.url.match(/^\/f\/(\d+)$/);
    if (m && frames[+m[1]]) { res.writeHead(200, { "Content-Type": "image/jpeg" }); return res.end(frames[+m[1]].data); }
    if (req.url === "/meta") { res.writeHead(200, { "Content-Type": "application/json" }); return res.end(JSON.stringify(times)); }
    res.writeHead(200, { "Content-Type": "text/html" }); res.end("<!doctype html><title>encode</title><body>");
  });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  await send("Page.navigate", { url: `http://127.0.0.1:${server.address().port}/` });
  await sleep(1200);
  const FPS = 30;
  console.log("H.264로 압축하는 중…");
  const info = await js(`
    const times = await (await fetch('/meta')).json();
    const FPS = ${FPS}, total = times[times.length - 1] + 1500, n = Math.ceil(total / 1000 * FPS);
    let config = null;
    for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42001f']) {
      const c = { codec, width: ${W}, height: ${H}, bitrate: 4000000, framerate: FPS, avc: { format: 'avc' } };
      if ((await VideoEncoder.isConfigSupported(c)).supported) { config = c; break; }
    }
    if (!config) throw new Error('H.264 인코더를 쓸 수 없습니다');
    const out = []; let avcC = null, err = null, lastTs = -1, ordered = true;
    const enc = new VideoEncoder({
      output: (chunk, meta) => {
        const d = meta && meta.decoderConfig && meta.decoderConfig.description;
        if (d && !avcC) avcC = new Uint8Array(d instanceof ArrayBuffer ? d : d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength));
        const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b);
        if (chunk.timestamp < lastTs) ordered = false; lastTs = chunk.timestamp;
        out.push({ key: chunk.type === 'key', b });
      },
      error: (e) => { err = e; }
    });
    enc.configure(config);
    const load = async (i) => createImageBitmap(await (await fetch('/f/' + i)).blob());
    let src = 0, shown = -1, bmp = null;
    for (let k = 0; k < n; k++) {
      const t = k * 1000 / FPS;
      while (src + 1 < times.length && times[src + 1] <= t) src++;
      if (src !== shown) { if (bmp) bmp.close(); bmp = await load(src); shown = src; }
      const vf = new VideoFrame(bmp, { timestamp: Math.round(k * 1e6 / FPS), duration: Math.round(1e6 / FPS) });
      enc.encode(vf, { keyFrame: k % (FPS * 2) === 0 });
      vf.close();
      while (enc.encodeQueueSize > 8) await new Promise((r) => setTimeout(r, 2));
      if (err) throw err;
    }
    await enc.flush();
    if (err) throw err;
    if (!ordered) throw new Error('B프레임이 있는 출력은 지원하지 않습니다');
    const totalLen = out.reduce((a, o) => a + o.b.length, 0);
    const all = new Uint8Array(totalLen); let off = 0;
    for (const o of out) { all.set(o.b, off); off += o.b.length; }
    window.__all = all;
    let a = ''; for (let k = 0; k < avcC.length; k++) a += String.fromCharCode(avcC[k]);
    return { codec: config.codec, sizes: out.map((o) => o.b.length), keys: out.map((o) => o.key), avcC: btoa(a), totalLen };`);
  const parts = [];
  const CHUNK = 4 * 1024 * 1024;
  for (let off = 0; off < info.totalLen; off += CHUNK) {
    const b64 = await js(`
      const buf = window.__all.subarray(${off}, ${off + CHUNK});
      let s = ''; for (let k = 0; k < buf.length; k += 32768) s += String.fromCharCode.apply(null, buf.subarray(k, k + 32768));
      return btoa(s);`);
    parts.push(Buffer.from(b64, "base64"));
  }
  server.close();
  const all = Buffer.concat(parts);
  const TS = 90000;
  let p = 0;
  const samples = info.sizes.map((sz, i) => { const data = all.subarray(p, p + sz); p += sz; return { data, duration: TS / FPS, key: info.keys[i] }; });
  const mp4 = writeMp4({ width: W, height: H, timescale: TS, avcC: Buffer.from(info.avcC, "base64"), samples });
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, mp4);
  console.log(`저장: ${OUT} (${info.codec}, ${samples.length}장, ${(samples.length / FPS).toFixed(1)}초, ${(mp4.length / 1024 / 1024).toFixed(1)}MB)`);

  ws.close();
  proc.kill();
  try { fs.rmSync(profile, { recursive: true, force: true }); } catch (e) { /* 무시 */ }
}

main().catch((e) => { console.error(e); process.exit(1); });
