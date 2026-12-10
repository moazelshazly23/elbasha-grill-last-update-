package com.elbashagrill.owner.ui.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.elbashagrill.owner.data.local.TokenManager
import com.elbashagrill.owner.data.model.*
import com.elbashagrill.owner.data.remote.OwnerWebSocketManager
import com.elbashagrill.owner.data.repository.OwnerRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class OwnerUiState(
    val isAuthenticated: Boolean = false,
    val userName: String = "",
    val userRole: String = "owner",
    val languageCode: String = "ar",
    val apiBaseUrl: String = "",
    val isLoading: Boolean = false,
    val errorMessage: String? = null,
    val dashboard: OwnerDashboardDto = OwnerDashboardDto(),
    val selectedReportPeriod: String = "daily",
    val reportSummary: FinancialSummaryDto = FinancialSummaryDto(),
    val orders: List<OwnerOrderDto> = emptyList(),
    val inventory: OwnerInventoryResponseDto = OwnerInventoryResponseDto(),
    val employees: List<EmployeeStatsDto> = emptyList(),
    val notifications: List<CloudNotificationDto> = emptyList(),
    val devices: List<DeviceStatusDto> = emptyList()
)

class OwnerMainViewModel(
    private val repository: OwnerRepository,
    private val tokenManager: TokenManager
) : ViewModel() {

    private val wsManager = OwnerWebSocketManager(tokenManager)

    private val _uiState = MutableStateFlow(
        OwnerUiState(
            isAuthenticated = repository.isAuthenticated(),
            userName = repository.getCurrentUserName(),
            userRole = repository.getCurrentUserRole(),
            languageCode = repository.getLanguageCode(),
            apiBaseUrl = repository.getApiBaseUrl()
        )
    )
    val uiState: StateFlow<OwnerUiState> = _uiState.asStateFlow()

    init {
        if (_uiState.value.isAuthenticated) {
            refreshAll()
            startRealtimeStream()
        }
    }

    fun toggleLanguage() {
        val next = if (_uiState.value.languageCode == "ar") "en" else "ar"
        repository.setLanguageCode(next)
        _uiState.update { it.copy(languageCode = next) }
    }

    fun updateApiBaseUrl(url: String) {
        repository.updateApiBaseUrl(url)
        _uiState.update { it.copy(apiBaseUrl = repository.getApiBaseUrl(), errorMessage = null) }
    }

    fun login(username: String, password: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            repository.login(username, password)
                .onSuccess { user ->
                    _uiState.update {
                        it.copy(
                            isAuthenticated = true,
                            userName = user.name,
                            userRole = user.role,
                            isLoading = false
                        )
                    }
                    refreshAll()
                    startRealtimeStream()
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(isLoading = false, errorMessage = err.message)
                    }
                }
        }
    }

    fun logout() {
        wsManager.disconnect()
        viewModelScope.launch {
            repository.logout()
            _uiState.update {
                it.copy(
                    isAuthenticated = false,
                    userName = "",
                    dashboard = OwnerDashboardDto(),
                    orders = emptyList(),
                    notifications = emptyList()
                )
            }
        }
    }

    fun refreshAll() {
        viewModelScope.launch {
            _uiState.update { it.copy(isLoading = true, errorMessage = null) }
            repository.fetchDashboard().onSuccess { d ->
                _uiState.update { it.copy(dashboard = d) }
            }.onFailure { err ->
                _uiState.update { it.copy(errorMessage = err.message) }
            }
            repository.fetchReport(_uiState.value.selectedReportPeriod).onSuccess { r ->
                _uiState.update { it.copy(reportSummary = r) }
            }
            repository.fetchOrders().onSuccess { o ->
                _uiState.update { it.copy(orders = o) }
            }
            repository.fetchInventory().onSuccess { inv ->
                _uiState.update { it.copy(inventory = inv) }
            }
            repository.fetchEmployees().onSuccess { emp ->
                _uiState.update { it.copy(employees = emp) }
            }
            repository.fetchNotifications().onSuccess { notifs ->
                _uiState.update { it.copy(notifications = notifs) }
            }
            repository.fetchDevicesStatus().onSuccess { devs ->
                _uiState.update { it.copy(devices = devs) }
            }
            _uiState.update { it.copy(isLoading = false) }
        }
    }

    fun loadReportPeriod(period: String) {
        viewModelScope.launch {
            _uiState.update { it.copy(selectedReportPeriod = period, isLoading = true) }
            repository.fetchReport(period).onSuccess { report ->
                _uiState.update { it.copy(reportSummary = report, isLoading = false) }
            }.onFailure { err ->
                _uiState.update { it.copy(errorMessage = err.message, isLoading = false) }
            }
        }
    }

    fun searchOrders(status: String?, query: String?) {
        viewModelScope.launch {
            repository.fetchOrders(status = status, query = query).onSuccess { list ->
                _uiState.update { it.copy(orders = list) }
            }
        }
    }

    fun updateOrderStatus(orderId: String, status: String, reason: String? = null) {
        viewModelScope.launch {
            repository.updateOrderStatus(orderId, status, reason).onSuccess {
                refreshAll()
            }.onFailure { err ->
                _uiState.update { it.copy(errorMessage = err.message) }
            }
        }
    }

    fun markNotificationRead(id: String) {
        viewModelScope.launch {
            repository.markNotificationRead(id).onSuccess {
                refreshAll()
            }
        }
    }

    private fun startRealtimeStream() {
        wsManager.connect { _ ->
            refreshAll()
        }
    }

    override fun onCleared() {
        super.onCleared()
        wsManager.disconnect()
    }
}

class OwnerViewModelFactory(
    private val repository: OwnerRepository,
    private val tokenManager: TokenManager
) : ViewModelProvider.Factory {
    @Suppress("UNCHECKED_CAST")
    override fun <T : ViewModel> create(modelClass: Class<T>): T {
        return OwnerMainViewModel(repository, tokenManager) as T
    }
}
