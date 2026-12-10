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
import com.elbashagrill.owner.data.model.EmployeeStatsDto
import com.elbashagrill.owner.ui.theme.*
import java.util.Locale

@Composable
fun EmployeesMonitorScreen(
    languageCode: String,
    employees: List<EmployeeStatsDto>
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
                text = if (isAr) "الموظفون والأداء (${employees.size})" else "Staff & Performance (${employees.size})",
                fontSize = 18.sp,
                fontWeight = FontWeight.Black,
                color = BashaTextPrimary
            )
        }

        items(employees, key = { it.id }) { emp ->
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(BashaSurfaceCard, RoundedCornerShape(14.dp))
                    .border(1.dp, BashaBorderEmerald, RoundedCornerShape(14.dp))
                    .padding(14.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(text = emp.name, fontWeight = FontWeight.Black, fontSize = 14.sp, color = BashaTextPrimary)
                    Text(text = "${emp.username} • ${emp.role}", fontSize = 11.sp, color = BashaTextMuted)
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        text = String.format(Locale.US, "%.2f EGP", emp.totalSales),
                        fontWeight = FontWeight.Black,
                        fontSize = 13.sp,
                        color = BashaAccentMint
                    )
                    Text(
                        text = if (isAr) "${emp.ordersCount} طلب" else "${emp.ordersCount} orders",
                        fontSize = 11.sp,
                        color = BashaTextMuted
                    )
                }
            }
        }
    }
}
