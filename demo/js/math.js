(function (global) {
  class Complex {
    constructor(re, im) {
      this.re = re;
      this.im = im;
    }

    get conjugate() {
      return new Complex(this.re, -this.im);
    }

    get absSquared() {
      return this.re * this.re + this.im * this.im;
    }

    get abs() {
      return Math.sqrt(this.absSquared);
    }

    clampedMagnitude(maxMag) {
      const mag = this.abs;
      if (mag <= maxMag || mag < 1e-12) return this;
      return this.scale(maxMag / mag);
    }

    add(other) {
      return new Complex(this.re + other.re, this.im + other.im);
    }

    sub(other) {
      return new Complex(this.re - other.re, this.im - other.im);
    }

    mul(other) {
      return new Complex(
        this.re * other.re - this.im * other.im,
        this.re * other.im + this.im * other.re
      );
    }

    scale(k) {
      return new Complex(this.re * k, this.im * k);
    }

    divScalar(k) {
      return new Complex(this.re / k, this.im / k);
    }

    div(other) {
      const d = other.absSquared;
      return new Complex(
        (this.re * other.re + this.im * other.im) / d,
        (this.im * other.re - this.re * other.im) / d
      );
    }
  }

  Complex.ZERO = new Complex(0, 0);
  Complex.ONE = new Complex(1, 0);

  class InversionCircle {
    constructor(center, radius) {
      this.center = center;
      this.radius = radius;
      this.radiusSquared = radius * radius;
    }

    invert(z) {
      const dz = z.sub(this.center);
      const denom = dz.absSquared;
      if (denom < 1e-12) return this.center;
      const scale = this.radiusSquared / denom;
      return new Complex(
        this.center.re + dz.re * scale,
        this.center.im + dz.im * scale
      );
    }

    invertCircle(c0, r0) {
      const dz = c0.sub(this.center);
      const denom = dz.absSquared - r0 * r0;
      const scale = this.radiusSquared / denom;
      return {
        center: new Complex(
          this.center.re + dz.re * scale,
          this.center.im + dz.im * scale
        ),
        radius: r0 * scale
      };
    }
  }

  class MobiusTransform {
    constructor(alpha, beta) {
      this.alpha = alpha;
      this.beta = beta;
    }

    static rotation(radians) {
      const half = radians * 0.5;
      return new MobiusTransform(
        new Complex(Math.cos(half), Math.sin(half)),
        Complex.ZERO
      );
    }

    static translation(w) {
      const clamped = w.clampedMagnitude(0.95);
      const scale = 1 / Math.sqrt(1 - clamped.absSquared);
      return new MobiusTransform(
        new Complex(scale, 0),
        clamped.scale(scale)
      );
    }

    apply(z) {
      const num = this.alpha.mul(z).add(this.beta);
      const den = this.beta.conjugate.mul(z).add(this.alpha.conjugate);
      return num.div(den);
    }

    applyCircle(c, r) {
      const c1 = this.beta.conjugate.mul(c).add(this.alpha.conjugate);
      const r1Sq = this.beta.absSquared * r * r;
      const denom = Math.max(c1.absSquared - r1Sq, 1e-12);
      const num = this.alpha
        .mul(c)
        .add(this.beta)
        .mul(c1.conjugate)
        .sub(this.alpha.mul(this.beta).scale(r * r));
      return {
        center: num.divScalar(denom),
        radius: r / denom
      };
    }

    composed(other) {
      const a = this.alpha.mul(other.alpha).add(this.beta.mul(other.beta.conjugate));
      const b = this.alpha.mul(other.beta).add(this.beta.mul(other.alpha.conjugate));
      const norm = Math.sqrt(Math.max(a.absSquared - b.absSquared, 1e-12));
      return new MobiusTransform(a.divScalar(norm), b.divScalar(norm));
    }

    clamped(maxOffset) {
      const originImage = this.beta.div(this.alpha.conjugate);
      const mag = originImage.abs;
      if (mag <= maxOffset) return this;

      const newOffset = originImage.scale(maxOffset / mag);
      const alphaMag = Math.max(this.alpha.abs, 1e-12);
      const phase = this.alpha.divScalar(alphaMag);
      const scale = 1 / Math.sqrt(1 - newOffset.absSquared);
      const newAlpha = phase.scale(scale);
      const newBeta = newOffset.mul(newAlpha.conjugate);
      return new MobiusTransform(newAlpha, newBeta);
    }

    originOffset() {
      return this.beta.div(this.alpha.conjugate).abs;
    }

    rotationDegrees() {
      let deg = (2 * Math.atan2(this.alpha.im, this.alpha.re) * 180) / Math.PI;
      while (deg > 180) deg -= 360;
      while (deg < -180) deg += 360;
      return deg;
    }
  }

  MobiusTransform.IDENTITY = new MobiusTransform(Complex.ONE, Complex.ZERO);

  global.HyperbolicMath = {
    Complex,
    InversionCircle,
    MobiusTransform
  };
})(window);
