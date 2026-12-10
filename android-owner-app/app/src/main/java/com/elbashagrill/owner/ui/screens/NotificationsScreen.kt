package com.elbashagrill.owner.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.elbashagrill.owner.data.model.CloudNotificationDto
import com.elbashagrill.owner.ui.theme.*

@Composable
fun NotificationsScreen(
    languageCode: String,
    notifications: List<CloudNotificationDto>,
    onMarkRead: (String) -> Unit
) {
    val isAr = languageCode == "ar"

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(BashaBgDark)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Text(
                text = if (isAr) "مركز التنبيهات الحية (${notifications.size})" else "Live Notifications (${notifications.size})",
                fontSize = 18.sp,
                fontWeight = FontWeight.Black,
                color = BashaTextPrimary
            )
        }

        items(notifications, key = { it.id }) { n ->
            val accent = when (n.severity) {
                "critical" -> BashaRedDanger
                "warning" -> BashaAmberWarning
                else -> BashaAccentMint
            }
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(BashaSurfaceCard, RoundedCornerShape(14.dp))
                    .border(
                        1.dp,
                        if (n.read) BashaBorderEmerald else accent,
                        RoundedCornerShape(14.dp)
                    )
                    .clickable { if (!n.read) onMarkRead(n.id) }
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    text = if (isAr) n.titleAr else n.titleEn,
                    fontWeight = FontWeight.Black,
                    fontSize = 13.sp,
                    color = accent
                )
                Text(
                    text = if (isAr) n.messageAr else n.messageEn,
                    fontSize = 12.sp,
                    color = BashaTextPrimary
                )
                Text(text = n.createdAt, fontSize = 10.sp, color = BashaTextMuted)
            }
        }
    }
}
