// CONCRETE LAB — AI 배합 분석 서버 함수 (Vercel Serverless Function)
// - API 키는 Vercel 환경변수 ANTHROPIC_API_KEY 에서만 읽는다. (브라우저로 절대 보내지 않음)
// - 계산은 이 함수 안에서도 코드(js/calc.js)로 다시 수행하고, AI에는 계산 결과만 전달한다.
// - AI는 해설만 작성하며, 압축강도·슬럼프 수치를 예측하지 않도록 지시한다.

const sdk = require("@anthropic-ai/sdk");
const Anthropic = sdk.default || sdk;
const Calc = require("../js/calc.js");

const MODEL = "claude-opus-5-5";

// 아주 단순한 IP별 요청 제한 (서버 인스턴스 단위, 사용량 보호용 보조 장치)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 5;
const hits = new Map();
function rateLimited(ip) {
  const now = Date.now();
  const list = (hits.get(ip) || []).filter((t) => now - t < RATE_WINDOW_MS);
  list.push(now);
  hits.set(ip, list);
  return list.length > RATE_MAX;
}

const SYSTEM_PROMPT = `당신은 건축공학을 처음 배우는 대학생에게 콘크리트 배합을 설명하는 조교입니다.
사용자가 입력한 배합과, 프로그램 코드가 이미 정확히 계산한 결과(W/C, 배합비, 혼화제율 등)를 받습니다.

규칙:
- 계산을 다시 하거나 새로운 수치를 만들어 내지 마세요. 숫자는 제공된 계산값만 인용합니다.
- 압축강도(MPa), 슬럼프(mm), 공기량 등의 수치를 추정하거나 예측하지 마세요. "몇 MPa 정도" 같은 표현도 금지입니다.
- "계산값"과 "일반적인 경향"을 분명히 구분하세요. 경향을 말할 때는 "일반적으로 ~하는 경향이 있습니다"처럼 표현합니다.
- 특정 규준의 조항 번호나 정확한 기준값을 확신 없이 인용하지 마세요. 필요하면 "관련 기준(예: KCS)을 확인해야 한다"고 안내합니다.
- 전공 용어를 쓸 때는 괄호로 짧게 풀어 주세요. 친절하고 쉬운 한국어 존댓말로 씁니다.
- 마지막에 이 해설은 교육용이며 실제 품질은 시험 배합으로 검증해야 한다는 점을 한 줄로 덧붙입니다.

출력 형식(마크다운, 전체 900자 안팎):
### 1. 현재 배합의 특징
### 2. 물-시멘트비가 의미하는 것
### 3. 물·혼화제 변화에 따른 일반적인 경향
### 4. 고려할 점과 주의점
각 절은 2~4개의 "- " 글머리표로 작성합니다.`;

const SYSTEM_PROMPT_COMPARE = SYSTEM_PROMPT.replace(
  /출력 형식[\s\S]*$/,
  `출력 형식(마크다운, 전체 1000자 안팎):
### 1. 두 배합의 핵심 차이
### 2. 물-시멘트비 차이가 의미하는 것
### 3. 혼화제·골재 구성 차이에 따른 일반적인 경향
### 4. 어떤 점을 더 확인해야 할까
각 절은 2~4개의 "- " 글머리표로 작성합니다.`
);

function describe(label, r) {
  const v = r.values;
  return [
    `[${label}] 입력 배합(kg): 시멘트 ${v.cement}, 물 ${v.water}, 잔골재 ${v.fine}, 굵은골재 ${v.coarse}, 혼화제 ${v.admix}`,
    `[${label}] 코드 계산값: W/C ${r.wc.toFixed(1)}%, 배합비 C:W:S:G = ${Calc.ratioText(r)}, ` +
      `혼화제율 ${r.admixPct.toFixed(2)}% (시멘트 대비), 전체 질량 ${r.total.toFixed(1)}kg, ` +
      `잔골재 질량비 ${r.fineShare.toFixed(1)}% (잔골재 ÷ 전체 골재, 질량 기준 참고값)`,
  ].join("\n");
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "POST 요청만 가능합니다" });
  }
  if (!process.env.ANTHROPIC_API_KEY) {
    // 무료 운영: 키가 없는 것은 오류가 아니라 정상 상태 → 화면이 규칙 기반 해설을 쓰도록 알려 줌
    return res.status(200).json({ fallback: "rules", reason: "AI 미연결(무료 운영) — 규칙 기반 해설 사용" });
  }

  const ip = String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) {
    return res.status(429).json({ error: "요청이 너무 많음 — 잠시 후 다시 시도" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch { body = null; }
  }
  if (!body || (body.mode !== "single" && body.mode !== "compare")) {
    return res.status(400).json({ error: "잘못된 요청 형식" });
  }

  // 서버에서도 코드로 검증·계산
  let userText;
  let system;
  if (body.mode === "single") {
    const r = Calc.calculate(body.mix);
    if (!r.ok) return res.status(400).json({ error: "입력값 오류" });
    system = SYSTEM_PROMPT;
    userText = `다음 콘크리트 배합을 해설해 주세요.\n${describe("배합", r)}`;
  } else {
    const ra = Calc.calculate(body.a);
    const rb = Calc.calculate(body.b);
    if (!ra.ok || !rb.ok) return res.status(400).json({ error: "입력값 오류" });
    system = SYSTEM_PROMPT_COMPARE;
    userText = `다음 두 콘크리트 배합 A와 B를 비교해 해설해 주세요.\n${describe("A", ra)}\n${describe("B", rb)}\n` +
      `[차이] W/C ${(rb.wc - ra.wc).toFixed(1)}%p (B − A), 혼화제율 ${(rb.admixPct - ra.admixPct).toFixed(2)}%p`;
  }

  const client = new Anthropic(); // ANTHROPIC_API_KEY 환경변수 사용

  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low" },
      system,
      messages: [{ role: "user", content: userText }],
    });

    if (response.stop_reason === "refusal") {
      return res.status(502).json({ error: "AI가 응답을 거절함" });
    }
    const text = response.content
      .filter((b) => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    if (!text) return res.status(502).json({ error: "빈 응답" });
    return res.status(200).json({ text, model: response.model });
  } catch (error) {
    if (error instanceof Anthropic.AuthenticationError) {
      return res.status(500).json({ error: "API 키 인증 실패" });
    } else if (error instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ error: "AI 사용량 한도 도달" });
    } else if (error instanceof Anthropic.APIError) {
      console.error("Anthropic API error", error.status, error.message);
      return res.status(502).json({ error: "AI 서버 오류" });
    }
    console.error(error);
    return res.status(500).json({ error: "알 수 없는 서버 오류" });
  }
};
