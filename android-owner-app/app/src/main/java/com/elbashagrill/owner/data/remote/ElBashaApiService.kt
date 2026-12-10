package com.elbashagrill.owner.data.remote

import com.elbashagrill.owner.data.model.*
import retrofit2.Call
import retrofit2.Response
import retrofit2.http.*

interface ElBashaApiService {

    @POST("auth/login")
    suspend fun login(@Body request: LoginRequest): Response<ApiEnvelope<LoginResponseData>>

    @POST("auth/refresh")
    fun refreshSync(@Body request: RefreshRequest): Call<ApiEnvelope<LoginResponseData>>

    @POST("auth/logout")
    suspend fun logout(@Body body: Map<String, String?>): Response<ApiEnvelope<Map<String, Boolean>>>

    @GET("owner/dashboard")
    suspend fun getDashboard(@Query("branchId") branchId: String? = null): Response<ApiEnvelope<OwnerDashboardDto>>

    @GET("owner/reports/{period}")
    suspend fun getReport(
        @Path("period") period: String,
        @Query("startDate") startDate: String? = null,
        @Query("endDate") endDate: String? = null
    ): Response<ApiEnvelope<FinancialSummaryDto>>

    @GET("owner/orders")
    suspend fun getOrders(
        @Query("status") status: String? = null,
        @Query("q") q: String? = null,
        @Query("page") page: Int = 1,
        @Query("limit") limit: Int = 50
    ): Response<ApiEnvelope<List<OwnerOrderDto>>>

    @PATCH("orders/{id}/status")
    suspend fun updateOrderStatus(
        @Path("id") orderId: String,
        @Body request: UpdateOrderStatusRequest
    ): Response<ApiEnvelope<OwnerOrderDto>>

    @GET("owner/inventory")
    suspend fun getInventory(): Response<ApiEnvelope<OwnerInventoryResponseDto>>

    @GET("owner/employees")
    suspend fun getEmployees(): Response<ApiEnvelope<List<EmployeeStatsDto>>>

    @GET("owner/notifications")
    suspend fun getNotifications(): Response<ApiEnvelope<List<CloudNotificationDto>>>

    @PATCH("owner/notifications/{id}/read")
    suspend fun markNotificationRead(@Path("id") id: String): Response<ApiEnvelope<CloudNotificationDto>>

    @GET("owner/devices/status")
    suspend fun getDevicesStatus(): Response<ApiEnvelope<List<DeviceStatusDto>>>

    @POST("owner/notifications/device-token")
    suspend fun registerFcmToken(@Body request: FcmTokenRequest): Response<ApiEnvelope<FcmTokenResponse>>
}
