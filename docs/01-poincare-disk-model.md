# Poincaré Disk 모델

## 정의

Poincaré disk 모델(또는 conformal disk model)은 2차원 하이퍼볼릭 기하학을 유클리드 평면의 단위 원반 안에 표현하는 모델이다.

- 점의 집합: $`\mathbb{D} = \{ z \in \mathbb{C} \mid |z| < 1 \}`$
- 경계 $`|z| = 1`$은 무한원(absolute, circle at infinity)으로 취급되며 기하학에 포함되지 않는다.

## 메트릭

하이퍼볼릭 길이 요소는 다음과 같다.

$`
ds = \frac{2 |dz|}{1 - |z|^2}
`$

또는 제곱 형태로

$`
ds^2 = \frac{4 |dz|^2}{(1 - |z|^2)^2}
`$

이 메트릭은 등각(conformal) 성질을 가지므로, 두 곡선이 이루는 각도는 유클리드 각도와 동일하게 측정된다.

## 측지선 (Geodesics)

하이퍼볼릭 직선은 다음 중 하나이다.

- 단위 원과 직교하는 원호의 $`\mathbb{D}`$ 내부 부분
- 단위 원의 지름

## 등거리 변환 (Isometries)

### 방향 보존 변환: Möbius 변환과 $SU(1,1)$ 표현

$`\mathbb{D}`$를 자기 자신으로 보내는 방향 보존 등거리 변환은 Möbius 변환으로 주어진다.

$`
T(z) = e^{i\theta} \frac{z - a}{1 - \overline{a} z}, \quad |a| < 1, \quad \theta \in \mathbb{R}
`$

실시간 인터랙션에서 여러 번의 이동과 회전을 안정적으로 합성하기 위해, 구현에서는 정규화된 $SU(1,1)$ 행렬 표현을 사용한다.

$`
M(z) = \frac{\alpha z + \beta}{\overline{\beta} z + \overline{\alpha}}, \quad |\alpha|^2 - |\beta|^2 = 1
`$

- **원점 기준 회전** ($\Delta\theta$): $`\alpha = e^{i\Delta\theta/2},\, \beta = 0`$
- **하이퍼볼릭 평행 이동** ($w \in \mathbb{D}$): $`\alpha = \frac{1}{\sqrt{1 - |w|^2}},\, \beta = \frac{w}{\sqrt{1 - |w|^2}}`$
- **합성**: 두 변환 $`M_1 \circ M_2`$는 $`2 \times 2`$ 행렬 곱 후 $`\sqrt{|\alpha|^2 - |\beta|^2}`$로 재정규화하여 부동소수점 오차 누적을 방지한다.
- **이동 반경 제한(Clamping)**: 원점의 상 $`M(0) = \beta / \overline{\alpha}`$의 크기가 최대 반경 $`r_{\max}`$를 초과하면 위상 $`\alpha / |\alpha|`$을 유지한 채 $`|M(0)| = r_{\max}`$로 재조정한다.

### 방향 반전 변환: 원에 대한 반전 (Inversion)

중심이 $`c`$, 반지름이 $`r`$인 원에 대한 반전은 다음과 같다.

$`
I(z) = c + \frac{r^2}{\overline{z - c}} = c + \frac{r^2}{|z - c|^2}(z - c)
`$

반전 원이 단위 원과 직교할 조건은 $`|c|^2 = 1 + r^2`$이며, 이 조건을 만족할 때 $I$는 $\mathbb{D}$를 자기 자신으로 보내는 하이퍼볼릭 반사(방향 반전 등거리 변환)가 된다.

이때 반전 원이 $`\mathbb{D}`$ 내부를 통과하는 측지선 호는 원 중심 $c$에서 원점을 향하는 방위각 $`\theta_0 = \mathrm{atan2}(-c_y, -c_x)`$을 기준으로 반각 $`\phi = \arctan(1 / r)`$, 범위 $`[\theta_0 - \phi,\, \theta_0 + \phi]`$에 놓이며, 구현의 반전 생성원 가이드 오버레이를 그리는 데 사용된다.

## 원의 보존 성질 (Circle-to-Circle Mapping)

Möbius 변환과 원 반전은 모두 유클리드 원을 유클리드 원으로 사상한다. 단, **유클리드 중심은 하이퍼볼릭 중심 $`T(0)`$과 일치하지 않는다.**

단위 원반 내부의 원 $`(c_0, r_0)`$을 변환한 결과 $`(c', r')`$는 다음과 같이 닫힌 형태로 계산된다.

1. **원 반전 $I$ 적용 시**

   $`
   s = \frac{r^2}{|c_0 - c|^2 - r_0^2}, \qquad c' = c + s(c_0 - c), \qquad r' = s r_0
   `$

2. **$`SU(1,1)`$ Möbius 변환 $`M`$ 적용 시** ($`c_1 = \overline{\beta} c_0 + \overline{\alpha}`$)

   $`
   D = |c_1|^2 - |\beta|^2 r_0^2, \qquad c' = \frac{(\alpha c_0 + \beta)\overline{c_1} - \alpha \beta r_0^2}{D}, \qquad r' = \frac{r_0}{D}
   `$

## 주요 성질

- 원반의 중심에서 경계로 갈수록 실제 하이퍼볼릭 거리가 무한대로 늘어난다.
- 경계 근처의 도형은 유클리드적으로는 매우 작게 보이지만, 하이퍼볼릭 거리로는 유한한 크기를 유지한다.
- 무한히 많은 합동 도형을 유한한 원반 안에 타일링할 수 있다. 
