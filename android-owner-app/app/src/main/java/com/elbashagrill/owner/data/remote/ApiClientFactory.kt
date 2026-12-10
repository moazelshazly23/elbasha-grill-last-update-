package com.elbashagrill.owner.data.remote

import com.elbashagrill.owner.data.local.TokenManager
import com.elbashagrill.owner.data.model.RefreshRequest
import okhttp3.*
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

class AuthInterceptor(private val tokenManager: TokenManager) : Interceptor {
    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val token = tokenManager.getAccessToken()
        val builder = original.newBuilder()
            .header("X-Device-Id", tokenManager.getDeviceId())
            .header("Accept", "application/json")
        if (!token.isNullOrBlank()) {
            builder.header("Authorization", "Bearer $token")
        }
        return chain.proceed(builder.build())
    }
}

class TokenAuthenticator(
    private val tokenManager: TokenManager,
    private val refreshApiProvider: () -> ElBashaApiService
) : Authenticator {
    override fun authenticate(route: Route?, response: Response): Request? {
        if (response.request.url.encodedPath.contains("auth/refresh")) return null
        val refreshToken = tokenManager.getRefreshToken() ?: return null

        synchronized(this) {
            val freshCall = refreshApiProvider().refreshSync(RefreshRequest(refreshToken))
            val refreshRes = try {
                freshCall.execute()
            } catch (_: Exception) {
                null
            }
            val body = refreshRes?.body()
            if (refreshRes?.isSuccessful == true && body?.success == true && body.data != null) {
                val data = body.data
                tokenManager.saveSession(
                    accessToken = data.accessToken,
                    refreshToken = data.refreshToken,
                    name = data.user.name,
                    role = data.user.role
                )
                return response.request.newBuilder()
                    .header("Authorization", "Bearer ${data.accessToken}")
                    .build()
            } else {
                tokenManager.clearSession()
                return null
            }
        }
    }
}

object ApiClientFactory {
    @Volatile
    private var cachedBaseUrl: String? = null

    @Volatile
    private var cachedService: ElBashaApiService? = null

    fun getService(tokenManager: TokenManager): ElBashaApiService {
        val baseUrl = tokenManager.getApiBaseUrl()
        val current = cachedService
        if (current != null && cachedBaseUrl == baseUrl) {
            return current
        }
        synchronized(this) {
            val logging = HttpLoggingInterceptor().apply {
                level = HttpLoggingInterceptor.Level.BASIC
            }

            // Plain Retrofit without Authenticator used solely for synchronous refresh
            val plainClient = OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(20, TimeUnit.SECONDS)
                .build()
            val plainService = Retrofit.Builder()
                .baseUrl(baseUrl)
                .client(plainClient)
                .addConverterFactory(GsonConverterFactory.create())
                .build()
                .create(ElBashaApiService::class.java)

            val authedClient = OkHttpClient.Builder()
                .addInterceptor(AuthInterceptor(tokenManager))
                .addInterceptor(logging)
                .authenticator(TokenAuthenticator(tokenManager) { plainService })
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(25, TimeUnit.SECONDS)
                .build()

            val created = Retrofit.Builder()
                .baseUrl(baseUrl)
                .client(authedClient)
                .addConverterFactory(GsonConverterFactory.create())
                .build()
                .create(ElBashaApiService::class.java)

            cachedBaseUrl = baseUrl
            cachedService = created
            return created
        }
    }

    fun invalidate() {
        cachedService = null
        cachedBaseUrl = null
    }
}

class OwnerWebSocketManager(private val tokenManager: TokenManager) {
    private var webSocket: WebSocket? = null
    private val client = OkHttpClient.Builder()
        .pingInterval(25, TimeUnit.SECONDS)
        .build()

    fun connect(onEvent: (String) -> Unit) {
        disconnect()
        val base = tokenManager.getApiBaseUrl()
            .replace("/api/v1/", "")
            .replace("/api/v1", "")
            .replace("https://", "wss://")
            .replace("http://", "ws://")
        val wsUrl = "$base/ws/v1/stream"
        val req = Request.Builder().url(wsUrl).build()
        webSocket = client.newWebSocket(req, object : WebSocketListener() {
            override fun onMessage(webSocket: WebSocket, text: String) {
                onEvent(text)
            }
        })
    }

    fun disconnect() {
        webSocket?.close(1000, "Owner screen closed")
        webSocket = null
    }
}
