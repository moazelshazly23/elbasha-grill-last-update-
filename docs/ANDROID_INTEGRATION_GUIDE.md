# EL BASHA OWNER — Android Integration Guide

## Overview
`EL BASHA OWNER` (`/android-owner-app`) is an independent Kotlin + Jetpack Compose Android application designed for the restaurant owner to manage and monitor operations remotely from anywhere over **HTTPS `/api/v1/*`** — with zero LAN IP dependencies and zero direct database connections.

---

## 1. Architecture & Security
- **Pattern**: MVVM + Repository (`OwnerRepository` -> `OwnerMainViewModel` -> `StateFlow` -> Jetpack Compose Material 3 Screens).
- **Networking**: Retrofit 2 + OkHttp 4.12 + `AuthInterceptor` + `TokenAuthenticator` (automatically rotates expired JWT access tokens via `POST /api/v1/auth/refresh`).
- **Secure Storage**: `EncryptedSharedPreferences` (`AES256_GCM` + `AES256_SIV`) stores Access Tokens, Refresh Tokens, User Role, and HTTPS Server Base URL.
- **Cleartext Policy**: `android:usesCleartextTraffic="false"` enforces HTTPS in production.

---

## 2. Setting Up Android Studio Project
1. Open `/android-owner-app` in **Android Studio**.
2. Sync Gradle (`AGP 8.5.2`, `Kotlin 2.0.20`, `Compose BOM 2024.09.03`).
3. Configure your Cloud API URL:
   - Default in `app/build.gradle.kts`: `DEFAULT_CLOUD_API_BASE` (`"https://api.elbashagrill.com/api/v1/"`)
   - Can also be changed dynamically inside the **Login Screen -> Configure Cloud HTTPS Endpoint** or **More -> Settings**.

---

## 3. Firebase Cloud Messaging (FCM) Setup
1. Create or open your Firebase Project and register Android app package `com.elbashagrill.owner`.
2. Download `google-services.json` and place it at `/android-owner-app/app/google-services.json` (see `google-services.json.example`).
3. Uncomment `id("com.google.gms.google-services")` in `/android-owner-app/app/build.gradle.kts` if building with Google Services enabled.
4. `ElBashaFcmService` automatically captures `onNewToken(token)` and registers it with the backend via:
   ```http
   POST /api/v1/owner/notifications/device-token
   ```
5. Supported Push Alerts:
   - High-priority Low Stock & Out-of-Stock Alerts
   - New Order & High Expense Alerts
   - POS Terminal Offline / Online Heartbeat Alerts

---

## 4. Real-Time Live Stream
Once logged in, `OwnerWebSocketManager` connects to `wss://<your-domain>/ws/v1/stream` and triggers automatic background refreshes whenever orders, inventory, or sync batches arrive on the central server.
