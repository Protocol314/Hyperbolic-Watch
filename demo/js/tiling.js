(function (global) {
  const { Complex, InversionCircle } = global.HyperbolicMath;

  function isValidHyperbolic(p, q) {
    return (p - 2) * (q - 2) > 4;
  }

  function buildGeneratorArc(circle, segments) {
    const angleToOrigin = Math.atan2(-circle.center.im, -circle.center.re);
    const phi = Math.atan2(1, circle.radius);
    const pts = [];
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const a = angleToOrigin - phi + t * (2 * phi);
      pts.push(
        new Complex(
          circle.center.re + Math.cos(a) * circle.radius,
          circle.center.im + Math.sin(a) * circle.radius
        )
      );
    }
    return pts;
  }

  function buildTilingSpec(p, q, maxDepth, clockScale) {
    const validP = isValidHyperbolic(p, q) ? p : 6;
    const validQ = isValidHyperbolic(p, q) ? q : 4;

    const coshRho = Math.cos(Math.PI / validQ) / Math.sin(Math.PI / validP);
    const sinhRho = Math.sqrt(coshRho * coshRho - 1);
    const centerDist = coshRho / sinhRho;
    const circleRadius = 1 / sinhRho;
    const inRadius = centerDist - circleRadius;
    const baseClockRadius = inRadius * clockScale;

    const generators = [];
    const generatorArcs = [];
    for (let k = 0; k < validP; k++) {
      const angle = k * ((2 * Math.PI) / validP);
      const circle = new InversionCircle(
        new Complex(Math.cos(angle) * centerDist, Math.sin(angle) * centerDist),
        circleRadius
      );
      generators.push(circle);
      generatorArcs.push(buildGeneratorArc(circle, 24));
    }

    const baseTicks = [];
    for (let h = 0; h < 12; h++) {
      const theta = h * (Math.PI / 6) - Math.PI / 2;
      const isMajor = h % 3 === 0;
      const innerRatio = isMajor ? 0.72 : 0.80;
      const outerRatio = 0.92;
      const cosT = Math.cos(theta);
      const sinT = Math.sin(theta);
      baseTicks.push({
        start: new Complex(cosT * baseClockRadius * innerRatio, sinT * baseClockRadius * innerRatio),
        end: new Complex(cosT * baseClockRadius * outerRatio, sinT * baseClockRadius * outerRatio),
        isMajor
      });
    }

    const rootTile = {
      depth: 0,
      circleCenter: Complex.ZERO,
      circleRadius: baseClockRadius,
      pivot: Complex.ZERO,
      inversions: [],
      lastGenIndex: -1,
      inverted: false,
      ticks: baseTicks,
      transform(z) {
        return z;
      }
    };

    const allTiles = [rootTile];
    const maxTiles = 320;

    function makeTransform(inversions) {
      return function transform(z) {
        let pt = z;
        for (let i = 0; i < inversions.length; i++) {
          pt = inversions[i].invert(pt);
        }
        return pt;
      };
    }

    function expandLayer(currentLayer, currentDepth) {
      if (currentDepth >= maxDepth || currentLayer.length === 0 || allTiles.length >= maxTiles) {
        return;
      }

      const nextLayer = [];
      for (let i = 0; i < currentLayer.length; i++) {
        const parent = currentLayer[i];
        for (let genIndex = 0; genIndex < generators.length; genIndex++) {
          if (allTiles.length >= maxTiles) break;
          if (genIndex === parent.lastGenIndex) continue;

          const gen = generators[genIndex];
          const newPivot = gen.invert(parent.pivot);

          let duplicate = false;
          for (let j = 0; j < allTiles.length; j++) {
            if (allTiles[j].pivot.sub(newPivot).absSquared < 1e-6) {
              duplicate = true;
              break;
            }
          }
          if (duplicate) continue;

          const mapped = gen.invertCircle(parent.circleCenter, parent.circleRadius);
          if (mapped.radius < 0.012) continue;

          const newInversions = parent.inversions.concat(gen);
          const newTicks = parent.ticks.map((seg) => ({
            start: gen.invert(seg.start),
            end: gen.invert(seg.end),
            isMajor: seg.isMajor
          }));

          const child = {
            depth: currentDepth + 1,
            circleCenter: mapped.center,
            circleRadius: mapped.radius,
            pivot: newPivot,
            inversions: newInversions,
            lastGenIndex: genIndex,
            inverted: newInversions.length % 2 === 1,
            ticks: newTicks,
            transform: makeTransform(newInversions)
          };

          allTiles.push(child);
          nextLayer.push(child);
        }
      }

      expandLayer(nextLayer, currentDepth + 1);
    }

    expandLayer([rootTile], 0);

    return {
      p: validP,
      q: validQ,
      maxDepth,
      centerDist,
      circleRadius,
      inRadius,
      baseClockRadius,
      generators,
      generatorArcs,
      tiles: allTiles
    };
  }

  global.HyperbolicTiling = {
    isValidHyperbolic,
    buildTilingSpec
  };
})(window);
