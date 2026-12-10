package com.elbashagrill.owner.data.model

data class ApiError(
    val code: String,
    val message: String
)

data class ApiEnvelope<T>(
    val success: Boolean,
    val data: T? = null,
    val error: ApiError? = null,
    val timestamp: String? = null
)

data class OwnerUser(
    val id: String,
    val name: String,
    val username: String,
    val role: String,
    val branchId: String,
    val active: Boolean = true
)

data class LoginRequest(
    val username: String? = null,
    val password: String? = null,
    val pin: String? = null,
    val deviceId: String,
    val deviceName: String = "EL BASHA OWNER Android",
    val deviceType: String = "android_owner"
)

data class LoginResponseData(
    val accessToken: String,
    val refreshToken: String,
    val tokenType: String,
    val expiresIn: String,
    val user: OwnerUser
)

data class RefreshRequest(
    val refreshToken: String
)

data class FinancialSummaryDto(
    val periodLabel: String = "",
    val ordersCount: Int = 0,
    val completedOrdersCount: Int = 0,
    val activeOrdersCount: Int = 0,
    val cancelledOrdersCount: Int = 0,
    val refundedOrdersCount: Int = 0,
    val grossSales: Double = 0.0,
    val discountsTotal: Double = 0.0,
    val netSales: Double = 0.0,
    val cashCollected: Double = 0.0,
    val electronicCollected: Double = 0.0,
    val refundsTotal: Double = 0.0,
    val expensesTotal: Double = 0.0,
    val cogsTotal: Double = 0.0,
    val grossProfit: Double = 0.0,
    val estimatedNetProfit: Double = 0.0,
    val averageOrderValue: Double = 0.0,
    val hasIncompleteCostData: Boolean = false,
    val missingCostItemsCount: Int = 0,
    val missingCostWarning: String? = null
)

data class SalesChartPointDto(
    val date: String,
    val netSales: Double,
    val ordersCount: Int,
    val expensesTotal: Double
)

data class PosConnectionStatusDto(
    val status: String = "unknown",
    val onlineDevicesCount: Int = 0,
    val totalPosDevices: Int = 0,
    val lastSuccessfulSyncAt: String? = null,
    val offlineNotice: String? = null
)

data class OwnerDashboardDto(
    val today: FinancialSummaryDto = FinancialSummaryDto(),
    val yesterday: FinancialSummaryDto = FinancialSummaryDto(),
    val yesterdayComparisonPercent: Double = 0.0,
    val salesChart: List<SalesChartPointDto> = emptyList(),
    val posConnection: PosConnectionStatusDto = PosConnectionStatusDto(),
    val unreadNotificationsCount: Int = 0,
    val lowStockAlertsCount: Int = 0
)

data class OwnerOrderItemDto(
    val id: String = "",
    val productNameAr: String = "",
    val quantity: Double = 1.0,
    val itemTotal: Double = 0.0
)

data class OwnerOrderDto(
    val id: String = "",
    val orderNumber: String = "",
    val type: String = "dine_in",
    val cashierName: String = "",
    val customerName: String? = null,
    val tableNumber: String? = null,
    val total: Double = 0.0,
    val status: String = "confirmed",
    val paymentStatus: String = "paid",
    val syncStatus: String = "cloud_confirmed",
    val items: List<OwnerOrderItemDto> = emptyList(),
    val createdAt: String = ""
)

data class UpdateOrderStatusRequest(
    val status: String,
    val reason: String? = null
)

data class IngredientDto(
    val id: String = "",
    val name: String = "",
    val unit: String = "",
    val currentStock: Double = 0.0,
    val minStock: Double = 0.0,
    val costPerUnit: Double = 0.0,
    val status: String = "active"
)

data class StockMovementDto(
    val id: String = "",
    val ingredientName: String = "",
    val movementType: String = "",
    val quantityDelta: Double = 0.0,
    val newStock: Double = 0.0,
    val performedBy: String = "",
    val createdAt: String = ""
)

data class OwnerInventoryResponseDto(
    val ingredients: List<IngredientDto> = emptyList(),
    val lowStockAlerts: List<IngredientDto> = emptyList(),
    val outOfStockAlerts: List<IngredientDto> = emptyList(),
    val recentMovements: List<StockMovementDto> = emptyList()
)

data class EmployeeStatsDto(
    val id: String = "",
    val name: String = "",
    val username: String = "",
    val role: String = "",
    val active: Boolean = true,
    val ordersCount: Int = 0,
    val totalSales: Double = 0.0
)

data class CloudNotificationDto(
    val id: String = "",
    val type: String = "",
    val severity: String = "info",
    val titleAr: String = "",
    val titleEn: String = "",
    val messageAr: String = "",
    val messageEn: String = "",
    val read: Boolean = false,
    val createdAt: String = ""
)

data class DeviceStatusDto(
    val deviceId: String = "",
    val deviceName: String = "",
    val deviceType: String = "",
    val status: String = "offline",
    val lastSeenAt: String = "",
    val lastSyncAt: String? = null,
    val pendingOutboxCount: Int = 0
)

data class FcmTokenRequest(
    val deviceId: String,
    val fcmToken: String
)

data class FcmTokenResponse(
    val registered: Boolean,
    val deviceId: String
)
