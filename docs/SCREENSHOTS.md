# 화면 캡처

> 실제 배포 사이트(https://concrete-lab-three.vercel.app)를 자동 점검 스크립트(`node tests/site-check.js`)가 사용자처럼 조작하면서 찍은 화면입니다.
> 입력 배합: 시멘트 350 · 물 175 · 잔골재 780 · 굵은골재 1000 · 혼화제 3.5 (kg)

## 움직이는 화면

| 재료 투입 (시멘트 250 → 450kg) | 재료 섞기 (결과 화면) |
|---|---|
| ![재료 투입 애니메이션](screenshots/anim-1-pour.gif) | ![재료 섞기 애니메이션](screenshots/anim-2-mix.gif) |
| 값을 바꾸면 늘어난 **부피**만큼 시멘트가 믹서에 들어가고, "시멘트 투입 +63.5L"가 표시됩니다. | 날개가 돌며 섞이고, 시멘트·물·혼화제가 **시멘트 페이스트**(회색)가 되어 골재를 감쌉니다. |

## PC (1280px)

### 1. HOME
![HOME — PC](screenshots/pc-1-home.png)

### 2. MIX EXPERIMENT — 입력, 즉시 계산, 배합 시뮬레이션, 실험 미션
![MIX EXPERIMENT — PC](screenshots/pc-2-experiment.png)

### 3. MIX RESULT — 구성비 그래프, W/C 게이지, 슬라이더, 재료 섞기, 1m³ 부피 검토
![MIX RESULT — PC](screenshots/pc-3-result.png)

### 4. MIX COMPARE — 배합 A·B 비교
![MIX COMPARE — PC](screenshots/pc-4-compare.png)

### 5. AI ANALYSIS — 규칙 기반 해설
![AI ANALYSIS — PC](screenshots/pc-5-ai.png)

## 모바일 (375px)

| HOME | MIX EXPERIMENT | MIX RESULT | MIX COMPARE | AI ANALYSIS |
|---|---|---|---|---|
| ![](screenshots/mobile-1-home.png) | ![](screenshots/mobile-2-experiment.png) | ![](screenshots/mobile-3-result.png) | ![](screenshots/mobile-4-compare.png) | ![](screenshots/mobile-5-ai.png) |

모바일 5개 화면 모두 가로 스크롤이 생기지 않음을 자동 점검으로 확인했습니다 ([점검 결과](CHECK.md)).
