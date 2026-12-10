package com.elbashagrill.owner.ui.screens

import android.content.Intent
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Share
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.elbashagrill.owner.data.model.FinancialSummaryDto
import com.elbashagrill.owner.ui.theme.*
import java.util.Locale

@Composable
fun SalesReportsScreen(
    languageCode: String,
    selectedPeriod: String,
    summary: FinancialSummaryDto,
    onSelectPeriod: (String) -> Unit
) {
    val isAr = languageCode == "ar"
    val context = LocalContext.current

    val periods = listOf(
        "daily" to if (isAr) "اليوم" else "Daily",
        "weekly" to if (isAr) "أسبوعي" else "Weekly",
        "monthly" to if (isAr) "شهري" else "Monthly"
    )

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
                Text(
                    text = if (isAr) "التقارير المالية والمبيعات" else "Sales & Financial Reports",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Black,
                    color = BashaTextPrimary
                )
                OutlinedButton(
                    onClick = {
                        val csv = buildString {
                            appendLine("Metric,Amount")
                            appendLine("Period,${summary.periodLabel}")
                            appendLine("GrossSales,${summary.grossSales}")
                            appendLine("Discounts,${summary.discountsTotal}")
                            appendLine("NetSales,${summary.netSales}")
                            appendLine("CashCollected,${summary.cashCollected}")
                            appendLine("ElectronicCollected,${summary.electronicCollected}")
                            appendLine("COGS,${summary.cogsTotal}")
                            appendLine("Expenses,${summary.expensesTotal}")
                            appendLine("GrossProfit,${summary.grossProfit}")
                            appendLine("EstimatedNetProfit,${summary.estimatedNetProfit}")
                        }
                        val intent = Intent(Intent.ACTION_SEND).apply {
                            type = "text/csv"
                            putExtra(Intent.EXTRA_SUBJECT, "EL BASHA GRILL Report - ${summary.periodLabel}")
                            putExtra(Intent.EXTRA_TEXT, csv)
                        }
                        context.startActivity(Intent.createChooser(intent, if (isAr) "تصدير ومشاركة التقرير" else "Export Report"))
                    }
                ) {
                    Icon(Icons.Default.Share, contentDescription = null, tint = BashaAccentMint, modifier = Modifier.size(16.dp))
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(if (isAr) "مشاركة CSV" else "Share CSV", color = BashaAccentMint, fontSize = 12.sp)
                }
            }
        }

        item {
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                periods.forEach { (key, label) ->
                    FilterChip(
                        selected = selectedPeriod == key,
                        onClick = { onSelectPeriod(key) },
                        label = { Text(label, fontWeight = FontWeight.Bold) },
                        colors = FilterChipDefaults.filterChipColors(
                            selectedContainerColor = BashaPrimaryEmerald,
                            selectedLabelColor = BashaOnPrimaryWhite
                        )
                    )
                }
            }
        }

        if (summary.hasIncompleteCostData && !summary.missingCostWarning.isNullOrBlank()) {
            item {
                AlertBanner(
                    title = if (isAr) "تنبيه نقص بيانات التكلفة" else "Incomplete Cost Warning",
                    message = summary.missingCostWarning!!,
                    accent = BashaAmberWarning
                )
            }
        }

        item {
            FinancialLineCard(isAr, summary)
        }
    }
}

@Composable
private fun FinancialLineCard(isAr: Boolean, s: FinancialSummaryDto) {
    val rows = listOf(
        (if (isAr) "إجمالي المبيعات (Gross Sales)" else "Gross Sales") to s.grossSales,
        (if (isAr) "الخصومات (Discounts)" else "Discounts") to -s.discountsTotal,
        (if (isAr) "المرتجعات (Refunds)" else "Refunds") to -s.refundsTotal,
        (if (isAr) "صافي المبيعات (Net Sales)" else "Net Sales") to s.netSales,
        (if (isAr) "التحصيل النقدي (Cash)" else "Cash Collected") to s.cashCollected,
        (if (isAr) "التحصيل الإلكتروني (Card/InstaPay)" else "Electronic Collected") to s.electronicCollected,
        (if (isAr) "تكلفة الخامات (COGS)" else "COGS") to s.cogsTotal,
        (if (isAr) "المصروفات التشغيلية (Expenses)" else "Expenses") to s.expensesTotal,
        (if (isAr) "إجمالي الربح (Gross Profit)" else "Gross Profit") to s.grossProfit,
        (if (isAr) "صافي الربح التقديري (Est. Net Profit)" else "Estimated Net Profit") to s.estimatedNetProfit
    )
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(BashaSurfaceCard, RoundedCornerShape(18.dp))
            .border(1.dp, BashaBorderEmerald, RoundedCornerShape(18.dp))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        rows.forEach { (title, amount) ->
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                Text(text = title, fontSize = 13.sp, color = BashaTextMuted)
                Text(
                    text = String.format(Locale.US, "%.2f EGP", amount),
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Black,
                    color = if (amount < 0) BashaRedDanger else BashaAccentMint
                )
            }
            HorizontalDivider(color = BashaBorderEmerald.copy(alpha = 0.5f))
        }
    }
}
