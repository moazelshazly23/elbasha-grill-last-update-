package com.elbashagrill.owner.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.elbashagrill.owner.data.model.OwnerInventoryResponseDto
import com.elbashagrill.owner.ui.theme.*

@Composable
fun InventoryMonitorScreen(
    languageCode: String,
    inventory: OwnerInventoryResponseDto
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
                text = if (isAr) "المخزون وتنبيهات النواقص" else "Inventory & Low Stock Alerts",
                fontSize = 18.sp,
                fontWeight = FontWeight.Black,
                color = BashaTextPrimary
            )
            Text(
                text = if (isAr) "نفاد: ${inventory.outOfStockAlerts.size} • منخفض: ${inventory.lowStockAlerts.size}"
                else "Out of stock: ${inventory.outOfStockAlerts.size} • Low stock: ${inventory.lowStockAlerts.size}",
                fontSize = 12.sp,
                color = if (inventory.lowStockAlerts.isNotEmpty() || inventory.outOfStockAlerts.isNotEmpty()) BashaAmberWarning else BashaAccentMint
            )
        }

        items(inventory.ingredients, key = { it.id }) { item ->
            val isLow = item.currentStock <= item.minStock
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(BashaSurfaceCard, RoundedCornerShape(14.dp))
                    .border(
                        1.dp,
                        if (isLow) BashaRedDanger.copy(alpha = 0.6f) else BashaBorderEmerald,
                        RoundedCornerShape(14.dp)
                    )
                    .padding(14.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(text = item.name, fontWeight = FontWeight.Bold, fontSize = 14.sp, color = BashaTextPrimary)
                    Text(
                        text = if (isAr) "الحد الأدنى: ${item.minStock} ${item.unit}" else "Min: ${item.minStock} ${item.unit}",
                        fontSize = 11.sp,
                        color = BashaTextMuted
                    )
                }
                Text(
                    text = "${item.currentStock} ${item.unit}",
                    fontWeight = FontWeight.Black,
                    fontSize = 14.sp,
                    color = if (isLow) BashaRedDanger else BashaAccentMint
                )
            }
        }
    }
}
