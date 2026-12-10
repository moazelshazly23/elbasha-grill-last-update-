package com.elbashagrill.owner

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.lifecycle.viewmodel.compose.viewModel
import com.elbashagrill.owner.data.local.TokenManager
import com.elbashagrill.owner.data.repository.OwnerRepository
import com.elbashagrill.owner.ui.screens.*
import com.elbashagrill.owner.ui.theme.*
import com.elbashagrill.owner.ui.viewmodel.OwnerMainViewModel
import com.elbashagrill.owner.ui.viewmodel.OwnerViewModelFactory

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val tokenManager = TokenManager(applicationContext)
        val repository = OwnerRepository(tokenManager)
        val factory = OwnerViewModelFactory(repository, tokenManager)

        setContent {
            val vm: OwnerMainViewModel = viewModel(factory = factory)
            val state by vm.uiState.collectAsState()

            ElBashaOwnerTheme(languageCode = state.languageCode) {
                if (!state.isAuthenticated) {
                    LoginScreen(
                        languageCode = state.languageCode,
                        initialApiBase = state.apiBaseUrl,
                        isLoading = state.isLoading,
                        errorMessage = state.errorMessage,
                        onToggleLanguage = { vm.toggleLanguage() },
                        onUpdateApiBase = { vm.updateApiBaseUrl(it) },
                        onLogin = { u, p -> vm.login(u, p) }
                    )
                } else {
                    val isAr = state.languageCode == "ar"
                    var currentTab by remember { mutableStateOf("dashboard") }

                    Scaffold(
                        containerColor = BashaBgDark,
                        bottomBar = {
                            NavigationBar(containerColor = BashaSurfaceCard) {
                                NavigationBarItem(
                                    selected = currentTab == "dashboard",
                                    onClick = { currentTab = "dashboard" },
                                    icon = { Icon(Icons.Default.Dashboard, contentDescription = null) },
                                    label = { Text(if (isAr) "الرئيسية" else "Home") }
                                )
                                NavigationBarItem(
                                    selected = currentTab == "reports",
                                    onClick = { currentTab = "reports" },
                                    icon = { Icon(Icons.Default.BarChart, contentDescription = null) },
                                    label = { Text(if (isAr) "التقارير" else "Reports") }
                                )
                                NavigationBarItem(
                                    selected = currentTab == "orders",
                                    onClick = { currentTab = "orders" },
                                    icon = { Icon(Icons.Default.ReceiptLong, contentDescription = null) },
                                    label = { Text(if (isAr) "الطلبات" else "Orders") }
                                )
                                NavigationBarItem(
                                    selected = currentTab == "inventory",
                                    onClick = { currentTab = "inventory" },
                                    icon = { Icon(Icons.Default.Inventory2, contentDescription = null) },
                                    label = { Text(if (isAr) "المخزون" else "Stock") }
                                )
                                NavigationBarItem(
                                    selected = currentTab == "more",
                                    onClick = { currentTab = "more" },
                                    icon = { Icon(Icons.Default.Tune, contentDescription = null) },
                                    label = { Text(if (isAr) "المزيد" else "More") }
                                )
                            }
                        }
                    ) { innerPadding ->
                        Box(modifier = Modifier.padding(innerPadding)) {
                            when (currentTab) {
                                "dashboard" -> OwnerDashboardScreen(
                                    languageCode = state.languageCode,
                                    dashboard = state.dashboard,
                                    isLoading = state.isLoading,
                                    onRefresh = { vm.refreshAll() }
                                )
                                "reports" -> SalesReportsScreen(
                                    languageCode = state.languageCode,
                                    selectedPeriod = state.selectedReportPeriod,
                                    summary = state.reportSummary,
                                    onSelectPeriod = { vm.loadReportPeriod(it) }
                                )
                                "orders" -> OrdersMonitorScreen(
                                    languageCode = state.languageCode,
                                    orders = state.orders,
                                    onSearch = { st, q -> vm.searchOrders(st, q) },
                                    onCancelOrder = { id, reason -> vm.updateOrderStatus(id, "cancelled", reason) }
                                )
                                "inventory" -> InventoryMonitorScreen(
                                    languageCode = state.languageCode,
                                    inventory = state.inventory
                                )
                                "more" -> {
                                    var subTab by remember { mutableStateOf("alerts") }
                                    Column {
                                        TabRow(selectedTabIndex = when (subTab) { "alerts" -> 0; "staff" -> 1; else -> 2 }, containerColor = BashaSurfaceCard) {
                                            Tab(selected = subTab == "alerts", onClick = { subTab = "alerts" }, text = { Text(if (isAr) "التنبيهات" else "Alerts") })
                                            Tab(selected = subTab == "staff", onClick = { subTab = "staff" }, text = { Text(if (isAr) "الموظفون" else "Staff") })
                                            Tab(selected = subTab == "settings", onClick = { subTab = "settings" }, text = { Text(if (isAr) "الإعدادات" else "Settings") })
                                        }
                                        when (subTab) {
                                            "alerts" -> NotificationsScreen(
                                                languageCode = state.languageCode,
                                                notifications = state.notifications,
                                                onMarkRead = { vm.markNotificationRead(it) }
                                            )
                                            "staff" -> EmployeesMonitorScreen(
                                                languageCode = state.languageCode,
                                                employees = state.employees
                                            )
                                            else -> RemoteSettingsScreen(
                                                languageCode = state.languageCode,
                                                userName = state.userName,
                                                userRole = state.userRole,
                                                apiBaseUrl = state.apiBaseUrl,
                                                devices = state.devices,
                                                onToggleLanguage = { vm.toggleLanguage() },
                                                onSaveApiBase = { vm.updateApiBaseUrl(it) },
                                                onLogout = { vm.logout() }
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
