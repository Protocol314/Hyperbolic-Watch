import kotlin.math.PI
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt

data class TickSegment(
    val start: Complex,
    val end: Complex,
    val isMajor: Boolean
)

data class HyperbolicTile(
    val circleCenter: Complex,
    val circleRadius: Double,
    val pivot: Complex,
    val inversions: List<InversionCircle>,
    val lastGenIndex: Int,
    val ticks: List<TickSegment>
) {
    val inverted: Boolean get() = inversions.size % 2 == 1

    fun transform(z: Complex): Complex {
        var point = z
        for (circle in inversions) {
            point = circle.invert(point)
        }
        return point
    }
}

data class TilingSpec(
    val baseClockRadius: Double,
    val generatorArcs: List<List<Complex>>,
    val tiles: List<HyperbolicTile>
)

fun isValidHyperbolic(p: Int, q: Int): Boolean = (p - 2) * (q - 2) > 4

fun buildTilingSpec(
    p: Int = 6,
    q: Int = 4,
    maxDepth: Int = 3,
    clockScale: Double = 0.94
): TilingSpec {
    val validP = if (isValidHyperbolic(p, q)) p else 6
    val validQ = if (isValidHyperbolic(p, q)) q else 4

    val coshRho = cos(PI / validQ) / sin(PI / validP)
    val sinhRho = sqrt(coshRho * coshRho - 1.0)
    val centerDist = coshRho / sinhRho
    val circleRadius = 1.0 / sinhRho
    val inRadius = centerDist - circleRadius
    val baseClockRadius = inRadius * clockScale

    val generators = List(validP) { k ->
        val angle = k * (2.0 * PI / validP)
        InversionCircle(
            center = Complex(cos(angle) * centerDist, sin(angle) * centerDist),
            radius = circleRadius
        )
    }

    val generatorArcs = generators.map { buildGeneratorArc(it, segments = 24) }

    val baseTicks = List(12) { h ->
        val theta = h * (PI / 6.0) - PI / 2.0
        val isMajor = h % 3 == 0
        val innerRatio = if (isMajor) 0.72 else 0.80
        val outerRatio = 0.92
        val cosT = cos(theta)
        val sinT = sin(theta)
        TickSegment(
            start = Complex(cosT * baseClockRadius * innerRatio, sinT * baseClockRadius * innerRatio),
            end = Complex(cosT * baseClockRadius * outerRatio, sinT * baseClockRadius * outerRatio),
            isMajor = isMajor
        )
    }

    val rootTile = HyperbolicTile(
        circleCenter = Complex.ZERO,
        circleRadius = baseClockRadius,
        pivot = Complex.ZERO,
        inversions = emptyList(),
        lastGenIndex = -1,
        ticks = baseTicks
    )

    val allTiles = mutableListOf(rootTile)
    val maxTiles = 320

    fun expandLayer(currentLayer: List<HyperbolicTile>, remainingDepth: Int) {
        if (remainingDepth <= 0 || currentLayer.isEmpty() || allTiles.size >= maxTiles) return

        val nextLayer = mutableListOf<HyperbolicTile>()
        for (parent in currentLayer) {
            for (genIndex in generators.indices) {
                if (allTiles.size >= maxTiles) break
                if (genIndex == parent.lastGenIndex) continue

                val gen = generators[genIndex]
                val newPivot = gen.invert(parent.pivot)
                val isDuplicate = allTiles.any { (it.pivot - newPivot).absSquared < 1e-6 }
                if (isDuplicate) continue

                val (newCenter, newRadius) = gen.invertCircle(parent.circleCenter, parent.circleRadius)
                if (newRadius < 0.012) continue

                val newTicks = parent.ticks.map { seg ->
                    TickSegment(
                        start = gen.invert(seg.start),
                        end = gen.invert(seg.end),
                        isMajor = seg.isMajor
                    )
                }

                val child = HyperbolicTile(
                    circleCenter = newCenter,
                    circleRadius = newRadius,
                    pivot = newPivot,
                    inversions = parent.inversions + gen,
                    lastGenIndex = genIndex,
                    ticks = newTicks
                )
                allTiles.add(child)
                nextLayer.add(child)
            }
        }
        expandLayer(nextLayer, remainingDepth - 1)
    }

    expandLayer(listOf(rootTile), maxDepth)
    return TilingSpec(
        baseClockRadius = baseClockRadius,
        generatorArcs = generatorArcs,
        tiles = allTiles
    )
}

private fun buildGeneratorArc(circle: InversionCircle, segments: Int): List<Complex> {
    val angleToOrigin = atan2(-circle.center.im, -circle.center.re)
    val phi = atan2(1.0, circle.radius)
    return List(segments + 1) { i ->
        val t = i.toDouble() / segments.toDouble()
        val a = angleToOrigin - phi + t * (2.0 * phi)
        Complex(
            circle.center.re + cos(a) * circle.radius,
            circle.center.im + sin(a) * circle.radius
        )
    }
} 
