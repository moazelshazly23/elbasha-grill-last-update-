package com.elbashagrill.owner.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.elbashagrill.owner.data.model.OwnerOrderDto
import com.elbashagrill.owner.ui.theme.*
import java.util.Locale

@Composable
fun OrdersMonitorScreen(
    languageCode: String,
    orders: List<OwnerOrderDto>,
    onSearch: (String?, String?) -> Unit,
    onCancelOrder: (String, String) -> Unit
) {
    val isAr = languageCode == "ar"
    var query by remember { mutableStateOf("") }
    var selectedStatus by remember { mutableStateOf("all") }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(BashaBgDark)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Text(
            text = if (isAr) "مراقبة الطلبات الحية (${orders.size})" else "Live Orders Monitor (${orders.size})",
            fontSize = 18.sp,
            fontWeight = FontWeight.Black,
            color = BashaTextPrimary
        )

        OutlinedTextField(
            value = query,
            onValueChange = {
                query = it
                onSearch(if (selectedStatus == "all") null else selectedStatus, it.ifBlank { null })
            },
            label = { Text(if (isAr) "بحث برقم الطلب، العميل، الكاشير..." else "Search order #, customer, cashier...") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )

        LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            items(orders, key = { it.id }) { order ->
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(BashaSurfaceCard, RoundedCornerShape(16.dp))
                        .border(1.dp, BashaBorderEmerald, RoundedCornerShape(16.dp))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "${order.orderNumber} • ${order.type}",
                            fontWeight = FontWeight.Black,
                            fontSize = 14.sp,
                            color = BashaTextPrimary
                        )
                        Text(
                            text = String.format(Locale.US, "%.2f EGP", order.total),
                            fontWeight = FontWeight.Black,
                            fontSize = 14.sp,
                            color = BashaAccentMint
                        )
                    }
                    Text(
                        text = "${order.cashierName} • ${order.customerName ?: order.tableNumber ?: "-"} • ${order.status}",
                        fontSize = 11.sp,
                        color = BashaTextMuted
                    )
                    if (order.status != "cancelled" && order.status != "refunded") {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.End) {
                            TextButton(
                                onClick = { onCancelOrder(order.id, "Cancelled remotely by Owner") }
                            ) {
                                Text(
                                    text = if (isAr) "إلغاء الطلب عن بُعد" else "Cancel Order",
                                    color = BashaRedDanger,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
