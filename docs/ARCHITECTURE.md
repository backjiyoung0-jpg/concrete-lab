# 서비스 구조도

![CONCRETE LAB 서비스 구조](diagrams/architecture.png)

## 1. 전체 구조

```mermaid
flowchart TB
  U["👩‍🎓 사용자<br/>PC · 모바일 브라우저"]

  subgraph V["Vercel (무료 Hobby 플랜)"]
    direction TB
    S["정적 웹페이지<br/>index.html · css · js"]
    F["서버 함수<br/>api/analyze.js"]
  end

  subgraph B["브라우저 안에서 동작"]
    direction TB
    APP["app.js<br/>화면 동작 · 라우팅"]
    CALC["calc.js<br/>계산·검증 (유일한 계산 모듈)"]
    INS["insight.js<br/>규칙 기반 해설"]
    MIS["missions.js<br/>실험 미션 판정"]
    MIX["mixer.js<br/>믹서 애니메이션 (canvas)"]
    CH["Chart.js<br/>그래프 (CDN)"]
    LS[("localStorage<br/>입력값 저장")]
  end

  GH["GitHub 저장소<br/>(공개)"] -- "push 하면 자동 배포" --> V
  U -- "https://concrete-lab-three.vercel.app" --> S
  S --> APP
  APP --> CALC
  APP --> INS
  APP --> MIS
  APP --> MIX
  APP --> CH
  APP <--> LS
  MIS --> CALC
  APP -- "AI 해설 요청 (선택)" --> F
  F -- "같은 calc.js로 서버에서 재계산" --> CALC
  F -. "API 키가 있을 때만" .-> AI["Anthropic Claude API"]
  F -- "키 없음 → 규칙 기반 해설 사용 안내" --> APP
```

- **계산은 `calc.js` 하나에서만** 합니다. 화면, 미션 판정, 믹서 그림, 서버 함수가 모두 같은 파일을 씁니다. 그래서 화면과 서버의 숫자가 다를 수 없습니다.
- **데이터베이스가 없습니다.** 입력값은 사용자 브라우저(localStorage)에만 저장됩니다. 공유는 주소에 배합값을 담는 방식(`?mix=350_175_780_1000_0`)으로 합니다.
- **AI 연결은 선택 사항입니다.** 현재는 무료 운영이라 API 키를 넣지 않았습니다. 서버 함수가 "규칙 기반 해설 사용"을 알려 주고, 화면은 `insight.js`의 해설을 보여 줍니다.

## 2. 입력부터 결과까지 (데이터 흐름)

```mermaid
flowchart TD
  IN["재료 입력 (kg)<br/>시멘트·물·잔골재·굵은골재·혼화제"] --> VAL{"calc.js 검증<br/>빈 값·0 이하·문자?"}
  VAL -- "오류" --> ERR["입력칸 아래 오류 안내<br/>(계산하지 않음)"]
  VAL -- "정상" --> CAL["calc.js 계산<br/>W/C · 배합비 · 합계 · 혼화제율 · 잔골재 비율"]
  CAL --> CARD["결과 카드 · W/C 게이지"]
  CAL --> GRAPH["구성비·비교 그래프 (Chart.js)"]
  CAL --> VOL["1m³ 부피 검토<br/>질량 ÷ 밀도 + 공기량"]
  VOL --> MIXER["믹서 애니메이션<br/>부피만큼 입자 투입 → 섞기"]
  CAL --> MISSION["실험 미션 달성 판정"]
  VOL --> MISSION
  CAL --> TEXT["해설<br/>규칙 기반 (기본) / AI (선택)"]
  TEXT --> NOTE["계산값 · 일반적 경향 · 실험 필요 구분<br/>강도·슬럼프 수치 예측 없음"]
```

## 3. 화면 구성 (5개 메뉴, 주소 해시로 이동)

| 주소 | 화면 | 주요 기능 |
|---|---|---|
| `#home` | HOME | 서비스 소개, 사용 방법, 교육용 안내 |
| `#experiment` | MIX EXPERIMENT | 재료 입력, 예시 배합, 즉시 계산, 배합 시뮬레이션(투입), 실험 미션 |
| `#result` | MIX RESULT | 구성비 그래프, W/C 게이지, 슬라이더, 재료 섞기, 1m³ 부피 검토, 링크 공유, 인쇄 |
| `#compare` | MIX COMPARE | 배합 A·B 비교 그래프·표, 차이 설명, 비교 링크 공유 |
| `#ai` | AI ANALYSIS | 배합·비교 해설 (규칙 기반 기본, AI 선택) |

## 4. 개발·배포 흐름

```mermaid
flowchart LR
  ME["개발자<br/>방향 결정 · 전공 검증"] -- "프롬프트·피드백" --> CC["Claude Code<br/>코드 작성 · 테스트 · 기록"]
  CC -- "결과·질문 보고" --> ME
  CC -- "커밋·푸시" --> GH["GitHub"]
  GH -- "자동 배포" --> VC["Vercel"]
  VC --> CHK["자동 점검<br/>tests/site-check.js"]
  CHK -- "점검표·캡처" --> ME
```

## 5. 파일 구성

| 파일 | 역할 |
|---|---|
| `index.html` | 5개 화면 구조 |
| `css/style.css` | 디자인(화이트·콘크리트 그레이·네이비·베이지), 반응형, 애니메이션, 인쇄용 레이아웃 |
| `js/calc.js` | 계산·검증 (브라우저와 서버 공용) |
| `js/insight.js` | 규칙 기반 해설 |
| `js/missions.js` | 실험 미션 5개 |
| `js/mixer.js` | 믹서 애니메이션 |
| `js/app.js` | 화면 동작, 그래프, 공유, 인쇄, AI 요청 |
| `api/analyze.js` | Vercel 서버 함수 (AI 해설, 선택) |
| `tests/calc.test.js` | 계산 검산 자동 테스트 |
| `tests/site-check.js` | 실제 사이트 자동 점검 + 화면 캡처 |
| `tests/make_gif.py` | 점검 중 찍은 애니메이션 프레임을 GIF로 변환 |
| `scripts/demo-video.js` | 실제 사이트를 조작하며 자막 시연 영상(MP4) 생성 |
| `scripts/mp4-writer.js` | 브라우저 H.264 인코더 출력을 MP4 파일로 묶기 |
| `scripts/make-diagram.js`, `scripts/diagram.html` | 서비스 구조도 그림 생성 |
