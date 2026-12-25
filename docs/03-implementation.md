# 플랫폼별 구현 가이드 (watchOS, Wear OS & 웹 에뮬레이터)

Apple Watch(SwiftUI)와 Galaxy Watch(Kotlin Jetpack Compose) 모두 동일한 수학 엔진, 타일링 생성기, 런타임 설정 구조를 유지하도록 각각 4개 모듈로 분리해 구현했다. 실기기 없이 동작과 전원 상태를 검증할 수 있는 정적 웹 에뮬레이터도 함께 제공한다.

## 네이티브 모듈 구조

| 역할 | watchOS (SwiftUI) | Wear OS (Kotlin Compose) | 주요 구성 요소 |
| --- | --- | --- | --- |
| **수학 엔진** | `HyperbolicMath.swift` | `HyperbolicMath.kt` | `Complex`, `InversionCircle`, `MobiusTransform` ($SU(1,1)$) |
| **타일링 생성** | `HyperbolicTiling.swift` | `HyperbolicTiling.kt` | `TickSegment`, `HyperbolicTile`, `{p, q}` 생성기, `generatorArcs`, 320개 상한 |
| **설정 및 영구 저장** | `HyperbolicSettings.swift` | `HyperbolicSettings.kt` | `TilingPreset`, 설정 UI, `@AppStorage` / `SharedPreferences` |
| **UI·렌더링·제스처** | `HyperbolicClockView.swift` | `HyperbolicClock.kt` | `Canvas` 클리핑 렌더링, 동적 LOD, 터치·크라운/베젤·길게 누르기, AOD |

## 인터랙션 매핑

| 동작 | 실행 기능 | watchOS 구현 | Wear OS 구현 |
| --- | --- | --- | --- |
| **터치 드래그** | 하이퍼볼릭 평행 이동 (`translation`) | `DragGesture` (프레임 간 증분 계산) | `pointerInput` + `detectDragGestures` |
| **회전 입력** | 원반 중심 회전 (`rotation`) | `.digitalCrownRotation($crownValue)` (`0.15 rad/step`) | `.onRotaryScrollEvent` (`0.004 rad/px`) |
| **더블 탭** | 카메라 원점 복귀 (`identity`) | `.simultaneousGesture(TapGesture(count: 2))` | `detectTapGestures(onDoubleTap = ...)` |
| **길게 누르기** | 런타임 설정 창 열기 | `.simultaneousGesture(LongPressGesture(minimumDuration: 0.6))` → `.sheet` | `detectTapGestures(onLongPress = ...)` → `HyperbolicSettingsOverlay` |

- 드래그 1회 스텝 크기는 $|\Delta w| \le 0.35$로 제한해 급격한 화면 튐을 방지한다.
- 설정 창이 열려 있는 동안에는 메인 시계의 드래그·회전 제스처가 잠기며, Wear OS에서는 설정 오버레이가 회전 베젤 스크롤 포커스를 가져가고 닫힐 때 메인 `Canvas`로 포커스를 되돌린다.
- AOD/Ambient 상태에 진입하면 열려 있던 설정 오버레이를 닫고 모든 제스처를 잠근다.

## 런타임 사용자 설정 및 영구 저장

실기기에서 시계 화면을 길게 눌러 아래 8개 항목을 변경할 수 있으며, 변경 즉시 반영되고 기기에 영구 저장된다.

| 항목 | 기본값 | 설정 범위 / 옵션 | watchOS (`@AppStorage`) | Wear OS (`SharedPreferences`) |
| --- | --- | --- | --- | --- |
| **타일링 프리셋** | `{6, 4}` | `{6, 4}`, `{5, 4}`, `{7, 3}`, `{4, 5}`, `{8, 3}` | `hw_preset` | `preset` |
| **탐색 깊이** | `3` | `1 ~ 4` | `hw_max_depth` | `max_depth` |
| **시계 반지름 비율** | `0.94` | `0.70 ~ 0.98` (0.04 단위) | `hw_clock_scale` | `clock_scale` |
| **카메라 최대 이동 반경** | `0.82` | `0.40 ~ 0.92` (0.06 단위) | `hw_max_offset` | `max_offset` |
| **부드러운 초침** | `true` | `30 fps` / `1 fps` 전환 | `hw_sweep_seconds` | `sweep_seconds` |
| **동적 LOD 최적화** | `true` | 화면 반지름 기반 컬링·생략 on/off | `hw_enable_lod` | `enable_lod` |
| **미러 색상 강조** | `true` | 홀수 반전 타일 주황·하늘색 구분 on/off | `hw_highlight_mirror` | `highlight_mirror` |
| **반전 생성원 가이드** | `false` | 단위 원 직교 호 오버레이 on/off | `hw_show_generators` | `show_generators` |

- 설정 창 하단에는 **카메라 원점 복귀**와 모든 값을 초기 상태로 되돌리는 **기본값 복원** 버튼이 포함된다.
- Wear OS 설정 UI는 Material 2/3 버전 충돌을 피하기 위해 `androidx.compose.foundation` 기본 컴포넌트로 구성했다.

## 렌더링 및 성능 최적화

### 1. 동적 LOD (Level of Detail)

`enableLOD`가 활성화된 경우, 카메라 Möbius 변환 후의 **실제 화면 반지름**(`$r_{\text{screen}}`$)을 기준으로 그리기 요소를 동적으로 제어한다. 외곽의 작은 시계를 중앙으로 끌어오면 눈금과 초침이 실시간으로 나타난다.

| 화면 반지름 기준 (`pt` / `dp`) | 렌더링 동작 |
| --- | --- |
| `< 2` | 타일 전체 생략 (컬링) |
| `>= 8` | 초침 렌더링 (활성 모드 전용) |
| `>= 10` | 중심 피벗 핀 렌더링 |
| `>= 12` | 2분할 측지선 곡률 바늘 활성화 |
| `>= 14` | 12시간 눈금 렌더링 |

### 2. 프레임 갱신 및 배터리·AOD 대응

| 항목 | watchOS (watchOS 10+) | Wear OS (Jetpack Compose) |
| --- | --- | --- |
| **활성 갱신 주기** | `sweepSeconds`에 따라 `1/30초` 또는 `1초` (`TimelineView`) | `sweepSeconds`에 따라 `33ms` 또는 정각 `1초` (`LaunchedEffect`) |
| **AOD 감지** | `@Environment(\.isLuminanceReduced)` | `isAmbient: Boolean` 파라미터 |
| **AOD 동작** | 애니메이션 일시정지, 채우기·초침·생성원 가이드 숨김, 제스처 잠금 | 정각 분 단위 대기(`60_000 - now % 60_000`), 채우기·초침·가이드 숨김, 설정 자동 닫기 |
| **메모리 최적화** | `tilingKey` 변경 시에만 `HyperbolicTiling.build()` 재실행 | `remember`로 `TilingSpec`·`Calendar`·`clipDiskPath` 재사용, `mutableLongStateOf` 사용 |

### 3. Wear OS 배포 시 참고 사항

Compose `Canvas` 기반 구현은 **Wear OS 앱(Activity)** 형태로 실행된다. 최신 Wear OS(4/5 이상)의 홈 화면 워치페이스는 XML 기반 **Watch Face Format(WFF)** 을 요구하므로, 실시간 재귀 렌더링·Möbius 제스처·길게 누르기 설정 UI를 포함한 본 구현은 독립 실행형 워치 앱 또는 타일/컴플리케이션 진입 앱으로 배포하는 것이 적합하다.

---

## 웹 에뮬레이터 (`hyperbolic-watch-demo/`)

실제 스마트워치 없이 브라우저에서 Apple Watch와 Galaxy Watch를 나란히 테스트할 수 있는 무빌드(zero-build) 정적 웹 데모이다.

- **파일 구성**: `index.html`, `css/` (`tokens.css`, `layout.css`, `watches.css`), `js/` (`math.js`, `tiling.js`, `renderer.js`, `simulator.js`, `app.js`)
- **하드웨어 시뮬레이션**: 좌측 Apple Watch(디지털 크라운 드래그/휠, 측면 버튼 AOD 토글)와 우측 Galaxy Watch(원형 베젤 드래그 회전, 상·하단 버튼)를 동시에 표시하며 카메라 동기화 스위치를 제공한다.
- **전원 상태 시뮬레이션**: `손목 올림 (활성)`, `손목 내림 (AOD / Ambient)`, `절전 모드`(Apple 깊이 2 이하 / Galaxy 단색 1단계 타일), `화면 꺼짐` 상태를 즉시 전환할 수 있다.
- **파라미터 및 시간 검증**: 프리셋뿐 아니라 임의의 `p`(4~8)·`q`(3~6) 슬라이더와 $`(p-2)(q-2) > 4`$ 유효성 검증, 수동 시각 슬라이더, 배속 재생(`1x`~`600x`), 실시간 `t + t' = 12:00` 텔레메트리를 제공한다. 
