package com.elbashagrill.owner.data.repository

import com.elbashagrill.owner.data.local.TokenManager
import com.elbashagrill.owner.data.model.*
import com.elbashagrill.owner.data.remote.ApiClientFactory
import retrofit2.Response

class OwnerRepository(private val tokenManager: TokenManager) {

    private fun api() = ApiClientFactory.getService(tokenManager)

    fun isAuthenticated(): Boolean = !tokenManager.getAccessToken().isNullOrBlank()

    fun getCurrentUserName(): String = tokenManager.getUserName()

    fun getCurrentUserRole(): String = tokenManager.getUserRole()

    fun getApiBaseUrl(): String = tokenManager.getApiBaseUrl()

    fun updateApiBaseUrl(url: String) {
        tokenManager.setApiBaseUrl(url)
        ApiClientFactory.invalidate()
    }

    fun getLanguageCode(): String = tokenManager.getLanguageCode()

    fun setLanguageCode(code: String) = tokenManager.setLanguageCode(code)

    suspend fun login(username: String, password: String): Result<OwnerUser> = safeCall {
        api().login(
            LoginRequest(
                username = username.trim(),
                password = password,
                deviceId = tokenManager.getDeviceId()
            )
        )
    }.map { data ->
        tokenManager.saveSession(
            accessToken = data.accessToken,
            refreshToken = data.refreshToken,
            name = data.user.name,
            role = data.user.role
        )
        data.user
    }

    suspend fun logout() {
        try {
            api().logout(mapOf("refreshToken" to tokenManager.getRefreshToken()))
        } catch (_: Exception) {
            // Ignore network errors during logout
        } finally {
            tokenManager.clearSession()
        }
    }

    suspend fun fetchDashboard(): Result<OwnerDashboardDto> = safeCall { api().getDashboard() }

    suspend fun fetchReport(period: String, start: String? = null, end: String? = null): Result<FinancialSummaryDto> =
        safeCall { api().getReport(period, start, end) }

    suspend fun fetchOrders(status: String? = null, query: String? = null): Result<List<OwnerOrderDto>> =
        safeCall { api().getOrders(status = status, q = query) }

    suspend fun updateOrderStatus(orderId: String, status: String, reason: String? = null): Result<OwnerOrderDto> =
        safeCall { api().updateOrderStatus(orderId, UpdateOrderStatusRequest(status, reason)) }

    suspend fun fetchInventory(): Result<OwnerInventoryResponseDto> = safeCall { api().getInventory() }

    suspend fun fetchEmployees(): Result<List<EmployeeStatsDto>> = safeCall { api().getEmployees() }

    suspend fun fetchNotifications(): Result<List<CloudNotificationDto>> = safeCall { api().getNotifications() }

    suspend fun markNotificationRead(id: String): Result<CloudNotificationDto> =
        safeCall { api().markNotificationRead(id) }

    suspend fun fetchDevicesStatus(): Result<List<DeviceStatusDto>> = safeCall { api().getDevicesStatus() }

    suspend fun registerFcmToken(fcmToken: String): Result<FcmTokenResponse> =
        safeCall { api().registerFcmToken(FcmTokenRequest(tokenManager.getDeviceId(), fcmToken)) }

    private suspend fun <T> safeCall(block: suspend () -> Response<ApiEnvelope<T>>): Result<T> {
        return try {
            val res = block()
            val body = res.body()
            if (res.isSuccessful && body?.success == true && body.data != null) {
                Result.success(body.data)
            } else {
                val msg = body?.error?.message ?: "HTTP ${res.code()}: Server request failed"
                Result.failure(Exception(msg))
            }
        } catch (e: Exception) {
            Result.failure(Exception(e.message ?: "Unable to connect to cloud server"))
        }
    }
}
