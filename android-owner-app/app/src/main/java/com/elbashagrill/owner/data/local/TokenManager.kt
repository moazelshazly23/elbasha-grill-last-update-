package com.elbashagrill.owner.data.local

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.elbashagrill.owner.BuildConfig
import java.util.UUID

class TokenManager(context: Context) {

    private val prefs: SharedPreferences = run {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context,
            "elbasha_owner_secure_prefs",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    }

    fun getAccessToken(): String? = prefs.getString(KEY_ACCESS_TOKEN, null)

    fun getRefreshToken(): String? = prefs.getString(KEY_REFRESH_TOKEN, null)

    fun getUserName(): String = prefs.getString(KEY_USER_NAME, "Owner") ?: "Owner"

    fun getUserRole(): String = prefs.getString(KEY_USER_ROLE, "owner") ?: "owner"

    fun getApiBaseUrl(): String {
        val saved = prefs.getString(KEY_API_BASE, null)
        return if (!saved.isNullOrBlank()) ensureTrailingSlash(saved) else BuildConfig.DEFAULT_CLOUD_API_BASE
    }

    fun setApiBaseUrl(url: String) {
        val clean = url.trim()
        if (clean.isNotEmpty()) {
            // Enforce HTTPS for remote security unless user explicitly runs reverse-proxy HTTPS
            val normalized = if (!clean.startsWith("https://") && !clean.startsWith("http://")) {
                "https://$clean"
            } else clean
            prefs.edit().putString(KEY_API_BASE, ensureTrailingSlash(normalized)).apply()
        }
    }

    fun getLanguageCode(): String = prefs.getString(KEY_LANG, "ar") ?: "ar"

    fun setLanguageCode(lang: String) {
        prefs.edit().putString(KEY_LANG, if (lang == "en") "en" else "ar").apply()
    }

    fun getDeviceId(): String {
        var existing = prefs.getString(KEY_DEVICE_ID, null)
        if (existing.isNullOrBlank()) {
            existing = "android-owner-${UUID.randomUUID().toString().take(8)}"
            prefs.edit().putString(KEY_DEVICE_ID, existing).apply()
        }
        return existing
    }

    fun saveSession(accessToken: String, refreshToken: String, name: String, role: String) {
        prefs.edit()
            .putString(KEY_ACCESS_TOKEN, accessToken)
            .putString(KEY_REFRESH_TOKEN, refreshToken)
            .putString(KEY_USER_NAME, name)
            .putString(KEY_USER_ROLE, role)
            .apply()
    }

    fun clearSession() {
        prefs.edit()
            .remove(KEY_ACCESS_TOKEN)
            .remove(KEY_REFRESH_TOKEN)
            .remove(KEY_USER_NAME)
            .remove(KEY_USER_ROLE)
            .apply()
    }

    private fun ensureTrailingSlash(url: String): String =
        if (url.endsWith("/")) url else "$url/"

    companion object {
        private const val KEY_ACCESS_TOKEN = "jwt_access_token"
        private const val KEY_REFRESH_TOKEN = "jwt_refresh_token"
        private const val KEY_USER_NAME = "user_name"
        private const val KEY_USER_ROLE = "user_role"
        private const val KEY_API_BASE = "cloud_api_base"
        private const val KEY_DEVICE_ID = "owner_device_id"
        private const val KEY_LANG = "app_language"
    }
}
