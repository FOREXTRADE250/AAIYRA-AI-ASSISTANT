package com.sudhanshu.aaiyra

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.viewModels
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import com.sudhanshu.aaiyra.audio.BackgroundAudioService
import com.sudhanshu.aaiyra.ui.screens.MainDashboardScreen
import com.sudhanshu.aaiyra.ui.screens.PermissionsOnboardingScreen
import com.sudhanshu.aaiyra.ui.screens.QrScannerScreen
import com.sudhanshu.aaiyra.ui.screens.SettingsScreen
import com.sudhanshu.aaiyra.ui.theme.AaiyraTheme
import com.sudhanshu.aaiyra.viewmodel.MainViewModel

class MainActivity : ComponentActivity() {
    private val viewModel: MainViewModel by viewModels()
    private val launchQrFromShortcut = mutableStateOf(false)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        handleIncomingIntent(intent)

        setContent {
            AaiyraTheme {
                val showOnboarding by viewModel.showOnboarding.collectAsState()
                val permissions by viewModel.permissions.collectAsState()
                val settings by viewModel.settings.collectAsState()
                val orbState by viewModel.orbState.collectAsState()
                val micLevel by viewModel.micLevel.collectAsState()
                val statusText by viewModel.statusText.collectAsState()
                val errorBanner by viewModel.errorBanner.collectAsState()
                val bridgeNotice by viewModel.bridgeNotice.collectAsState()
                val bridgeState by viewModel.bridgeState.collectAsState()
                val networkLabel by viewModel.networkLabel.collectAsState()
                val lastSyncTime by viewModel.lastSyncTime.collectAsState()
                val qrPairingState by viewModel.qrPairingState.collectAsState()
                val backgroundActive by viewModel.backgroundActive.collectAsState()
                val location by viewModel.location.collectAsState()
                val markets by viewModel.markets.collectAsState()
                val pendingConfirmation by viewModel.pendingConfirmation.collectAsState()

                var showSettings by remember { mutableStateOf(false) }
                var showQrScanner by launchQrFromShortcut

                when {
                    showOnboarding -> {
                        PermissionsOnboardingScreen(
                            permissions = permissions,
                            requiredPermissionsArray = viewModel.permissionManager.requiredPermissions().toTypedArray(),
                            onPermissionsUpdated = { viewModel.refreshPermissions() },
                            onOpenSettings = { viewModel.permissionManager.openAppSettings() },
                            onContinue = { viewModel.dismissOnboarding() }
                        )
                    }
                    showQrScanner -> {
                        QrScannerScreen(
                            qrState = qrPairingState,
                            onQrDetected = { raw -> viewModel.handleScannedQr(raw) },
                            onRetry = { viewModel.resetQrScanner() },
                            onClose = {
                                viewModel.resetQrScanner()
                                showQrScanner = false
                            }
                        )
                    }
                    showSettings -> {
                        SettingsScreen(
                            settings = settings,
                            backgroundActive = backgroundActive,
                            onUpdateServerUrl = { url -> viewModel.settingsRepo.update { it.copy(serverUrl = url) } },
                            onToggleBackground = { viewModel.toggleBackgroundService(it) },
                            onToggleWakeWord = { enabled ->
                                viewModel.settingsRepo.update { it.copy(wakeWordEnabled = enabled) }
                            },
                            onToggleConfirmSensitive = { enabled ->
                                viewModel.settingsRepo.update { it.copy(confirmSensitiveActions = enabled) }
                            },
                            onCycleLanguage = {
                                val next = when (settings.language) {
                                    "Hinglish" -> "English"
                                    "English" -> "Hindi"
                                    else -> "Hinglish"
                                }
                                viewModel.settingsRepo.update { it.copy(language = next) }
                            },
                            onOpenPermissions = { viewModel.permissionManager.openAppSettings() },
                            onBack = { showSettings = false }
                        )
                    }
                    else -> {
                        MainDashboardScreen(
                            orbState = orbState,
                            micLevel = micLevel,
                            statusText = statusText,
                            errorBanner = errorBanner,
                            bridgeNotice = bridgeNotice,
                            bridgeState = bridgeState,
                            networkLabel = networkLabel,
                            lastSyncTime = lastSyncTime,
                            isPaired = settings.deviceId.isNotBlank() && settings.deviceToken.isNotBlank(),
                            location = location,
                            btcQuote = markets.firstOrNull { it.symbol == "BTC" },
                            pendingConfirmation = pendingConfirmation,
                            onToggleVoice = { viewModel.toggleVoiceSession() },
                            onOpenQrScanner = {
                                viewModel.resetQrScanner()
                                showQrScanner = true
                            },
                            onReconnectBridge = { viewModel.reconnectBridge() },
                            onDisconnectBridge = { viewModel.disconnectBridge() },
                            onSendPcCommand = { action, target -> viewModel.sendPhoneToPcCommand(action, target) },
                            onRefreshLocation = { viewModel.refreshLocation() },
                            onRefreshMarkets = { viewModel.refreshMarkets() },
                            onOpenSettings = { showSettings = true },
                            onDismissConfirmation = { viewModel.dismissConfirmation() }
                        )
                    }
                }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIncomingIntent(intent)
    }

    private fun handleIncomingIntent(intent: Intent?) {
        when (intent?.action) {
            BackgroundAudioService.ACTION_WAKE_TRIGGERED -> {
                viewModel.startVoiceIfIdle(
                    greeting = "Prince just said the wake word 'Aaiyra'. Respond warmly: Yes Prince, I'm listening. What do you need?"
                )
            }
            "com.sudhanshu.aaiyra.SHORTCUT_VOICE" -> {
                viewModel.startVoiceIfIdle()
            }
            "com.sudhanshu.aaiyra.SHORTCUT_QR" -> {
                viewModel.resetQrScanner()
                launchQrFromShortcut.value = true
            }
        }
    }
}
