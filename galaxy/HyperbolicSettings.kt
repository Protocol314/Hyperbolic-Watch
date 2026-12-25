import android.content.Context
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.focusable
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicText
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.rotary.onRotaryScrollEvent
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

enum class TilingPreset(
    val key: String,
    val p: Int,
    val q: Int,
    val label: String
) {
    HEX_4("6,4", 6, 4, "{6, 4}"),
    PENT_4("5,4", 5, 4, "{5, 4}"),
    HEPT_3("7,3", 7, 3, "{7, 3}"),
    SQ_5("4,5", 4, 5, "{4, 5}"),
    OCT_3("8,3", 8, 3, "{8, 3}");

    companion object {
        fun fromKey(key: String?): TilingPreset =
            values().firstOrNull { it.key == key } ?: HEX_4
    }
}

data class HyperbolicConfig(
    val preset: TilingPreset = TilingPreset.HEX_4,
    val maxDepth: Int = 3,
    val clockScale: Double = 0.94,
    val maxOffset: Double = 0.82,
    val sweepSeconds: Boolean = true,
    val enableLOD: Boolean = true,
    val highlightMirror: Boolean = true,
    val showGenerators: Boolean = false
)

object HyperbolicConfigStore {
    private const val PREF_NAME = "hyperbolic_watch_prefs"

    fun load(context: Context): HyperbolicConfig {
        val prefs = context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
        return HyperbolicConfig(
            preset = TilingPreset.fromKey(prefs.getString("preset", TilingPreset.HEX_4.key)),
            maxDepth = prefs.getInt("max_depth", 3).coerceIn(1, 4),
            clockScale = prefs.getFloat("clock_scale", 0.94f).toDouble().coerceIn(0.70, 0.98),
            maxOffset = prefs.getFloat("max_offset", 0.82f).toDouble().coerceIn(0.40, 0.92),
            sweepSeconds = prefs.getBoolean("sweep_seconds", true),
            enableLOD = prefs.getBoolean("enable_lod", true),
            highlightMirror = prefs.getBoolean("highlight_mirror", true),
            showGenerators = prefs.getBoolean("show_generators", false)
        )
    }

    fun save(context: Context, config: HyperbolicConfig) {
        context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE).edit()
            .putString("preset", config.preset.key)
            .putInt("max_depth", config.maxDepth)
            .putFloat("clock_scale", config.clockScale.toFloat())
            .putFloat("max_offset", config.maxOffset.toFloat())
            .putBoolean("sweep_seconds", config.sweepSeconds)
            .putBoolean("enable_lod", config.enableLOD)
            .putBoolean("highlight_mirror", config.highlightMirror)
            .putBoolean("show_generators", config.showGenerators)
            .apply()
    }
}

@Composable
fun HyperbolicSettingsOverlay(
    config: HyperbolicConfig,
    onConfigChange: (HyperbolicConfig) -> Unit,
    onResetCamera: () -> Unit,
    onDismiss: () -> Unit
) {
    val scrollState = rememberScrollState()
    val focusRequester = remember { FocusRequester() }
    val coroutineScope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        focusRequester.requestFocus()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color(0xF50B0D11))
            .onRotaryScrollEvent { event ->
                coroutineScope.launch { scrollState.scrollBy(event.verticalScrollPixels) }
                true
            }
            .focusRequester(focusRequester)
            .focusable()
            .verticalScroll(scrollState)
            .padding(horizontal = 20.dp, vertical = 28.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        BasicText(
            text = "시계 설정",
            style = TextStyle(color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold)
        )

        Spacer(modifier = Modifier.height(2.dp))

        val presets = TilingPreset.values()
        val presetIdx = presets.indexOf(config.preset)
        StepperRow(
            label = "타일링",
            valueText = config.preset.label,
            onDecrement = {
                val next = presets[(presetIdx - 1 + presets.size) % presets.size]
                onConfigChange(config.copy(preset = next))
            },
            onIncrement = {
                val next = presets[(presetIdx + 1) % presets.size]
                onConfigChange(config.copy(preset = next))
            }
        )

        StepperRow(
            label = "탐색 깊이",
            valueText = "${config.maxDepth}",
            onDecrement = {
                onConfigChange(config.copy(maxDepth = (config.maxDepth - 1).coerceAtLeast(1)))
            },
            onIncrement = {
                onConfigChange(config.copy(maxDepth = (config.maxDepth + 1).coerceAtMost(4)))
            }
        )

        StepperRow(
            label = "반지름",
            valueText = "${(config.clockScale * 100).roundToInt()}%",
            onDecrement = {
                val next = ((config.clockScale - 0.04) * 100).roundToInt() / 100.0
                onConfigChange(config.copy(clockScale = next.coerceAtLeast(0.70)))
            },
            onIncrement = {
                val next = ((config.clockScale + 0.04) * 100).roundToInt() / 100.0
                onConfigChange(config.copy(clockScale = next.coerceAtMost(0.98)))
            }
        )

        StepperRow(
            label = "이동 반경",
            valueText = String.format("%.2f", config.maxOffset),
            onDecrement = {
                val next = ((config.maxOffset - 0.06) * 100).roundToInt() / 100.0
                onConfigChange(config.copy(maxOffset = next.coerceAtLeast(0.40)))
            },
            onIncrement = {
                val next = ((config.maxOffset + 0.06) * 100).roundToInt() / 100.0
                onConfigChange(config.copy(maxOffset = next.coerceAtMost(0.92)))
            }
        )

        ToggleRow(
            label = "부드러운 초침",
            checked = config.sweepSeconds,
            onToggle = { onConfigChange(config.copy(sweepSeconds = !config.sweepSeconds)) }
        )

        ToggleRow(
            label = "동적 LOD",
            checked = config.enableLOD,
            onToggle = { onConfigChange(config.copy(enableLOD = !config.enableLOD)) }
        )

        ToggleRow(
            label = "미러 색상 강조",
            checked = config.highlightMirror,
            onToggle = { onConfigChange(config.copy(highlightMirror = !config.highlightMirror)) }
        )

        ToggleRow(
            label = "생성원 가이드",
            checked = config.showGenerators,
            onToggle = { onConfigChange(config.copy(showGenerators = !config.showGenerators)) }
        )

        ActionPill(
            text = "카메라 원점 복귀",
            background = Color(0xFF1F242E),
            textColor = Color.White,
            onClick = {
                onResetCamera()
                onDismiss()
            }
        )

        ActionPill(
            text = "기본값 복원",
            background = Color(0xFF331B1B),
            textColor = Color(0xFFFFB4A9),
            onClick = {
                onConfigChange(HyperbolicConfig())
                onResetCamera()
            }
        )

        ActionPill(
            text = "완료",
            background = Color(0xFFFF6B00),
            textColor = Color.Black,
            onClick = onDismiss
        )

        Spacer(modifier = Modifier.height(10.dp))
    }
}

@Composable
private fun StepperRow(
    label: String,
    valueText: String,
    onDecrement: () -> Unit,
    onIncrement: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Color(0xFF1A1E26))
            .padding(horizontal = 10.dp, vertical = 7.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column(modifier = Modifier.weight(1f)) {
            BasicText(
                text = label,
                style = TextStyle(color = Color(0xFFB0B7C3), fontSize = 11.sp)
            )
            BasicText(
                text = valueText,
                style = TextStyle(color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            StepCircleButton(symbol = "-", onClick = onDecrement)
            StepCircleButton(symbol = "+", onClick = onIncrement)
        }
    }
}

@Composable
private fun StepCircleButton(symbol: String, onClick: () -> Unit) {
    Box(
        modifier = Modifier
            .size(28.dp)
            .clip(CircleShape)
            .background(Color(0xFF2B313D))
            .clickable(onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        BasicText(
            text = symbol,
            style = TextStyle(color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Bold)
        )
    }
}

@Composable
private fun ToggleRow(
    label: String,
    checked: Boolean,
    onToggle: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(Color(0xFF1A1E26))
            .clickable(onClick = onToggle)
            .padding(horizontal = 12.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        BasicText(
            text = label,
            style = TextStyle(color = Color.White, fontSize = 12.sp, fontWeight = FontWeight.Medium)
        )

        Box(
            modifier = Modifier
                .size(width = 30.dp, height = 18.dp)
                .clip(RoundedCornerShape(9.dp))
                .background(if (checked) Color(0xFFFF6B00) else Color(0xFF3A414E))
                .padding(2.dp),
            contentAlignment = if (checked) Alignment.CenterEnd else Alignment.CenterStart
        ) {
            Box(
                modifier = Modifier
                    .size(14.dp)
                    .clip(CircleShape)
                    .background(Color.White)
            )
        }
    }
}

@Composable
private fun ActionPill(
    text: String,
    background: Color,
    textColor: Color,
    onClick: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(50))
            .background(background)
            .border(1.dp, Color(0x22FFFFFF), RoundedCornerShape(50))
            .clickable(onClick = onClick)
            .padding(vertical = 9.dp),
        contentAlignment = Alignment.Center
    ) {
        BasicText(
            text = text,
            style = TextStyle(color = textColor, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
        )
    }
}
