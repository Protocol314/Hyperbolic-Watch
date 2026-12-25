import Foundation

struct TickSegment {
    let start: Complex
    let end: Complex
    let isMajor: Bool
}

struct HyperbolicTile {
    let circleCenter: Complex
    let circleRadius: Double
    let pivot: Complex
    let inversions: [InversionCircle]
    let lastGenIndex: Int
    let ticks: [TickSegment]

    var inverted: Bool { inversions.count % 2 == 1 }

    func transform(_ z: Complex) -> Complex {
        var point = z
        for circle in inversions {
            point = circle.invert(point)
        }
        return point
    }
}

struct HyperbolicTiling {
    let baseClockRadius: Double
    let generatorArcs: [[Complex]]
    let tiles: [HyperbolicTile]

    static func isValidHyperbolic(p: Int, q: Int) -> Bool {
        (p - 2) * (q - 2) > 4
    }

    static func build(
        p: Int = 6,
        q: Int = 4,
        maxDepth: Int = 3,
        clockScale: Double = 0.94
    ) -> HyperbolicTiling {
        let validP = isValidHyperbolic(p: p, q: q) ? p : 6
        let validQ = isValidHyperbolic(p: p, q: q) ? q : 4

        let coshRho = cos(.pi / Double(validQ)) / sin(.pi / Double(validP))
        let sinhRho = sqrt(coshRho * coshRho - 1.0)
        let centerDist = coshRho / sinhRho
        let circleRadius = 1.0 / sinhRho
        let inRadius = centerDist - circleRadius
        let baseClockRadius = inRadius * clockScale

        let generators: [InversionCircle] = (0..<validP).map { k in
            let angle = Double(k) * (2.0 * .pi / Double(validP))
            return InversionCircle(
                center: Complex(cos(angle) * centerDist, sin(angle) * centerDist),
                radius: circleRadius
            )
        }

        let generatorArcs: [[Complex]] = generators.map { circle in
            buildGeneratorArc(circle: circle, segments: 24)
        }

        let baseTicks: [TickSegment] = (0..<12).map { h in
            let theta = Double(h) * (.pi / 6.0) - .pi / 2.0
            let isMajor = h % 3 == 0
            let innerRatio = isMajor ? 0.72 : 0.80
            let outerRatio = 0.92
            let cosT = cos(theta)
            let sinT = sin(theta)
            return TickSegment(
                start: Complex(cosT * baseClockRadius * innerRatio, sinT * baseClockRadius * innerRatio),
                end: Complex(cosT * baseClockRadius * outerRatio, sinT * baseClockRadius * outerRatio),
                isMajor: isMajor
            )
        }

        let rootTile = HyperbolicTile(
            circleCenter: .zero,
            circleRadius: baseClockRadius,
            pivot: .zero,
            inversions: [],
            lastGenIndex: -1,
            ticks: baseTicks
        )

        var allTiles = [rootTile]
        let maxTiles = 320

        func expandLayer(_ currentLayer: [HyperbolicTile], remainingDepth: Int) {
            guard remainingDepth > 0, !currentLayer.isEmpty, allTiles.count < maxTiles else { return }
            var nextLayer: [HyperbolicTile] = []

            for parent in currentLayer {
                for (genIndex, gen) in generators.enumerated() {
                    if allTiles.count >= maxTiles { break }
                    if genIndex == parent.lastGenIndex { continue }

                    let newPivot = gen.invert(parent.pivot)
                    let isDuplicate = allTiles.contains { ($0.pivot - newPivot).absSquared < 1e-6 }
                    if isDuplicate { continue }

                    let (newCenter, newRadius) = gen.invertCircle(
                        center: parent.circleCenter,
                        radius: parent.circleRadius
                    )
                    if newRadius < 0.012 { continue }

                    let newTicks = parent.ticks.map { seg in
                        TickSegment(
                            start: gen.invert(seg.start),
                            end: gen.invert(seg.end),
                            isMajor: seg.isMajor
                        )
                    }

                    let child = HyperbolicTile(
                        circleCenter: newCenter,
                        circleRadius: newRadius,
                        pivot: newPivot,
                        inversions: parent.inversions + [gen],
                        lastGenIndex: genIndex,
                        ticks: newTicks
                    )
                    allTiles.append(child)
                    nextLayer.append(child)
                }
            }
            expandLayer(nextLayer, remainingDepth: remainingDepth - 1)
        }

        expandLayer([rootTile], remainingDepth: maxDepth)
        return HyperbolicTiling(
            baseClockRadius: baseClockRadius,
            generatorArcs: generatorArcs,
            tiles: allTiles
        )
    }

    private static func buildGeneratorArc(circle: InversionCircle, segments: Int) -> [Complex] {
        let angleToOrigin = atan2(-circle.center.im, -circle.center.re)
        let phi = atan2(1.0, circle.radius)
        return (0...segments).map { i in
            let t = Double(i) / Double(segments)
            let a = angleToOrigin - phi + t * (2.0 * phi)
            return Complex(
                circle.center.re + cos(a) * circle.radius,
                circle.center.im + sin(a) * circle.radius
            )
        }
    }
}  
