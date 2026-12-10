package com.elbashagrill.owner.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.elbashagrill.owner.data.model.DeviceStatusDto
import com.elbashagrill.owner.ui.theme.*

@Composable
fun RemoteSettingsScreen(
    languageCode: String,
    userName: String,
    userRole: String,
    apiBaseUrl: String,
    devices: List<DeviceStatusDto>,
    onToggleLanguage: () -> Unit,
    onSaveApiBase: (String) -> Unit,
    onLogout: () -> Unit
) {
    val isAr = languageCode == "ar"
    var serverInput by remember(apiBaseUrl) { mutableStateOf(apiBaseUrl) }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(BashaBgDark)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text(
                text = if (isAr) "إعدادات الاتصال السحابي والأجهزة" else "Remote Cloud & Device Settings",
                fontSize = 18.sp,
                fontWeight = FontWeight.Black,
                color = BashaTextPrimary
            )
        }

        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(BashaSurfaceCard, RoundedCornerShape(16.dp))
                    .border(1.dp, BashaBorderEmerald, RoundedCornerShape(16.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(text = "$userName ($userRole)", fontWeight = FontWeight.Black, color = BashaAccentMint)
                OutlinedTextField(
                    value = serverInput,
                    onValueChange = { serverInput = it },
                    label = { Text("Central Cloud HTTPS Base URL") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(
                        onClick = { onSaveApiBase(serverInput) },
                        colors = ButtonDefaults.buttonColors(containerColor = BashaPrimaryEmerald)
                    ) {
                        Text(if (isAr) "حفظ الرابط" else "Save URL", color = BashaOnPrimaryWhite)
                    }
                    OutlinedButton(onClick = onToggleLanguage) {
                        Text(if (isAr) "English (LTR)" else "العربية (RTL)", color = BashaAccentMint)
                    }
                }
            }
        }

        item {
            Text(
                text = if (isAr) "أجهزة الكاشير المتصلة (${devices.size})" else "Connected POS Terminals (${devices.size})",
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                color = BashaTextPrimary
            )
        }

        items(devices, key = { it.deviceId }) { dev ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(BashaSurfaceCard, RoundedCornerShape(14.dp))
                    .border(1.dp, BashaBorderEmerald, RoundedCornerShape(14.dp))
                    .padding(14.dp),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(text = dev.deviceName, fontWeight = FontWeight.Bold, color = BashaTextPrimary)
                    Text(text = "${dev.deviceType} • Outbox: ${dev.pendingOutboxCount}", fontSize = 11.sp, color = BashaTextMuted)
                }
                Text(
                    text = dev.status.uppercase(),
                    fontWeight = FontWeight.Black,
                    fontSize = 12.sp,
                    color = if (dev.status == "online") BashaAccentMint else BashaRedDanger
                )
            }
        }

        item {
            Button(
                onClick = onLogout,
                modifier = Modifier.fillMaxWidth(),
                colors = ButtonDefaults.buttonColors(containerColor = BashaRedDanger)
            ) {
                Text(if (isAr) "تسجيل الخروج" else "Sign Out", fontWeight = FontWeight.Black, color = BashaOnPrimaryWhite)
            }
        }
    }
}
