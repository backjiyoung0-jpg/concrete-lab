# CONCRETE LAB — 콘크리트 배합 실험 시뮬레이터

> 배합 비율을 바꾸면 콘크리트는 어떻게 달라질까?
> 건축·토목공학 전공 학생이 재료량을 직접 바꿔 보며 배합 원리를 익히는 교육용 웹서비스

| 항목 | 내용 |
|---|---|
| 🌐 **서비스 주소** | https://concrete-lab-three.vercel.app (설치·로그인 없이 PC·모바일 브라우저에서 바로 사용) |
| 🎬 **시연 영상** | [docs/demo/concrete-lab-demo.mp4](../docs/demo/concrete-lab-demo.mp4) (자막, 약 95초) |
| 🖼 **화면 캡처** | [docs/SCREENSHOTS.md](../docs/SCREENSHOTS.md) (PC·모바일 5개 화면 + 애니메이션) |
| ✅ **실제 사이트 점검** | 62개 항목 모두 통과 → [docs/CHECK.md](../docs/CHECK.md) |
| 🧪 **계산 검증** | 자동 테스트 + 손계산 대조 → [docs/VERIFICATION.md](../docs/VERIFICATION.md) |
| 💻 **소스 코드** | https://github.com/backjiyoung0-jpg/concrete-lab |
| 🏷 **분야** | 학습 및 자기계발형 (전공 학습 도구) |

## 화면

| HOME | MIX EXPERIMENT | MIX RESULT | MIX COMPARE | AI ANALYSIS |
|---|---|---|---|---|
| ![HOME](../docs/screenshots/phone-1-home.png) | ![MIX EXPERIMENT](../docs/screenshots/phone-2-experiment.png) | ![MIX RESULT](../docs/screenshots/phone-3-result.png) | ![MIX COMPARE](../docs/screenshots/phone-4-compare.png) | ![AI ANALYSIS](../docs/screenshots/phone-5-ai.png) |

| 재료 투입 (시멘트 250 → 450kg) | 재료 섞기 |
|---|---|
| ![재료 투입](../docs/screenshots/anim-1-pour.gif) | ![재료 섞기](../docs/screenshots/anim-2-mix.gif) |

휴대폰 첫 화면 기준입니다. 전체 화면과 PC 화면은 [화면 캡처](../docs/SCREENSHOTS.md)에서 볼 수 있습니다.

## 핵심 기능

- **즉시 계산** — 시멘트·물·잔골재·굵은골재·혼화제(kg)를 입력하면 다음 값이 바로 바뀝니다.
  - W/C(물-시멘트비)
  - 배합비(시멘트 = 1)
  - 전체 질량
  - 혼화제 사용률
  - 잔골재 비율
- **배합 시뮬레이션** — 값을 바꾸면 늘어난 **부피**(질량 ÷ 밀도)만큼 재료가 믹서에 들어갑니다. 섞으면 시멘트·물·혼화제가 시멘트 페이스트가 되어 골재를 감쌉니다.
- **1m³ 부피 검토 (절대용적법)** — 재료 부피와 공기량의 합을 1,000L와 비교합니다. 버튼 하나로 1m³ 배합으로 환산하며, 환산해도 W/C는 유지됩니다.
- **실험 미션 5개** — 예: "W/C 45% 맞추기", "W/C를 유지하며 시멘트 늘리기". 달성하면 그 배합의 의미가 「배운 점」으로 열립니다.
- **결과 시각화** — 재료 구성비 그래프, W/C 게이지, 물·혼화제 슬라이더로 즉시 변화를 확인합니다.
- **배합 비교** — 두 배합의 W/C·재료량·배합비 차이를 그래프·표·설명으로 비교합니다.
- **해설** — 계산값 / 일반적 경향 / 실험이 필요한 부분을 나눠 설명합니다. 압축강도(MPa)·슬럼프(mm) 수치는 예측하지 않습니다.
- **공유·보고서** — 배합을 링크로 공유하고(DB 없이 주소에 배합값 저장), 인쇄용 레이아웃으로 PDF를 저장할 수 있습니다.

## 어떻게 작동하나요?

![CONCRETE LAB 서비스 구조](../docs/diagrams/architecture.png)

1. **계산은 한 곳에서만** — 모든 숫자는 `js/calc.js` 하나가 계산합니다. 화면, 미션 판정, 믹서 그림, 서버 함수가 같은 파일을 써서 숫자가 어긋날 수 없습니다.
2. **AI는 해설에만** — 서버에서도 코드로 다시 계산한 값만 AI에 넘깁니다. 강도·슬럼프 예측은 시스템 프롬프트로 금지했습니다.
3. **무료 운영** — 유료 API와 데이터베이스 없이 동작합니다. 기본 해설은 규칙 기반이며, AI가 연결되지 않아도 기능이 멈추지 않습니다.

흐름도와 파일별 역할은 [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md)에 있습니다.

## AI로 만든 과정

AI 코딩 도구 **Claude Code**(Anthropic)와 함께 만들었습니다. 사람과 AI의 역할은 이렇게 나눴습니다.
- **사람:** 방향 결정, 건축재료 관점의 검증
- **AI:** 구현 → 테스트 → 브라우저 확인 → 배포 → 기록

이 과정을 회차마다 반복했습니다.

| 기록 | 내용 |
|---|---|
| [개발 기록](../docs/DEVLOG.md) | 회차별 프롬프트 · 한 일 · 오류와 해결 · 판단 근거 |
| [개선 목록](../docs/IMPROVEMENTS.md) | 사용자 의견과 반영, 전공 관점 판단, 발견한 문제와 해결 |
| [변경 이력](../docs/CHANGELOG.md) | 회차 요약, 전체 커밋 목록 |
| [기획](../docs/IDEA.md) | 문제 · 해결 · 차별점 · 출처 |

## 검증

| 방법 | 결과 |
|---|---|
| 계산 자동 테스트 `node tests/calc.test.js` | 통과 (계산·입력 오류·비교·1m³ 검토·미션 판정) |
| 손계산 대조 (W/C, 배합비, 합계, 혼화제율, 절대용적) | 모두 일치 |
| 실제 사이트 자동 점검 `node tests/site-check.js` | **62 / 62 통과**<br>서버 응답 · API 키 노출 없음 · PC·모바일 화면 · 기능 21개 |

## 사용한 자료

| 자료 | 용도 | 라이선스 |
|---|---|---|
| Chart.js 4.4.1 | 그래프 | MIT |
| Pretendard 1.3.9 | 글꼴 | SIL OFL 1.1 |
| Anthropic Claude API | AI 해설 (선택 연결) | Anthropic 이용약관 |
| 밀도·공기량 기본값 (시멘트 3.15, 잔골재 2.60, 굵은골재 2.65, 공기 2%) | 1m³ 부피 검토 예시값 | 학습용 예시 (사용자 수정 가능) |

## 실행 · 다시 만들기

```
python -m http.server 5173       # 로컬에서 화면 보기 → http://localhost:5173
node tests/calc.test.js          # 계산 검산
node tests/site-check.js         # 실제 사이트 자동 점검 + 화면 캡처 → docs/CHECK.md, docs/screenshots/
node scripts/demo-video.js       # 자막 시연 영상 → docs/demo/concrete-lab-demo.mp4
node scripts/make-diagram.js     # 서비스 구조도 → docs/diagrams/architecture.png
```

> CONCRETE LAB은 배합 원리를 익히기 위한 교육용 도구입니다. 계산된 W/C와 배합비만으로 실제 압축강도나 품질을 확정할 수 없으며, 실제 배합은 시험으로 검증해야 합니다.
