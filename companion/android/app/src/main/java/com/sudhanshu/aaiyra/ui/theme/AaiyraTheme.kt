package com.sudhanshu.aaiyra.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val AaiyraBg = Color(0xFF07090F)
val AaiyraSurface = Color(0xFF0E1320)
val AaiyraBorder = Color(0x1FFFFFFF)
val AaiyraCyan = Color(0xFF22D3EE)
val AaiyraViolet = Color(0xFF8B5CF6)
val AaiyraBlue = Color(0xFF3B82F6)
val AaiyraText = Color(0xFFEEF2F9)
val AaiyraMuted = Color(0xFF94A3B8)

private val DarkScheme = darkColorScheme(
    primary = AaiyraCyan,
    secondary = AaiyraViolet,
    tertiary = AaiyraBlue,
    background = AaiyraBg,
    surface = AaiyraSurface,
    onBackground = AaiyraText,
    onSurface = AaiyraText
)

@Composable
fun AaiyraTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = DarkScheme,
        content = content
    )
}
