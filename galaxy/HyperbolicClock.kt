import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.rotary.onRotaryScrollEvent
import androidx.compose.ui.layout.onSizeChanged
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import java.util.Calendar
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun HyperbolicClock(
    isAmbient: Boolean = false
) {
    val context = LocalContext.current
    val calendar = remember { Calendar.getInstance() }
    val focusRequester = remember { FocusRequester() }
    val clipDiskPath = remember { Path() }

    var config by remember { mutableStateOf(HyperbolicConfigStore.load(context)) }
    var showSettings by remember { mutableStateOf(false) }
    var currentTime by remember { mutableLongStateOf(System.currentTimeMillis()) }
    var camera by remember { mutableStateOf(MobiusTransform.IDENTITY) }
    var diskRadiusPx by remember { mutableFloatStateOf(1f) }

    val tiling = remember(config.preset, config.maxDepth, config.clockScale) {
        buildTilingSpec(
            p = config.preset.p,
            q = config.preset.q,
            maxDepth = config.maxDepth,
            clockScale = config.clockScale
        )
    }

    fun updateConfig(next: HyperbolicConfig) {
        config = next
        camera = camera.clamped(maxOffset = next.maxOffset)
        HyperbolicConfigStore.save(context, next)
    }

    LaunchedEffect(showSettings) {
        if (!showSettings) {
            focusRequester.requestFocus()
        }
    }

    LaunchedEffect(isAmbient) {
        if (isAmbient) showSettings = false
    }

    LaunchedEffect(isAmbient, config.sweepSeconds) {
        while (isActive) {
            val now = System.currentTimeMillis()
            currentTime = now
            val sleepMs = when {
                isAmbient -> 60_000L - (now % 60_000L)
                !config.sweepSeconds -> 1_000L - (now % 1_000L)
                else -> 33L
            }
            delay(sleepMs)
        }
    }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
    ) {
        Canvas(
            modifier = Modifier
                .fillMaxSize()
                .onSizeChanged { intSize ->
                    val minDim = minOf(intSize.width, intSize.height).toFloat()
                    diskRadiusPx = (minDim / 2f * 0.95f).coerceAtLeast(1f)
                }
                .pointerInput(isAmbient, showSettings, config.maxOffset) {
                    if (isAmbient || showSettings) return@pointerInput
                    detectDragGestures { change, dragAmount ->
                        change.consume()
                        val dx = (dragAmount.x / diskRadiusPx).toDouble()
                        val dy = (dragAmount.y / diskRadiusPx).toDouble()
                        val delta = Complex(dx, dy).clampedMagnitude(0.35)
                        camera = MobiusTransform.translation(delta)
                            .composed(camera)
                            .clamped(maxOffset = config.maxOffset)
                    }
                }
                .pointerInput(isAmbient, showSettings) {
                    if (isAmbient || showSettings) return@pointerInput
                    detectTapGestures(
                        onDoubleTap = { camera = MobiusTransform.IDENTITY },
                        onLongPress = { showSettings = true }
                    )
                }
                .onRotaryScrollEvent { event ->
                    if (isAmbient || showSettings) return@onRotaryScrollEvent false
                    val deltaRad = event.verticalScrollPixels * 0.004
                    camera = MobiusTransform.rotation(deltaRad)
                        .composed(camera)
                        .clamped(maxOffset = config.maxOffset)
                    true
                }
                .focusRequester(focusRequester)
                .focusable()
        ) {
            calendar.timeInMillis = currentTime
            val hour = calendar.get(Calendar.HOUR).toDouble()
            val minute = calendar.get(Calendar.MINUTE).toDouble()
            val second = calendar.get(Calendar.SECOND).toDouble()
            val millis = calendar.get(Calendar.MILLISECOND).toDouble()
            val smoothSecond = if (config.sweepSeconds && !isAmbient) second + millis / 1000.0 else second

            val minuteVal = minute + if (isAmbient) 0.0 else smoothSecond / 60.0
            val hourAngle = (hour + minuteVal / 60.0) * PI / 6.0 - PI / 2.0
            val minuteAngle = minuteVal * PI / 30.0 - PI / 2.0
            val secondAngle = smoothSecond * PI / 30.0 - PI / 2.0

            val r0 = tiling.baseClockRadius
            val hourTip = Complex(cos(hourAngle) * r0 * 0.50, sin(hourAngle) * r0 * 0.50)
            val hourMid = hourTip * 0.5
            val minuteTip = Complex(cos(minuteAngle) * r0 * 0.76, sin(minuteAngle) * r0 * 0.76)
            val minuteMid = minuteTip * 0.5
            val secondTip = Complex(cos(secondAngle) * r0 * 0.86, sin(secondAngle) * r0 * 0.86)
            val secondMid = secondTip * 0.5

            val diskCenter = Offset(size.width / 2f, size.height / 2f)
            val diskRadius = size.minDimension / 2f * 0.95f

            clipDiskPath.reset()
            clipDiskPath.addOval(Rect(center = diskCenter, radius = diskRadius))

            clipPath(clipDiskPath) {
                if (config.showGenerators && !isAmbient) {
                    val guideColor = Color(0x5260A5FA)
                    val guideStroke = 1.dp.toPx()
                    for (arc in tiling.generatorArcs) {
                        for (i in 0 until arc.lastIndex) {
                            drawLine(
                                color = guideColor,
                                start = camera.apply(arc[i]).toScreen(diskCenter, diskRadius),
                                end = camera.apply(arc[i + 1]).toScreen(diskCenter, diskRadius),
                                strokeWidth = guideStroke
                            )
                        }
                    }
                }

                val refRadius = tiling.baseClockRadius.coerceAtLeast(0.05)

                for (tile in tiling.tiles) {
                    drawHyperbolicClockTile(
                        tile = tile,
                        camera = camera,
                        diskCenter = diskCenter,
                        diskRadius = diskRadius,
                        refRadius = refRadius,
                        hourMid = hourMid,
                        hourTip = hourTip,
                        minuteMid = minuteMid,
                        minuteTip = minuteTip,
                        secondMid = secondMid,
                        secondTip = secondTip,
                        config = config,
                        isAmbient = isAmbient
                    )
                }
            }

            drawCircle(
                color = if (isAmbient) Color.DarkGray else Color(0xFFFF6B00),
                radius = diskRadius,
                center = diskCenter,
                style = Stroke(width = 2.dp.toPx())
            )
        }

        if (showSettings && !isAmbient) {
            HyperbolicSettingsOverlay(
                config = config,
                onConfigChange = { updateConfig(it) },
                onResetCamera = { camera = MobiusTransform.IDENTITY },
                onDismiss = { showSettings = false }
            )
        }
    }
}

private fun DrawScope.drawHyperbolicClockTile(
    tile: HyperbolicTile,
    camera: MobiusTransform,
    diskCenter: Offset,
    diskRadius: Float,
    refRadius: Double,
    hourMid: Complex,
    hourTip: Complex,
    minuteMid: Complex,
    minuteTip: Complex,
    secondMid: Complex,
    secondTip: Complex,
    config: HyperbolicConfig,
    isAmbient: Boolean
) {
    val (viewCenter, viewRadius) = camera.applyCircle(tile.circleCenter, tile.circleRadius)
    val screenRadius = (viewRadius * diskRadius).toFloat()
    if (config.enableLOD && screenRadius < 2.dp.toPx()) return

    val screenCenter = viewCenter.toScreen(diskCenter, diskRadius)
    val screenPivot = camera.apply(tile.pivot).toScreen(diskCenter, diskRadius)
    val weightScale = (viewRadius / refRadius).toFloat().coerceIn(0.22f, 1.0f)
    val emphasizeMirror = config.highlightMirror && tile.inverted

    val dialFill = when {
        isAmbient -> Color.Transparent
        emphasizeMirror -> Color(0xFF23140A)
        else -> Color(0xFF14181F)
    }
    val primaryColor = when {
        isAmbient -> Color.LightGray
        emphasizeMirror -> Color(0xFFFFB74D)
        else -> Color.White
    }
    val secondColor = if (emphasizeMirror) Color(0xFF4FC3F7) else Color(0xFFFF6B00)

    if (dialFill != Color.Transparent) {
        drawCircle(color = dialFill, radius = screenRadius, center = screenCenter)
    }
    drawCircle(
        color = primaryColor.copy(alpha = if (isAmbient) 0.45f else 0.55f),
        radius = screenRadius,
        center = screenCenter,
        style = Stroke(width = (1.2f * weightScale).dp.toPx().coerceAtLeast(0.75.dp.toPx()))
    )

    if (!config.enableLOD || screenRadius >= 14.dp.toPx()) {
        val majorWidth = (1.5f * weightScale).dp.toPx().coerceAtLeast(0.8.dp.toPx())
        val minorWidth = (0.8f * weightScale).dp.toPx().coerceAtLeast(0.5.dp.toPx())
        for (tick in tile.ticks) {
            drawLine(
                color = primaryColor.copy(alpha = if (tick.isMajor) 0.85f else 0.45f),
                start = camera.apply(tick.start).toScreen(diskCenter, diskRadius),
                end = camera.apply(tick.end).toScreen(diskCenter, diskRadius),
                strokeWidth = if (tick.isMajor) majorWidth else minorWidth,
                cap = StrokeCap.Round
            )
        }
    }

    val useCurved = !config.enableLOD || screenRadius >= 12.dp.toPx()

    drawGeodesicHand(
        tile = tile,
        camera = camera,
        screenPivot = screenPivot,
        mid = hourMid,
        tip = hourTip,
        diskCenter = diskCenter,
        diskRadius = diskRadius,
        color = primaryColor,
        strokeWidth = (2.8f * weightScale).dp.toPx().coerceAtLeast(0.9.dp.toPx()),
        curved = useCurved
    )
    drawGeodesicHand(
        tile = tile,
        camera = camera,
        screenPivot = screenPivot,
        mid = minuteMid,
        tip = minuteTip,
        diskCenter = diskCenter,
        diskRadius = diskRadius,
        color = primaryColor,
        strokeWidth = (1.9f * weightScale).dp.toPx().coerceAtLeast(0.75.dp.toPx()),
        curved = useCurved
    )

    if (!isAmbient && (!config.enableLOD || screenRadius >= 8.dp.toPx())) {
        drawGeodesicHand(
            tile = tile,
            camera = camera,
            screenPivot = screenPivot,
            mid = secondMid,
            tip = secondTip,
            diskCenter = diskCenter,
            diskRadius = diskRadius,
            color = secondColor,
            strokeWidth = (1.0f * weightScale).dp.toPx().coerceAtLeast(0.6.dp.toPx()),
            curved = useCurved
        )
    }

    if (!config.enableLOD || screenRadius >= 10.dp.toPx()) {
        drawCircle(
            color = if (isAmbient) Color.LightGray else secondColor,
            radius = (2.0f * weightScale).dp.toPx().coerceAtLeast(1.0.dp.toPx()),
            center = screenPivot
        )
    }
}

private fun DrawScope.drawGeodesicHand(
    tile: HyperbolicTile,
    camera: MobiusTransform,
    screenPivot: Offset,
    mid: Complex,
    tip: Complex,
    diskCenter: Offset,
    diskRadius: Float,
    color: Color,
    strokeWidth: Float,
    curved: Boolean
) {
    val screenTip = camera.apply(tile.transform(tip)).toScreen(diskCenter, diskRadius)
    if (curved) {
        val screenMid = camera.apply(tile.transform(mid)).toScreen(diskCenter, diskRadius)
        drawLine(color, screenPivot, screenMid, strokeWidth, StrokeCap.Round)
        drawLine(color, screenMid, screenTip, strokeWidth, StrokeCap.Round)
    } else {
        drawLine(color, screenPivot, screenTip, strokeWidth, StrokeCap.Round)
    }
}

private fun Complex.toScreen(diskCenter: Offset, diskRadius: Float): Offset =
    Offset(
        x = diskCenter.x + (re * diskRadius).toFloat(),
        y = diskCenter.y + (im * diskRadius).toFloat()
    ) 
