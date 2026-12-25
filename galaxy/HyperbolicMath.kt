// HyperbolicMath.kt

import kotlin.math.cos
import kotlin.math.max
import kotlin.math.sin
import kotlin.math.sqrt

data class Complex(val re: Double, val im: Double) {
    val conjugate: Complex get() = Complex(re, -im)
    val absSquared: Double get() = re * re + im * im
    val abs: Double get() = sqrt(absSquared)

    fun clampedMagnitude(maxMag: Double): Complex {
        val mag = abs
        if (mag <= maxMag || mag < 1e-12) return this
        return this * (maxMag / mag)
    }

    operator fun plus(other: Complex) = Complex(re + other.re, im + other.im)
    operator fun minus(other: Complex) = Complex(re - other.re, im - other.im)
    operator fun times(other: Complex) = Complex(
        re * other.re - im * other.im,
        re * other.im + im * other.re
    )
    operator fun times(scalar: Double) = Complex(re * scalar, im * scalar)
    operator fun div(scalar: Double) = Complex(re / scalar, im / scalar)
    operator fun div(other: Complex): Complex {
        val d = other.absSquared
        return Complex(
            (re * other.re + im * other.im) / d,
            (im * other.re - re * other.im) / d
        )
    }

    companion object {
        val ZERO = Complex(0.0, 0.0)
        val ONE = Complex(1.0, 0.0)
    }
}

/**
 * 단위 원(|z| = 1)과 직교하는 반전 원 (|center|^2 = 1 + radius^2)
 */
data class InversionCircle(val center: Complex, val radius: Double) {
    private val rSq: Double = radius * radius

    /** 원에 대한 반전: I(z) = c + r^2 / conj(z - c) */
    fun invert(z: Complex): Complex {
        val dz = z - center
        val denom = dz.absSquared
        if (denom < 1e-12) return center
        val scale = rSq / denom
        return Complex(center.re + dz.re * scale, center.im + dz.im * scale)
    }

    /** 단위 원반 내부 원 (c0, r0)의 반전 결과 (유클리드 중심, 반지름) */
    fun invertCircle(c0: Complex, r0: Double): Pair<Complex, Double> {
        val dz = c0 - center
        val denom = dz.absSquared - r0 * r0
        val scale = rSq / denom
        val newCenter = Complex(center.re + dz.re * scale, center.im + dz.im * scale)
        return newCenter to (r0 * scale)
    }
}

/**
 * SU(1,1) 행렬 기반 방향 보존 Möbius 변환:
 * M(z) = (alpha * z + beta) / (conj(beta) * z + conj(alpha))
 */
data class MobiusTransform(val alpha: Complex, val beta: Complex) {

    fun apply(z: Complex): Complex {
        val num = alpha * z + beta
        val den = beta.conjugate * z + alpha.conjugate
        return num / den
    }

    /** 단위 원반 내부 원 (c, r)의 정확한 뫼비우스 변환 결과 (유클리드 중심, 반지름) */
    fun applyCircle(c: Complex, r: Double): Pair<Complex, Double> {
        val c1 = beta.conjugate * c + alpha.conjugate
        val r1Sq = beta.absSquared * r * r
        val denom = max(c1.absSquared - r1Sq, 1e-12)
        val num = (alpha * c + beta) * c1.conjugate - (alpha * beta) * (r * r)
        return (num / denom) to (r / denom)
    }

    /** 합성 변환: this(other(z)) */
    fun composed(other: MobiusTransform): MobiusTransform {
        val a = alpha * other.alpha + beta * other.beta.conjugate
        val b = alpha * other.beta + beta * other.alpha.conjugate
        val norm = sqrt(max(a.absSquared - b.absSquared, 1e-12))
        return MobiusTransform(a / norm, b / norm)
    }

    /** 중심 시계가 화면 밖으로 무한히 벗어나지 않도록 |M(0)| <= maxOffset 제한 */
    fun clamped(maxOffset: Double = 0.82): MobiusTransform {
        val originImage = beta / alpha.conjugate
        val mag = originImage.abs
        if (mag <= maxOffset) return this

        val newOffset = originImage * (maxOffset / mag)
        val alphaMag = max(alpha.abs, 1e-12)
        val phase = alpha / alphaMag
        val scale = 1.0 / sqrt(1.0 - newOffset.absSquared)
        val newAlpha = phase * scale
        val newBeta = newOffset * newAlpha.conjugate
        return MobiusTransform(newAlpha, newBeta)
    }

    companion object {
        val IDENTITY = MobiusTransform(Complex.ONE, Complex.ZERO)

        fun rotation(radians: Double): MobiusTransform {
            val half = radians * 0.5
            return MobiusTransform(Complex(cos(half), sin(half)), Complex.ZERO)
        }

        fun translation(w: Complex): MobiusTransform {
            val clamped = w.clampedMagnitude(0.95)
            val scale = 1.0 / sqrt(1.0 - clamped.absSquared)
            return MobiusTransform(Complex(scale, 0.0), clamped * scale)
        }
    }
} 
