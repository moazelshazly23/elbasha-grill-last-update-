package com.elbashagrill.owner.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Warning
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.elbashagrill.owner.data.model.OwnerDashboardDto
import com.elbashagrill.owner.ui.theme.*
import java.util.Locale

@Composable
fun OwnerDashboardScreen(
    languageCode: String,
    dashboard: OwnerDashboardDto,
    isLoading: Boolean,
    onRefresh: () -> Unit
) {
    val isAr = languageCode == "ar"
    val today = dashboard.today
    val posOnline = dashboard.posConnection.status == "online"

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(BashaBgDark)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = if (isAr) "لوحة المالك الحية" else "Live Owner Command",
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Black,
                        color = BashaTextPrimary
                    )
                    Text(
                        text = if (posOnline) {
                            if (isAr) "الكاشير متصل الآن • ${dashboard.posConnection.onlineDevicesCount} جهاز"
                            else "POS Online • ${dashboard.posConnection.onlineDevicesCount} terminal(s)"
                        } else {
                            if (isAr) "الكاشير غير متصل حالياً (آخر مزامنة محفوظة)"
                            else "POS Offline (showing last synced snapshot)"
                        },
                        fontSize = 11.sp,
                        color = if (posOnline) BashaAccentMint else BashaAmberWarning,
                        fontWeight = FontWeight.Bold
                    )
                }
                IconButton(onClick = onRefresh, enabled = !isLoading) {
                    Icon(Icons.Default.Refresh, contentDescription = "Refresh", tint = BashaAccentMint)
                }
            }
        }

        if (!posOnline && !dashboard.posConnection.offlineNotice.isNullOrBlank()) {
            item {
                AlertBanner(
                    title = if (isAr) "تنبيه اتصال الكاشير" else "POS Offline Notice",
                    message = dashboard.posConnection.offlineNotice!!,
                    accent = BashaAmberWarning
                )
            }
        }

        if (today.hasIncompleteCostData && !today.missingCostWarning.isNullOrBlank()) {
            item {
                AlertBanner(
                    title = if (isAr) "تنبيه دقة التكلفة" else "Incomplete Cost Warning",
                    message = today.missingCostWarning!!,
                    accent = BashaAmberWarning
                )
            }
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                KpiCard(
                    modifier = Modifier.weight(1f),
                    label = if (isAr) "صافي مبيعات اليوم" else "Today Net Sales",
                    value = String.format(Locale.US, "%.2f EGP", today.netSales),
                    sub = if (isAr) "مقارنة بأمس: ${dashboard.yesterdayComparisonPercent}%" else "vs Yesterday: ${dashboard.yesterdayComparisonPercent}%",
                    highlight = BashaAccentMint
                )
                KpiCard(
                    modifier = Modifier.weight(1f),
                    label = if (isAr) "طلبات اليوم" else "Today Orders",
                    value = "${today.ordersCount}",
                    sub = if (isAr) "متوسط الفاتورة: ${String.format(Locale.US, "%.0f", today.averageOrderValue)}" else "AOV: ${String.format(Locale.US, "%.0f", today.averageOrderValue)}",
                    highlight = BashaTextPrimary
                )
            }
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                KpiCard(
                    modifier = Modifier.weight(1f),
                    label = if (isAr) "نقدي (Cash)" else "Cash Collected",
                    value = String.format(Locale.US, "%.2f EGP", today.cashCollected),
                    sub = if (isAr) "المرتجعات: ${String.format(Locale.US, "%.0f", today.refundsTotal)}" else "Refunds: ${String.format(Locale.US, "%.0f", today.refundsTotal)}",
                    highlight = BashaAccentMint
                )
                KpiCard(
                    modifier = Modifier.weight(1f),
                    label = if (isAr) "بطاقة / إلكتروني" else "Electronic Paid",
                    value = String.format(Locale.US, "%.2f EGP", today.electronicCollected),
                    sub = if (isAr) "الخصومات: ${String.format(Locale.US, "%.0f", today.discountsTotal)}" else "Discounts: ${String.format(Locale.US, "%.0f", today.discountsTotal)}",
                    highlight = BashaBlueInfo
                )
            }
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                KpiCard(
                    modifier = Modifier.weight(1f),
                    label = if (isAr) "صافي الربح التقديري" else "Estimated Net Profit",
                    value = String.format(Locale.US, "%.2f EGP", today.estimatedNetProfit),
                    sub = if (isAr) "مصروفات اليوم: ${String.format(Locale.US, "%.0f", today.expensesTotal)}" else "Expenses: ${String.format(Locale.US, "%.0f", today.expensesTotal)}",
                    highlight = if (today.estimatedNetProfit >= 0) BashaAccentMint else BashaRedDanger
                )
                KpiCard(
                    modifier = Modifier.weight(1f),
                    label = if (isAr) "تنبيهات النواقص" else "Low Stock Alerts",
                    value = "${dashboard.lowStockAlertsCount}",
                    sub = if (isAr) "إشعارات غير مقروءة: ${dashboard.unreadNotificationsCount}" else "Unread alerts: ${dashboard.unreadNotificationsCount}",
                    highlight = if (dashboard.lowStockAlertsCount > 0) BashaRedDanger else BashaAccentMint
                )
            }
        }

        item {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(BashaSurfaceCard, RoundedCornerShape(18.dp))
                    .border(1.dp, BashaBorderEmerald, RoundedCornerShape(18.dp))
                    .padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = if (isAr) "مبيعات آخر 7 أيام" else "7-Day Sales Trend",
                    fontSize = 14.sp,
                    fontWeight = FontWeight.ExtraBold,
                    color = BashaTextPrimary
                )
                val maxSales = (dashboard.salesChart.maxOfOrNull { it.netSales } ?: 1.0).coerceAtLeast(1.0)
                dashboard.salesChart.forEach { point ->
                    val fraction = (point.netSales / maxSales).toFloat().coerceIn(0.03f, 1f)
                    Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(text = point.date, fontSize = 11.sp, color = BashaTextMuted)
                            Text(
                                text = "${String.format(Locale.US, "%.0f", point.netSales)} EGP (${point.ordersCount})",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                color = BashaAccentMint
                            )
                        }
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(6.dp)
                                .background(BashaSecondaryForest, RoundedCornerShape(4.dp))
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth(fraction)
                                    .height(6.dp)
                                    .background(BashaAccentMint, RoundedCornerShape(4.dp))
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun KpiCard(
    modifier: Modifier = Modifier,
    label: String,
    value: String,
    sub: String,
    highlight: Color
) {
    Column(
        modifier = modifier
            .background(BashaSurfaceCard, RoundedCornerShape(16.dp))
            .border(1.dp, BashaBorderEmerald, RoundedCornerShape(16.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Text(text = label, fontSize = 11.sp, color = BashaTextMuted, fontWeight = FontWeight.Bold)
        Text(text = value, fontSize = 16.sp, color = highlight, fontWeight = FontWeight.Black)
        Text(text = sub, fontSize = 10.sp, color = BashaTextMuted)
    }
}

@Composable
fun AlertBanner(title: String, message: String, accent: Color) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .background(BashaSurfaceElevated, RoundedCornerShape(14.dp))
            .border(1.dp, accent.copy(alpha = 0.6f), RoundedCornerShape(14.dp))
            .padding(12.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(Icons.Default.Warning, contentDescription = null, tint = accent)
        Column {
            Text(text = title, fontSize = 12.sp, fontWeight = FontWeight.Black, color = accent)
            Text(text = message, fontSize = 11.sp, color = BashaTextPrimary)
        }
    }
}
