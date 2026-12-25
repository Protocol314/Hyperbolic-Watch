# Hyperbolic Watch

![watchOS](https://img.shields.io/badge/watchOS-10%2B%20SwiftUI-000000?logo=apple&logoColor=white)
![Wear OS](https://img.shields.io/badge/Wear%20OS-Jetpack%20Compose-4285F4?logo=wearos&logoColor=white)
![Web Demo](https://img.shields.io/badge/Web%20Emulator-HTML%20%2F%20JS%20%2F%20CSS-0066CC)
![Geometry](https://img.shields.io/badge/Tiling-%7Bp%2C%20q%7D%20Poincar%C3%A9%20Disk-FF6B00)
![LICENSE](https://img.shields.io/badge/LICENSE-MIT-FF00FF)

Poincaré disk 모델 위에 아날로그 시계를 배치하고, 원 반전(Inversion)과 $`SU(1,1)`$ Möbius 변환을 이용해 무한 타일링을 실시간으로 탐색할 수 있는 스마트워치용 하이퍼볼릭 시계 프로젝트입니다.

중심 시계와 방향 반전(미러) 복사본들이 단위 원반 내부를 채우며, 홀수 번 반전된 미러 시계의 시각 $`t'`$는 항상 중심 시계의 시각 $`t`$와 다음 관계를 만족합니다.

$`t + t' = 12:00`$

---

## 주요 특징

- **$`\{p, q\}`$ 하이퍼볼릭 타일링**: 기본 $`\{6, 4\}`$ 외에도 $`\{5, 4\}`$, $`\{7, 3\}`$, $`\{4, 5\}`$, $`\{8, 3\}`$ 프리셋과 깊이 `1~4`를 지원하며, 레벨 단위 재귀로 중복 타일을 제거합니다.
- **기하학적 미러 시계 및 측지선 바늘**: 유클리드 중심이 아닌 실제 하이퍼볼릭 중심 $T(0)$을 바늘 회전축으로 사용하며, 2분할 선분으로 측지선 곡률을 경량 표현합니다.
- **실시간 Möbius 카메라 탐색**: 터치 드래그로 하이퍼볼릭 평행 이동을, 디지털 크라운·회전 베젤로 원반 중심 회전을 조작할 수 있습니다.
- **실기기 런타임 설정 및 영구 저장**: 워치 화면을 길게 눌러 타일링·깊이·반지름·이동 반경·초침(30fps/1fps)·동적 LOD·미러 색상·반전 생성원 가이드를 즉시 바꾸고 기기에 저장할 수 있습니다.
- **듀얼 워치 웹 에뮬레이터**: Apple Watch와 Galaxy Watch가 없어도 브라우저에서 두 기기의 화면, 크라운/베젤, 손목 내림(AOD), 절전 모드, 배속 시간 시뮬레이션을 한 화면에서 검증할 수 있습니다.

---

## 프로젝트 구조

```text
Hyperbolic-Watch/
├── README.md
├── docs/
│   ├── 01-poincare-disk-model.md  # Poincaré disk 모델, SU(1,1) 변환, 원-대-원 사상 공식
│   ├── 02-hyperbolic-clock-math.md # {p, q} 타일링 생성, 프리셋 기하, 미러 시간, 재귀 렌더링
│   └── 03-implementation.md       # watchOS / Wear OS 4파일 구조, 설정 저장, 웹 에뮬레이터
├── watchOS/
│   ├── HyperbolicMath.swift       # Complex, InversionCircle, SU(1,1) MobiusTransform
│   ├── HyperbolicTiling.swift     # {p, q} 타일·눈금·직교 생성원 호 사전 생성기
│   ├── HyperbolicSettings.swift   # 설정 모델, @AppStorage 영구 저장, SwiftUI 설정 시트
│   └── HyperbolicClockView.swift  # SwiftUI Canvas 렌더링, 드래그·크라운·길게 누르기, AOD
├── wearOS/
│   ├── HyperbolicMath.kt          # Complex, InversionCircle, SU(1,1) MobiusTransform
│   ├── HyperbolicTiling.kt        # {p, q} 타일·눈금·직교 생성원 호 사전 생성기
│   ├── HyperbolicSettings.kt      # 설정 모델, SharedPreferences 저장, 회전 베젤 설정 오버레이
│   └── HyperbolicClock.kt         # Compose Canvas 렌더링, 드래그·베젤·길게 누르기, Ambient
└── hyperbolic-watch-demo/
    ├── index.html                 # 좌 Apple Watch / 우 Galaxy Watch 듀얼 에뮬레이터
    ├── css/                       # tokens.css, layout.css, watches.css (라이트모드)
    └── js/                        # math.js, tiling.js, renderer.js, simulator.js, app.js
```

---

## 인터랙션 및 설정 조작

| 입력 | 기능 | watchOS | Wear OS |
| --- | --- | --- | --- |
| **드래그** | 하이퍼볼릭 평행 이동 ($`T_{\Delta w} \circ M`$) | `DragGesture` | `detectDragGestures` |
| **회전** | 원점 회전 ($`R_{\Delta\theta} \circ M`$) | Digital Crown | 물리/터치 회전 베젤 (`onRotaryScrollEvent`) |
| **더블 탭** | 카메라 원점 복귀 ($`M \leftarrow \text{id}`$) | `TapGesture(count: 2)` | `detectTapGestures(onDoubleTap)` |
| **길게 누르기** | 파라미터 설정 창 열기 | `LongPressGesture` → `.sheet` | `detectTapGestures(onLongPress)` → 오버레이 |

### 조절 가능한 파라미터

| 파라미터 | 기본값 | 범위 / 옵션 | 설명 |
| --- | --- | --- | --- |
| **타일링 $`\{p, q\}`$** | `{6, 4}` | 5종 프리셋 (웹 데모는 임의 $`p, q`$ 지원) | $`(p-2)(q-2) > 4`$ 정규 하이퍼볼릭 타일링 |
| **탐색 깊이 (`maxDepth`)** | `3` | `1 ~ 4` (최대 320타일) | 원 반전 재귀 확장 단계 |
| **시계 반지름 비율 (`clockScale`)** | `94%` | `70% ~ 98%` | 중심 내접원 대비 시계 외곽 크기 |
| **카메라 이동 반경 (`maxOffset`)** | `0.82` | `0.40 ~ 0.92` | 원점 이동 거리 $|M(0)|$ 클램핑 한계 |
| **렌더링 토글 4종** | 기본 활성(가이드 off) | 부드러운 초침 / 동적 LOD / 미러 색상 / 생성원 가이드 | 전력·시각 요소 실시간 전환 |

---

## 핵심 수식 요약

- **원에 대한 반전** (단위 원 직교 조건 $`|c|^2 = 1 + r^2`$):
  $`I(z) = c + \frac{r^2}{\overline{z - c}}`$
- **방향 보존 $`SU(1,1)`$ Möbius 카메라 변환** ($`|\alpha|^2 - |\beta|^2 = 1`$):
  $`M(z) = \frac{\alpha z + \beta}{\overline{\beta} z + \overline{\alpha}}`$

상세한 유도 과정과 구현 사양은 아래 문서를 참고하세요.

---

## 문서

- [01. Poincaré Disk 모델과 변환 공식](docs/01-poincare-disk-model.md)
- [02. 하이퍼볼릭 시계의 원리와 핵심 수학](docs/02-hyperbolic-clock-math.md)
- [03. watchOS, Wear OS 및 웹 에뮬레이터 구현 가이드](docs/03-implementation.md)

---

## 실행 및 통합 참고

### watchOS (Apple Watch)
- **요구 사양**: watchOS 10 이상 (2-파라미터 `.onChange` 및 연속형 `.digitalCrownRotation` 사용)
- `watchOS/`의 4개 Swift 파일을 Xcode watchOS 앱 타깃에 추가한 뒤 루트 뷰에 `HyperbolicClockView()`를 배치합니다.

### Wear OS (Galaxy Watch)
- **요구 사양**: Wear OS + Jetpack Compose (`androidx.compose.foundation` 기반 설정 오버레이로 Material 버전 의존성 최소화)
- `wearOS/`의 4개 Kotlin 파일을 Compose 프로젝트에 추가한 뒤 액티비티에서 `HyperbolicClock(isAmbient = isAmbient)`를 호출합니다.
- 최신 Wear OS(4/5+)의 홈 화면 워치페이스는 XML 기반 Watch Face Format(WFF)을 강제하므로, 실시간 재귀 렌더링·Möbius 제스처·길게 누르기 설정 UI를 지원하는 본 구현은 독립 실행형 워치 앱 형태로 배포하는 것을 권장합니다.

### 웹 에뮬레이터
- `hyperbolic-watch-demo/index.html`을 로컬 브라우저에서 바로 열거나 GitHub Pages로 정적 호스팅하여 별도 빌드 과정 없이 체험할 수 있습니다. 
