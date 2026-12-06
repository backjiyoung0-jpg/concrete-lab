# CONCRETE LAB

> 배합 비율을 바꾸면 콘크리트는 어떻게 달라질까?

건축·토목공학 전공 학생을 위한 교육용 콘크리트 배합 실험 시뮬레이터입니다.

- **MIX EXPERIMENT** — 시멘트·물·잔골재·굵은골재·혼화제(kg) 입력, W/C·배합비·전체 질량·혼화제율 자동 계산
- **MIX RESULT** — 재료 구성 원형 그래프, W/C 게이지, 슬라이더로 즉시 변화 확인
- **MIX COMPARE** — 배합 A/B 비교 그래프·비교표·일반 경향 설명
- **AI ANALYSIS** — 규칙 기반 해설(기본, 무료) / Claude 해설(선택) — 계산은 코드, 강도·슬럼프 예측 없음

## 제출 자료
- 서비스: https://concrete-lab-three.vercel.app
- **[한눈에 보기 (submission)](submission/)** · [시연 영상](docs/demo/concrete-lab-demo.mp4) · [화면 캡처](docs/SCREENSHOTS.md) · [서비스 구조도](docs/ARCHITECTURE.md) · [자동 점검 결과](docs/CHECK.md) · [검증](docs/VERIFICATION.md) · [개발 과정 기록](docs/DEVLOG.md) · [개선 목록](docs/IMPROVEMENTS.md) · [변경 이력](docs/CHANGELOG.md)

![재료 투입 애니메이션](docs/screenshots/anim-1-pour.gif)

## 기술 구성
HTML · CSS · JavaScript + Chart.js, AI 분석용 Vercel 서버 함수(`api/analyze.js`) 1개.

## 실행
- 화면 확인: 폴더에서 `python -m http.server 5173` 후 http://localhost:5173 (AI는 기본 해설로 대체됨)
- 계산 검산: `node tests/calc.test.js`
- 실제 사이트 자동 점검·화면 캡처: `node tests/site-check.js` (Edge 또는 Chrome 필요)
- 배포: Vercel에 저장소 연결, 환경변수 `ANTHROPIC_API_KEY` 등록

## 교육용 안내
계산된 W/C와 배합비만으로 실제 압축강도나 품질을 확정할 수 없습니다. 실제 배합 설계에는 재료 특성, 골재 함수 상태, 목표 강도, 시공 조건과 시험 검증이 필요합니다.

## 출처
Chart.js (MIT) · Pretendard (SIL OFL 1.1) · Anthropic Claude API
