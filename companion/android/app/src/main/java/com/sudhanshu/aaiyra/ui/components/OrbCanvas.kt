package com.sudhanshu.aaiyra.ui.components

import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import com.sudhanshu.aaiyra.ai.AssistantOrbState
import com.sudhanshu.aaiyra.ui.theme.AaiyraBlue
import com.sudhanshu.aaiyra.ui.theme.AaiyraCyan
import com.sudhanshu.aaiyra.ui.theme.AaiyraViolet
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin

@Composable
fun OrbCanvas(
    orbState: AssistantOrbState,
    micLevel: Float,
    modifier: Modifier = Modifier.size(260.dp)
) {
    val infinite = rememberInfiniteTransition(label = "orb")
    val phase by infinite.animateFloat(
        initialValue = 0f,
        targetValue = (2f * PI).toFloat(),
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 3600, easing = LinearEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "phase"
    )
    val breath by infinite.animateFloat(
        initialValue = 0.94f,
        targetValue = 1.06f,
        animationSpec = infiniteRepeatable(
            animation = tween(durationMillis = 2200, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "breath"
    )

    val audioBoost by animateFloatAsState(
        targetValue = (micLevel * 3.5f).coerceIn(0f, 0.45f),
        animationSpec = tween(durationMillis = 90),
        label = "audioBoost"
    )

    Canvas(modifier = modifier) {
        val cx = size.width / 2f
        val cy = size.height / 2f
        val baseRadius = size.minDimension * 0.30f * breath * (1f + audioBoost)

        // Outer ambient halo
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(
                    AaiyraViolet.copy(alpha = 0.34f),
                    AaiyraCyan.copy(alpha = 0.14f),
                    Color.Transparent
                ),
                center = Offset(cx, cy),
                radius = baseRadius * 1.85f
            ),
            radius = baseRadius * 1.85f,
            center = Offset(cx, cy)
        )

        // Thinking / Listening harmonic ring
        val ringCount = if (orbState == AssistantOrbState.THINKING) 3 else 2
        for (r in 1..ringCount) {
            val ringRadius = baseRadius * (1.16f + r * 0.14f)
            val path = Path()
            val steps = 90
            val amp = when (orbState) {
                AssistantOrbState.IDLE -> 2.5f
                AssistantOrbState.LISTENING -> 6f + audioBoost * 42f
                AssistantOrbState.THINKING -> 9f
                AssistantOrbState.SPEAKING -> 14f
            }
            for (i in 0..steps) {
                val angle = (i.toFloat() / steps) * (2f * PI.toFloat())
                val wave = sin(angle * (3 + r) + phase * (if (r % 2 == 0) 1f else -1.4f)) * amp
                val rad = ringRadius + wave
                val x = cx + cos(angle) * rad
                val y = cy + sin(angle) * rad
                if (i == 0) path.moveTo(x, y) else path.lineTo(x, y)
            }
            path.close()
            drawPath(
                path = path,
                color = if (r % 2 == 0) AaiyraCyan.copy(alpha = 0.65f) else AaiyraViolet.copy(alpha = 0.65f),
                style = Stroke(width = if (r == 1) 3f else 1.8f)
            )
        }

        // Core luminescent orb
        drawCircle(
            brush = Brush.radialGradient(
                colors = listOf(
                    Color.White.copy(alpha = 0.9f),
                    AaiyraCyan,
                    AaiyraBlue,
                    AaiyraViolet
                ),
                center = Offset(cx - baseRadius * 0.22f, cy - baseRadius * 0.22f),
                radius = baseRadius * 1.15f
            ),
            radius = baseRadius,
            center = Offset(cx, cy)
        )
    }
}
