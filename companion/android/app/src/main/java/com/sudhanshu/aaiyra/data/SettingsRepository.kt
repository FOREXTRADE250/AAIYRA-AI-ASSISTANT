package com.sudhanshu.aaiyra.data

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.sudhanshu.aaiyra.BuildConfig
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

data class AaiyraUserSettings(
    val serverUrl: String = BuildConfig.AAIYRA_SERVER_URL,
    val deviceId: String = "",
    val deviceToken: String = "",
    val language: String = "Hinglish",
    val voiceName: String = "Zephyr",
    val backgroundListeningEnabled: Boolean = false,
    val wakeWordEnabled: Boolean = true,
    val confirmSensitiveActions: Boolean = true,
    val marketCurrency: String = "INR"
)

class SettingsRepository(context: Context) {
    private val prefs: SharedPreferences = try {
        val masterKey = MasterKey.Builder(context)
            .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
            .build()
        EncryptedSharedPreferences.create(
            context,
            "aaiyra_secure_prefs",
            masterKey,
            EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
            EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
        )
    } catch (_: Exception) {
        context.getSharedPreferences("aaiyra_prefs_fallback", Context.MODE_PRIVATE)
    }

    private val _settings = MutableStateFlow(load())
    val settings: StateFlow<AaiyraUserSettings> = _settings.asStateFlow()

    private fun load(): AaiyraUserSettings {
        return AaiyraUserSettings(
            serverUrl = prefs.getString("server_url", BuildConfig.AAIYRA_SERVER_URL)
                ?: BuildConfig.AAIYRA_SERVER_URL,
            deviceId = prefs.getString("device_id", "") ?: "",
            deviceToken = prefs.getString("device_token", "") ?: "",
            language = prefs.getString("language", "Hinglish") ?: "Hinglish",
            voiceName = prefs.getString("voice_name", "Zephyr") ?: "Zephyr",
            backgroundListeningEnabled = prefs.getBoolean("bg_listening", false),
            wakeWordEnabled = prefs.getBoolean("wake_word", true),
            confirmSensitiveActions = prefs.getBoolean("confirm_sensitive", true),
            marketCurrency = prefs.getString("market_currency", "INR") ?: "INR"
        )
    }

    fun update(transform: (AaiyraUserSettings) -> AaiyraUserSettings) {
        val next = transform(_settings.value)
        _settings.value = next
        prefs.edit()
            .putString("server_url", next.serverUrl)
            .putString("device_id", next.deviceId)
            .putString("device_token", next.deviceToken)
            .putString("language", next.language)
            .putString("voice_name", next.voiceName)
            .putBoolean("bg_listening", next.backgroundListeningEnabled)
            .putBoolean("wake_word", next.wakeWordEnabled)
            .putBoolean("confirm_sensitive", next.confirmSensitiveActions)
            .putString("market_currency", next.marketCurrency)
            .apply()
    }
}
