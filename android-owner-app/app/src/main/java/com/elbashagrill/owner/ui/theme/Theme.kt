package com.elbashagrill.owner.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.sp

private val ElBashaLightColorScheme = lightColorScheme(
    primary = BashaPrimaryEmerald,
    onPrimary = BashaOnPrimaryWhite,
    secondary = BashaAccentMint,
    onSecondary = BashaOnPrimaryWhite,
    tertiary = BashaSecondaryForest,
    background = BashaBgDark,
    onBackground = BashaTextPrimary,
    surface = BashaSurfaceCard,
    onSurface = BashaTextPrimary,
    surfaceVariant = BashaSurfaceElevated,
    onSurfaceVariant = BashaTextMuted,
    outline = BashaBorderEmerald,
    error = BashaRedDanger
)

private val ElBashaTypography = Typography(
    headlineSmall = TextStyle(fontSize = 20.sp, fontWeight = FontWeight.Black, color = BashaTextPrimary),
    titleMedium = TextStyle(fontSize = 16.sp, fontWeight = FontWeight.ExtraBold, color = BashaTextPrimary),
    bodyMedium = TextStyle(fontSize = 13.sp, fontWeight = FontWeight.Medium, color = BashaTextPrimary),
    labelSmall = TextStyle(fontSize = 11.sp, fontWeight = FontWeight.Bold, color = BashaTextMuted)
)

val LocalAppLanguage = staticCompositionLocalOf { "ar" }

@Composable
fun ElBashaOwnerTheme(
    languageCode: String = "ar",
    content: @Composable () -> Unit
) {
    val direction = if (languageCode == "ar") LayoutDirection.Rtl else LayoutDirection.Ltr
    CompositionLocalProvider(
        LocalLayoutDirection provides direction,
        LocalAppLanguage provides languageCode
    ) {
        MaterialTheme(
            colorScheme = ElBashaLightColorScheme,
            typography = ElBashaTypography,
            content = content
        )
    }
}
