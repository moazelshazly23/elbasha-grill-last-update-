package com.elbashagrill.owner.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Cloud
import androidx.compose.material.icons.filled.Language
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Restaurant
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.elbashagrill.owner.ui.theme.*

@Composable
fun LoginScreen(
    languageCode: String,
    initialApiBase: String,
    isLoading: Boolean,
    errorMessage: String?,
    onToggleLanguage: () -> Unit,
    onUpdateApiBase: (String) -> Unit,
    onLogin: (String, String) -> Unit
) {
    val isAr = languageCode == "ar"
    var username by remember { mutableStateOf("owner") }
    var password by remember { mutableStateOf("") }
    var apiBase by remember { mutableStateOf(initialApiBase) }
    var showServerConfig by remember { mutableStateOf(false) }

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(BashaBgDark)
            .padding(20.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .background(BashaSurfaceCard, RoundedCornerShape(24.dp))
                .border(1.dp, BashaBorderEmerald, RoundedCornerShape(24.dp))
                .padding(24.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    Box(
                        modifier = Modifier
                            .size(44.dp)
                            .background(BashaPrimaryEmerald, RoundedCornerShape(14.dp)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(Icons.Default.Restaurant, contentDescription = null, tint = BashaOnPrimaryWhite)
                    }
                    Column {
                        Text(
                            text = if (isAr) "مشويات الباشا — المالك" else "EL BASHA OWNER",
                            fontSize = 18.sp,
                            fontWeight = FontWeight.Black,
                            color = BashaTextPrimary
                        )
                        Text(
                            text = if (isAr) "متابعة سحابية عن بُعد عبر HTTPS" else "Remote Cloud Monitoring via HTTPS",
                            fontSize = 11.sp,
                            color = BashaTextMuted
                        )
                    }
                }
                IconButton(onClick = onToggleLanguage) {
                    Icon(Icons.Default.Language, contentDescription = "Language", tint = BashaAccentMint)
                }
            }

            OutlinedTextField(
                value = username,
                onValueChange = { username = it },
                label = { Text(if (isAr) "اسم المستخدم" else "Username") },
                singleLine = true,
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = BashaAccentMint,
                    unfocusedBorderColor = BashaBorderEmerald,
                    focusedTextColor = BashaTextPrimary,
                    unfocusedTextColor = BashaTextPrimary
                )
            )

            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text(if (isAr) "كلمة المرور" else "Password") },
                singleLine = true,
                visualTransformation = PasswordVisualTransformation(),
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = BashaAccentMint,
                    unfocusedBorderColor = BashaBorderEmerald,
                    focusedTextColor = BashaTextPrimary,
                    unfocusedTextColor = BashaTextPrimary
                )
            )

            TextButton(onClick = { showServerConfig = !showServerConfig }) {
                Icon(Icons.Default.Cloud, contentDescription = null, tint = BashaAccentMint, modifier = Modifier.size(16.dp))
                Spacer(modifier = Modifier.width(6.dp))
                Text(
                    text = if (isAr) "إعداد رابط السيرفر السحابي HTTPS" else "Configure Cloud HTTPS Endpoint",
                    color = BashaAccentMint,
                    fontSize = 12.sp
                )
            }

            if (showServerConfig) {
                OutlinedTextField(
                    value = apiBase,
                    onValueChange = { apiBase = it },
                    label = { Text("Cloud API URL (https://.../api/v1/)") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }

            if (!errorMessage.isNullOrBlank()) {
                Text(
                    text = errorMessage,
                    color = BashaRedDanger,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Bold
                )
            }

            Button(
                onClick = {
                    if (apiBase != initialApiBase) onUpdateApiBase(apiBase)
                    onLogin(username, password)
                },
                enabled = !isLoading && username.isNotBlank() && password.isNotBlank(),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp),
                shape = RoundedCornerShape(14.dp),
                colors = ButtonDefaults.buttonColors(containerColor = BashaPrimaryEmerald)
            ) {
                if (isLoading) {
                    CircularProgressIndicator(modifier = Modifier.size(20.dp), color = BashaOnPrimaryWhite, strokeWidth = 2.dp)
                } else {
                    Icon(Icons.Default.Lock, contentDescription = null, tint = BashaOnPrimaryWhite)
                    Spacer(modifier = Modifier.width(8.dp))
                    Text(
                        text = if (isAr) "تسجيل الدخول الآمن" else "Sign In Securely",
                        fontWeight = FontWeight.Black,
                        color = BashaOnPrimaryWhite
                    )
                }
            }
        }
    }
}
