// HyperbolicMath.swift

import Foundation

struct Complex {
    var re: Double
    var im: Double

    static let zero = Complex(0, 0)
    static let one = Complex(1, 0)

    init(_ re: Double, _ im: Double) {
        self.re = re
        self.im = im
    }

    var conjugate: Complex { Complex(re, -im) }
    var absSquared: Double { re * re + im * im }
    var abs: Double { sqrt(absSquared) }

    func clampedMagnitude(_ maxMag: Double) -> Complex {
        let mag = abs
        guard mag > maxMag, mag > 1e-12 else { return self }
        return self * (maxMag / mag)
    }

    static func + (lhs: Complex, rhs: Complex) -> Complex {
        Complex(lhs.re + rhs.re, lhs.im + rhs.im)
    }

    static func - (lhs: Complex, rhs: Complex) -> Complex {
        Complex(lhs.re - rhs.re, lhs.im - rhs.im)
    }

    static func * (lhs: Complex, rhs: Complex) -> Complex {
        Complex(
            lhs.re * rhs.re - lhs.im * rhs.im,
            lhs.re * rhs.im + lhs.im * rhs.re
        )
    }

    static func * (lhs: Complex, rhs: Double) -> Complex {
        Complex(lhs.re * rhs, lhs.im * rhs)
    }

    static func / (lhs: Complex, rhs: Double) -> Complex {
        Complex(lhs.re / rhs, lhs.im / rhs)
    }

    static func / (lhs: Complex, rhs: Complex) -> Complex {
        let d = rhs.absSquared
        return Complex(
            (lhs.re * rhs.re + lhs.im * rhs.im) / d,
            (lhs.im * rhs.re - lhs.re * rhs.im) / d
        )
    }
}

/// 단위 원(|z| = 1)과 직교하는 반전 원 (|center|^2 = 1 + radius^2)
struct InversionCircle {
    let center: Complex
    let radius: Double
    private let radiusSquared: Double

    init(center: Complex, radius: Double) {
        self.center = center
        self.radius = radius
        self.radiusSquared = radius * radius
    }

    /// 원에 대한 반전: I(z) = c + r^2 / conj(z - c)
    func invert(_ z: Complex) -> Complex {
        let dz = z - center
        let denom = dz.absSquared
        guard denom >= 1e-12 else { return center }
        let scale = radiusSquared / denom
        return Complex(center.re + dz.re * scale, center.im + dz.im * scale)
    }

    /// 단위 원반 내부 원 (c0, r0)의 반전 결과 (유클리드 중심, 반지름)
    func invertCircle(center c0: Complex, radius r0: Double) -> (center: Complex, radius: Double) {
        let dz = c0 - center
        let denom = dz.absSquared - r0 * r0
        let scale = radiusSquared / denom
        let newCenter = Complex(center.re + dz.re * scale, center.im + dz.im * scale)
        return (newCenter, r0 * scale)
    }
}

/// SU(1,1) 행렬 기반 방향 보존 Möbius 변환: M(z) = (alpha * z + beta) / (conj(beta) * z + conj(alpha))
struct MobiusTransform {
    let alpha: Complex
    let beta: Complex

    static let identity = MobiusTransform(alpha: .one, beta: .zero)

    static func rotation(_ radians: Double) -> MobiusTransform {
        let half = radians * 0.5
        return MobiusTransform(alpha: Complex(cos(half), sin(half)), beta: .zero)
    }

    static func translation(_ w: Complex) -> MobiusTransform {
        let clamped = w.clampedMagnitude(0.95)
        let scale = 1.0 / sqrt(1.0 - clamped.absSquared)
        return MobiusTransform(alpha: Complex(scale, 0), beta: clamped * scale)
    }

    func apply(_ z: Complex) -> Complex {
        let num = alpha * z + beta
        let den = beta.conjugate * z + alpha.conjugate
        return num / den
    }

    /// 단위 원반 내부 원 (c, r)의 정확한 뫼비우스 변환 결과 (유클리드 중심, 반지름)
    func applyCircle(center c: Complex, radius r: Double) -> (center: Complex, radius: Double) {
        let c1 = beta.conjugate * c + alpha.conjugate
        let r1Sq = beta.absSquared * r * r
        let denom = max(c1.absSquared - r1Sq, 1e-12)
        let num = (alpha * c + beta) * c1.conjugate - (alpha * beta) * (r * r)
        return (num / denom, r / denom)
    }

    /// 합성 변환: self(other(z))
    func composed(with other: MobiusTransform) -> MobiusTransform {
        let a = alpha * other.alpha + beta * other.beta.conjugate
        let b = alpha * other.beta + beta * other.alpha.conjugate
        let norm = sqrt(max(a.absSquared - b.absSquared, 1e-12))
        return MobiusTransform(alpha: a / norm, beta: b / norm)
    }

    /// 중심 시계가 화면 밖으로 무한히 벗어나지 않도록 |M(0)| <= maxOffset 제한
    func clamped(maxOffset: Double = 0.82) -> MobiusTransform {
        let originImage = beta / alpha.conjugate
        let mag = originImage.abs
        guard mag > maxOffset else { return self }

        let newOffset = originImage * (maxOffset / mag)
        let alphaMag = max(alpha.abs, 1e-12)
        let phase = alpha / alphaMag
        let scale = 1.0 / sqrt(1.0 - newOffset.absSquared)
        let newAlpha = phase * scale
        let newBeta = newOffset * newAlpha.conjugate
        return MobiusTransform(alpha: newAlpha, beta: newBeta)
    }
} 
